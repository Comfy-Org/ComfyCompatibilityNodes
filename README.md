# DIRK5 pack-clone diffs (saved before disk cleanup, 10 Dec 2026)

This branch is an archive and has no code history. For each local clone of a third-party pack under `dirk5/upstream`, `dirk5/packs` and `dirk5/staging`, it holds:
- `HEAD.txt`: the commit the clone was at, and its origin;
- `worktree.diff`: uncommitted edits;
- `commits/`: local commits as `git format-patch` files, where any exist.

`loose/` holds the patch files that were kept outside any repo. The upstream fixes we ship live in each `compat/<pack>/upstream.patch` on the `compat/*` branches. This archive only keeps the working state.
