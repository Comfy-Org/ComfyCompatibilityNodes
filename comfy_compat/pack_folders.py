"""web/packFolders.js: each pack id's custom_nodes folder names, for originalModule and originalRoute."""
from __future__ import annotations

import json
from pathlib import Path

from .declarations import CompatPack

PACK_FOLDERS_FILE = "web/packFolders.js"


def render_pack_folders(packs: list[CompatPack]) -> str:
    lines = [
        "// Generated from the PACK declarations in compat/*/__init__.py by python scripts/generate.py.",
        "export const PACK_FOLDERS = {",
        *(f"  {json.dumps(pack.cnr_id)}: {json.dumps(list(pack.folders))}," for pack in packs),
        "}",
    ]
    return "\n".join(lines) + "\n"


def write_pack_folders(root: Path, packs: list[CompatPack]) -> None:
    (root / PACK_FOLDERS_FILE).write_text(render_pack_folders(packs), encoding="utf-8")
