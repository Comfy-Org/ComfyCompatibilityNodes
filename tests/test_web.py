import os
import posixpath
import re
import shutil
import subprocess
from pathlib import Path
from typing import NamedTuple

import pytest

from ComfyCompatibilityNodes.comfy_compat.declarations import COMPAT_SUFFIX
from ComfyCompatibilityNodes.comfy_compat.pack_folders import PACK_FOLDERS_FILE
from ComfyCompatibilityNodes.comfy_compat.patch_index import load_packs

from _package import PACKAGE, ROOT

HELPER = "compatExtension.js"
GENERATED = posixpath.basename(PACK_FOLDERS_FILE)
SCOPED_REGISTRATION = re.compile(r"""registerExtension\s*\(\s*scopedExtension\s*\(\s*\{\s*pack:\s*['"]([^'"]*)['"]""")
REGISTRATION = re.compile(r"registerExtension\s*\(")
COMPAT_TYPE = re.compile(r"""['"`]([^'"`\n]*""" + re.escape(COMPAT_SUFFIX) + r""")['"`]""")
UNSCOPED = "registers an extension not written as registerExtension(scopedExtension({ pack: ..."
NON_RELATIVE_IMPORT = re.compile(r"""(?<![^.]\.)\b(?:from|import\s*\(?)\s*['"`](?!\.\.?/)""")
SCRIPTS = ("*.js", "*.mjs")
SHARED = "shared"
IMPORT_SPECIFIER = re.compile(r"""(?:\bfrom|\bimport)\s*\(?\s*(['"`])([^'"`\n]+)\1""")
TOP_LEVEL_CALL = re.compile(r"([\w$]+|\)|\])\s*\(\)")
DECLARED_NAME = re.compile(r"\bfunction\s*\*?\s*$")
NOT_A_CALL = {"function", "async"}
DECLARATION_STARTS = {"import", "export", "function", "async", "class", "const", "let"}
LOAD_TIME_SYNTAX = re.compile(r"\$\{|/\./|\?\.\(|[\w$\])]\s*``")
CLASS_KEYWORD = re.compile(r"(?<![\w$])class(?![\w$])")
STATIC_AT_LOAD = re.compile(r"\bstatic\s*\{|\bstatic\s+(?:async\s+)?[\w$#]+\s*=")
APP_OR_API = re.compile(r"(?<![\w$.])(?:app|api)(?![\w$])")
APP_OR_API_MODULE = re.compile(r"/scripts/(?:app|api)\.js$")
STATIC_IMPORT = re.compile(r"""(?:\bfrom|(?<![\w$.])import)\s*(['"])([^'"\n]+)\1""")
WEB_URL = "extensions/this-compat-pack/"
COMFY_MODULES = "scripts/"
DYNAMIC_IMPORT = re.compile(r"(?<![\w$])(?<![^.]\.)import\s*\(")
DYNAMIC_LITERAL_IMPORT = re.compile(r"""(?<![\w$])(?<![^.]\.)import\s*\(\s*(['"`])([^'"`\n]+)\1""")
LITERAL_ARGUMENT = re.compile(r"\s*(?:''|\"\"|``)\s*[,)]")
LOADS_A_MODULE = re.compile(r"(?<![\w$])(?<![^.]\.)(import|originalModule|originalRoute)\s*\(")
EVALUATES_TEXT = re.compile(r"(?<![\w$.])(?:eval|Function)\s*\(")
ORIGINAL_HELPERS = ("originalModule", "originalRoute")
NAMED_IMPORT = re.compile(r"""\bimport\s*\{([^}]*)\}\s*from\s*(['"])([^'"\n]*)\2""")
NAMESPACE_IMPORT_OF_HELPER = re.compile(r"""\bimport\s*(?:[\w$]+\s*,\s*)?\*\s*as\s+[\w$]+\s*from\s*(['"])[^'"\n]*"""
                                        + re.escape(HELPER) + r"\1")
STRING_ARGUMENT = re.compile(r"""\s*(['"])([^'"\\\n]*)\1\s*[,)]""")
ROUTE_PATH = re.compile(r"(?!(?:extensions|api|internal|scripts)/)(?:[\w@~+-][\w.@~+-]*/)*[\w@~+-][\w.@~+-]*\Z")
SPECIFIER_LITERAL = re.compile(r"""(?:(?<![\w$.])(?:from|import)\s*\(?|(?<![\w$.])original(?:Module|Route)\s*\("""
                               r"""(?:\s*(['"])[^'"\n]*\1\s*,)?|\bpack:)\s*$""")
KEEP_REACH = 200
ARROW_BODY = re.compile(r"=>\s*(?:await\s+)?\Z")
COMPUTED_IMPORT = (f"imports a computed path; reach an original's modules through {HELPER}'s "
                   "originalModule or originalRoute")
GLOBAL = "global"
GLOBAL_REGISTRATION = re.compile(
    r"""registerExtension\s*\(\s*globalExtension\s*\(\s*\{\s*pack:\s*['"]([^'"]*)['"]""")
