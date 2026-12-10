"""A stand-in's node class, V1 or V3, whose schema and execution are the installed original's."""
from __future__ import annotations

import copy
import dataclasses
import functools
import importlib
import sys
import types
from typing import Callable, Mapping

from .declarations import CompatNode

NodeMappings = Callable[[], Mapping[str, type]]

V1_NODE_ATTRIBUTES = (
    "INPUT_TYPES",
    "RETURN_TYPES",
    "RETURN_NAMES",
    "OUTPUT_IS_LIST",
    "OUTPUT_TOOLTIPS",
    "OUTPUT_NODE",
    "INPUT_IS_LIST",
    "CATEGORY",
    "ESSENTIALS_CATEGORY",
    "DESCRIPTION",
    "SEARCH_ALIASES",
    "EXPERIMENTAL",
    "DEPRECATED",
    "DEV_ONLY",
    "API_NODE",
    "NOT_IDEMPOTENT",
    "HAS_INTERMEDIATE_OUTPUT",
    "IS_CHANGED",
    "VALIDATE_INPUTS",
    "check_lazy_status",
)


def comfyui_node_mappings() -> Mapping[str, type]:
    import nodes

    return nodes.NODE_CLASS_MAPPINGS


class _FromOriginal:
    """Reads the attribute from the original class, or from the original instance on an instance."""

    def __init__(self, resolve: Callable[[], type]):
        self._resolve = resolve

    def __set_name__(self, owner: type, name: str) -> None:
        self._name = name

    def _attribute(self, source) -> str:
        return self._name

    def __get__(self, instance, owner):
        source = self._resolve() if instance is None else instance.original
        return getattr(source, self._attribute(source))


class _OriginalFunction(_FromOriginal):
    """The original's FUNCTION method, as is, so an async original stays async."""

    def _attribute(self, source) -> str:
        return source.FUNCTION


class _OverrideFunction:
    """node.execute from overrides_module, imported when read; read on an instance, it is given the original's module
    and instance."""

    def __init__(self, node: CompatNode, overrides_module: str):
        self._node = node
        self._overrides_module = overrides_module

    def __get__(self, instance, owner):
        override = self._override()
        if instance is None:
            return override
        return functools.partial(override, sys.modules[type(instance.original).__module__], instance.original)

    def _override(self) -> Callable:
        """The override, or a sync function that raises why it can't be had, so only the node's own call fails."""
        try:
            override = getattr(importlib.import_module(self._overrides_module), self._node.execute, None)
            if not callable(override):
                raise AttributeError(
                    f"{self._node.compat_type}: no function {self._node.execute} in {self._overrides_module}"
                )
            return override
        except Exception as error:
            return _raising(error)


def _raising(error: Exception) -> Callable:
    def fail(*args, **kwargs):
        raise error

    return fail


def _drop_widget_types(value) -> None:
    """Remove widgetType from every input's options, in required and optional inputs at any depth."""
    if isinstance(value, (list, tuple)):
        for item in value:
            _drop_widget_types(item)
    elif isinstance(value, dict):
        for key, child in value.items():
            if key in ("required", "optional") and isinstance(child, dict):
                _drop_input_widget_types(child)
            _drop_widget_types(child)


def _drop_input_widget_types(inputs: dict) -> None:
    for spec in inputs.values():
        if isinstance(spec, (list, tuple)) and len(spec) > 1 and isinstance(spec[1], dict):
            spec[1].pop("widgetType", None)


class _CoreWidgetInputTypes(_FromOriginal):
    """The original's INPUT_TYPES, deep-copied without any widgetType."""

    def __get__(self, instance, owner):
        input_types = super().__get__(instance, owner)

        def core_widget_input_types(*args, **kwargs):
            copied = copy.deepcopy(input_types(*args, **kwargs))
            _drop_widget_types(copied)
            return copied

        return core_widget_input_types


V3_HOOKS = ("validate_inputs", "fingerprint_inputs", "check_lazy_status")


def _refused_hooks(original: type) -> list[str]:
    """The hooks original defines that a V3 stand-in would not have."""
    from comfy_api.internal import first_real_override

    hooks = [hook for hook in V3_HOOKS if first_real_override(original, hook) is not None]
    return hooks + (["IS_CHANGED"] if hasattr(original, "IS_CHANGED") else [])


