"""The files scripts/generate.py writes from the PACK declarations."""
from __future__ import annotations

from pathlib import Path

from .declarations import CompatPack
from .pack_folders import write_pack_folders
from .patch_index import write_patches


def write_generated(root: Path, packs: list[CompatPack]) -> None:
    write_patches(root, packs)
    write_pack_folders(root, packs)
