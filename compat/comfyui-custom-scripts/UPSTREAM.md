# ComfyUI-Custom-Scripts: upstream fix

Base commit: 609f3afaa74b2f88ef9ce8d939626065e3247469 (version 1.2.5). It is both the upstream default branch head and the acceptance pin. State: prepared.

## What breaks on Nodes 2.0
**Workflow Image export** (NC-16): the canvas menu exporter repaints the graph onto its own canvas. On Nodes 2.0 the nodes are page elements, so the exported image has no nodes in it.

## What the author should change
In `workflowImage.js`, on Nodes 2.0, Export → png runs the core `Comfy.ExportWorkflowImage` command through the public command API. That command captures the node elements and embeds the workflow. The other formats are shown as a disabled entry. The pack's exporter paints the classic canvas, so the renderer check is needed: there is no single implementation that serves both. The patch is `upstream.patch`.

## SKIPs and items handled elsewhere
- **Workflow Image export**: SKIP. The core exporter is the equivalent, and no compat item is provided.
- **Math Expression** (NC-01): no patch. Its `onDrawForeground` readout is drawn on Nodes 2.0 by frontend #24558.
- **Preset Text missing-preset warning** (NC-10): SKIP, no patch. Nodes 2.0 has no frontend API for a node warning state yet; the queue error still names the missing preset.
- **Autocomplete** (NC-09): the fix registers a `text-completion` widget augmentation. It depends on frontend #23413 (draft), so it is not in this patch yet.

## Evidence
Frontend main d1983d5710, `packs.customScripts.spec.ts` export test and the local `compat.customScripts.spec.ts`:

| Setup | Classic | Nodes 2.0 |
|---|---|---|
| Base commit + `upstream.patch`, no compat pack | pass | pass with the adapted test (core exporter: filename dialog, workflow in `iTXt`) |
| Base commit, unpatched | pass | fail (0 node pixels in the exported image) |
