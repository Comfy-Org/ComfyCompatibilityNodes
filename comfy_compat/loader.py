"""Find the compat folders and the installed packs they replace nodes for."""
from __future__ import annotations

import importlib
import logging
from pathlib import Path
from typing import Iterable

from .declarations import CompatPack
from .delegate import NodeMappings, comfyui_node_mappings
from .registration import Registration, add_pack


def compat_folders(compat_dir: Path) -> list[Path]:
    return sorted(
        folder
        for folder in compat_dir.iterdir()
        if (folder / "__init__.py").is_file() and not folder.name.startswith(("_", "."))
    )


def load_pack(package: str, folder: Path) -> CompatPack:
    pack = importlib.import_module(f"{package}.compat.{folder.name}").PACK
    if not isinstance(pack, CompatPack) or pack.cnr_id != folder.name.lower():
        raise ValueError(f"compat/{folder.name} must define PACK = CompatPack(cnr_id={folder.name.lower()!r}, ...)")
    return pack


def installed_pack_ids(custom_nodes_dirs: Iterable[str | Path]) -> set[str]:
    """Lowercased folder names of the enabled packs: the identity the frontend matches old_pack against."""
    return {
        path.name.lower()
        for root in map(Path, custom_nodes_dirs)
        if root.is_dir()
        for path in root.iterdir()
        if path.is_dir() and not path.name.endswith(".disabled") and not path.name.startswith(".")
        and path.name != "__pycache__"
    }


def load_registration(
    package: str,
    compat_dir: Path,
    custom_nodes_dirs: Iterable[str | Path],
    mappings: NodeMappings = comfyui_node_mappings,
) -> Registration:
    """The registration for every compat folder whose original pack is installed.

    A folder that fails to load is logged and skipped, so it cannot take the others down.
    """
    installed = installed_pack_ids(custom_nodes_dirs)
    registration = Registration()
    for folder in compat_folders(compat_dir):
        try:
            pack = load_pack(package, folder)
            if pack.cnr_id in installed:
                add_pack(registration, pack, mappings)
        except Exception:
            logging.exception("[ComfyCompatibilityNodes] Skipping compat/%s", folder.name)
    return registration
