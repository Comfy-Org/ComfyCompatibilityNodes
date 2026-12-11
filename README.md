# DIRK2 pack-clone diffs (archived before disk cleanup, 10 Dec 2026)

HEADS.tsv lists every pack clone under DIRK2's acceptance harness: path, upstream URL, the commit it was checked out at, and how many tracked files it changed.
Each `<pack>.diff` is the uncommitted change in that clone (header line: upstream commit and URL). They are acceptance-harness stubs only (import-light `__init__.py`, install hooks turned off), not compat fixes; compat fixes live in compat/<pack id>/upstream.patch on the compat branches.
Restore: clone the URL, check out the commit, `git apply <pack>.diff`.
