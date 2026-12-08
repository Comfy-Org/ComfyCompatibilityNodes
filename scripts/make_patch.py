"""Write compat/<cnr_id>/upstream.patch from a checkout of the original pack with the fix applied.

Usage: python scripts/make_patch.py <cnr_id> <checkout>

The checkout must be a git clone of Upstream.repo at Upstream.base_commit, with the fix in its
working tree. The fix is committed as PATCH_AUTHOR and exported with git format-patch.
Nothing is pushed anywhere.
"""
import importlib
import subprocess
import sys
from pathlib import Path

from _package import PACKAGE, ROOT

catalog = importlib.import_module(f"{PACKAGE}.comfy_compat.catalog")
registration = importlib.import_module(f"{PACKAGE}.comfy_compat.registration")


def git(checkout: Path, *args: str) -> str:
    return subprocess.run(["git", "-C", str(checkout), *args], check=True, capture_output=True, text=True).stdout


def main(cnr_id: str, checkout: Path) -> None:
    pack = next(pack for pack in catalog.load_packs(PACKAGE, ROOT / "compat") if pack.cnr_id == cnr_id.lower())
    base = pack.upstream.base_commit
    if git(checkout, "rev-parse", "HEAD").strip() != base:
        sys.exit(f"{checkout} must be checked out at {base}")
    name, email = registration.PATCH_AUTHOR.rstrip(">").split(" <")
    git(checkout, "add", "-A")
    git(checkout, "-c", f"user.name={name}", "-c", f"user.email={email}", "commit", "--quiet",
        f"--author={registration.PATCH_AUTHOR}", "-m", f"Make {', '.join(n.original_type for n in pack.nodes)} work on Nodes 2.0")
    patch = git(checkout, "format-patch", "--stdout", base)
    (ROOT / "compat" / pack.cnr_id / pack.upstream.patch).write_text(patch)
    git(checkout, "reset", "--quiet", "--soft", base)


if __name__ == "__main__":
    main(sys.argv[1], Path(sys.argv[2]))