UNGLOBAL = "registers an extension not written as registerExtension(globalExtension({ pack: ..."
GLOBAL_SECTION = re.compile(r"^## Global modules\n(.*?)(?=^## |\Z)", re.M | re.S)
APPROVED_GLOBAL = re.compile(r"^- `web/global/([^`/]+)\.js`", re.M)


class Registration(NamedTuple):
    pattern: re.Pattern
    unregistered: str
    registered_as: str


SCOPED = Registration(SCOPED_REGISTRATION, UNSCOPED, "scoped to")
GLOBAL_MODULE = Registration(GLOBAL_REGISTRATION, UNGLOBAL, "registered for")


REGEX_MAY_FOLLOW = set("(,=:[!&|?{};+-*%<>~^") | {""}
REGEX_KEYWORDS = {"return", "typeof", "case", "do", "else", "in", "of", "yield", "await", "void", "delete", "new"}


def regex_may_start(out):
    """Whether a / here opens a regex literal rather than dividing, from what precedes it."""
    before = "".join(out[-KEEP_REACH:]).rstrip()
    if before.endswith(("++", "--")):
        return False
    word = re.search(r"[\w$]+$", before)
    return (before[-1:] in REGEX_MAY_FOLLOW) or bool(word and word.group(0) in REGEX_KEYWORDS)


def literal_end(text, i):
    """The index just past the string, template or regex literal that starts at i."""
    quote, i = text[i], i + 1
    in_class = False
    while i < len(text) and (in_class or text[i] != quote):
        if text[i] == "\\":
            i += 1
        elif quote == "/" and text[i] in "[]":
            in_class = text[i] == "["
        i += 1
    i += 1
    if quote == "/":
        while i < len(text) and text[i].isalpha():
            i += 1
    return i


def interpolations(template):
    """The source inside each ${} of a template literal."""
    parts, i = [], 0
    while (start := template.find("${", i)) >= 0:
        depth, i = 1, start + 2
        while i < len(template) and depth:
            depth += {"{": 1, "}": -1}.get(template[i], 0)
            i += 1
        parts.append(template[start + 2:i - 1])
    return parts


def without_comments(text, empty_strings=False, keep=None):
    """The text with comments removed and, if asked, every literal emptied but those after what keep matches;
    an interpolation's code is kept."""
    out, i = [], 0
    while i < len(text):
        if text.startswith("//", i):
            i = text.find("\n", i)
            i = len(text) if i < 0 else i
        elif text.startswith("/*", i):
            end = text.find("*/", i + 2)
            i = len(text) if end < 0 else end + 2
        elif text[i] in "'\"`" or (text[i] == "/" and regex_may_start(out)):
            start, i = i, literal_end(text, i)
            literal = text[start:i]
            if not empty_strings or (keep and keep.search("".join(out[-KEEP_REACH:]))):
                out.append(literal)
            elif literal[0] == "/":
                out.append("/./")
            elif literal[0] == "`" and "${" in literal:
                kept = "".join("${" + without_comments(part, True) + "}" for part in interpolations(literal))
                out.append(f"`{kept}`")
            else:
                out.append(literal[0] * 2)
        else:
            out.append(text[i])
            i += 1
    return "".join(out)


def collapse(text):
    """The text with every bracketed part emptied, keeping only its outermost brackets."""
    flat, depth = [], 0
    for char in text:
        if char in "([{":
            depth += 1
            if depth == 1:
                flat.append(char)
        elif char in ")]}":
            depth = max(depth - 1, 0)
            if depth == 0:
                flat.append(char)
        elif depth == 0:
            flat.append(char)
    return "".join(flat)


def top_level_statements(text):
    """Each statement at the top of a module, with bracketed parts emptied; a continuation line is indented."""
    statements = []
    for line in collapse(without_comments(text, empty_strings=True)).splitlines():
        if not line.strip():
            continue
        if line[0].isspace() and statements:
            statements[-1] += " " + line.strip()
        else:
            statements.append(line.strip())
    return statements


def top_level_class_bodies(text):
    """The body of each class written at the top of a module, with its own bracketed parts emptied."""
    stripped, bodies, depth, in_class, body_start = without_comments(text, empty_strings=True), [], 0, False, None
    for index, char in enumerate(stripped):
        if depth == 0 and CLASS_KEYWORD.match(stripped, index):
            in_class = True
        if char in "([{":
            if depth == 0 and char == "{" and in_class:
                body_start, in_class = index + 1, False
            depth += 1
        elif char in ")]}":
            depth = max(depth - 1, 0)
            if depth == 0 and body_start is not None:
                bodies.append(collapse(stripped[body_start:index]))
                body_start = None
    return bodies


