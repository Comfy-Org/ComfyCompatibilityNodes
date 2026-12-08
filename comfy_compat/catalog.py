"""Generated files: the uninstalled-pack manifest and the PATCHES.md index, both from the PACK declarations."""
from __future__ import annotations

import importlib
import json
from pathlib import Path

from .nodes import CompatNode
from .registration import COMPAT_PACK_ID, CompatPack

MANIFEST = "node_replacements.json"
PATCHES = "PATCHES.md"
UPSTREAM_STATUS = "upstream_status.json"


def load_packs(package: str, compat_dir: Path) -> list[CompatPack]:
    """Every compat/<cnr_id>/ PACK, in folder order. Unlike the runtime loader, a broken folder raises."""
    packs = []
    for folder in sorted(compat_dir.iterdir()):
        if not (folder / "__init__.py").is_file() or folder.name.startswith(("_", ".")):
            continue
        pack = importlib.import_module(f"{package}.compat.{folder.name}").PACK
        if not isinstance(pack, CompatPack) or pack.cnr_id != folder.name.lower():
            raise ValueError(f"compat/{folder.name} must define PACK = CompatPack(cnr_id={folder.name.lower()!r}, ...)")
        packs.append(pack)
    return packs


def render_manifest(packs: list[CompatPack]) -> str:
    """What the frontend needs to offer installing this pack, without it installed.

    Only the version gate travels: the frontend cannot read the original's source, so the
    broken_signature and marker checks happen in this pack's Python after install, before
    the user is asked to swap.
    """
    manifest = {
        "provider": COMPAT_PACK_ID,
        "entries": [
            {
                "old_pack": pack.cnr_id,
                "old_node_id": node.original_type,
                "new_node_id": node.compat_type,
                "kind": "compatibility",
                "fixed_in": pack.fixed_in,
            }
            for pack in packs
            for node in pack.nodes
        ],
    }
    return json.dumps(manifest, indent=2) + "\n"


def read_upstream_status(root: Path) -> dict:
    path = root / UPSTREAM_STATUS
    return json.loads(path.read_text()) if path.is_file() else {}


def _cell(text: str) -> str:
    return text.replace("|", "\\|").replace("\n", " ")


def render_patches(packs: list[CompatPack], upstream_status: dict) -> str:
    lines = [
        "# Upstream patches",
        "",
        "Generated from the `PACK` declarations in `compat/*/__init__.py` and from `upstream_status.json`",
        "(written by the nightly signature job). Regenerate with `python scripts/generate.py`.",
        "",
        "| Pack | Node or extension | Issue | Patch | Upstream base | State |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    for pack in packs:
        upstream = pack.upstream
        base = f"[`{upstream.base_commit[:10]}`]({upstream.repo}/commit/{upstream.base_commit})"
        patch = f"[`{upstream.patch}`](compat/{pack.cnr_id}/{upstream.patch})"
        for item in pack.items:
            fixed_at = upstream_status.get(pack.cnr_id, {}).get(item.key, {}).get("fixed_at")
            state = f"fixed upstream at `{fixed_at[:10]}`" if fixed_at else (upstream.state or "not prepared yet")
            label = f"`{_cell(item.key)}`" if isinstance(item, CompatNode) else f"{_cell(item.key)} (extension)"
            lines.append(f"| {_cell(pack.cnr_id)} | {label} | {_cell(item.issue)} | {patch} | {base} | {state} |")
    return "\n".join(lines) + "\n"


def write_generated(root: Path, packs: list[CompatPack]) -> None:
    (root / MANIFEST).write_text(render_manifest(packs))
    (root / PATCHES).write_text(render_patches(packs, read_upstream_status(root)))
