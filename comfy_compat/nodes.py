"""Compatibility node classes that delegate schema and execution to the installed original."""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Callable, Mapping

from .signature import SignatureCheck


def _node_class_mappings() -> Mapping[str, type]:
    import nodes

    return nodes.NODE_CLASS_MAPPINGS


@dataclass(frozen=True)
class CompatNode:
    """One replacement: original_type from the pack, swapped for compat_type.

    issue: what breaks on Nodes 2.0, with its cause code and ticket.
    broken_signature: how to recognise the unfixed original in its source (see signature.py);
        None for built or minified bundles, which then retire by version or marker only.
    python=False is for frontend-only originals: the compatibility type is registered by this
    folder's web/ JS, so no Python class is made.
    """

    original_type: str
    compat_type: str
    issue: str
    broken_signature: tuple[SignatureCheck, ...] | None
    display_name: str | None = None
    python: bool = True

    @property
    def key(self) -> str:
        return self.original_type


@dataclass(frozen=True)
class CompatExtension:
    """A frontend-only fix that is not a node, e.g. a guard or an autocomplete hook in web/.

    Its JS must switch itself off unless GET /comfy_compat/status reports it active.
    """

    name: str
    issue: str
    broken_signature: tuple[SignatureCheck, ...] | None

    @property
    def key(self) -> str:
        return self.name


def compat_extension(
    name: str, *, issue: str, broken_signature: tuple[SignatureCheck, ...] | None
) -> CompatExtension:
    return CompatExtension(name, issue, broken_signature)


def compat_node(
    original_type: str,
    compat_type: str,
    *,
    issue: str,
    broken_signature: tuple[SignatureCheck, ...] | None,
    display_name: str | None = None,
) -> CompatNode:
    return CompatNode(original_type, compat_type, issue, broken_signature, display_name)


def frontend_compat_node(
    original_type: str, compat_type: str, *, issue: str, broken_signature: tuple[SignatureCheck, ...] | None
) -> CompatNode:
    return CompatNode(original_type, compat_type, issue, broken_signature, python=False)


def make_delegate_class(
    node: CompatNode,
    deprecated: bool = False,
    mappings: Callable[[], Mapping[str, type]] = _node_class_mappings,
) -> type:
    """A V1 node class whose schema and execution come from the original at use time.

    The original is looked up when ComfyUI first reads the schema or runs the node, so this
    pack can load before or after the original pack.
    """

    def original() -> type:
        cls = mappings().get(node.original_type)
        if cls is None:
            raise LookupError(f"{node.original_type} is not registered; is its pack installed and loading?")
        if hasattr(cls, "GET_NODE_INFO_V1"):
            raise TypeError(f"{node.original_type} is a V3 node; compat_node supports V1 nodes only")
        return cls

    class DelegateMeta(type):
        def __getattr__(cls, name: str):
            if name.startswith("_"):
                raise AttributeError(name)
            return getattr(original(), name)

    def __init__(self):
        self._original = original()()

    def __getattr__(self, name: str):
        if name.startswith("_"):
            raise AttributeError(name)
        return getattr(self._original, name)

    attrs: dict = {
        "__init__": __init__,
        "__getattr__": __getattr__,
        "__doc__": f"Nodes 2.0-compatible replacement for {node.original_type}.",
        "COMPAT_ORIGINAL_TYPE": node.original_type,
    }
    if deprecated:
        attrs["DEPRECATED"] = True
    return DelegateMeta(re.sub(r"\W", "_", f"Compat_{node.compat_type}"), (), attrs)
