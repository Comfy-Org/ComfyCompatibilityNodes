# DIRK4 working-state archive (saved before disk cleanup, 10–11 Dec 2026)

This branch is an archive and has no code history.

## Third-party pack clones

One folder per local clone under `dirk4/upstream`, `dirk4/work`, `dirk4/patched` and `dirk4/src-untrusted`, named after its path with `/` as `__`:

- `HEAD.txt`: the commit the clone was at, its origin, its git dir and recent commits;
- `worktree.diff`: uncommitted edits (`git diff --binary HEAD`), where any exist;
- `commits/`: our local commits (author Comfy Compatibility) as `git format-patch` files, where any exist. The clones are shallow, so upstream's own tip commits also looked local; those are public upstream history and are left out, and `HEAD.txt` names them;
- `untracked.txt` and `untracked/`: untracked files, where any exist.

The upstream fixes we ship are each `compat/<pack>/upstream.patch` on the `compat/*` branches. This archive only keeps the working state.

## loose/

- `frontend-bundles/`: Comfy-Org/ComfyUI_frontend commits that the repo's pre-push hook (knip, dependency-cruiser, fallow audit) refused to push as archive branches. Each `.bundle` restores the named branches with `git fetch <bundle> 'refs/heads/*:refs/heads/*'` in a ComfyUI_frontend clone. The `*-patches/` folders hold the same commits as `git format-patch` files.
  - `suite53-runA9-runA8-runA7b.bundle`: one line of history, runA7b 2e2fb14514 → runA8 a709fdaccf → runA9 aae2026d62 → suite53 53b9bcfe77;
  - `runA7-29608cb1d2.bundle`;
  - `integration12-2e8085f49a.bundle`: frontend build 12.
- `frontend-<worktree>-worktree.diff`: uncommitted edits in frontend worktrees, without `pnpm-lock.yaml`.
- `acceptance-untracked-specs/`: untracked probe specs from `dirk-dirk4-acceptance`.
- `probes/`: the probe specs from `dirk4/probes`.
- `scripts/`: the run and queue scripts from `dirk4/scripts`.
