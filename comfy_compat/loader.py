"""Load every compat/<cnr_id>/ folder and combine what each registers."""
from __future__ import annotations

import importlib
import logging
from pathlib import Path
from typing import Callable, Iterable, Mapping

from .nodes import _node_class_mappings
from .registration import CompatPack, Registration, build_registration


def load_compat_folders(
    package: str,
    compat_dir: Path,
    custom_nodes_dirs: Iterable[str | Path],
    mappings: Callable[[], Mapping[str, type]] = _node_class_mappings,
) -> Registration:
    """Import <package>.compat.<folder> for each folder with an __init__.py and build its PACK.

    One broken folder is logged and skipped, so it cannot take the other replacements down.
    """
    custom_nodes_dirs = list(custom_nodes_dirs)
    combined = Registration()
    for folder in sorted(compat_dir.iterdir()):
        if not (folder / "__init__.py").is_file() or folder.name.startswith(("_", ".")):
            continue
        try:
            module = importlib.import_module(f"{package}.compat.{folder.name}")
            pack = getattr(module, "PACK", None)
            if not isinstance(pack, CompatPack):
                raise TypeError("compat folder must define PACK = CompatPack(...)")
            if pack.cnr_id != folder.name.lower():
                raise ValueError(f"PACK.cnr_id {pack.cnr_id!r} does not match its folder name")
            combined.extend(build_registration(pack, custom_nodes_dirs, mappings))
        except Exception:
            logging.exception("[ComfyCompatibilityNodes] Skipping compat/%s", folder.name)
    return combined
