"""Regenerate PATCHES.md and web/packFolders.js from the PACK declarations."""
import importlib
from pathlib import Path

from _package import PACKAGE, ROOT, import_repo

import_repo()

patch_index = importlib.import_module(f"{PACKAGE}.comfy_compat.patch_index")
generated = importlib.import_module(f"{PACKAGE}.comfy_compat.generated")


def main(root: Path = ROOT) -> None:
    generated.write_generated(root, patch_index.load_packs(PACKAGE, ROOT / "compat"))


if __name__ == "__main__":
    main()
