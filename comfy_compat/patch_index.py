"""PATCHES.md: every compat node's issue, patch, upstream base commit and state."""
from __future__ import annotations

from pathlib import Path

from .declarations import CompatPack
from .loader import compat_folders, load_pack

PATCHES = "PATCHES.md"


def load_packs(package: str, compat_dir: Path) -> list[CompatPack]:
    """Every PACK; unlike loading in ComfyUI, a broken folder raises."""
    return [load_pack(package, folder) for folder in compat_folders(compat_dir)]


def _cell(text: str) -> str:
    return text.replace("|", "\\|").replace("\n", " ")


def _rows(pack: CompatPack) -> list[str]:
    upstream = pack.upstream
    base = f"[`{upstream.base_commit[:10]}`]({upstream.repo}/commit/{upstream.base_commit})"
    patch = f"[`{upstream.patch}`](compat/{pack.cnr_id}/{upstream.patch})" if upstream.state else "not prepared yet"
    state = upstream.state or "not prepared yet"
    return [
        f"| {pack.cnr_id} | `{_cell(node.original_type)}` | {_cell(node.issue)} | {patch} | {base} | {state} |"
        for node in pack.nodes
    ]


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
    (root / PATCHES).write_text(render_patches(packs))
