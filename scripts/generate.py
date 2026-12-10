"""Regenerate PATCHES.md and web/packFolders.js from the PACK declarations."""
import importlib

from _package import PACKAGE, ROOT, import_repo

import_repo()

patch_index = importlib.import_module(f"{PACKAGE}.comfy_compat.patch_index")
generated = importlib.import_module(f"{PACKAGE}.comfy_compat.generated")

if __name__ == "__main__":
    generated.write_generated(ROOT, patch_index.load_packs(PACKAGE, ROOT / "compat"))