def runs_at_import(text):
    """Why a module would do anything but import, export and declare when it loads, if it would."""
    for statement in top_level_statements(text):
        first = re.match(r"[\w$]*", statement).group(0)
        if first not in DECLARATION_STARTS:
            return f"runs code at the top level: {statement[:40]}"
        if re.search(r"\b(?:new|await)\b", statement):
            return f"runs code at the top level: {statement[:40]}"
        if LOAD_TIME_SYNTAX.search(statement):
            return f"may run code at load; write it inside a function: {statement[:40]}"
        for call in TOP_LEVEL_CALL.finditer(statement):
            if call.group(1) not in NOT_A_CALL and not DECLARED_NAME.search(statement[:call.start()]):
                return f"calls at the top level: {statement[:40]}"
        if first != "import" and APP_OR_API.search(statement):
            return f"uses app or api at the top level: {statement[:40]}"
    for body in top_level_class_bodies(text):
        if STATIC_AT_LOAD.search(body):
            return "may run code at load; write it inside a function: a static field or block"
    return None


def has_computed_import(text):
    """Whether an import() outside comments and strings takes anything but one string literal, or text is run."""
    stripped = without_comments(text, empty_strings=True)
    return bool(EVALUATES_TEXT.search(stripped)) or any(
        not LITERAL_ARGUMENT.match(stripped, call.end()) for call in DYNAMIC_IMPORT.finditer(stripped))


def helper_import_spans(code):
    """The span of the names in each `import { ... } from '...compatExtension.js'`."""
    return [binding.span(1) for binding in NAMED_IMPORT.finditer(code) if binding.group(3).endswith(HELPER)]


def original_helper_problems(name, code, pack):
    """Each use of originalModule or originalRoute is its named import, or a direct call whose first argument is
    the pack's id as a string literal; originalRoute's path is a string literal too."""
    spans = helper_import_spans(code)
    problems = [f"{name}: import {HELPER}'s names one by one"] if NAMESPACE_IMPORT_OF_HELPER.search(code) else []
    for helper in ORIGINAL_HELPERS:
        if re.search(rf"(?<![\w$.]){helper}\s+as\b", code):
            problems.append(f"{name}: import {helper} under its own name")
        for use in re.finditer(rf"(?<![\w$]){helper}(?![\w$])", code):
            if any(start <= use.start() < end for start, end in spans):
                continue
            call = re.compile(rf"(?<![\w$.]){helper}\s*\(").match(code, use.start())
            first = call and STRING_ARGUMENT.match(code, call.end())
            if not call:
                problems.append(f"{name}: use {helper} only as a direct call")
            elif not first or first.group(2) != pack:
                problems.append(f"{name}: {helper} must take '{pack}', this folder's pack id, as its first argument")
            elif helper == "originalRoute" and not (path := STRING_ARGUMENT.match(code, first.end())):
                problems.append(f"{name}: originalRoute takes its path as one string literal")
            elif helper == "originalRoute" and not ROUTE_PATH.match(path.group(2)):
                problems.append(f"{name}: originalRoute takes a plain path to the original's own route, "
                                "not under extensions/, api/, internal/ or scripts/")
    return list(dict.fromkeys(problems))


def served_urls(name, pattern, code):
    """Each relative specifier the pattern finds, with the URL ComfyUI would serve it from below its root."""
    folder = posixpath.dirname(WEB_URL + name)
    return [(specifier, posixpath.normpath(posixpath.join(folder, specifier)))
            for _, specifier in pattern.findall(code) if specifier.startswith(".")]


def outside_web_imports(name, code):
    """Static imports from outside web/ other than ComfyUI's /scripts/, and every import() from outside web/."""
    static = [f"{name}: statically imports {specifier} from outside web/, so the file fails to load without it"
              for specifier, url in served_urls(name, STATIC_IMPORT, code)
              if not url.startswith(WEB_URL) and not url.startswith(COMFY_MODULES)]
    dynamic = [f"{name}: imports {specifier} from outside web/; reach an original's modules through {HELPER}'s "
               f"originalModule or originalRoute"
               for specifier, url in served_urls(name, DYNAMIC_LITERAL_IMPORT, code) if not url.startswith(WEB_URL)]
    return static + dynamic


def import_targets(script, web, source=None):
    """Each import in source (the script's code by default) that resolves inside web/, as (specifier, path in web/)."""
    source = without_comments(script.read_text(encoding="utf-8")) if source is None else source
    for _, specifier in IMPORT_SPECIFIER.findall(source):
        if not specifier.startswith("."):
            continue
        target = Path(os.path.normpath(script.parent / specifier))
        if target.is_relative_to(web):
            yield specifier, target.relative_to(web)


