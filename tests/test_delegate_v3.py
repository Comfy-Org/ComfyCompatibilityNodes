"""V3 stand-ins against ComfyUI's own comfy_api. Run with ComfyUI's python and COMFYUI_PATH set to its root."""
import asyncio
import os
import sys
import types

import pytest

from ComfyCompatibilityNodes.comfy_compat.declarations import CompatNode
from ComfyCompatibilityNodes.comfy_compat.delegate import make_delegate_class

from support import Original as V1Original

COMFYUI_PATH = os.environ.get("COMFYUI_PATH")
pytestmark = pytest.mark.skipif(not COMFYUI_PATH, reason="needs ComfyUI's comfy_api; set COMFYUI_PATH")

ORIGINAL_MODULE = "custom_nodes.example-pack.nodes"
OVERRIDES_MODULE = "example_compat_overrides"

ORIGINAL_SOURCE = '''
from comfy_api.latest import io

def label(text):
    return f"original:{text}"

class Original(io.ComfyNode):
    RELATIVE_PYTHON_MODULE = "custom_nodes.Example-Pack"

    @classmethod
    def define_schema(cls):
        return io.Schema(
            node_id="Original", display_name="Original", category="example",
            inputs=[io.String.Input("text")], outputs=[io.String.Output()],
            hidden=[io.Hidden.unique_id],
        )

    @classmethod
    def execute(cls, text):
        return io.NodeOutput(cls.describe(label(text)))

    @classmethod
    def describe(cls, text):
        return f"{text}@{cls.hidden.unique_id}"

class Async(Original):
    @classmethod
    async def execute(cls, text):
        return io.NodeOutput(text)

class OwnInputTypes(Original):
    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"text": ("STRING", {"legacy": True})}}

class UsesSuper(Original):
    @classmethod
    def execute(cls, text):
        return super().execute(text.upper())

class Validates(Original):
    @classmethod
    def validate_inputs(cls, text):
        return True

class Fingerprints(Original):
    @classmethod
    def fingerprint_inputs(cls, text):
        return text

class ChecksLazyStatus(Original):
    @classmethod
    def check_lazy_status(cls, text):
        return []

class IsChanged(Original):
    @classmethod
    def IS_CHANGED(cls, text):
        return text

class WritesItsClass(Original):
    @classmethod
    def execute(cls, text):
        cls.last = text
        return io.NodeOutput(text)
'''

OVERRIDES_SOURCE = '''
from comfy_api.latest import io

def run(original_module, cls, text):
    return io.NodeOutput(cls.describe(original_module.label(text).upper()))

async def run_async(original_module, cls, text):
    return io.NodeOutput(text)
'''


@pytest.fixture
def io(monkeypatch):
    monkeypatch.syspath_prepend(COMFYUI_PATH)
    from comfy_api.latest import io

    return io


@pytest.fixture
def original(io, monkeypatch):
    module = types.ModuleType(ORIGINAL_MODULE)
    exec(compile(ORIGINAL_SOURCE, ORIGINAL_MODULE, "exec"), module.__dict__)
    overrides = types.ModuleType(OVERRIDES_MODULE)
    exec(compile(OVERRIDES_SOURCE, OVERRIDES_MODULE, "exec"), overrides.__dict__)
    for name in ("Original", "Async", "OwnInputTypes", "UsesSuper", "Validates", "Fingerprints", "ChecksLazyStatus",
                 "IsChanged", "WritesItsClass"):
        getattr(module, name).__module__ = ORIGINAL_MODULE
    monkeypatch.setitem(sys.modules, ORIGINAL_MODULE, module)
    monkeypatch.setitem(sys.modules, OVERRIDES_MODULE, overrides)
    return module


def stand_in(mappings, original_type="Original", **declared):
    node = CompatNode(original_type=original_type, compat_type=f"{original_type} (Compat)", issue="broken",
                      display_name=f"{original_type} (compatible)", **{"v3": True, **declared})
    return make_delegate_class(("example-pack",), node, lambda: mappings, OVERRIDES_MODULE)


def run_locked(cls, unique_id, **inputs):
    from comfy_api.internal import make_locked_method_func
    from comfy_api.latest import io

    clone = cls.PREPARE_CLASS_CLONE({"hidden_inputs": {io.Hidden.unique_id: unique_id}})
    return make_locked_method_func(cls, cls.FUNCTION, clone)(**inputs)


def test_the_node_info_is_the_originals_under_the_stand_ins_id_and_module(io, original):
    compat = stand_in({"Original": original.Original})
    compat.RELATIVE_PYTHON_MODULE = "custom_nodes.ComfyCompatibilityNodes"
    info = compat.GET_NODE_INFO_V1()
    original_info = original.Original.GET_NODE_INFO_V1()
    own = ("name", "display_name", "python_module")
    assert [info[key] for key in own] == ["Original (Compat)", "Original (compatible)",
                                          "custom_nodes.ComfyCompatibilityNodes"]
    assert {key: value for key, value in info.items() if key not in own} == {
        key: value for key, value in original_info.items() if key not in own
    }
    assert info["input"]["hidden"] == {"unique_id": ("UNIQUE_ID",)}
    assert original.Original.GET_SCHEMA().node_id == "Original"


def test_the_original_execute_runs_on_the_locked_clone_with_its_hidden_inputs_and_helpers(io, original):
    compat = stand_in({"Original": original.Original})
    assert compat.FUNCTION == "EXECUTE_NORMALIZED"
    assert run_locked(compat, "7", text="a").args == ("original:a@7",)


