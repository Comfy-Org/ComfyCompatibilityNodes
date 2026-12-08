"""Export a fix made in a local clone of an original pack as the folder's upstream.patch."""
from __future__ import annotations

import subprocess
from pathlib import Path

from .declarations import PATCH_AUTHOR


def _git(checkout: Path, *args: str) -> bytes:
    result = subprocess.run(["git", "-C", str(checkout), *args], capture_output=True)
    if result.returncode:
        raise RuntimeError(f"git {' '.join(args)} failed: {result.stderr.decode(errors='replace').strip()}")
    return result.stdout


def write_patch(checkout: Path, base_commit: str, subject: str, destination: Path) -> None:
    """Write the work-tree fix as a PATCH_AUTHOR format-patch and reset to base_commit; on failure, unstage it."""
    if _git(checkout, "rev-parse", "HEAD").decode().strip() != base_commit:
        raise ValueError(f"{checkout} must be checked out at {base_commit}")
    name, email = PATCH_AUTHOR.removesuffix(">").split(" <")
    try:
        _git(checkout, "add", "-A")
        identity = ("-c", f"user.name={name}", "-c", f"user.email={email}", "-c", "commit.gpgsign=false")
        _git(checkout, *identity, "commit", "--quiet", f"--author={PATCH_AUTHOR}", "-m", subject)
        destination.write_bytes(_git(checkout, "format-patch", "--stdout", "--no-from", "--no-signature", base_commit))
    except BaseException:
        _git(checkout, "reset", "--quiet", "--mixed", base_commit)
        raise
    _git(checkout, "reset", "--quiet", "--hard", base_commit)
