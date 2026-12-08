"""Write compat/<cnr_id>/upstream.patch from a clone of the original pack with the fix in its work tree.

Usage: python scripts/make_patch.py <cnr_id> <clone> "<commit subject>"

The clone must be a fresh clone at Upstream.base_commit, with any new file marked by `git add -N`;
untracked files are refused.
Afterwards it is back at that commit with a clean work tree; the fix lives in upstream.patch. Nothing is pushed.
"""
import importlib
import sys
from pathlib import Path

from _package import PACKAGE, ROOT, import_repo

import_repo()

loader = importlib.import_module(f"{PACKAGE}.comfy_compat.loader")
patching = importlib.import_module(f"{PACKAGE}.comfy_compat.patching")
declarations = importlib.import_module(f"{PACKAGE}.comfy_compat.declarations")


def main(cnr_id: str, checkout: Path, subject: str) -> None:
    folder = ROOT / "compat" / cnr_id
    if folder not in loader.compat_folders(ROOT / "compat"):
        sys.exit(f"no folder compat/{cnr_id}: the pack id is the original's custom_nodes folder name, lowercase")
    pack = loader.load_pack(PACKAGE, folder)
    patching.write_patch(checkout, pack.upstream.base_commit, subject, folder / declarations.PATCH_FILE)


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(sys.argv[1], Path(sys.argv[2]), sys.argv[3])
