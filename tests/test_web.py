import re
import shutil
import subprocess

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


def web_problems(web, stand_ins):
    """What breaks the web/ contract; stand_ins maps each pack id to its compat types."""
    problems = [f"{script.name}: only {HELPER} may sit at the top of web/"
                for script in sorted(script for pattern in SCRIPTS for script in web.glob(pattern))
                if script.name != HELPER]
    for folder in sorted(path for path in web.iterdir() if path.is_dir()):
        if folder.name not in stand_ins:
            problems.append(f"{folder.name}: no compat/{folder.name}/ folder")
            continue
        for script in sorted(script for pattern in SCRIPTS for script in folder.rglob(pattern)):
            name = script.relative_to(web).as_posix()
            text = script.read_text(encoding="utf-8")
            scoped_to = SCOPED_REGISTRATION.findall(text)
            if NON_RELATIVE_IMPORT.search(text):
                problems.append(f"{name}: imports by a non-relative path")
            if text.count("registerExtension(") != len(scoped_to):
                problems.append(f"{name}: {UNSCOPED}")
            problems += [f"{name}: scoped to {pack}" for pack in scoped_to if pack != folder.name]
            problems += [f"{name}: {compat_type} is not one of {folder.name}'s stand-ins"
                         for compat_type in COMPAT_TYPE.findall(text) if compat_type not in stand_ins[folder.name]]
    return problems


def test_every_web_folder_is_scoped_to_its_own_stand_ins():
    packs = load_packs(PACKAGE, ROOT / "compat")
    stand_ins = {pack.cnr_id: {node.compat_type for node in pack.nodes} for pack in packs}
    assert web_problems(ROOT / "web", stand_ins) == []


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


@pytest.mark.skipif(shutil.which("node") is None, reason="needs Node.js")
def test_a_scoped_extension_acts_only_on_the_types_it_lists():
    tests = sorted(str(path) for path in (ROOT / "tests" / "web").glob("*.test.mjs"))
    result = subprocess.run(["node", "--no-experimental-detect-module", "--test", *tests],
                            capture_output=True, text=True, cwd=ROOT)
    assert result.returncode == 0, result.stdout + result.stderr
