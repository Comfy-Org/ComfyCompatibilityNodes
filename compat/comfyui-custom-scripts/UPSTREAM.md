# ComfyUI-Custom-Scripts: upstream fix

Base commit: 609f3afaa74b2f88ef9ce8d939626065e3247469 (version 1.2.5). It is both the upstream default branch head and the acceptance pin. State: prepared.

## What breaks on Nodes 2.0
**Workflow Image export** (NC-16): the canvas menu exporter repaints the graph onto its own canvas. On Nodes 2.0 the nodes are page elements, so the exported image has no nodes in it.

**Autocomplete** (NC-09): the word popup attaches to the classic textarea of each multiline text input. Nodes 2.0 shows its own textarea instead, so typing in a prompt offers no words.

## What the author should change
In `workflowImage.js`, on Nodes 2.0, Export → png runs the core `Comfy.ExportWorkflowImage` command through the public command API. That command captures the node elements and embeds the workflow. Export → png (no embedded workflow) runs the same command with `{ metadata: { embedWorkflow: false } }` (frontend `benjcooley/export-workflow-image-without-workflow`; an older frontend ignores the option and embeds the workflow). The other formats are shown as a disabled entry. The pack's exporter paints the classic canvas, so the renderer check is needed: there is no single implementation that serves both.

In `autocompleter.js`, the extension also declares a `text-completion` widget augmentation, the frontend's declarative completion API. It targets, on Nodes 2.0 only, the same inputs that get a textarea popup, and offers the same words with the same separator, including an input's own words and groups. `common/autocomplete.js` turns the filter and the inserted text into statics (`filterWords`, `insertText`) that the popup and the new `suggest` share. On the classic canvas the frontend would show its list next to the pack's popup, which is why the augmentation targets Nodes 2.0 only.

Both fixes are in `upstream.patch`.

## SKIPs and items handled elsewhere
- **Workflow Image export**: SKIP. The core exporter is the equivalent, and no compat node is provided.
- **Math Expression** (NC-01): no patch. Its `onDrawForeground` readout is drawn on Nodes 2.0 by frontend #24558.
- **Preset Text missing-preset warning** (NC-10): SKIP, no patch. Nodes 2.0 has no frontend API for a node warning state yet; the queue error still names the missing preset.
- **Autocomplete** (NC-09): the augmentation needs frontend #23413 (draft) and the completion items and options stacked on it (`{ label, insert }` results, `textAfter`, `delimiters`, `minQueryLength`). Don't send this patch until they are released. Until the pack carries the fix, this pack's global module `web/global/comfyui-custom-scripts.js` offers the same words, and it stands down once the pack declares its own augmentations. The frontend list can't yet show the pack's hint, priority and value pills, accept on Tab, move the caret by a word's `caretOffset`, open the info dialogs, or show more than 8 words. Those wait on frontend API additions.

## Evidence
Frontend main d1983d5710, `packs.customScripts.spec.ts` export test and the local `compat.customScripts.spec.ts`:

| Setup | Classic | Nodes 2.0 |
|---|---|---|
| Base commit + `upstream.patch`, no compat pack | pass | pass with the adapted test (core exporter: filename dialog, workflow in `iTXt`) |
| Base commit, unpatched | pass | fail (0 node pixels in the exported image) |
