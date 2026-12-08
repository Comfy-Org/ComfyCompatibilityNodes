# cg-use-everywhere: upstream fix

Base commit: c598ea8287d605b7798e2aa1f5e7ed5c3116f8c8 (upstream default branch, version 8.0.2). State: prepared.

The acceptance suite pins ffc99037eea8eac4d4ad20bb72a12a87740279a9. That version listens for double clicks on the whole Nodes 2.0 node element and skips only the title bar. 8.0.2 listens on each body child `<div>` except `.lg-node-widgets`, which still includes the slot rows.

## What breaks on Nodes 2.0
On a Use Everywhere node, double-clicking an input slot to rename it opens the restrictions editor instead (NC-18). Nodes 2.0 already keeps slot and widget double clicks away from `node.onDblClick` (frontend #24164). The pack's own `click` listener in `js/ue_nodes2.js` still sees them.

## What the author should change
In the body `click` listener in `addMouseEvents`, return early when the click lands on a slot or widget row (`.lg-slot, .lg-node-widget`). Double clicks elsewhere on the node body still open the restrictions editor. The patch is `upstream.patch`.

## Compat extension
`slot-double-click` stops the click at the slot or widget row on Use Everywhere nodes when Nodes 2.0 is enabled. It changes no workflows. With the patched pack installed it has no effect, because the pack's listener already ignores those rows.

## Evidence
Frontend main d1983d5710, `packs.useeverywhere.spec.ts`:

| Setup | Result |
|---|---|
| Pinned original + compat extension | 4/4 pass, both renderers |
| Pinned original, no extension | Nodes 2.0 rename fails ("slot label editor" not visible) |
| Upstream 8.0.2 + `upstream.patch`, no compat pack | 4/4 pass, both renderers |
| Upstream 8.0.2, unpatched | Nodes 2.0 rename fails ("slot label editor" not visible) |