def shared_problems(folder, web):
    """What breaks the rules for web/shared/: plain helpers that register nothing and reach no pack."""
    problems = []
    for script in sorted(script for pattern in SCRIPTS for script in folder.rglob(pattern)):
        name = script.relative_to(web).as_posix()
        text = script.read_text(encoding="utf-8")
        code = without_comments(text, empty_strings=True, keep=SPECIFIER_LITERAL)
        if script.parent != folder:
            problems.append(f"{name}: a shared file must sit directly in web/{SHARED}/, where packs can import it")
        if NON_RELATIVE_IMPORT.search(code):
            problems.append(f"{name}: imports by a non-relative path")
        if has_computed_import(text):
            problems.append(f"{name}: {COMPUTED_IMPORT}")
        problems += outside_web_imports(name, code)
        reason = runs_at_import(text)
        if reason:
            problems.append(f"{name}: {reason}")
        if REGISTRATION.search(without_comments(text, empty_strings=True)):
            problems.append(f"{name}: a shared file registers no extension")
        problems += [f"{name}: names {compat_type}; a shared file names no stand-in"
                     for compat_type in COMPAT_TYPE.findall(without_comments(text))]
        for _, specifier in IMPORT_SPECIFIER.findall(code):
            if APP_OR_API_MODULE.search(specifier):
                problems.append(f"{name}: imports {specifier}; pass app or api in instead")
        problems += [f"{name}: imports {specifier} from outside web/{SHARED}/"
                     for specifier, target in import_targets(script, web, code) if target.parts[0] != SHARED]
    return problems


def shared_import_problems(name, script, folder, web, source):
    """A pack's imports inside web/ stay in its folder, or name one web/shared/ file as ../shared/<name>.js."""
    problems = []
    for specifier, target in import_targets(script, web, source):
        if target.parts[0] in (folder.name, HELPER):
            continue
        if target.parts[0] != SHARED:
            problems.append(f"{name}: imports {specifier} from another folder")
        elif len(target.parts) != 2 or target.suffix != ".js" or not (web / target).is_file():
            problems.append(f"{name}: imports {specifier}; a shared file is imported as ../{SHARED}/<name>.js")
    return problems


def script_problems(script, web, registration, pack, allowed_compat_types, compat_message):
    """What breaks the rules every pack or global module script shares; pack is the id it registers for, and
    compat_message formats a compat type it may not name."""
    name = script.relative_to(web).as_posix()
    text = script.read_text(encoding="utf-8")
    code = without_comments(text, empty_strings=True, keep=SPECIFIER_LITERAL)
    problems = [f"{name}: imports by a non-relative path"] if NON_RELATIVE_IMPORT.search(code) else []
    if has_computed_import(text):
        problems.append(f"{name}: {COMPUTED_IMPORT}")
    problems += [f"{name}: calls {call.group(1)}() when it loads; call it inside a hook"
                 for statement in top_level_statements(text) for call in LOADS_A_MODULE.finditer(statement)
                 if not ARROW_BODY.search(statement[:call.start()])]
    problems += outside_web_imports(name, code)
    problems += shared_import_problems(name, script, web / script.relative_to(web).parts[0], web, code)
    registered = registration.pattern.findall(code)
    if len(REGISTRATION.findall(code)) != len(registered):
        problems.append(f"{name}: {registration.unregistered}")
    problems += [f"{name}: {registration.registered_as} {other}" for other in registered if other != pack]
    problems += [f"{name}: {compat_message.format(compat_type)}"
                 for compat_type in COMPAT_TYPE.findall(without_comments(text))
                 if compat_type not in allowed_compat_types]
    problems += original_helper_problems(name, code, pack)
    return problems


def approved_global_modules(readme):
    """The pack ids README.md lists under "Global modules"."""
    section = GLOBAL_SECTION.search(readme)
    return set(APPROVED_GLOBAL.findall(section.group(1))) if section else set()


def global_problems(folder, web, approved):
    problems = []
    for script in sorted(script for pattern in SCRIPTS for script in folder.rglob(pattern)):
        if script.parent != folder or script.stem not in approved:
            problems.append(f"{script.relative_to(web).as_posix()}: not a global module README.md lists")
            continue
        problems += script_problems(script, web, GLOBAL_MODULE, script.stem, frozenset(), "names the stand-in {}")
    return problems


def web_problems(web, stand_ins, approved_globals=frozenset()):
    """What breaks the web/ contract; stand_ins maps each pack id to its compat types, and approved_globals holds
    the global modules README.md lists."""
    problems = [f"{script.name}: only {HELPER} and {GENERATED} may sit at the top of web/"
                for script in sorted(script for pattern in SCRIPTS for script in web.glob(pattern))
                if script.name not in (HELPER, GENERATED)]
    if SHARED in stand_ins:
        problems.append(f"compat/{SHARED}: {SHARED} is reserved for web/{SHARED}/ and is no pack id")
    for folder in sorted(path for path in web.iterdir() if path.is_dir()):
        if folder.name == SHARED:
            problems += shared_problems(folder, web)
            continue
        if folder.name == GLOBAL:
            problems += global_problems(folder, web, approved_globals)
            continue
        if folder.name not in stand_ins:
            problems.append(f"{folder.name}: no compat/{folder.name}/ folder")
            continue
        for script in sorted(script for pattern in SCRIPTS for script in folder.rglob(pattern)):
            problems += script_problems(script, web, SCOPED, folder.name, stand_ins[folder.name],
                                        f"{{}} is not one of {folder.name}'s stand-ins")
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
        "global.js: only compatExtension.js and packFolders.js may sit at the top of web/",
        "global.mjs: only compatExtension.js and packFolders.js may sit at the top of web/",
        "pack-a/absolute.js: imports by a non-relative path",
        "pack-a/elsewhere.js: scoped to pack-b",
        "pack-a/elsewhere.js: B (Compat) is not one of pack-a's stand-ins",
        f"pack-a/impl.mjs: {UNSCOPED}",
        "pack-a/imports.js: imports by a non-relative path",
        "pack-a/imports.js: calls import() when it loads; call it inside a hook",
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


