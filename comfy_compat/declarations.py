"""What a compat/<pack id>/ folder declares in PACK."""
from __future__ import annotations

import re
from dataclasses import dataclass
from keyword import iskeyword

PATCH_AUTHOR = "Comfy Compatibility <compat@comfy.org>"
PATCH_STATES = ("prepared", "sent", "merged upstream", "fixed upstream")
PATCH_FILE = "upstream.patch"
COMPAT_SUFFIX = " (Compat)"


@dataclass(frozen=True, kw_only=True)
class CompatNode:
    """A replacement for one node type of the original pack.

    core_widgets: serve the original's inputs without their widgetType, so each input gets core's widget for its
    type. Only for inputs whose type core has a widget for: an input left without a widget keeps no value.
    v3: the original is a V3 node (io.ComfyNode). The class is built before the original loads, so this is declared.
    execute: for a V3 stand-in, the name of a function in compat/<pack id>/overrides.py to run instead of the
    original's execute, called as fn(original_module, cls, **inputs).
    """

    original_type: str
    compat_type: str
    issue: str
    display_name: str | None = None
    core_widgets: bool = False
    v3: bool = False
    execute: str | None = None

    def __post_init__(self):
        if not self.issue:
            raise ValueError(f"{self.original_type}: issue must say what is broken")
        if self.compat_type == self.original_type:
            raise ValueError(f"compat_type must differ from {self.original_type!r}")
        if not self.compat_type.endswith(COMPAT_SUFFIX):
            raise ValueError(f"compat_type must end in {COMPAT_SUFFIX!r}: {self.compat_type!r}")
        if self.v3 and self.core_widgets:
            raise ValueError(f"{self.compat_type}: core_widgets is for V1 originals only")
        if self.execute is not None and not (self.v3 and self.execute.isidentifier() and not iskeyword(self.execute)):
            raise ValueError(f"{self.compat_type}: execute must name a function in overrides.py, for a V3 stand-in")


@dataclass(frozen=True, kw_only=True)
class Upstream:
    """The original pack's repo and the commit upstream.patch applies to; state is one of PATCH_STATES."""

    repo: str
    base_commit: str
    state: str | None = None

    def __post_init__(self):
        if not re.fullmatch(r"[0-9a-f]{40}", self.base_commit):
            raise ValueError(f"base_commit must be a full 40-character commit hash, not {self.base_commit!r}")
        if self.state is not None and self.state not in PATCH_STATES:
            raise ValueError(f"Upstream state must be one of {PATCH_STATES}, not {self.state!r}")


@dataclass(frozen=True, kw_only=True)
class CompatPack:
    """One compat/<cnr_id>/ folder: its stand-in nodes, or for a patch-only folder the issue it fixes.

    global_module: the issue web/global/<cnr_id>.js fixes on the original's own widgets, if the folder has one.
    other_folders: the original's other custom_nodes folder names, lowercase, such as its repo name when cloned.
    """

    cnr_id: str
    upstream: Upstream
    nodes: tuple[CompatNode, ...] = ()
    issue: str | None = None
    global_module: str | None = None
    other_folders: tuple[str, ...] = ()

    def __post_init__(self):
        object.__setattr__(self, "nodes", tuple(self.nodes))
        if isinstance(self.other_folders, str):
            raise ValueError(f"{self.cnr_id}: other_folders must be a list of folder names, not one string")
        object.__setattr__(self, "other_folders", tuple(self.other_folders))
        if self.issue and self.nodes:
            raise ValueError(f"{self.cnr_id}: declare stand-in nodes or, for a patch-only folder, issue, not both")
        if not (self.issue or self.nodes or self.global_module):
            raise ValueError(f"{self.cnr_id}: declare stand-in nodes, global_module or, for a patch-only folder, issue")
        if self.cnr_id != self.cnr_id.lower():
            raise ValueError(f"cnr_id must be lowercase: {self.cnr_id!r}")
        for folder in self.other_folders:
            if not folder or folder != folder.lower():
                raise ValueError(f"{self.cnr_id}: other_folders must be lowercase folder names, not {folder!r}")
        if len(set(self.folders)) != len(self.folders):
            raise ValueError(f"{self.cnr_id}: each folder name must be declared once, cnr_id included")
        for field_name in ("original_type", "compat_type"):
            types = [getattr(node, field_name) for node in self.nodes]
            if len(set(types)) != len(types):
                raise ValueError(f"{self.cnr_id}: each {field_name} must be declared once")

    @property
    def folders(self) -> tuple[str, ...]:
        """Every custom_nodes folder name the original installs under, lowercase, cnr_id first."""
        return (self.cnr_id, *self.other_folders)
