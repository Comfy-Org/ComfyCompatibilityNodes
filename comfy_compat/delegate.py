"""A stand-in's node class, V1 or V3, whose schema and execution are the installed original's."""
from __future__ import annotations

import copy
import dataclasses
import functools
import importlib
import inspect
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


def _drop_widget_types(value) -> None:
    """Remove widgetType from every input's options, in required and optional inputs at any depth."""
    if isinstance(value, (list, tuple)):
        for item in value:
            _drop_widget_types(item)
    elif isinstance(value, dict):
        for key, child in value.items():
            if key in ("required", "optional") and isinstance(child, dict):
                for spec in child.values():
                    if isinstance(spec, (list, tuple)) and len(spec) > 1 and isinstance(spec[1], dict):
                        spec[1].pop("widgetType", None)
            _drop_widget_types(child)


class _CoreWidgetInputTypes(_FromOriginal):
    """The original's INPUT_TYPES, deep-copied without any widgetType."""

    def __get__(self, instance, owner):
        input_types = super().__get__(instance, owner)

        def core_widget_input_types(*args, **kwargs):
            copied = copy.deepcopy(input_types(*args, **kwargs))
            _drop_widget_types(copied)
            return copied

        return core_widget_input_types


class _BoundFromOriginal:
    """A V3 original's classmethod function, bound to the class that asks: the stand-in or its locked clone."""

    def __init__(self, function_of: Callable[[type], Callable]):
        self._function_of = function_of

    def __get__(self, instance, owner):
        return types.MethodType(self._function_of(owner), owner)


V3_HOOKS = ("validate_inputs", "fingerprint_inputs", "check_lazy_status")


def make_delegate_class(
    folders: tuple[str, ...], node: CompatNode, mappings: NodeMappings, overrides_module: str | None = None
) -> type:
    """A class that reads every attribute ComfyUI uses from the original; each class read resolves it from mappings.

    The original must be loaded from one of folders, the lowercased custom_nodes folders its pack is installed in.
    A V3 stand-in (node.v3) runs node.execute from overrides_module instead of the original's execute, if set.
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
        "run_original": _OriginalFunction(resolve_original),
    }
    if node.core_widgets:
        namespace["INPUT_TYPES"] = _CoreWidgetInputTypes(resolve_original)
    return type(f"Compat_{node.compat_type}", (), namespace)


def _make_v3_class(node: CompatNode, resolve_original: Callable[[], type], overrides_module: str | None) -> type:
    """An io.ComfyNode whose schema is the original's under the stand-in's id, and whose execute is the original's."""
    from comfy_api.internal import first_real_override
    from comfy_api.latest import io

    def resolve_v3_original() -> type:
        original = resolve_original()
        hooks = [hook for hook in V3_HOOKS if first_real_override(original, hook) is not None]
        if hooks:
            raise AttributeError(f"{node.original_type} defines {', '.join(hooks)}, which V3 stand-ins don't support")
        return original

    def classmethod_function(name: str) -> Callable[[type], Callable]:
        return lambda owner: inspect.getattr_static(resolve_v3_original(), name).__func__

    def define_schema(owner: type) -> Callable:
        original = resolve_v3_original()

        def renamed_schema(cls):
            schema = original.define_schema()
            return dataclasses.replace(schema, node_id=node.compat_type, display_name=node.display_name)

        return renamed_schema

    def execute(owner: type) -> Callable:
        original = resolve_v3_original()
        if node.execute is None:
            return inspect.getattr_static(original, "execute").__func__
        override = getattr(importlib.import_module(overrides_module), node.execute, None) if overrides_module else None
        if not callable(override):
            raise AttributeError(f"{node.compat_type}: no function {node.execute} in {overrides_module}")
        return functools.partial(override, sys.modules[original.__module__])

    class ReadsTheOriginal(type(io.ComfyNode)):
        """Reads what io.ComfyNode lacks, such as a helper the original's execute calls, from the original."""

        def __getattr__(cls, name):
            if name in namespace:
                return namespace[name].__get__(None, cls)
            attribute = inspect.getattr_static(resolve_v3_original(), name)
            if isinstance(attribute, classmethod):
                return types.MethodType(attribute.__func__, cls)
            return getattr(resolve_v3_original(), name)

    namespace = {
        "define_schema": _BoundFromOriginal(define_schema),
        "execute": _BoundFromOriginal(execute),
        "INPUT_TYPES": _BoundFromOriginal(classmethod_function("INPUT_TYPES")),
    }
    return ReadsTheOriginal(f"Compat_{node.compat_type}", (io.ComfyNode,), namespace)