def test_a_global_module_reaches_its_original_only_as_a_stand_in_may(tmp_path):
    (tmp_path / GLOBAL).mkdir()
    (tmp_path / GLOBAL / "pack-a.js").write_text(
        "import { originalModule } from '../compatExtension.js'\n"
        "export const early = await originalModule('pack-a', 'utils.js')\n"
        "export function other() {\n  return originalModule('pack-b', 'utils.js')\n}\n"
        "export function computed(path) {\n  return import(path)\n}\n",
        encoding="utf-8",
    )
    assert web_problems(tmp_path, {}, {"pack-a"}) == [
        f"global/pack-a.js: {COMPUTED_IMPORT}",
        "global/pack-a.js: calls originalModule() when it loads; call it inside a hook",
        "global/pack-a.js: originalModule must take 'pack-a', this folder's pack id, as its first argument",
    ]


def test_shared_files_that_run_code_or_reach_a_pack_are_reported(tmp_path):
    (tmp_path / HELPER).write_text("", encoding="utf-8")
    shared = tmp_path / SHARED
    shared.mkdir()
    (shared / "helpers.js").write_text(
        "// a call() in a comment, or in a 'string()', is fine\n"
        "const sub = (content, options) => ({ content, submenu: { options } })\n"
        "export const LABEL = `rows`\n"
        "export async function load(app) {\n  return await app.graph.toJSON()\n}\n"
        "export function rows({ title }) {\n  return sub(title, [])\n}\n",
        encoding="utf-8",
    )
    (shared / "uses_sibling.js").write_text(
        "import { rows } from './helpers.js'\nexport { rows as siblingRows }\n", encoding="utf-8")
    (shared / "calls.js").write_text("export const rows = makeRows()\n", encoding="utf-8")
    (shared / "iife.js").write_text(";(() => {})()\n", encoding="utf-8")
    (shared / "statement.js").write_text("window.rows = 1\n", encoding="utf-8")
    (shared / "constructs.js").write_text("export const seen = new Set()\n", encoding="utf-8")
    (shared / "uses_app.js").write_text("export const graph = app\n", encoding="utf-8")
    (shared / "imports_app.js").write_text("import { app } from '../../../scripts/app.js'\n", encoding="utf-8")
    (shared / "registers.js").write_text(
        "export function register(app) {\n  app.registerExtension({ name: 'n' })\n}\n", encoding="utf-8")
    (shared / "names.js").write_text("export const TYPE = 'A (Compat)'\n", encoding="utf-8")
    (shared / "reaches.js").write_text("import { a } from '../pack-a/good.js'\n", encoding="utf-8")
    (shared / "nested").mkdir()
    (shared / "nested" / "deep.js").write_text("export const deep = 1\n", encoding="utf-8")
    pack = tmp_path / "pack-a"
    (pack / "nested").mkdir(parents=True)
    (pack / "good.js").write_text(
        "import { scopedExtension } from '../compatExtension.js'\n"
        "import { rows } from '../shared/helpers.js'\n",
        encoding="utf-8",
    )
    (pack / "nested" / "deeper.js").write_text("import { rows } from '../../shared/helpers.js'\n", encoding="utf-8")
    (pack / "otherpack.js").write_text("import { b } from '../pack-b/x.js'\n", encoding="utf-8")
    (pack / "no_extension.js").write_text("import { rows } from '../shared/helpers'\n", encoding="utf-8")
    (pack / "missing.js").write_text("import { rows } from '../shared/missing.js'\n", encoding="utf-8")
    (tmp_path / "pack-b").mkdir()
    (tmp_path / "pack-b" / "x.js").write_text("export const b = 1\n", encoding="utf-8")

    assert web_problems(tmp_path, {"pack-a": {"A (Compat)"}, "pack-b": set(), SHARED: set()}) == [
        f"compat/{SHARED}: {SHARED} is reserved for web/{SHARED}/ and is no pack id",
        "pack-a/missing.js: imports ../shared/missing.js; a shared file is imported as ../shared/<name>.js",
        "pack-a/no_extension.js: imports ../shared/helpers; a shared file is imported as ../shared/<name>.js",
        "pack-a/otherpack.js: imports ../pack-b/x.js from another folder",
        "shared/calls.js: calls at the top level: export const rows = makeRows()",
        "shared/constructs.js: runs code at the top level: export const seen = new Set()",
        "shared/iife.js: runs code at the top level: ;()()",
        "shared/imports_app.js: imports ../../../scripts/app.js; pass app or api in instead",
        "shared/names.js: names A (Compat); a shared file names no stand-in",
        "shared/nested/deep.js: a shared file must sit directly in web/shared/, where packs can import it",
        "shared/reaches.js: imports ../pack-a/good.js from outside web/shared/",
        "shared/registers.js: a shared file registers no extension",
        "shared/statement.js: runs code at the top level: window.rows = 1",
        "shared/uses_app.js: uses app or api at the top level: export const graph = app",
    ]