def _execute_on_original_clone(node: CompatNode, original: type, hidden, overrides_module: str) -> Callable:
    """The original's execute, or node.execute from overrides_module, on a locked clone of original holding hidden."""
    from comfy_api.internal import lock_class

    clone = original.PREPARE_CLASS_CLONE(None)
    clone.hidden = hidden
    if node.execute is None:
        run = original.execute.__func__
    else:
        override = getattr(importlib.import_module(overrides_module), node.execute, None)
        if not callable(override):
            raise AttributeError(f"{node.compat_type}: no function {node.execute} in {overrides_module}")
        run = functools.partial(override, sys.modules[original.__module__])
    return types.MethodType(run, lock_class(clone))


def make_delegate_class(
    folders: tuple[str, ...], node: CompatNode, mappings: NodeMappings, overrides_module: str
) -> type:
    """The stand-in's class, which finds the original in mappings whenever it needs it.

    A V1 stand-in reads the node attributes ComfyUI uses from the original (INPUT_TYPES without widgetType when
    node.core_widgets) and runs the original's FUNCTION, or node.execute from overrides_module if set, on an
    instance of it. A V3 stand-in (node.v3) reads its schema and INPUT_TYPES from the original and runs the
    original's execute, or node.execute from overrides_module if set, on a locked clone of the original; the other
    names io.ComfyNode defines are its own.

    The original must be loaded from one of folders, the lowercased custom_nodes folders its pack is installed in.
    """
    modules = {f"custom_nodes.{folder}" for folder in folders}
    expected = " or ".join(sorted(modules))

    def resolve_original() -> type:
        cls = mappings().get(node.original_type)
        if cls is None:
            raise AttributeError(f"{node.original_type} is not registered; is its pack installed and loading?")
        if (getattr(cls, "RELATIVE_PYTHON_MODULE", None) or "").lower() not in modules:
            raise AttributeError(f"{node.original_type} is registered by another pack, not {expected}")
        if hasattr(cls, "GET_NODE_INFO_V1") != node.v3:
            raise AttributeError(
                f"{node.original_type} is a {'V3' if hasattr(cls, 'GET_NODE_INFO_V1') else 'V1'} node, "
                f"but its stand-in is declared {'V3' if node.v3 else 'V1'}"
            )
        return cls

    if node.v3:
        return _make_v3_class(node, resolve_original, overrides_module)

    def __init__(self):
        self.original = resolve_original()()

    namespace = {
        **{name: _FromOriginal(resolve_original) for name in V1_NODE_ATTRIBUTES},
        "__init__": __init__,
        "FUNCTION": "run_original",
        "run_original": _OriginalFunction(resolve_original) if node.execute is None else _OverrideFunction(
            node, overrides_module
        ),
    }
    if node.core_widgets:
        namespace["INPUT_TYPES"] = _CoreWidgetInputTypes(resolve_original)
    return type(f"Compat_{node.compat_type}", (), namespace)


def _make_v3_class(node: CompatNode, resolve_original: Callable[[], type], overrides_module: str) -> type:
    """An io.ComfyNode whose schema is the original's under the stand-in's id, and whose execute is the original's,
    run on a locked clone of the original that holds the stand-in's hidden inputs."""
    from comfy_api.internal import classproperty
    from comfy_api.latest import io

    def resolve_v3_original() -> type:
        original = resolve_original()
        hooks = _refused_hooks(original)
        if hooks:
            raise AttributeError(f"{node.original_type} defines {', '.join(hooks)}, which V3 stand-ins don't support")
        return original

    def define_schema(cls):
        schema = resolve_v3_original().define_schema()
        return dataclasses.replace(schema, node_id=node.compat_type, display_name=node.display_name)

    def input_types(cls):
        return resolve_v3_original().INPUT_TYPES()

    def execute(owner: type) -> Callable:
        return _execute_on_original_clone(node, resolve_v3_original(), owner.hidden, overrides_module)

    return type(
        f"Compat_{node.compat_type}",
        (io.ComfyNode,),
        {
            "define_schema": classmethod(define_schema),
            "execute": classproperty(execute),
            "INPUT_TYPES": classmethod(input_types),
        },
    )
