# ComfyUI-mxToolkit: upstream fix

Pinned commit: version 0.9.92 (the acceptance pack set).

Status: stub. `mxSlider (Compat)` currently runs mxSlider's own `main` with the plain
`Xi` / `Xf` / `isfloatX` widgets, which Nodes 2.0 renders natively. DIRK4 replaces this with
the real Nodes 2.0 slider (a DOM widget in `web/`) and writes `upstream.patch`.

When the author ships the fix, set `fixed_in` in `__init__.py` to that release. From then on,
`mxSlider (Compat)` is deprecated and users are offered the swap back to `mxSlider`.
