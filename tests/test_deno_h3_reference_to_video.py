"""DenoMiniMaxH3ReferenceToVideo (Compat) against the pinned deno pack.

Needs DENO_PACK_PATH, a checkout of the pack at its Upstream.base_commit; the tests that run the nodes also need
COMFYUI_PATH, ComfyUI's root, run with ComfyUI's Python. Skipped otherwise. The stock MiniMax node is a stub that
fails if called, and the H3 node only expands to it here, so nothing reaches MiniMax.
"""
import ast
import importlib
import json
import os
import shutil
import subprocess
import sys
import textwrap
import types
from pathlib import Path

import pytest

from ComfyCompatibilityNodes.comfy_compat.declarations import CompatNode
from ComfyCompatibilityNodes.comfy_compat.delegate import make_delegate_class

from _package import PACKAGE, ROOT

FOLDER = "comfyui-deno-custom-nodes"
COMPAT = ROOT / "compat" / FOLDER
OVERRIDES = f"{PACKAGE}.compat.{FOLDER}.overrides"
DENO_PACK_PATH = os.environ.get("DENO_PACK_PATH")
COMFYUI_PATH = os.environ.get("COMFYUI_PATH")
needs_pack = pytest.mark.skipif(not DENO_PACK_PATH, reason="needs the pinned deno pack; set DENO_PACK_PATH")
needs_comfyui = pytest.mark.skipif(
    not (DENO_PACK_PATH and COMFYUI_PATH), reason="needs DENO_PACK_PATH and ComfyUI's comfy_api (COMFYUI_PATH)"
)

LOADER = "DenoMiniMaxH3ReferenceImageLoader"
LOADER_STAND_IN = f"{LOADER} (Compat)"
REFERENCE_TO_VIDEO = "DenoMiniMaxH3ReferenceToVideo"
STAND_IN = f"{REFERENCE_TO_VIDEO} (Compat)"
MARK = "# Comfy Compatibility: recognise the loader by its interface"
ORDERED_REWRITES = [
    ("def _ordered_audio_links(ref_audios, dynprompt, ref_video_audios):",
     "def ordered_audio_links(original_module, ref_audios, dynprompt, ref_video_audios):"),
    ("        if not _is_audio_link(value):", "        if not original_module._is_audio_link(value):"),
    ('        if origin.get("class_type") != "DenoMiniMaxH3ReferenceImageLoader":',
     f"        if not is_deno_reference_loader(origin):  {MARK}"),
    ("    rows = parse_audio_sources(", "    rows = original_module.parse_audio_sources("),
]
EXECUTE_REWRITES = [
    ("@classmethod\ndef execute(\n    cls,\n", "def execute_recognising_loader_by_interface(\n    original_module,\n    cls,\n"),
    ("ref_images=_bundle_to_stock_ref_images(", "ref_images=original_module._bundle_to_stock_ref_images("),
    ("if not any(_is_audio_link(value)", "if not any(original_module._is_audio_link(value)"),
    ("return MiniMaxH3ReferenceToVideo.execute(", "return original_module.MiniMaxH3ReferenceToVideo.execute("),
    ("ordered = _ordered_audio_links(ref_audios,", "ordered = ordered_audio_links(original_module, ref_audios,"),
    ("**_stock_expansion_inputs(arguments)", "**original_module._stock_expansion_inputs(arguments)"),
]


def pack_declaration(compat_type):
    pack = importlib.import_module(f"{PACKAGE}.compat.{FOLDER}").PACK
    return next(node for node in pack.nodes if node.compat_type == compat_type), pack


def functions(path):
    """Top-level functions and DenoMiniMaxH3ReferenceToVideo.execute, dedented, decorators included."""
    source = Path(path).read_text(encoding="utf-8")
    lines = source.splitlines(True)

    def segment(node):
        start = (node.decorator_list[0].lineno if node.decorator_list else node.lineno) - 1
        return textwrap.dedent("".join(lines[start:node.end_lineno]))

    tree = ast.parse(source)
    found = {node.name: segment(node) for node in tree.body if isinstance(node, ast.FunctionDef)}
    for node in tree.body:
        if isinstance(node, ast.ClassDef) and node.name == REFERENCE_TO_VIDEO:
            execute = next(item for item in node.body if isinstance(item, ast.FunctionDef) and item.name == "execute")
            found["execute"] = segment(execute)
    return found


def rewritten(source, rewrites):
    for old, new in rewrites:
        assert source.count(old) == 1, f"the pin no longer has exactly one {old!r}"
        source = source.replace(old, new)
    return source


@needs_pack
def test_the_checkout_is_the_pin():
    _, pack = pack_declaration(STAND_IN)
    head = subprocess.run(["git", "-C", DENO_PACK_PATH, "rev-parse", "HEAD"], capture_output=True, text=True,
                          check=True).stdout.strip()
    assert head == pack.upstream.base_commit


