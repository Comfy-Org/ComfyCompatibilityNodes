"""Clone each compat folder's original pack at its Upstream.base_commit into DEST/<repo name>, for the pinned tests."""
import importlib
import subprocess
import sys
from pathlib import Path

from _package import PACKAGE, ROOT

catalog = importlib.import_module(f"{PACKAGE}.comfy_compat.catalog")


def main(dest: Path) -> None:
    dest.mkdir(parents=True, exist_ok=True)
    for pack in catalog.load_packs(PACKAGE, ROOT / "compat"):
        target = dest / pack.upstream.repo.rstrip("/").split("/")[-1].removesuffix(".git")
        if not target.exists():
            subprocess.run(["git", "init", "--quiet", str(target)], check=True)
            subprocess.run(["git", "-C", str(target), "remote", "add", "origin", pack.upstream.repo], check=True)
        subprocess.run(["git", "-C", str(target), "fetch", "--quiet", "--depth", "1", "origin",
                        pack.upstream.base_commit], check=True)
        subprocess.run(["git", "-C", str(target), "checkout", "--quiet", "--force", "FETCH_HEAD"], check=True)


if __name__ == "__main__":
    main(Path(sys.argv[1]))
