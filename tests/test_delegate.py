import asyncio
import inspect
import sys
import types

import pytest

from ComfyCompatibilityNodes.comfy_compat.declarations import CompatNode
from ComfyCompatibilityNodes.comfy_compat.delegate import V1_NODE_ATTRIBUTES, make_delegate_class

from support import Original

NODE = CompatNode(original_type="Original", compat_type="Original (Compat)", issue="broken")
OVERRIDES = "example_pack_overrides"


def delegate(mappings):
    return make_delegate_class(("example-pack",), NODE, lambda: mappings, OVERRIDES)


def test_schema_comes_from_the_original_class_and_instance():
    compat = delegate({"Original": Original})
    assert compat.INPUT_TYPES() == Original.INPUT_TYPES()
    assert (compat.RETURN_TYPES, compat.RETURN_NAMES, compat.CATEGORY) == (("INT",), ("X",), "utils/example")
    assert compat().RETURN_TYPES == ("INT",)
    assert not hasattr(compat, "OUTPUT_NODE") and not hasattr(compat(), "OUTPUT_NODE")


def test_execution_runs_the_original_instance_method():
    compat = delegate({"Original": Original})
    node = compat()
    assert getattr(node, compat.FUNCTION)(value=4) == (8,)
    assert isinstance(node.original, Original)


def test_execution_runs_the_method_the_original_names():
    class NamesItsOwnMethod(Original):
        FUNCTION = "double"

        def main(self, value):
            raise AssertionError("FUNCTION names double")

        def double(self, value):
            return (value * 2,)

    compat = delegate({"Original": NamesItsOwnMethod})
    assert getattr(compat(), compat.FUNCTION)(value=4) == (8,)


def test_an_async_original_stays_async():
    class AsyncOriginal(Original):
        async def main(self, value):
            return (value + 1,)

    compat = delegate({"Original": AsyncOriginal})
    assert inspect.iscoroutinefunction(getattr(compat, compat.FUNCTION))
    run = getattr(compat(), compat.FUNCTION)
    assert inspect.iscoroutinefunction(run)
    assert asyncio.run(run(value=1)) == (2,)


def overrides_module(**functions):
    module = types.ModuleType(OVERRIDES)
    module.__dict__.update(functions)
    return module


def with_execute(execute):
    node = CompatNode(original_type="Original", compat_type="Original (Compat)", issue="broken", execute=execute)
    return make_delegate_class(("example-pack",), node, lambda: {"Original": Original}, OVERRIDES)


def test_an_execute_override_runs_instead_of_the_function_with_the_original_module_and_instance(monkeypatch):
    def run(original_module, original_instance, value):
        return (original_module, original_instance, value)

    monkeypatch.setitem(sys.modules, OVERRIDES, overrides_module(run=run))
    node = with_execute("run")()
    module, instance, value = getattr(node, node.FUNCTION)(value=4)
    assert (module, instance, value) == (sys.modules[Original.__module__], node.original, 4)


def test_an_execute_override_is_imported_when_the_stand_in_runs_not_when_built_or_read(monkeypatch):
    monkeypatch.delitem(sys.modules, OVERRIDES, raising=False)
    compat = with_execute("run")
    node = compat()
    assert (compat.INPUT_TYPES(), compat.FUNCTION, node.RETURN_TYPES) == (Original.INPUT_TYPES(), "run_original",
                                                                          ("INT",))
    assert OVERRIDES not in sys.modules


@pytest.mark.parametrize(("overrides", "error", "message"), [
    ("", AttributeError, f"no function absent in {OVERRIDES}"),
    (None, ModuleNotFoundError, OVERRIDES),
    ("raise RuntimeError('overrides.py is broken')", RuntimeError, "overrides.py is broken"),
])
def test_an_execute_override_that_cant_be_had_fails_only_the_run(monkeypatch, tmp_path, overrides, error, message):
    monkeypatch.delitem(sys.modules, OVERRIDES, raising=False)
    if overrides is not None:
        (tmp_path / f"{OVERRIDES}.py").write_text(overrides)
        monkeypatch.syspath_prepend(tmp_path)
    compat = with_execute("absent")
    assert not inspect.iscoroutinefunction(getattr(compat, compat.FUNCTION))
    node = compat()
    run = getattr(node, node.FUNCTION)
    with pytest.raises(error, match=message):
        run(value=1)


def test_an_async_execute_override_makes_the_stand_in_async(monkeypatch):
    async def run(original_module, original_instance, value):
        return (value + 1,)

    monkeypatch.setitem(sys.modules, OVERRIDES, overrides_module(run=run))
    compat = with_execute("run")
    run_original = getattr(compat(), compat.FUNCTION)
    assert inspect.iscoroutinefunction(getattr(compat, compat.FUNCTION))
    assert inspect.iscoroutinefunction(run_original)
    assert asyncio.run(run_original(value=1)) == (2,)


def test_only_the_v1_node_interface_is_delegated():
    class WithExtras(Original):
        HELPER = "pack internal"

    compat = delegate({"Original": WithExtras})
    assert not hasattr(compat, "HELPER") and not hasattr(compat(), "HELPER")


class EveryAttribute(Original):
    OUTPUT_IS_LIST = (False,)
    OUTPUT_TOOLTIPS = ("doubled",)
    OUTPUT_NODE = True
    INPUT_IS_LIST = False
    ESSENTIALS_CATEGORY = "basics"
    DESCRIPTION = "doubles"
    SEARCH_ALIASES = ["twice"]
    EXPERIMENTAL = True
    DEPRECATED = True
    DEV_ONLY = True
    API_NODE = False
    NOT_IDEMPOTENT = True
    HAS_INTERMEDIATE_OUTPUT = True

    @classmethod
    def IS_CHANGED(cls, value):
        return value

    @classmethod
    def VALIDATE_INPUTS(cls, value):
        return True

    def check_lazy_status(self, value):
        return ["value"]


