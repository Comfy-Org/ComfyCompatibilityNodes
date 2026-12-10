"""Regenerate PATCHES.md from the PACK declarations."""
import importlib

from _package import PACKAGE, ROOT, import_repo

import_repo()

patch_index = importlib.import_module(f"{PACKAGE}.comfy_compat.patch_index")

if __name__ == "__main__":
    patch_index.write_patches(ROOT, patch_index.load_packs(PACKAGE, ROOT / "compat"))