@needs_pack
def test_the_override_is_the_pins_code_but_for_the_marked_line():
    pin = functions(Path(DENO_PACK_PATH) / "deno_minimax_h3_reference.py")
    copy = functions(COMPAT / "overrides.py")
    assert copy["ordered_audio_links"] == rewritten(pin["_ordered_audio_links"], ORDERED_REWRITES)
    assert copy["execute_recognising_loader_by_interface"] == rewritten(pin["execute"], EXECUTE_REWRITES)
    assert sum(MARK in line for line in (COMPAT / "overrides.py").read_text().splitlines()) == 1


@needs_pack
def test_the_recognition_is_the_upstream_patchs(tmp_path):
    patched = patched_pack(tmp_path)
    expected = functions(patched / "deno_minimax_h3_reference.py")["_is_deno_reference_loader"]
    assert functions(COMPAT / "overrides.py")["is_deno_reference_loader"] == expected.replace(
        "def _is_deno_reference_loader(", "def is_deno_reference_loader(")


def patched_pack(destination):
    """The pinned pack's Python with this folder's upstream.patch applied."""
    root = destination / "patched"
    shutil.copytree(DENO_PACK_PATH, root, ignore=shutil.ignore_patterns(".git", "web", "tests", "__pycache__"))
    subprocess.run(["git", "apply", "--exclude=tests/*", "--include=*.py", str(COMPAT / "upstream.patch")],
                   cwd=root, check=True, capture_output=True)
    return root


def stock_minimax(io):
    module = types.ModuleType("comfy_extras.nodes_minimax_h3")

    def slots(kind, name, prefix, maximum):
        return io.Autogrow.Input(name, optional=True, template=io.Autogrow.TemplatePrefix(
            kind.Input(prefix.rstrip("_")), prefix=prefix, min=0, max=maximum))

    class MiniMaxH3ReferenceToVideo(io.ComfyNode):
        @classmethod
        def define_schema(cls):
            return io.Schema(
                node_id="MiniMaxH3ReferenceToVideo", display_name="MiniMax H3 Reference to Video",
                category="model/conditioning/minimax",
                inputs=[
                    io.Clip.Input("clip"), io.Vae.Input("vae", optional=True), io.Vae.Input("audio_vae", optional=True),
                    io.String.Input("prompt", multiline=True), io.Int.Input("width", default=1344),
                    io.Int.Input("height", default=768), io.Int.Input("length", default=124),
                    io.Combo.Input("ref_image_size", options=["match", "max"]),
                    slots(io.Image, "ref_images", "ref_image_", 9), slots(io.Image, "ref_videos", "ref_video_", 3),
                    slots(io.Audio, "ref_video_audios", "ref_video_audio_", 3),
                    slots(io.Audio, "ref_audios", "ref_audio_", 3),
                ],
                outputs=[io.Conditioning.Output(display_name="positive"), io.Latent.Output()],
            )

        @classmethod
        def execute(cls, **inputs):
            raise AssertionError("the stock MiniMax node must not run in these tests")

    module.MiniMaxH3ReferenceToVideo = MiniMaxH3ReferenceToVideo
    return module


class Routes:
    def __getattr__(self, method):
        return lambda path: (lambda handler: handler)


@pytest.fixture
def h3(monkeypatch, tmp_path):
    """The pinned and the patched pack's H3 module, each with its nodes registered, and both stand-ins."""
    monkeypatch.syspath_prepend(COMFYUI_PATH)
    from comfy_api.latest import io

    comfy_extras = types.ModuleType("comfy_extras")
    comfy_extras.nodes_minimax_h3 = stock_minimax(io)
    mappings = {}
    for name, module in {
        "comfy_extras": comfy_extras,
        "comfy_extras.nodes_minimax_h3": comfy_extras.nodes_minimax_h3,
        "server": types.SimpleNamespace(PromptServer=types.SimpleNamespace(
            instance=types.SimpleNamespace(routes=Routes()))),
        "folder_paths": types.SimpleNamespace(get_input_directory=lambda: str(tmp_path)),
        "nodes": types.SimpleNamespace(NODE_CLASS_MAPPINGS=mappings),
    }.items():
        monkeypatch.setitem(sys.modules, name, module)

    def load(package, root):
        holder = types.ModuleType(package)
        holder.__path__ = [str(root)]
        monkeypatch.setitem(sys.modules, package, holder)
        module = importlib.import_module(f"{package}.deno_minimax_h3_reference")
        for cls in (module.DenoMiniMaxH3ReferenceImageLoader, module.DenoMiniMaxH3ReferenceToVideo):
            monkeypatch.setattr(cls, "RELATIVE_PYTHON_MODULE", f"custom_nodes.{FOLDER}", raising=False)
        return module

    try:
        pin = load("deno_pin_under_test", DENO_PACK_PATH)
        patched = load("deno_patched_under_test", patched_pack(tmp_path))
        mappings.update({LOADER: pin.DenoMiniMaxH3ReferenceImageLoader, REFERENCE_TO_VIDEO: pin.DenoMiniMaxH3ReferenceToVideo})
        loader_node, _ = pack_declaration(LOADER_STAND_IN)
        mappings[LOADER_STAND_IN] = make_delegate_class((FOLDER,), loader_node, lambda: mappings)
        stand_in = make_delegate_class((FOLDER,), pack_declaration(STAND_IN)[0], lambda: mappings, OVERRIDES)
        yield types.SimpleNamespace(io=io, pin=pin, patched=patched, stand_in=stand_in)
    finally:
        for name in list(sys.modules):
            if name.startswith(("deno_pin_under_test.", "deno_patched_under_test.")) or name == OVERRIDES:
                del sys.modules[name]


