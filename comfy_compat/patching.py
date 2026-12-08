"""Export a fix made in a local clone of an original pack as the folder's upstream.patch.

The commit is built with plumbing, so no commit hook runs and HEAD never moves. The identity comes from PATCH_AUTHOR and
every format-patch setting that changes who wrote the patch, what it says or whether it applies is pinned by a flag,
so the developer's git config only decides what counts as a change, exactly as it did when they made the fix.
"""
from __future__ import annotations

import os
import shutil
import subprocess
import tempfile
from collections.abc import Callable
from pathlib import Path

from .declarations import PATCH_AUTHOR

FORMAT_ONLY_THE_FIX = (
    "--no-from", "--no-signature", "--no-signoff", "--no-thread", "--no-add-header", "--no-attach",
    "--no-cover-letter", "--no-numbered", "--no-base", "--subject-prefix=PATCH",
    "--src-prefix=a/", "--dst-prefix=b/", "--unified=3",
)

Git = Callable[..., bytes]


def _git_for(checkout: Path) -> Git:
    """Run git in checkout as PATCH_AUTHOR, ignoring any repository or diff options exported in the environment."""
    exported = subprocess.run(["git", "rev-parse", "--local-env-vars"], capture_output=True, check=True)
    ignored = {*exported.stdout.decode().split(), "GIT_DIFF_OPTS"}
    name, email = PATCH_AUTHOR.removesuffix(">").split(" <")
    env = {key: value for key, value in os.environ.items() if key not in ignored}
    env |= {
        "GIT_AUTHOR_NAME": name, "GIT_AUTHOR_EMAIL": email, "GIT_COMMITTER_NAME": name, "GIT_COMMITTER_EMAIL": email,
    }

    def git(*args: str, index: Path | None = None) -> bytes:
        index_env = {} if index is None else {"GIT_INDEX_FILE": str(index)}
        result = subprocess.run(["git", "-C", str(checkout), *args], capture_output=True, env=env | index_env)
        if result.returncode:
            reason = (result.stderr or result.stdout).decode(errors="replace").strip()
            raise RuntimeError(f"git {' '.join(args)} failed: {reason}")
        return result.stdout

    return git


def _line(git: Git, *args: str, index: Path | None = None) -> str:
    return git(*args, index=index).decode().strip()


def _commit_the_fix(git: Git, checkout: Path, base_commit: str, subject: str) -> str:
    """Commit every tracked change in the work tree onto base_commit, leaving HEAD and the index alone."""
    with tempfile.TemporaryDirectory() as scratch:
        index = Path(scratch) / "index"
        shutil.copy2(checkout / _line(git, "rev-parse", "--git-path", "index"), index)
        git("add", "--update", index=index)
        tree = _line(git, "write-tree", index=index)
    if tree == _line(git, "rev-parse", f"{base_commit}^{{tree}}"):
        raise ValueError(f"{checkout} has no fix: its tracked files match {base_commit}")
    return _line(git, "commit-tree", tree, "-p", base_commit, "-m", subject)


def write_patch(checkout: Path, base_commit: str, subject: str, destination: Path) -> None:
    """Write the clone's fix as a PATCH_AUTHOR format-patch, then reset the clone to base_commit.

    The fix is every change to a tracked file; mark a new file with `git add -N` to include it. Untracked files
    are refused rather than guessed at. Until the patch is written, the clone is left exactly as it was.
    """
    git = _git_for(checkout)
    if _line(git, "rev-parse", "--show-prefix"):
        raise ValueError(f"{checkout} must be the top folder of the clone")
    if _line(git, "rev-parse", "HEAD") != base_commit:
        raise ValueError(f"{checkout} must be checked out at {base_commit}")
    untracked = git("ls-files", "--others", "--exclude-standard").decode().splitlines()
    if untracked:
        raise ValueError(f"{checkout} has untracked files; delete them or mark new files with git add -N: {untracked}")
    commit = _commit_the_fix(git, checkout, base_commit, subject)
    destination.write_bytes(git("format-patch", "--stdout", *FORMAT_ONLY_THE_FIX, f"{base_commit}..{commit}"))
    git("reset", "--quiet", "--hard", base_commit)