def test_every_attribute_comfyui_reads_is_the_originals_on_the_class_and_the_instance():
    compat = delegate({"Original": EveryAttribute})
    node = compat()
    read = [
        name for name in {**vars(Original), **vars(EveryAttribute)}
        if name not in ("FUNCTION", "main", "RELATIVE_PYTHON_MODULE") and not name.startswith("__")
    ]
    assert sorted(read) == sorted(V1_NODE_ATTRIBUTES)
    assert {name: getattr(compat, name) for name in read} == {name: getattr(EveryAttribute, name) for name in read}
    assert {name: getattr(node, name) for name in read} == {name: getattr(node.original, name) for name in read}


def test_the_original_is_resolved_when_read_not_when_built():
    mappings = {}
    compat = delegate(mappings)
    assert not hasattr(compat, "RETURN_TYPES")
    mappings["Original"] = Original
    assert compat.RETURN_TYPES == ("INT",)
    mappings["Original"] = SuffixPacksOriginal
    assert not hasattr(compat, "RETURN_TYPES")


class OtherPacksOriginal(Original):
    RELATIVE_PYTHON_MODULE = "custom_nodes.another-pack"


class UnstampedOriginal(Original):
    RELATIVE_PYTHON_MODULE = None


WithoutModuleAttribute = type(
    "WithoutModuleAttribute", (),
    {name: value for name, value in vars(Original).items()
     if not name.startswith("__") and name != "RELATIVE_PYTHON_MODULE"},
)


class SuffixPacksOriginal(Original):
    RELATIVE_PYTHON_MODULE = "custom_nodes.my-example-pack"


class V3Original(Original):
    @classmethod
    def GET_NODE_INFO_V1(cls):
        return {}


class ClonedOriginal(Original):
    RELATIVE_PYTHON_MODULE = "custom_nodes.Example_Pack"


@pytest.mark.parametrize("original", [Original, ClonedOriginal])
def test_an_original_from_any_installed_folder_of_its_pack_is_used(original):
    compat = make_delegate_class(("example-pack", "example_pack"), NODE, lambda: {"Original": original}, OVERRIDES)
    assert isinstance(compat().original, original)


@pytest.mark.parametrize("mappings, reason", [
    pytest.param({}, "not registered", id="missing"),
    pytest.param({"Original": OtherPacksOriginal}, "registered by another pack", id="another-pack"),
    pytest.param({"Original": SuffixPacksOriginal}, "registered by another pack", id="name-ending-in-the-pack"),
    pytest.param({"Original": UnstampedOriginal}, "registered by another pack", id="no-module"),
    pytest.param({"Original": WithoutModuleAttribute}, "registered by another pack", id="no-module-attribute"),
    pytest.param({"Original": V3Original}, "V3 node", id="v3"),
])
def test_an_original_not_from_its_own_v1_pack_leaves_every_attribute_absent(mappings, reason):
    compat = delegate(mappings)
    assert [name for name in V1_NODE_ATTRIBUTES if hasattr(compat, name)] == []
    with pytest.raises(AttributeError, match=reason):
        compat()



class ColourOriginal(Original):
    """Returns the same dict on every call, as many packs do."""

    INPUTS = {
        "required": {
            "color": ("COLOR", {"default": "#fff", "widgetType": "MTB_COLOR"}),
            "mode": ("COMFY_DYNAMICCOMBO_V3", {"options": [
                {"key": "a", "inputs": {"required": {"tint": ("COLOR", {"widgetType": "MTB_COLOR"})}}},
            ]}),
            "value": ("INT", {"default": 1}),
        },
        "optional": {"plain": ("STRING",), "shade": ("COLOR", {"widgetType": "MTB_COLOR"})},
    }

    @classmethod
    def INPUT_TYPES(cls):
        return cls.INPUTS


CORE_WIDGETS_EXPECTED = {
    "required": {
        "color": ("COLOR", {"default": "#fff"}),
        "mode": ("COMFY_DYNAMICCOMBO_V3", {"options": [{"key": "a", "inputs": {"required": {"tint": ("COLOR", {})}}}]}),
        "value": ("INT", {"default": 1}),
    },
    "optional": {"plain": ("STRING",), "shade": ("COLOR", {})},
}


def test_core_widgets_serves_the_original_inputs_without_widget_types_and_delegates_the_rest():
    node = CompatNode(original_type="Original", compat_type="Original (Compat)", issue="broken", core_widgets=True)
    compat = make_delegate_class(("example-pack",), node, lambda: {"Original": ColourOriginal}, OVERRIDES)
    assert compat.INPUT_TYPES() == CORE_WIDGETS_EXPECTED
    assert compat().INPUT_TYPES() == CORE_WIDGETS_EXPECTED
    assert ColourOriginal.INPUT_TYPES()["required"]["color"][1]["widgetType"] == "MTB_COLOR"
    assert getattr(compat(), compat.FUNCTION)(value=4) == (8,)


def test_without_core_widgets_the_inputs_keep_their_widget_types():
    compat = delegate({"Original": ColourOriginal})
    assert compat.INPUT_TYPES() == ColourOriginal.INPUT_TYPES()


def test_core_widgets_leaves_inputs_absent_when_the_original_is_not_its_packs():
    node = CompatNode(original_type="Original", compat_type="Original (Compat)", issue="broken", core_widgets=True)
    compat = make_delegate_class(("example-pack",), node, lambda: {"Original": OtherPacksOriginal}, OVERRIDES)
    assert not hasattr(compat, "INPUT_TYPES")