@pytest.mark.parametrize(("source", "problem"), [
    ("const m = await import(/* c */ 'https://evil.example/x.js')\n", "imports by a non-relative path"),
    ("import x from /* c */ 'https://evil.example/x.js'\n", "imports by a non-relative path"),
    ("import x from // c\n  'https://evil.example/x.js'\n", "imports by a non-relative path"),
    ("// app.registerExtension(scopedExtension({ pack: 'pack-a' }))\napp.registerExtension ({ name: 'n' })\n",
     UNSCOPED),
    ("app.registerExtension/* c */({ name: 'n' })\n", UNSCOPED),
    ("import { b } from /* c */ '../pack-b/x.js'\n", "imports ../pack-b/x.js from another folder"),
])
def test_a_comment_or_a_space_hides_none_of_these_from_the_checks(tmp_path, source, problem):
    (tmp_path / "pack-a").mkdir()
    (tmp_path / "pack-a" / "hidden.js").write_text(source, encoding="utf-8")
    assert f"pack-a/hidden.js: {problem}" in web_problems(tmp_path, {"pack-a": set()})


@pytest.mark.parametrize("source", [
    "const m = await import(/* c */ 'https://evil.example/x.js')\n",
    "import x from /* c */ 'https://evil.example/x.js'\n",
])
def test_a_comment_hides_no_absolute_import_in_a_shared_file(tmp_path, source):
    (tmp_path / SHARED).mkdir()
    (tmp_path / SHARED / "hidden.js").write_text(source, encoding="utf-8")
    assert "shared/hidden.js: imports by a non-relative path" in web_problems(tmp_path, {})


@pytest.mark.parametrize("source", [
    "// we import (lazily) what a hook needs\n",
    "/* eval( and Function( are never called */\n",
    "// import { a } from '../../../rgthree/common/dialog.js'\n",
    "// app.registerExtension({ name: 'n' })\n",
    "export const HINT = 'call import(x) inside a hook'\n",
    "export const NOTE = 'no eval(x) here'\n",
    "export const TIP = \"Pick a value from 'Settings'\"\n",
    "export const NOTE = 'see app.registerExtension(...) docs'\n",
    "export function f(m) {\n  if (!m) console.warn('originalModule gave null')\n}\n",
])
def test_comments_and_strings_are_not_read_as_code(tmp_path, source):
    for folder in ("pack-a", SHARED):
        (tmp_path / folder).mkdir()
        (tmp_path / folder / "prose.js").write_text(source, encoding="utf-8")
    assert web_problems(tmp_path, {"pack-a": set()}) == []


@pytest.mark.parametrize(("call", "refused"), [
    ("originalModule('pack-a', 'a.js')", False),
    ("originalModule(\"pack-a\", 'dir/a.js')", False),
    ("originalModule(\n    'pack-a',\n    'a.js'\n  )", False),
    ("originalModule('pack-a', file)", False),
    ("originalRoute('pack-a', 'pack-a/common/dialog.js')", False),
    ("originalRoute(\n    'pack-a',\n    'x.js'\n  )", False),
    ("originalModule('pack-b', 'a.js')", True),
    ("originalModule(PACK, 'a.js')", True),
    ("originalModule(`pack-a`, 'a.js')", True),
    ("originalModule(['pack-a'], 'a.js')", True),
    ("originalRoute('pack-b', 'x.js')", True),
    ("originalRoute('pack-a', path)", True),
    ("originalRoute('pack-a', 'x/' + file)", True),
    ("originalRoute('pack-a', '/rgthree/common/dialog.js')", True),
    ("originalRoute('pack-a', '../rgthree/x.js')", True),
    ("originalRoute('pack-a', 'extensions/rgthree-comfy/utils.js')", True),
    ("originalRoute('pack-a', 'scripts/app.js')", True),
    ("originalRoute('pack-a', 'api/rgthree/x.js')", True),
    ("originalRoute('pack-a', 'internal/x.js')", True),
    ("loader.originalModule('pack-a', 'a.js')", True),
    ("originalModule.call(null, 'pack-a', 'a.js')", True),
    ("originalRoute?.('pack-a', 'x.js')", True),
    ("(0, originalModule)('pack-a', 'a.js')", True),
    ("const load = originalRoute\n  return load('pack-a', 'x.js')", True),
    ("const { originalModule: load } = await import('../compatExtension.js')", True),
])
def test_original_helpers_are_called_directly_with_the_folders_pack_id(tmp_path, call, refused):
    (tmp_path / "pack-a").mkdir()
    (tmp_path / "pack-a" / "reuse.js").write_text(
        "import { originalModule, originalRoute } from '../compatExtension.js'\n"
        f"export function load(file, path) {{\n  return {call}\n}}\n", encoding="utf-8")
    problems = web_problems(tmp_path, {"pack-a": set()})
    assert bool(problems) == refused, problems
    assert all("originalModule" in problem or "originalRoute" in problem for problem in problems)