def test_the_original_execute_can_call_its_parent_class(io, original):
    compat = stand_in({"UsesSuper": original.UsesSuper}, "UsesSuper")
    assert run_locked(compat, "7", text="a").args == ("original:A@7",)


def test_an_async_original_stays_async(io, original):
    compat = stand_in({"Async": original.Async}, "Async")
    assert compat.FUNCTION == "EXECUTE_NORMALIZED_ASYNC"
    assert asyncio.run(compat.EXECUTE_NORMALIZED_ASYNC(text="a")).args == ("a",)


def test_an_execute_override_gets_the_original_module_and_the_locked_clone(io, original):
    compat = stand_in({"Original": original.Original}, execute="run")
    assert run_locked(compat, "7", text="a").args == ("ORIGINAL:A@7",)
    assert run_locked(original.Original, "8", text="a").args == ("original:a@8",)


def test_an_async_execute_override_makes_the_stand_in_async(io, original):
    compat = stand_in({"Original": original.Original}, execute="run_async")
    assert compat.FUNCTION == "EXECUTE_NORMALIZED_ASYNC"
    assert asyncio.run(compat.EXECUTE_NORMALIZED_ASYNC(text="a")).args == ("a",)


def test_a_missing_execute_override_is_refused(io, original):
    compat = stand_in({"Original": original.Original}, execute="absent")
    with pytest.raises(AttributeError, match=f"no function absent in {OVERRIDES_MODULE}"):
        run_locked(compat, "7", text="a")


def test_the_originals_own_input_types_are_served(io, original):
    compat = stand_in({"OwnInputTypes": original.OwnInputTypes}, "OwnInputTypes")
    assert compat.INPUT_TYPES() == {"required": {"text": ("STRING", {"legacy": True})}}


@pytest.mark.parametrize(("original_type", "hook"), [
    ("Validates", "validate_inputs"),
    ("Fingerprints", "fingerprint_inputs"),
    ("ChecksLazyStatus", "check_lazy_status"),
    ("IsChanged", "IS_CHANGED"),
])
def test_an_original_with_a_hook_is_refused(io, original, original_type, hook):
    compat = stand_in({original_type: getattr(original, original_type)}, original_type)
    with pytest.raises(AttributeError, match=f"{original_type} defines {hook}"):
        compat.GET_NODE_INFO_V1()


def test_a_v1_original_is_refused_for_a_v3_stand_in_and_the_other_way(io, original):
    with pytest.raises(AttributeError, match="Original is a V1 node, but its stand-in is declared V3"):
        stand_in({"Original": V1Original}).GET_NODE_INFO_V1()
    v1_stand_in = make_delegate_class(
        ("example-pack",), CompatNode(original_type="Original", compat_type="Original (Compat)", issue="broken"),
        lambda: {"Original": original.Original}, OVERRIDES_MODULE,
    )
    with pytest.raises(AttributeError, match="Original is a V3 node, but its stand-in is declared V1"):
        v1_stand_in.INPUT_TYPES()


def test_the_original_is_found_when_first_used_not_when_the_stand_in_is_built(io, original):
    mappings = {}
    compat = stand_in(mappings)
    with pytest.raises(AttributeError, match="Original is not registered"):
        compat.GET_NODE_INFO_V1()
    mappings["Original"] = original.Original
    assert compat.GET_NODE_INFO_V1()["name"] == "Original (Compat)"


def test_the_original_execute_runs_on_a_locked_class_as_it_does_unswapped(io, original):
    compat = stand_in({"WritesItsClass": original.WritesItsClass}, "WritesItsClass")
    with pytest.raises(AttributeError, match="Cannot modify class attribute 'last'"):
        run_locked(original.WritesItsClass, "7", text="a")
    with pytest.raises(AttributeError, match="Cannot modify class attribute 'last'"):
        run_locked(compat, "7", text="a")


def test_the_originals_helpers_are_not_the_stand_ins(io, original):
    assert hasattr(original.Original, "describe")
    assert not hasattr(stand_in({"Original": original.Original}), "describe")


def test_the_loader_points_a_v3_stand_in_at_its_folders_overrides(io, original, tmp_path, monkeypatch):
    from ComfyCompatibilityNodes.comfy_compat import loader

    from support import forget_package, write_package

    compat = write_package(tmp_path, "ScratchV3Pack", {"example-pack": '''
from ComfyCompatibilityNodes.comfy_compat.declarations import CompatNode, CompatPack, Upstream

PACK = CompatPack(
    cnr_id="example-pack",
    upstream=Upstream(repo="https://example.invalid/example-pack", base_commit="0" * 40),
    nodes=[CompatNode(original_type="Original", compat_type="Original (Compat)", issue="broken", v3=True,
                      execute="run")],
)
'''})
    (compat / "example-pack" / "overrides.py").write_text(OVERRIDES_SOURCE)
    (tmp_path / "custom_nodes" / "example-pack").mkdir(parents=True)
    monkeypatch.setattr(loader, "comfyui_node_mappings", lambda: {"Original": original.Original})
    try:
        registration = loader.load_registration("ScratchV3Pack", compat, [tmp_path / "custom_nodes"])
        assert "ScratchV3Pack.compat.example-pack.overrides" not in sys.modules
        assert run_locked(registration.node_class_mappings["Original (Compat)"], "7", text="a").args == (
            "ORIGINAL:A@7",
        )
    finally:
        forget_package("ScratchV3Pack")
