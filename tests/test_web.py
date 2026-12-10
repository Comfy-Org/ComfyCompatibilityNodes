import re
import shutil
import subprocess

import pytest

from ComfyCompatibilityNodes.comfy_compat.patch_index import load_packs

from _package import PACKAGE, ROOT

HELPER = "compatExtension.js"
SCOPED_REGISTRATION = re.compile(r"registerExtension\(\s*scopedExtension\(\{\s*pack:\s*'([^']*)'")
COMPAT_TYPE = re.compile(r"""['"]([^'"\n]* \(Compat\))['"]""")
ABSOLUTE_IMPORT = re.compile(r"""\b(?:from|import)\s*\(?\s*['"]/""")


def web_problems(web, stand_ins):
    """What breaks the web/ contract; stand_ins maps each pack id to its compat types."""
    problems = [f"{script.name}: only {HELPER} may sit at the top of web/"
                for script in sorted(web.glob("*.js")) if script.name != HELPER]
    for folder in sorted(path for path in web.iterdir() if path.is_dir()):
        if folder.name not in stand_ins:
            problems.append(f"{folder.name}: no compat/{folder.name}/ folder")
            continue
        for script in sorted(folder.rglob("*.js")):
            name = script.relative_to(web).as_posix()
            text = script.read_text(encoding="utf-8")
            scoped_to = SCOPED_REGISTRATION.findall(text)
            if ABSOLUTE_IMPORT.search(text):
                problems.append(f"{name}: absolute import")
            if text.count("registerExtension(") != len(scoped_to):
                problems.append(f"{name}: registers an extension without scopedExtension")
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
    (tmp_path / "unknown-pack").mkdir()
    own = tmp_path / "pack-a"
    own.mkdir()
    (own / "good.js").write_text(
        "import { app } from '../../../scripts/app.js'\n"
        "app.registerExtension(scopedExtension({ pack: 'pack-a', name: 'n', types: ['A (Compat)'] }))\n",
        encoding="utf-8",
    )
    (own / "absolute.js").write_text(
        "import { app } from '/scripts/app.js'\n"
        "app.registerExtension(scopedExtension({ pack: 'pack-a', name: 'n', types: ['A (Compat)'] }))\n",
        encoding="utf-8",
    )
    (own / "helper.js").write_text("export const chain = (a, b) => (...args) => (a?.(...args), b(...args))\n",
                                     encoding="utf-8")
    (own / "unscoped.js").write_text("app.registerExtension({ name: 'n' })\n", encoding="utf-8")
    (own / "elsewhere.js").write_text(
        "app.registerExtension(scopedExtension({ pack: 'pack-b', name: 'n', types: ['B (Compat)'] }))\n",
        encoding="utf-8",
    )

    assert web_problems(tmp_path, {"pack-a": {"A (Compat)"}}) == [
        "global.js: only compatExtension.js may sit at the top of web/",
        "pack-a/absolute.js: absolute import",
        "pack-a/elsewhere.js: scoped to pack-b",
        "pack-a/elsewhere.js: B (Compat) is not one of pack-a's stand-ins",
        "pack-a/unscoped.js: registers an extension without scopedExtension",
        "unknown-pack: no compat/unknown-pack/ folder",
    ]


@pytest.mark.skipif(shutil.which("node") is None, reason="needs Node.js 22.15 or later")
def test_a_scoped_extension_acts_only_on_its_own_stand_ins():
    tests = sorted(str(path) for path in (ROOT / "tests" / "web").glob("*.test.mjs"))
    result = subprocess.run(["node", "--test", *tests], capture_output=True, text=True, cwd=ROOT)
    assert result.returncode == 0, result.stdout + result.stderr