def test_original_helpers_are_not_reached_through_a_namespace_import(tmp_path):
    (tmp_path / "pack-a").mkdir()
    (tmp_path / "pack-a" / "reuse.js").write_text(
        "import * as compat from '../compatExtension.js'\n", encoding="utf-8")
    assert web_problems(tmp_path, {"pack-a": set()}) == [f"pack-a/reuse.js: import {HELPER}'s names one by one"]


@pytest.mark.parametrize(("binding", "renamed"), [
    ("{ originalModule }", None),
    ("{ scopedExtension, originalModule, originalRoute }", None),
    ("{ originalModule as load }", "originalModule"),
    ("{\n  originalModule\n    as load\n}", "originalModule"),
    ("{ originalModule /* c */ as load }", "originalModule"),
    ("{ originalRoute as route }", "originalRoute"),
])
def test_original_helpers_are_imported_under_their_own_names(tmp_path, binding, renamed):
    (tmp_path / "pack-a").mkdir()
    (tmp_path / "pack-a" / "reuse.js").write_text(
        f"import {binding} from '../compatExtension.js'\n", encoding="utf-8")
    expected = [f"pack-a/reuse.js: import {renamed} under its own name"] if renamed else []
    assert web_problems(tmp_path, {"pack-a": set()}) == expected


@pytest.mark.parametrize(("path", "source", "refused"), [
    ("pack-a/x.js", "import { a } from '../../../rgthree/common/dialog.js'\n", True),
    ("pack-a/x.js", "import '../../../rgthree/config.js'\n", True),
    ("pack-a/x.js", "export { a } from \"../../../rgthree/common/dialog.js\"\n", True),
    ("pack-a/x.js", "import {\n  a\n} from '../../other-pack/x.js'\n", True),
    ("pack-a/nested/x.js", "import { app } from '../../../scripts/app.js'\n", True),
    ("pack-a/nested/x.js", "import { a } from '../../../../rgthree/x.js'\n", True),
    ("pack-a/x.js", "import { app } from '../../../../scripts/app.js'\n", True),
    ("pack-a/nested/x.js", "import { app } from '../../../../../scripts/app.js'\n", True),
    ("shared/x.js", "import { a } from '../../../rgthree/common/dialog.js'\n", True),
    ("pack-a/x.js", "import { app } from '../../../scripts/app.js'\n", False),
    ("pack-a/nested/x.js", "import { api } from '../../../../scripts/api.js'\n", False),
    ("pack-a/x.js", "import { scopedExtension } from '../compatExtension.js'\n", False),
    ("pack-a/x.js", "import { rows } from '../shared/rowMenu.js'\n", False),
    ("pack-a/x.js", "import { b } from './b.js'\n", False),
    ("pack-a/x.js", "export const b = Array.from('c')\n", False),
    ("pack-a/x.js", "import { a } from /* c */ '../../../rgthree/x.js'\n", True),
])
def test_a_static_import_reaches_outside_web_only_for_comfyuis_own_modules(tmp_path, path, source, refused):
    script = tmp_path / path
    script.parent.mkdir(parents=True)
    script.write_text(source, encoding="utf-8")
    problems = [problem for problem in web_problems(tmp_path, {"pack-a": set()}) if "statically imports" in problem]
    assert len(problems) == (1 if refused else 0), problems


@pytest.mark.parametrize(("source", "name"), [
    ("const b = await import('./b.js')\n", "import"),
    ("export const ready = import('./b.js')\n", "import"),
    ("export function load() {\n  return import('./b.js')\n}\n", None),
    ("import { app } from '../../../scripts/app.js'\n", None),
    ("export const dialog = await originalRoute('pack-a', 'rgthree/common/dialog.js')\n", "originalRoute"),
    ("export const utils = await originalModule('pack-a', 'utils.js')\n", "originalModule"),
    ("export function load() {\n  return originalRoute('pack-a', 'rgthree/common/dialog.js')\n}\n", None),
    ("export const load = () => originalModule('pack-a', 'utils.js')\n", None),
    ("export const load = async () =>\n  await originalRoute('pack-a', 'rgthree/common/dialog.js')\n", None),
    ("export const load = () => import('./b.js')\n", None),
    ("const id = (x) => x; export const utils = await originalModule('pack-a', 'utils.js')\n", "originalModule"),
])
def test_import_is_called_only_inside_a_hook(tmp_path, source, name):
    (tmp_path / "pack-a").mkdir()
    (tmp_path / "pack-a" / "x.js").write_text(source, encoding="utf-8")
    problems = web_problems(tmp_path, {"pack-a": set()})
    assert problems == ([f"pack-a/x.js: calls {name}() when it loads; call it inside a hook"] if name else [])


