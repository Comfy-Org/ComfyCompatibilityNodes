"""Regenerate PATCHES.md and web/packFolders.js from the PACK declarations."""
import importlib

from _package import PACKAGE, ROOT, import_repo

import_repo()

patch_index = importlib.import_module(f"{PACKAGE}.comfy_compat.patch_index")
pack_folders = importlib.import_module(f"{PACKAGE}.comfy_compat.pack_folders")

if __name__ == "__main__":
    packs = patch_index.load_packs(PACKAGE, ROOT / "compat")
    patch_index.write_patches(ROOT, packs)
    pack_folders.write_pack_folders(ROOT, packs)
