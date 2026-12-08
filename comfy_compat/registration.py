"""Turn each compat/<cnr_id>/ folder's declaration into node classes and NodeReplace entries."""
from __future__ import annotations

import logging
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Iterable, Mapping

from .nodes import CompatNode, _node_class_mappings, make_delegate_class
from .versions import find_installed_pack, is_fixed

COMPAT_PACK_ID = "comfycompatibilitynodes"

_pending_registrations: set = set()


@dataclass(frozen=True)
class CompatPack:
    """Replacements for one original pack.

    fixed_in is the original pack's first version that ships the author's fix, or None until
    one ships. From that version on, the replacement nodes are deprecated and offer the swap
    back to the original.
    """

    cnr_id: str
    nodes: tuple[CompatNode, ...]
    fixed_in: str | None = None

    def __init__(self, cnr_id: str, nodes: Iterable[CompatNode], fixed_in: str | None = None):
        object.__setattr__(self, "cnr_id", cnr_id.lower())
        object.__setattr__(self, "nodes", tuple(nodes))
        object.__setattr__(self, "fixed_in", fixed_in)


@dataclass(frozen=True)
class Replacement:
    """Constructor arguments for comfy_api NodeReplace."""

    old_node_id: str
    new_node_id: str
    old_pack: str
    kind: str

    def as_kwargs(self) -> dict:
        return {
            "old_node_id": self.old_node_id,
            "new_node_id": self.new_node_id,
            "old_pack": self.old_pack,
            "kind": self.kind,
        }


@dataclass
class Registration:
    node_class_mappings: dict[str, type] = field(default_factory=dict)
    node_display_name_mappings: dict[str, str] = field(default_factory=dict)
    replacements: list[Replacement] = field(default_factory=list)

    def extend(self, other: "Registration") -> None:
        self.node_class_mappings.update(other.node_class_mappings)
        self.node_display_name_mappings.update(other.node_display_name_mappings)
        self.replacements.extend(other.replacements)


def build_registration(
    pack: CompatPack,
    custom_nodes_dirs: Iterable[str | Path],
    mappings: Callable[[], Mapping[str, type]] = _node_class_mappings,
) -> Registration:
    """What to register for this pack, given what is installed.

    - original not installed: nothing, since the replacement nodes run the original's code;
    - installed and not yet fixed: the replacement nodes, and an offer to swap to them;
    - installed and fixed: the replacement nodes, deprecated, and an offer to swap back.
    """
    registration = Registration()
    installed = find_installed_pack(pack.cnr_id, custom_nodes_dirs)
    if installed is None:
        logging.info("[ComfyCompatibilityNodes] %s is not installed; its replacements are off.", pack.cnr_id)
        return registration
    fixed = is_fixed(installed.version, pack.fixed_in)
    for node in pack.nodes:
        if node.python:
            registration.node_class_mappings[node.compat_type] = make_delegate_class(node, fixed, mappings)
            if node.display_name:
                registration.node_display_name_mappings[node.compat_type] = node.display_name
        if fixed:
            if node.python:
                registration.replacements.append(
                    Replacement(node.compat_type, node.original_type, COMPAT_PACK_ID, "deprecated")
                )
        else:
            registration.replacements.append(
                Replacement(node.original_type, node.compat_type, pack.cnr_id, "compatibility")
            )
    return registration


def register_replacements(replacements: Iterable[Replacement]) -> None:
    """Register entries with ComfyUI's node replacement API, from module import time."""
    import asyncio

    from comfy_api.latest import ComfyAPI, io

    api = ComfyAPI()
    replacements = list(replacements)

    async def register_all():
        for replacement in replacements:
            await api.node_replacement.register(io.NodeReplace(**replacement.as_kwargs()))

    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        asyncio.run(register_all())
        return
    task = loop.create_task(register_all())
    _pending_registrations.add(task)
    task.add_done_callback(_pending_registrations.discard)