class Prompt:
    def __init__(self, loader_type, *enabled):
        rows = [{"id": f"file-{index}", "path": f"{index + 1}.wav", "enabled": state}
                for index, state in enumerate(enabled)]
        self.graph = {"loader": {"class_type": loader_type, "inputs": {"audio_sources": json.dumps(rows)}},
                      "other": {"class_type": "LoadAudio", "inputs": {"audio": "4.wav"}}}

    def get_node(self, node_id):
        return self.graph[node_id]


def expand(h3, node, loader_type, enabled, links):
    """The ref_audios the node's child gets, or the error it raises, run as ComfyUI runs a V3 node."""
    from comfy_api.internal import make_locked_method_func

    node.GET_SCHEMA()
    clone = node.PREPARE_CLASS_CLONE({"hidden_inputs": {
        h3.io.Hidden.dynprompt: Prompt(loader_type, *enabled), h3.io.Hidden.unique_id: "h3"}})
    try:
        output = make_locked_method_func(node, node.FUNCTION, clone)(
            clip="clip", prompt="<Audio 1> <Audio 2>", width=32, height=32, length=5, ref_audios=links)
    except ValueError as error:
        return f"error: {error}"
    [child] = output.expand.values()
    return {name: value for name, value in child["inputs"].items() if name.startswith("ref_audios.")}


ALL_THREE = {"ref_audio_0": ["loader", 4], "ref_audio_1": ["loader", 2], "ref_audio_2": ["loader", 3]}
ENABLED_AUDIO = {"ref_audios.ref_audio_0": ["loader", 2], "ref_audios.ref_audio_1": ["loader", 4]}
CASES = [
    ((True, False, True), ALL_THREE),
    ((True, True, True), {"ref_audio_0": ["loader", 4], "ref_audio_1": ["loader", 3], "ref_audio_2": ["loader", 2]}),
    ((True, False, True), {"ref_audio_0": ["loader", 4]}),
    ((True, True), {"ref_audio_0": ["loader", 2], "ref_audio_1": ["loader", 2]}),
    ((True, False, True), {**ALL_THREE, "ref_audio_3": ["other", 0]}),
]


@needs_comfyui
@pytest.mark.parametrize("loader_type", [LOADER, LOADER_STAND_IN])
def test_the_stand_in_numbers_either_loaders_audio_and_drops_a_connected_disabled_row(h3, loader_type):
    assert expand(h3, h3.stand_in, loader_type, (True, False, True), ALL_THREE) == ENABLED_AUDIO
    assert "every enabled audio output" in expand(h3, h3.stand_in, loader_type, (True, False, True),
                                                  {"ref_audio_0": ["loader", 4]})


@needs_comfyui
def test_the_original_still_takes_the_loader_stand_in_as_standalone_audio(h3):
    expand(h3, h3.stand_in, LOADER_STAND_IN, (True, False, True), ALL_THREE)
    assert expand(h3, h3.pin.DenoMiniMaxH3ReferenceToVideo, LOADER_STAND_IN, (True, False, True), ALL_THREE) == {
        f"ref_audios.{name}": link for name, link in ALL_THREE.items()
    }
    assert not hasattr(h3.pin, "_is_deno_reference_loader")


@needs_comfyui
@pytest.mark.parametrize("loader_type", [LOADER, LOADER_STAND_IN])
@pytest.mark.parametrize(("enabled", "links"), CASES)
def test_the_stand_in_on_the_pin_runs_like_the_patched_original(h3, loader_type, enabled, links):
    assert expand(h3, h3.stand_in, loader_type, enabled, links) == expand(
        h3, h3.patched.DenoMiniMaxH3ReferenceToVideo, loader_type, enabled, links)


@needs_comfyui
def test_the_stand_in_has_the_originals_inputs_and_interface(h3):
    original = h3.pin.DenoMiniMaxH3ReferenceToVideo
    assert h3.stand_in.INPUT_TYPES() == original.INPUT_TYPES()
    own = ("name", "display_name", "python_module")
    info, original_info = h3.stand_in.GET_NODE_INFO_V1(), original.GET_NODE_INFO_V1()
    assert [info["name"], info["display_name"]] == [STAND_IN, "(Deno) MiniMax H3 Reference to Video (compatible)"]
    assert {k: v for k, v in info.items() if k not in own} == {k: v for k, v in original_info.items() if k not in own}
    for name in ("DESCRIPTION", "RETURN_TYPES", "RETURN_NAMES", "FUNCTION", "CATEGORY"):
        assert getattr(h3.stand_in, name) == type(getattr(h3.stand_in, name))(getattr(original, name)), name
