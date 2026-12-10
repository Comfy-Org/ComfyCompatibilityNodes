import re
import shutil
import subprocess
from typing import NamedTuple

import pytest

from ComfyCompatibilityNodes.comfy_compat.declarations import COMPAT_SUFFIX
from ComfyCompatibilityNodes.comfy_compat.patch_index import load_packs

from _package import PACKAGE, ROOT

HELPER = "compatExtension.js"
SCOPED_REGISTRATION = re.compile(r"""registerExtension\(\s*scopedExtension\(\{\s*pack:\s*['"]([^'"]*)['"]""")
COMPAT_TYPE = re.compile(r"""['"`]([^'"`\n]*""" + re.escape(COMPAT_SUFFIX) + r""")['"`]""")
UNSCOPED = "registers an extension not written as registerExtension(scopedExtension({ pack: ..."
NON_RELATIVE_IMPORT = re.compile(r"""(?<![^.]\.)\b(?:from|import\s*\(?)\s*['"`](?!\.\.?/)""")
SCRIPTS = ("*.js", "*.mjs")
GLOBAL = "global"
GLOBAL_REGISTRATION = re.compile(r"""registerExtension\(\s*globalExtension\(\{\s*pack:\s*['"]([^'"]*)['"]""")
UNGLOBAL = "registers an extension not written as registerExtension(globalExtension({ pack: ..."
GLOBAL_SECTION = re.compile(r"^## Global modules\n(.*?)(?=^## |\Z)", re.M | re.S)
APPROVED_GLOBAL = re.compile(r"^- `web/global/([^`/]+)\.js`", re.M)


class Registration(NamedTuple):
    pattern: re.Pattern
    unregistered: str
    registered_as: str


SCOPED = Registration(SCOPED_REGISTRATION, UNSCOPED, "scoped to")
GLOBAL_MODULE = Registration(GLOBAL_REGISTRATION, UNGLOBAL, "registered for")


def approved_global_modules(readme):
    """The pack ids README.md lists under "Global modules"."""
    section = GLOBAL_SECTION.search(readme)
    return set(APPROVED_GLOBAL.findall(section.group(1))) if section else set()


def script_problems(name, text, registration, own, allowed_compat_types, compat_message):
    """What breaks the rules every web/ script shares; compat_message formats a compat type it may not name."""
    registered = registration.pattern.findall(text)
    problems = [f"{name}: imports by a non-relative path"] if NON_RELATIVE_IMPORT.search(text) else []
    if text.count("registerExtension(") != len(registered):
        problems.append(f"{name}: {registration.unregistered}")
    problems += [f"{name}: {registration.registered_as} {pack}" for pack in registered if pack != own]
    problems += [
        f"{name}: {compat_message.format(compat_type)}"
        for compat_type in COMPAT_TYPE.findall(text)
        if compat_type not in allowed_compat_types
    ]
    return problems


def global_problems(folder, approved):
    problems = []
    for script in sorted(script for pattern in SCRIPTS for script in folder.rglob(pattern)):
        name = script.relative_to(folder.parent).as_posix()
        if script.parent != folder or script.stem not in approved:
            problems.append(f"{name}: not a global module README.md lists")
            continue
        problems += script_problems(
            name,
            script.read_text(encoding="utf-8"),
            GLOBAL_MODULE,
            script.stem,
            frozenset(),
            "names the stand-in {}",
        )
    return problems


def web_problems(web, stand_ins, approved_globals=frozenset()):
    """What breaks the web/ contract; stand_ins maps each pack id to its compat types."""
    problems = [f"{script.name}: only {HELPER} may sit at the top of web/"
                for script in sorted(script for pattern in SCRIPTS for script in web.glob(pattern))
                if script.name != HELPER]
    for folder in sorted(path for path in web.iterdir() if path.is_dir()):
        if folder.name == GLOBAL:
            problems += global_problems(folder, approved_globals)
            continue
        if folder.name not in stand_ins:
            problems.append(f"{folder.name}: no compat/{folder.name}/ folder")
            continue
        for script in sorted(script for pattern in SCRIPTS for script in folder.rglob(pattern)):
            problems += script_problems(
                script.relative_to(web).as_posix(),
                script.read_text(encoding="utf-8"),
                SCOPED,
                folder.name,
                stand_ins[folder.name],
                f"{{}} is not one of {folder.name}'s stand-ins",
            )
    return problems


def test_every_web_folder_is_scoped_to_its_own_stand_ins():
    packs = load_packs(PACKAGE, ROOT / "compat")
    stand_ins = {pack.cnr_id: {node.compat_type for node in pack.nodes} for pack in packs}
    approved = approved_global_modules((ROOT / "README.md").read_text(encoding="utf-8"))
    assert web_problems(ROOT / "web", stand_ins, approved) == []


