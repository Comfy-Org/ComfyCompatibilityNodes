import pytest

from ComfyCompatibilityNodes.comfy_compat import compat_node, make_delegate_class

from support import Original

SCHEMA_ATTRIBUTES = ("RETURN_TYPES", "RETURN_NAMES", "FUNCTION", "CATEGORY")


def delegate(mappings, **kwargs):
    node = compat_node("Original", "Original (Compat)", issue="NC-01", broken_signature=None)
    return make_delegate_class(node, mappings=lambda: mappings, **kwargs)


def test_schema_and_execution_come_from_the_original():
    compat = delegate({"Original": Original})
    assert compat.INPUT_TYPES() == Original.INPUT_TYPES()
    for name in SCHEMA_ATTRIBUTES:
        assert getattr(compat, name) == getattr(Original, name)
    assert not hasattr(compat, "OUTPUT_NODE")
    node = compat()
    assert getattr(node, compat.FUNCTION)(value=4) == (8,)


def test_original_is_resolved_when_used_not_when_built():
    mappings = {}
    compat = delegate(mappings)
    mappings["Original"] = Original
    assert compat.RETURN_TYPES == ("INT",)


def test_missing_original_fails_when_used():
    compat = delegate({})
    with pytest.raises(LookupError):
        compat.INPUT_TYPES()


def test_v3_originals_are_rejected():
    class V3Node:
        @classmethod
        def GET_NODE_INFO_V1(cls):
            return {}

    with pytest.raises(TypeError):
        delegate({"Original": V3Node}).INPUT_TYPES()


def test_comfyui_can_set_its_module_attribute():
    compat = delegate({"Original": Original})
    compat.RELATIVE_PYTHON_MODULE = "custom_nodes.ComfyCompatibilityNodes"
    assert compat.RELATIVE_PYTHON_MODULE == "custom_nodes.ComfyCompatibilityNodes"


def test_deprecated_flag():
    assert delegate({"Original": Original}, deprecated=True).DEPRECATED is True
