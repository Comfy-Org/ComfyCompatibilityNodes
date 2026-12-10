"""What this pack registers with ComfyUI for each compat folder."""
from __future__ import annotations

import logging
from dataclasses import dataclass, field

from .declarations import CompatPack
from .delegate import NodeMappings, make_delegate_class


@dataclass(frozen=True)
class InstalledPack:
    """A compat folder's PACK, the lowercased custom_nodes folders its original is installed in, and the module
    that holds the folder's overrides (compat/<pack id>/overrides.py), imported when ComfyUI first reads a
    stand-in's execute, not at load."""

    pack: CompatPack
    folders: tuple[str, ...]
    overrides_module: str | None = None


@dataclass
class Registration:
    node_class_mappings: dict[str, type] = field(default_factory=dict)
    node_display_name_mappings: dict[str, str] = field(default_factory=dict)
    packs: list[InstalledPack] = field(default_factory=list)


def add_pack(registration: Registration, installed: InstalledPack, mappings: NodeMappings) -> None:
    """Add the pack's compat nodes; register_replacements offers each one for its original."""
    pack = installed.pack
    clashes = [node.compat_type for node in pack.nodes if node.compat_type in registration.node_class_mappings]
    if clashes:
        raise ValueError(f"{pack.cnr_id}: {clashes} are already declared by another compat folder")
    for node in pack.nodes:
        registration.node_class_mappings[node.compat_type] = make_delegate_class(
            installed.folders, node, mappings, installed.overrides_module
        )
        if node.display_name:
            registration.node_display_name_mappings[node.compat_type] = node.display_name
    registration.packs.append(installed)


def register_replacements(packs: list[InstalledPack]) -> None:
    """Register a compatibility entry per compat node and installed folder, or none and one error on a ComfyUI
    that lacks the kind."""
    if not any(installed.pack.nodes for installed in packs):
        return
    try:
        from comfy_api.latest import ComfyAPISync, io

        entries = [
            io.NodeReplace(node.compat_type, node.original_type, old_pack=folder, kind="compatibility")
            for installed in packs
            for folder in installed.folders
            for node in installed.pack.nodes
        ]
        kinds = {getattr(entry, "kind", None) for entry in entries}
        if kinds != {"compatibility"}:
            raise ValueError(f"it registers the compatibility kind as {', '.join(sorted(map(str, kinds)))}")
        api = ComfyAPISync()
    except Exception as error:
        logging.error("[ComfyCompatibilityNodes] This ComfyUI cannot register compatibility replacements: %r", error)
        return
    for entry in entries:
        try:
            api.node_replacement.register(entry)
        except Exception:
            logging.exception("[ComfyCompatibilityNodes] Could not register the replacement for %s", entry.old_node_id)