def test_web_code_reaching_past_its_own_stand_ins_is_reported(tmp_path):
    (tmp_path / HELPER).write_text("", encoding="utf-8")
    (tmp_path / "global.js").write_text("", encoding="utf-8")
    (tmp_path / "global.mjs").write_text("", encoding="utf-8")
    (tmp_path / "unknown-pack").mkdir()
    (tmp_path / "unknown-pack" / "stray.js").write_text("const type = 'A (Compat)'\n", encoding="utf-8")
    own = tmp_path / "pack-a"
    (own / "nested").mkdir(parents=True)
    (own / "good.js").write_text(
        "import { app } from '../../../scripts/app.js'\n"
        "app.registerExtension(\n  scopedExtension({\n    pack: \"pack-a\",\n    name: 'n',\n"
        "    types: ['A (Compat)']\n  })\n)\n",
        encoding="utf-8",
    )
    (own / "nested" / "unscoped.js").write_text(
        "app.registerExtension(scopedExtension({ pack: 'pack-a', name: 'n', types: ['A (Compat)'] }))\n"
        "app.registerExtension({ name: 'n' })\n",
        encoding="utf-8",
    )
    (own / "imports.js").write_text("await import(`/scripts/app.js`)\n", encoding="utf-8")
    (own / "remote.js").write_text("import 'https://cdn.example/x.js'\n", encoding="utf-8")
    (own / "calls.js").write_text("Array.from('abc')\nfrom('abc')\nloader.import('lib')\n", encoding="utf-8")
    (own / "spread.js").write_text("const module = {...import('/x.js')}\n", encoding="utf-8")
    (own / "neighbour.js").write_text("const types = [\"B (Compat)\", `${a} (Compat)`]\n", encoding="utf-8")
    (own / "absolute.js").write_text(
        "import { app } from '/scripts/app.js'\n"
        "app.registerExtension(scopedExtension({ pack: 'pack-a', name: 'n', types: ['A (Compat)'] }))\n",
        encoding="utf-8",
    )
    (own / "helper.js").write_text("export const chain = (a, b) => (...args) => (a?.(...args), b(...args))\n",
                                     encoding="utf-8")
    (own / "unscoped.js").write_text("app.registerExtension({ name: 'n' })\n", encoding="utf-8")
    (own / "impl.mjs").write_text("app.registerExtension({ name: 'n', setup() {} })\n", encoding="utf-8")
    (own / "elsewhere.js").write_text(
        "app.registerExtension(scopedExtension({ pack: 'pack-b', name: 'n', types: ['B (Compat)'] }))\n",
        encoding="utf-8",
    )

    assert web_problems(tmp_path, {"pack-a": {"A (Compat)"}, "pack-b": {"B (Compat)"}}) == [
        "global.js: only compatExtension.js may sit at the top of web/",
        "global.mjs: only compatExtension.js may sit at the top of web/",
        "pack-a/absolute.js: imports by a non-relative path",
        "pack-a/elsewhere.js: scoped to pack-b",
        "pack-a/elsewhere.js: B (Compat) is not one of pack-a's stand-ins",
        f"pack-a/impl.mjs: {UNSCOPED}",
        "pack-a/imports.js: imports by a non-relative path",
        "pack-a/neighbour.js: B (Compat) is not one of pack-a's stand-ins",
        "pack-a/neighbour.js: ${a} (Compat) is not one of pack-a's stand-ins",
        f"pack-a/nested/unscoped.js: {UNSCOPED}",
        "pack-a/remote.js: imports by a non-relative path",
        "pack-a/spread.js: imports by a non-relative path",
        f"pack-a/unscoped.js: {UNSCOPED}",
        "unknown-pack: no compat/unknown-pack/ folder",
    ]


def test_a_global_module_must_be_listed_in_readme_and_registered_for_its_pack(tmp_path):
    readme = (
        "## Frontend code for a stand-in\n- `web/global/listed-elsewhere.js`\n"
        "## Global modules\nApproved:\n- `web/global/pack-a.js`: why\n- `web/global/pack-b.js`: why\n"
        "## Later\n- `web/global/after.js`\n"
    )
    approved = approved_global_modules(readme)
    assert approved == {"pack-a", "pack-b"}
    folder = tmp_path / GLOBAL
    (folder / "nested").mkdir(parents=True)
    (folder / "pack-a.js").write_text(
        "import { app } from '../../../scripts/app.js'\n"
        "app.registerExtension(\n  globalExtension({\n    pack: 'pack-a',\n    name: 'n'\n  })\n)\n",
        encoding="utf-8",
    )
    (folder / "pack-b.js").write_text(
        "import { app } from '/scripts/app.js'\n"
        "app.registerExtension(globalExtension({ pack: 'pack-a', name: 'n' }))\n"
        "app.registerExtension({ name: 'n' })\nconst type = 'A (Compat)'\n",
        encoding="utf-8",
    )
    (folder / "after.js").write_text("", encoding="utf-8")
    (folder / "listed-elsewhere.js").write_text("", encoding="utf-8")
    (folder / "nested" / "pack-a.js").write_text("", encoding="utf-8")

    assert web_problems(tmp_path, {}, approved) == [
        "global/after.js: not a global module README.md lists",
        "global/listed-elsewhere.js: not a global module README.md lists",
        "global/nested/pack-a.js: not a global module README.md lists",
        "global/pack-b.js: imports by a non-relative path",
        f"global/pack-b.js: {UNGLOBAL}",
        "global/pack-b.js: registered for pack-a",
        "global/pack-b.js: names the stand-in A (Compat)",
    ]
    assert approved_global_modules("## Layout\n- `web/global/pack-a.js`\n") == set()


@pytest.mark.skipif(shutil.which("node") is None, reason="needs Node.js")
def test_the_web_helper_tests_pass_under_node():
    tests = sorted(str(path) for path in (ROOT / "tests" / "web").glob("*.test.mjs"))
    result = subprocess.run(["node", "--no-experimental-detect-module", "--test", *tests],
                            capture_output=True, text=True, cwd=ROOT)
    assert result.returncode == 0, result.stdout + result.stderr
