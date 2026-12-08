"""What this pack registers with ComfyUI for each compat folder."""
from __future__ import annotations

import logging
from dataclasses import dataclass, field

from .declarations import CompatPack
from .delegate import NodeMappings, make_delegate_class


@dataclass
class Registration:
    node_class_mappings: dict[str, type] = field(default_factory=dict)
    node_display_name_mappings: dict[str, str] = field(default_factory=dict)
    packs: list[CompatPack] = field(default_factory=list)


def add_pack(registration: Registration, pack: CompatPack, mappings: NodeMappings) -> None:
    """Add the pack's compat nodes; register_replacements offers each one for its original."""
    clashes = [node.compat_type for node in pack.nodes if node.compat_type in registration.node_class_mappings]
    if clashes:
        raise ValueError(f"{pack.cnr_id}: {clashes} are already declared by another compat folder")
    for node in pack.nodes:
        registration.node_class_mappings[node.compat_type] = make_delegate_class(pack.cnr_id, node, mappings)
        if node.display_name:
            registration.node_display_name_mappings[node.compat_type] = node.display_name
    registration.packs.append(pack)


def register_replacements(packs: list[CompatPack]) -> None:
    """Register a compatibility entry per compat node, or none and one error on a ComfyUI that lacks the kind."""
    if not any(pack.nodes for pack in packs):
        return
    try:
        from comfy_api.latest import ComfyAPISync, io

        entries = [
            io.NodeReplace(node.compat_type, node.original_type, old_pack=pack.cnr_id, kind="compatibility")
            for pack in packs
            for node in pack.nodes
        ]
        api = ComfyAPISync()
    except Exception as error:
        logging.error("[ComfyCompatibilityNodes] This ComfyUI cannot register compatibility replacements: %r", error)
        return
    for entry in entries:
        try:
            api.node_replacement.register(entry)
        except Exception:
            logging.exception("[ComfyCompatibilityNodes] Could not register the replacement for %s", entry.old_node_id)
