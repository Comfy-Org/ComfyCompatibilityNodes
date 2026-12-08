# ComfyUI-mxToolkit: upstream fix

The issue, patch, base commit and state are in `PACK` (`__init__.py`) and [PATCHES.md](../../PATCHES.md).

## What the author should change
Draw the slider as a DOM widget instead of in `onDrawForeground`, which Nodes 2.0 never calls.

`mxSlider (Compat)` is a stub for now. It runs mxSlider's own `main` with the plain `Xi` / `Xf` / `isfloatX` widgets, which Nodes 2.0 renders natively. The real Nodes 2.0 slider and `upstream.patch` come next.

We only prepare this patch. Nobody opens PRs, issues or forks on the upstream repo.
