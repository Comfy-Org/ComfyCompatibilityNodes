"""Turn each compat/<cnr_id>/ folder's declaration into node classes and NodeReplace entries."""
from __future__ import annotations

import logging
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Iterable, Mapping

from .nodes import CompatExtension, CompatNode, _node_class_mappings, make_delegate_class
from .signature import is_signature_fixed
from .versions import InstalledPack, find_installed_pack, is_fixed

COMPAT_PACK_ID = "comfycompatibilitynodes"

_pending_registrations: set = set()


PATCH_STATES = ("prepared", "sent", "merged upstream", "fixed upstream")
PATCH_AUTHOR = "Comfy Compatibility <compat@comfy.org>"


@dataclass(frozen=True)
class Upstream:
    """The fix prepared for the pack's own repo.

    repo: the upstream git URL; the nightly job checks its default branch.
    base_commit: the upstream commit `patch` applies to (the pinned acceptance commit).
    patch: file in this folder, authored as PATCH_AUTHOR.
    state: one of PATCH_STATES, or None while the patch is not prepared yet. The nightly
        signature job reports "fixed upstream" separately, in upstream_status.json.
    """

    repo: str
    base_commit: str
    patch: str = "upstream.patch"
    state: str | None = None

    def __post_init__(self):
        if self.state is not None and self.state not in PATCH_STATES:
            raise ValueError(f"Upstream state must be one of {PATCH_STATES}, not {self.state!r}")


@dataclass(frozen=True)
class CompatPack:
    """Replacements for one original pack.

    fixed_in is the original pack's first version that ships the author's fix, or None until
    one ships. A node counts as fixed when the installed original reaches fixed_in, lists the
    node in `[tool.comfy] nodes2_compatible`, or no longer matches the node's broken_signature.
    Fixed nodes are deprecated and offer the swap back to the original.
    """

    cnr_id: str
    upstream: Upstream
    nodes: tuple[CompatNode, ...]
    extensions: tuple[CompatExtension, ...]
    fixed_in: str | None = None

    def __init__(
        self,
        cnr_id: str,
        upstream: Upstream,
        nodes: Iterable[CompatNode] = (),
        fixed_in: str | None = None,
        extensions: Iterable[CompatExtension] = (),
    ):
        object.__setattr__(self, "cnr_id", cnr_id.lower())
        object.__setattr__(self, "upstream", upstream)
        object.__setattr__(self, "nodes", tuple(nodes))
        object.__setattr__(self, "extensions", tuple(extensions))
        object.__setattr__(self, "fixed_in", fixed_in)

    @property
    def items(self) -> tuple[CompatNode | CompatExtension, ...]:
        return self.nodes + self.extensions


def is_node_fixed(pack: CompatPack, item: CompatNode | CompatExtension, installed: InstalledPack) -> bool:
    """Any one signal is enough: the release version, the declared marker, or the broken code gone.

    The marker lists node types, or extension names for compat extensions.
    """
    return (
        is_fixed(installed.version, pack.fixed_in)
        or item.key in installed.nodes2_compatible
        or is_signature_fixed(item.broken_signature, installed.path)
    )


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
    status: dict[str, dict] = field(default_factory=dict)
    """Served at GET /comfy_compat/status: per cnr_id, whether the original is installed, its
    version, and per node type or extension name whether it is fixed and whether the compat
    item is active (installed and not fixed)."""

    def extend(self, other: "Registration") -> None:
        self.node_class_mappings.update(other.node_class_mappings)
        self.node_display_name_mappings.update(other.node_display_name_mappings)
        self.replacements.extend(other.replacements)
        self.status.update(other.status)


def build_registration(
    pack: CompatPack,
    custom_nodes_dirs: Iterable[str | Path],
    mappings: Callable[[], Mapping[str, type]] = _node_class_mappings,
) -> Registration:
    """What to register for this pack, given what is installed.

    - original not installed: nothing, since the replacement nodes run the original's code;
    - installed, node not yet fixed: the replacement node, and an offer to swap to it;
    - installed, node fixed: the replacement node, deprecated, and an offer to swap back.
    """
    registration = Registration()
    installed = find_installed_pack(pack.cnr_id, custom_nodes_dirs)
    if installed is None:
        logging.info("[ComfyCompatibilityNodes] %s is not installed; its replacements are off.", pack.cnr_id)
        registration.status[pack.cnr_id] = {
            "installed": False,
            "version": None,
            "items": {item.key: {"fixed": False, "active": False} for item in pack.items},
        }
        return registration
    fixed_items = {item.key: is_node_fixed(pack, item, installed) for item in pack.items}
    registration.status[pack.cnr_id] = {
        "installed": True,
        "version": installed.version,
        "items": {key: {"fixed": fixed, "active": not fixed} for key, fixed in fixed_items.items()},
    }
    for node in pack.nodes:
        fixed = fixed_items[node.key]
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
