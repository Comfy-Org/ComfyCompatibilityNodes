"""What a compat/<pack id>/ folder declares in PACK."""
from __future__ import annotations

from dataclasses import dataclass

PATCH_AUTHOR = "Comfy Compatibility <compat@comfy.org>"
PATCH_STATES = ("prepared", "sent", "merged upstream", "fixed upstream")


@dataclass(frozen=True, kw_only=True)
class CompatNode:
    """A replacement for one V1 node type of the original pack."""

    original_type: str
    compat_type: str
    issue: str
    display_name: str | None = None

    def __post_init__(self):
        if self.compat_type == self.original_type:
            raise ValueError(f"compat_type must differ from {self.original_type!r}")


@dataclass(frozen=True, kw_only=True)
class Upstream:
    """The patch prepared for the original pack's repo.

    state is None until `patch` is written, then one of PATCH_STATES, set by hand.
    """

    repo: str
    base_commit: str
    patch: str = "upstream.patch"
    state: str | None = None

    def __post_init__(self):
        if self.state is not None and self.state not in PATCH_STATES:
            raise ValueError(f"Upstream state must be one of {PATCH_STATES}, not {self.state!r}")


@dataclass(frozen=True, kw_only=True)
class CompatPack:
    """Everything one compat/<pack id>/ folder provides.

    cnr_id is the original pack's custom_nodes folder name, lowercase: the identity ComfyUI gives its
    nodes (RELATIVE_PYTHON_MODULE) and the frontend matches old_pack against.
    """

    cnr_id: str
    upstream: Upstream
    nodes: tuple[CompatNode, ...] = ()

    def __post_init__(self):
        object.__setattr__(self, "nodes", tuple(self.nodes))
        if self.cnr_id != self.cnr_id.lower():
            raise ValueError(f"cnr_id must be lowercase: {self.cnr_id!r}")
        types = [node.original_type for node in self.nodes]
        if len(set(types)) != len(types):
            raise ValueError(f"{self.cnr_id}: each original node type must be declared once")
