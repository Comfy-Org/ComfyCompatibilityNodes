"""Find the compat folders and the installed packs they replace nodes for."""
from __future__ import annotations

import importlib
import logging
from pathlib import Path
from typing import Iterable

from .declarations import CompatPack
from .delegate import comfyui_node_mappings
from .registration import InstalledPack, Registration, add_pack


def compat_folders(compat_dir: Path) -> list[Path]:
    return sorted(
        folder
        for folder in compat_dir.iterdir()
        if (folder / "__init__.py").is_file()
    )


def load_pack(package: str, folder: Path) -> CompatPack:
    pack = importlib.import_module(f"{package}.compat.{folder.name}").PACK
    if not isinstance(pack, CompatPack) or pack.cnr_id != folder.name:
        raise ValueError(
            f"compat/{folder.name} must be named for, and define, PACK = CompatPack(cnr_id=<the folder name>, ...)"
        )
    return pack


def _installed_pack_ids(custom_nodes_dirs: Iterable[str | Path]) -> set[str]:
    """Lowercased custom_nodes entries: the identity the frontend matches old_pack against."""
    return {path.name.lower() for root in map(Path, custom_nodes_dirs) if root.is_dir() for path in root.iterdir()}


def load_registration(package: str, compat_dir: Path, custom_nodes_dirs: Iterable[str | Path]) -> Registration:
    """The registration for every compat folder whose original is installed under one of its folder names.

    Every compat folder is imported to read its folder names; a failing folder is logged and skipped.
    """
    installed = _installed_pack_ids(custom_nodes_dirs)
    registration = Registration()
    for folder in compat_folders(compat_dir):
        try:
            pack = load_pack(package, folder)
            found = tuple(name for name in pack.folders if name in installed)
            if found:
                add_pack(
                    registration,
                    InstalledPack(pack, found, f"{package}.compat.{folder.name}.overrides"),
                    comfyui_node_mappings,
                )
        except Exception:
            logging.exception("[ComfyCompatibilityNodes] Skipping compat/%s", folder.name)
    return registration
