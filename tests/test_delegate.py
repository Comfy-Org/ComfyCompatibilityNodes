import asyncio
import inspect

import pytest

from ComfyCompatibilityNodes.comfy_compat.declarations import CompatNode
from ComfyCompatibilityNodes.comfy_compat.delegate import V1_NODE_ATTRIBUTES, make_delegate_class

from support import Original

NODE = CompatNode(original_type="Original", compat_type="Original (Compat)", issue="broken")


def delegate(mappings):
    return make_delegate_class("example-pack", NODE, lambda: mappings)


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


def test_an_async_original_stays_async():
    class AsyncOriginal(Original):
        async def main(self, value):
            return (value + 1,)

    compat = delegate({"Original": AsyncOriginal})
    assert inspect.iscoroutinefunction(getattr(compat, compat.FUNCTION))
    run = getattr(compat(), compat.FUNCTION)
    assert inspect.iscoroutinefunction(run)
    assert asyncio.run(run(value=1)) == (2,)


def test_only_the_v1_node_interface_is_delegated():
    class WithExtras(Original):
        HELPER = "pack internal"

    compat = delegate({"Original": WithExtras})
    assert not hasattr(compat, "HELPER") and not hasattr(compat(), "HELPER")
    assert "GET_NODE_INFO_V1" not in V1_NODE_ATTRIBUTES


def test_the_original_is_resolved_when_read_not_when_built():
    mappings = {}
    compat = delegate(mappings)
    mappings["Original"] = Original
    assert compat.RETURN_TYPES == ("INT",)


class OtherPacksOriginal(Original):
    RELATIVE_PYTHON_MODULE = "custom_nodes.another-pack"


class V3Original(Original):
    @classmethod
    def GET_NODE_INFO_V1(cls):
        return {}


@pytest.mark.parametrize("mappings, reason", [
    pytest.param({}, "not registered", id="missing"),
    pytest.param({"Original": OtherPacksOriginal}, "registered by another pack", id="another-pack"),
    pytest.param({"Original": V3Original}, "V3 node", id="v3"),
])
def test_an_original_not_from_its_own_v1_pack_leaves_every_attribute_absent(mappings, reason):
    compat = delegate(mappings)
    assert not hasattr(compat, "INPUT_TYPES")
    with pytest.raises(AttributeError, match=reason):
        compat()

