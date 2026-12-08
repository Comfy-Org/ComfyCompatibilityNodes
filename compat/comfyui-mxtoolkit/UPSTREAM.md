# ComfyUI-mxToolkit: upstream fix

| | |
| --- | --- |
| Issue | NC-01 (FRONT-4441): the slider is painted in `onDrawForeground`, which Nodes 2.0 never calls, so the node shows no slider |
| Patch | `upstream.patch`, authored by Comfy Compatibility <compat@comfy.org> (not prepared yet; DIRK4) |
| Upstream base commit | `7f7a0e584f12078a1c589645d866ae96bad0cc35` (0.9.92) |
| State | not prepared yet |

`mxSlider (Compat)` is a stub for now. It runs mxSlider's own `main` with the plain `Xi` / `Xf` / `isfloatX` widgets, which Nodes 2.0 renders natively. DIRK4 replaces it with the real Nodes 2.0 slider (a DOM widget in `web/`) and writes `upstream.patch`.

## How the compat node retires
`broken_signature` reads `js/Slider.js`. Once `onDrawForeground =` is gone there, and the file still handles `nodeData.name === "mxSlider"`, the compat node is deprecated and users are offered the swap back.

We only prepare this patch. Nobody opens PRs, issues or forks on the upstream repo.
