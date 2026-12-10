# comfyui-mixlab-nodes: upstream fix

Base commit: e8c9ff55c78da92ed8dc06c3943d7a149f7111a3 (upstream default branch). State: prepared.

The acceptance suite pins c5392aa237. The two files the patch touches, `web/javascript/layer_mixlab.js` and `web/javascript/image_mixlab.js`, are identical at the pin and at the base commit.

## What breaks on Nodes 2.0
Grid Input's "Add Box / Set Box / Upload JSON" controls and SVG Image's upload field are page elements positioned from the canvas transform inside `widget.draw` (NC-11). Nodes 2.0 never calls that draw, so the controls sit near the page corner and don't follow the node.

## What the author should change
Add each control as a DOM widget (`node.addDOMWidget`), with a declared minimum height: 36 px for Grid Input's buttons, 88 px for SVG Image's upload and preview. The frontend then places it on both the classic canvas and Nodes 2.0, so there is one implementation and no renderer check. The patch is `upstream.patch`.

The Mixlab node-id badge is not part of this patch. It draws in `onDrawForeground`, which frontend #24558 renders on Nodes 2.0.

## Compat nodes
`GridInput (Compat)` and `SvgImage (Compat)` run the original Python nodes. Their code in `web/comfyui-mixlab-nodes/` is derived from the pack (MIT, see `web/comfyui-mixlab-nodes/LICENSE`) and acts only on the compat types.

## Evidence
Frontend main d1983d5710, `packs.mixlab.spec.ts` overlay checks and the local `compat.mixlab.spec.ts`:

| Setup | Classic | Nodes 2.0 |
|---|---|---|
| Pinned original + compat nodes | 2/2 pass | 2/2 pass |
| Base commit + `upstream.patch`, no compat pack | 2/2 pass | 2/2 pass |
| Base commit, unpatched | Grid Input fails | 2/2 fail |
