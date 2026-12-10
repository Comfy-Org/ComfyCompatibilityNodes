"""PATCHES.md: every compat node's issue, patch, upstream base commit and state."""
from __future__ import annotations

from pathlib import Path

from .declarations import PATCH_FILE, CompatPack
from .loader import compat_folders, load_pack

PATCHES = "PATCHES.md"
NOT_PREPARED = "not prepared yet"


def load_packs(package: str, compat_dir: Path) -> list[CompatPack]:
    """Every PACK; unlike loading in ComfyUI, a broken folder raises."""
    return [load_pack(package, folder) for folder in compat_folders(compat_dir)]


def _cell(text: str) -> str:
    return text.replace("|", "\\|").replace("\n", " ")


def _rows(pack: CompatPack) -> list[str]:
    upstream = pack.upstream
    base = f"[`{upstream.base_commit[:10]}`]({upstream.repo}/commit/{upstream.base_commit})"
    patch = f"[`{PATCH_FILE}`](compat/{pack.cnr_id}/{PATCH_FILE})" if upstream.state else "none"
    state = upstream.state or NOT_PREPARED
    items = [(f"`{_cell(node.original_type)}`", node.issue) for node in pack.nodes] or [("none", pack.issue)]
    return [f"| {pack.cnr_id} | {label} | {_cell(issue)} | {patch} | {base} | {state} |" for label, issue in items]


def render_patches(packs: list[CompatPack]) -> str:
    header = [
        "# Upstream patches",
        "",
        "Generated from the `PACK` declarations in `compat/*/__init__.py` by `python scripts/generate.py`.",
        "",
        "| Pack | Node | Issue | Patch | Upstream base | State |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    return "\n".join(header + [row for pack in packs for row in _rows(pack)]) + "\n"


def write_patches(root: Path, packs: list[CompatPack]) -> None:
    (root / PATCHES).write_text(render_patches(packs), encoding="utf-8")
