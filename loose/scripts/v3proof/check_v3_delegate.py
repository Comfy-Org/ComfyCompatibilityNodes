"""Feasibility check for the V3 delegate design: run with ComfyUI's venv python -I, ComfyUI root as argv[1]."""
import asyncio
import inspect
import sys
import types

sys.path.insert(0, sys.argv[1])

from comfy_api.internal import first_real_override, make_locked_method_func  # noqa: E402
from comfy_api.latest import io  # noqa: E402

original_module = types.ModuleType("fake_pack.nodes")
exec(
    '''
from comfy_api.latest import io

def recognise(value):
    return value == "Loader"

class Original(io.ComfyNode):
    @classmethod
    def define_schema(cls):
        return io.Schema(
            node_id="Original", display_name="Original", category="test",
            inputs=[io.String.Input("text")], outputs=[io.String.Output()],
            hidden=[io.Hidden.unique_id], enable_expand=True,
        )

    @classmethod
    def execute(cls, text, suffix="!"):
        return io.NodeOutput(f"{recognise(text)}:{cls.hidden.unique_id}{suffix}")
''',
    original_module.__dict__,
)
Original = original_module.Original
mappings = {"Original": Original}


def resolve():
    return mappings["Original"]


class BoundFromOriginal:
    """The original's classmethod function, bound to the class that asks (the stand-in or its clone)."""

    def __init__(self, function_of=lambda original, name: inspect.getattr_static(original, name).__func__):
        self.function_of = function_of

    def __set_name__(self, owner, name):
        self.name = name

    def __get__(self, instance, owner):
        return types.MethodType(self.function_of(resolve(), self.name), owner)


def renamed_schema(original, name):
    def define_schema(cls):
        schema = original.define_schema()
        schema.node_id = "Original (Compat)"
        schema.display_name = "Original (compatible)"
        return schema
    return define_schema


def override(function, **globals_override):
    module = sys.modules.get(function.__module__) or original_module
    namespace = {**vars(module), **globals_override}
    copy = types.FunctionType(function.__code__, namespace, function.__name__, function.__defaults__, function.__closure__)
    copy.__kwdefaults__ = function.__kwdefaults__
    return copy


def execute_with_override(original, name):
    return override(inspect.getattr_static(original, name).__func__, recognise=lambda value: value.startswith("Loader"))


StandIn = type(
    "Compat_Original",
    (io.ComfyNode,),
    {
        "define_schema": BoundFromOriginal(renamed_schema),
        "execute": BoundFromOriginal(execute_with_override),
        "validate_inputs": BoundFromOriginal(),
        "fingerprint_inputs": BoundFromOriginal(),
        "check_lazy_status": BoundFromOriginal(),
    },
)

info = StandIn.GET_NODE_INFO_V1()
original_info = Original.GET_NODE_INFO_V1()
assert info["name"] == "Original (Compat)" and info["display_name"] == "Original (compatible)", info
assert {k: v for k, v in info.items() if k not in ("name", "display_name")} == {
    k: v for k, v in original_info.items() if k not in ("name", "display_name")
}
assert info["input"]["hidden"] == {"unique_id": ("UNIQUE_ID",)}
assert StandIn.FUNCTION == "EXECUTE_NORMALIZED"
for hook in ("validate_inputs", "fingerprint_inputs", "check_lazy_status"):
    assert first_real_override(StandIn, hook) is None, hook
StandIn.VALIDATE_CLASS()

instance = StandIn()
clone = type(instance).PREPARE_CLASS_CLONE({"hidden_inputs": {io.Hidden.unique_id: "7"}})
run = make_locked_method_func(type(instance), instance.FUNCTION, clone)
assert run(text="Loader (Compat)").args == ("True:7!",), run(text="Loader (Compat)").args

original_clone = Original.PREPARE_CLASS_CLONE({"hidden_inputs": {io.Hidden.unique_id: "8"}})
original_run = make_locked_method_func(Original, Original.FUNCTION, original_clone)
assert original_run(text="Loader (Compat)").args == ("False:8!",), "the original changed"
assert original_module.recognise("Loader (Compat)") is False


async def async_execute(cls, text):
    return io.NodeOutput(text)

original_module.Original.execute = classmethod(async_execute)
assert StandIn.FUNCTION == "EXECUTE_NORMALIZED_ASYNC"
assert asyncio.run(StandIn.EXECUTE_NORMALIZED_ASYNC(text="a")).args == ("a",)
print("ok")
