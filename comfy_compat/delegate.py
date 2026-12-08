"""A V1 node class whose schema and execution are the installed original's."""
from __future__ import annotations

import re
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
"""What ComfyUI reads from a V1 node class or instance (server.node_info and execution.py)."""


def comfyui_node_mappings() -> Mapping[str, type]:
    import nodes

    return nodes.NODE_CLASS_MAPPINGS


class _FromOriginal:
    """Reads the attribute from the original class, or from the original instance on an instance."""

    def __init__(self, resolve: Callable[[], type]):
        self._resolve = resolve

    def __set_name__(self, owner: type, name: str) -> None:
        self._name = name

    def __get__(self, instance, owner):
        return getattr(self._resolve() if instance is None else instance.original, self._name)


class _OriginalFunction:
    """The original's FUNCTION method, as is, so an async original stays async."""

    def __init__(self, resolve: Callable[[], type]):
        self._resolve = resolve

    def __get__(self, instance, owner):
        source = self._resolve() if instance is None else instance.original
        return getattr(source, source.FUNCTION)


def make_delegate_class(pack_id: str, node: CompatNode, mappings: NodeMappings = comfyui_node_mappings) -> type:
    """The original is resolved from NODE_CLASS_MAPPINGS on each read, never at import, so this pack
    can load before or after the original pack. It must be a V1 class loaded from custom_nodes/<pack_id>.
    Otherwise every delegated attribute is absent, which ComfyUI reports as an invalid node."""
    module = f"custom_nodes.{pack_id}"

    def resolve_original() -> type:
        cls = mappings().get(node.original_type)
        if cls is None:
            raise AttributeError(f"{node.original_type} is not registered; is its pack installed and loading?")
        if getattr(cls, "RELATIVE_PYTHON_MODULE", "").lower() != module:
            raise AttributeError(f"{node.original_type} is registered by another pack, not {module}")
        if hasattr(cls, "GET_NODE_INFO_V1"):
            raise AttributeError(f"{node.original_type} is a V3 node; compat nodes support V1 originals only")
        return cls

    def __init__(self):
        self.original = resolve_original()()

    namespace = {name: _FromOriginal(resolve_original) for name in V1_NODE_ATTRIBUTES}
    namespace.update(__init__=__init__, FUNCTION="run_original", run_original=_OriginalFunction(resolve_original))
    return type(re.sub(r"\W", "_", f"Compat_{node.compat_type}"), (), namespace)
