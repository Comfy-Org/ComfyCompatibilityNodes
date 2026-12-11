"""DIRK4 proof, not for upstream: H3 audio with the CCN stand-in loader feeding the pack's ReferenceToVideo.

Copied into a pack checkout's tests/ and run with the pack's own stubs (load_package), so the MiniMax API
node (comfy_extras.nodes_minimax_h3) is the pack's test stub and nothing leaves the machine. The stand-in
loader is the real CCN delegate class (comfy_compat.delegate.make_delegate_class).
"""
from __future__ import annotations

import importlib.util
import json
import sys
import types
from pathlib import Path

import pytest

from test_image_resize_node import load_package

CCN = Path("/Users/ben/popbot/workspaces/dirk4/ccn/deno")
ORIGINAL = "DenoMiniMaxH3ReferenceImageLoader"
STAND_IN = "DenoMiniMaxH3ReferenceImageLoader (Compat)"


def load_ccn_delegate():
    spec = importlib.util.spec_from_file_location(
        "ccn_comfy_compat", CCN / "comfy_compat" / "__init__.py",
        submodule_search_locations=[str(CCN / "comfy_compat")],
    )
    package = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = package
    spec.loader.exec_module(package)
    delegate = importlib.import_module("ccn_comfy_compat.delegate")
    declarations = importlib.import_module("ccn_comfy_compat.declarations")
    return delegate, declarations


@pytest.fixture
def h3(monkeypatch, tmp_path):
    package = load_package()
    module = sys.modules[f"{package.__name__}.deno_minimax_h3_reference"]
    monkeypatch.setattr(sys.modules["folder_paths"], "get_input_directory", lambda: str(tmp_path))
    loader = module.DenoMiniMaxH3ReferenceImageLoader
    monkeypatch.setattr(loader, "RELATIVE_PYTHON_MODULE", "custom_nodes.comfyui-deno-custom-nodes", raising=False)
    delegate, declarations = load_ccn_delegate()
    mappings = sys.modules["nodes"].NODE_CLASS_MAPPINGS
    monkeypatch.setitem(mappings, ORIGINAL, loader)
    node = declarations.CompatNode(original_type=ORIGINAL, compat_type=STAND_IN, issue="draw-gated")
    stand_in = delegate.make_delegate_class("comfyui-deno-custom-nodes", node, lambda: mappings)
    monkeypatch.setitem(mappings, STAND_IN, stand_in)
    decoded = []

    def decode(path):
        decoded.append(path)
        return {"waveform": f"wave:{path}", "sample_rate": 44100}

    monkeypatch.setattr(module, "decode_reference_audio", decode)
    for name in ("1.wav", "2.wav", "3.wav"):
        (tmp_path / name).write_bytes(b"fixture")
    return types.SimpleNamespace(module=module, stand_in=stand_in, decoded=decoded,
                                 patched=hasattr(module, "_is_deno_reference_loader"))


def sources(*enabled):
    return json.dumps([{"id": f"file-{index}", "path": f"{index + 1}.wav", "enabled": state}
                       for index, state in enumerate(enabled)])


class Prompt:
    def __init__(self, class_type, *enabled):
        self.graph = {"loader": {"class_type": class_type, "inputs": {"audio_sources": sources(*enabled)}}}

    def get_node(self, node_id):
        return self.graph[node_id]


def expand(h3, monkeypatch, class_type, enabled, links):
    wrapper = h3.module.DenoMiniMaxH3ReferenceToVideo
    monkeypatch.setattr(wrapper, "hidden", types.SimpleNamespace(dynprompt=Prompt(class_type, *enabled),
                                                                 unique_id="h3"), raising=False)
    result = wrapper.execute(clip="clip", prompt="<Audio 1> <Audio 2>", width=32, height=32, length=5,
                             ref_audios=links)
    child = next(iter(result.expand.values()))
    return {name: value for name, value in child["inputs"].items() if name.startswith("ref_audios.")}


ALL_THREE = {"ref_audio_0": ["loader", 4], "ref_audio_1": ["loader", 2], "ref_audio_2": ["loader", 3]}


def test_the_stand_in_loader_runs_the_original_and_blocks_its_disabled_row(h3):
    outputs = h3.stand_in().run_original("", audio_sources=sources(True, False, True))
    assert outputs[2] == {"waveform": "wave:1.wav", "sample_rate": 44100}
    assert isinstance(outputs[3], h3.module.ExecutionBlocker) and outputs[3].message is None
    assert outputs[4] == {"waveform": "wave:3.wav", "sample_rate": 44100}
    assert h3.decoded == ["1.wav", "3.wav"]
    assert h3.stand_in.RETURN_TYPES[0] == "DENO_MINIMAX_H3_REFERENCE_IMAGES"


def test_the_original_loader_drops_its_disabled_row(h3, monkeypatch):
    assert expand(h3, monkeypatch, ORIGINAL, (True, False, True), ALL_THREE) == {
        "ref_audios.ref_audio_0": ["loader", 2],
        "ref_audios.ref_audio_1": ["loader", 4],
    }


def test_the_stand_in_loader_into_this_reference_to_video(h3, monkeypatch):
    inputs = expand(h3, monkeypatch, STAND_IN, (True, False, True), ALL_THREE)
    if h3.patched:
        assert inputs == {"ref_audios.ref_audio_0": ["loader", 2], "ref_audios.ref_audio_1": ["loader", 4]}
        with pytest.raises(ValueError, match="every enabled"):
            expand(h3, monkeypatch, STAND_IN, (True, False, True), {"a": ["loader", 4]})
    else:
        # Unpatched: the stand-in counts as standalone audio. The disabled row (slot 3) stays a
        # dependency of the child, so the child receives ExecutionBlocker(None) and ComfyUI blocks it
        # without an error (execution.py process_inputs); the reference checks are skipped.
        assert inputs == {
            "ref_audios.ref_audio_0": ["loader", 4],
            "ref_audios.ref_audio_1": ["loader", 2],
            "ref_audios.ref_audio_2": ["loader", 3],
        }
        assert expand(h3, monkeypatch, STAND_IN, (True, False, True), {"a": ["loader", 4]}) == {
            "ref_audios.ref_audio_0": ["loader", 4],
        }