@pytest.mark.parametrize(("path", "specifier", "refused"), [
    ("pack-a/x.js", "../../rgthree-comfy/rgthree.js", True),
    ("pack-a/nested/x.js", "../../../other-pack/x.js", True),
    ("shared/x.js", "../../rgthree-comfy/utils.js", True),
    ("pack-a/x.js", "../../../rgthree/common/dialog.js", True),
    ("pack-a/nested/x.js", "../../../../rgthree/common/dialog.js", True),
    ("pack-a/x.js", "../../../scripts/api.js", True),
    ("pack-a/x.js", "./b.js", False),
    ("pack-a/nested/x.js", "../b.js", False),
    ("pack-a/x.js", "../compatExtension.js", False),
])
def test_every_import_call_from_outside_web_is_refused(tmp_path, path, specifier, refused):
    script = tmp_path / path
    script.parent.mkdir(parents=True)
    script.write_text(f"export function load() {{\n  return import('{specifier}')\n}}\n", encoding="utf-8")
    problems = [problem for problem in web_problems(tmp_path, {"pack-a": set()}) if "originalRoute" in problem]
    assert len(problems) == (1 if refused else 0), problems


@pytest.mark.parametrize(("source", "refused"), [
    ("const m = await import(x)\n", True),
    ("const m = await import(a + 'b')\n", True),
    ("const m = await import(`/x/${y}`)\n", True),
    ("const m = await import(api.fileURL(entry))\n", True),
    ("const m = await import('./a.js' + v)\n", True),
    ("const m = await import('./a.js')\n", False),
    ("const m = await import(\"./a.js\")\n", False),
    ("const m = await import(`./a.js`)\n", False),
    ("const m = await loader.import(x)\n", False),
    ("const m = await obj.import(x)\n", False),
    ("// import(x)\n", False),
    ("const s = 'import(x)'\n", False),
    ("const m = await reimport(x)\n", False),
    ("const m = await $import(x)\n", False),
    ("const s = `${await import(x)}`\n", True),
    ("const s = `${`${import(x)}`}`\n", True),
    ("const s = `${f('./a.js')}`\n", False),
    ("const s = `${import/* c */(x)}`\n", True),
    ("const f = new Function('u', 'return import(u)')\n", True),
    ("const m = eval('import(x)')\n", True),
    ("const m = eval(source)\n", True),
    ("const m = eval/* c */(source)\n", True),
    ("const m = obj.eval(x)\n", False),
])
def test_an_import_of_a_computed_path_is_refused(tmp_path, source, refused):
    for folder in ("pack-a", SHARED):
        (tmp_path / folder).mkdir()
        (tmp_path / folder / "dynamic.js").write_text(f"export async function load() {{\n  {source}}}\n",
                                                       encoding="utf-8")
    expected = [f"{folder}/dynamic.js: {COMPUTED_IMPORT}" for folder in ("pack-a", SHARED)] if refused else []
    assert [problem for problem in web_problems(tmp_path, {"pack-a": set()}) if "computed" in problem] == expected


@pytest.mark.parametrize("source", [
    "export class A {\n  static x = foo()\n}\n",
    "export class A {\n  static { foo() }\n}\n",
    "export const s = `${foo()}`\n",
    "const re = /[\"']/\nfoo()\n",
    "export const x = a?.()\n",
    "export const x = tag`y`\n",
    "export function q(t) {\n  return /[\"']/.test(t)\n}\nfoo()\n",
    "export function f(i) {\n  return i++ / 2 + \"'\"\n}\nfoo()\n",
])
def test_code_that_runs_at_load_is_reported(source):
    assert runs_at_import(source) is not None


@pytest.mark.parametrize("source", [
    "export class A {\n  static make() {\n    return new A()\n  }\n}\n",
    "export function label(index) {\n  return `${index + 1}.`\n}\n",
    "export function quoted(text) {\n  return /[\"']/.test(text)\n}\n",
    "export const PLAIN = `rows`\n",
])
def test_code_that_runs_only_when_called_is_allowed(source):
    assert runs_at_import(source) is None


@pytest.mark.skipif(shutil.which("node") is None, reason="needs Node.js")
def test_the_web_helper_tests_pass_under_node():
    tests = sorted(str(path) for path in (ROOT / "tests" / "web").glob("*.test.mjs"))
    result = subprocess.run(["node", "--no-experimental-detect-module", "--test", *tests],
                            capture_output=True, text=True, cwd=ROOT)
    assert result.returncode == 0, result.stdout + result.stderr
