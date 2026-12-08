"""Export a fix made in a local clone of an original pack as the folder's upstream.patch."""
from __future__ import annotations

import subprocess
from pathlib import Path

from .declarations import PATCH_AUTHOR


def _git(checkout: Path, *args: str) -> str:
    return subprocess.run(["git", "-C", str(checkout), *args], check=True, capture_output=True, text=True).stdout


def write_patch(checkout: Path, base_commit: str, subject: str, destination: Path) -> None:
    """Write the work-tree fix as a PATCH_AUTHOR format-patch and reset to base_commit; on failure, unstage it."""
    if _git(checkout, "rev-parse", "HEAD").strip() != base_commit:
        raise ValueError(f"{checkout} must be checked out at {base_commit}")
    name, email = PATCH_AUTHOR.removesuffix(">").split(" <")
    try:
        _git(checkout, "add", "-A")
        _git(checkout, "-c", f"user.name={name}", "-c", f"user.email={email}", "commit", "--quiet", "-m", subject)
        destination.write_text(_git(checkout, "format-patch", "--stdout", base_commit))
    except BaseException:
        _git(checkout, "reset", "--quiet", "--mixed", base_commit)
        raise
    _git(checkout, "reset", "--quiet", "--hard", base_commit)
