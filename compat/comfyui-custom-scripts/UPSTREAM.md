# ComfyUI-Custom-Scripts: upstream fix

Base commit: 609f3afaa74b2f88ef9ce8d939626065e3247469 (version 1.2.5). It is both the upstream default branch head and the acceptance pin. State: prepared.

## What breaks on Nodes 2.0
- **Math Expression** (`MathExpression|pysssss`, NC-01): the result is painted in `onDrawForeground`, which Nodes 2.0 never calls. On Nodes 2.0 the node never shows its result.
- **Preset Text** (`PresetText|pysssss`, NC-10): a missing preset is shown by painting the widgets red in a `LGraphCanvas.prototype.drawNodeWidgets` override. Nodes 2.0 draws widgets as page elements, so the node gives no warning. The queue error is still raised.
- **Workflow Image export** (NC-16): the canvas menu exporter repaints the graph onto its own canvas. On Nodes 2.0 the nodes are page elements, so the exported image has no nodes in it.

## What the author should change
The patch is `upstream.patch`:

- `mathExpression.js`: show the result in a `<div>` DOM widget (`getMinHeight: 16`, `serialize = false`) and set its text in `onExecuted`. The `onDrawForeground` override is removed. Saved `widgets_values` are unchanged.
- `presetText.js`: on Nodes 2.0, colour the node red (`bgcolor`) while its preset is missing, and restore the colour when the preset is found. `onSerialize` writes the original colour, so the warning is never saved in the workflow. The classic widget colouring is unchanged.
- `workflowImage.js`: on Nodes 2.0, Export → png runs the core `Comfy.ExportWorkflowImage` command, which captures the node elements and embeds the workflow. The other formats are shown as a disabled entry, because they need the classic renderer.

## SKIPs
Preset Text and Workflow Image export are SKIP: no compat item is provided, only the fix in `upstream.patch`. Math Expression has the compat node `MathExpression|pysssss (Compat)`, whose `web/math_expression.js` is the patched `mathExpression.js` keyed on the compat type only.

## Evidence
Frontend main d1983d5710, both renderers:

| Setup | Result |
|---|---|
| Pinned original + compat node (`compat.customScripts.spec.ts`, Math Expression (Compat)) | 2/2 pass |
| Patched original, no compat pack (`packs.customScripts.spec.ts`, Math Expression, Preset Text, Workflow Image export) | 5/6 pass. Workflow Image export on Nodes 2.0 fails only because the spec expects the pack exporter: the core exporter asks for a filename and embeds the workflow as `iTXt`, not `tEXt`. With those two changes (`compat.customScripts.spec.ts`), export passes 2/2, and the Preset Text colour is kept out of the saved workflow 2/2. |
| Unpatched original, no compat pack | Math Expression, Preset Text and Workflow Image export fail on Nodes 2.0, pass on classic |
