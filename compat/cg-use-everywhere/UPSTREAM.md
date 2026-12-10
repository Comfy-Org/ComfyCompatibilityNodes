# cg-use-everywhere: upstream fix

Base commit: c598ea8287d605b7798e2aa1f5e7ed5c3116f8c8 (upstream default branch, version 8.0.2). State: prepared.

The acceptance suite pins ffc99037eea8eac4d4ad20bb72a12a87740279a9. That version listens for double clicks on the whole Nodes 2.0 node element and skips only the title bar. 8.0.2 listens on each body child `<div>` except `.lg-node-widgets`, which still includes the slot rows.

## What breaks on Nodes 2.0
On a Use Everywhere node, double-clicking an input slot to rename it opens the restrictions editor instead (NC-18). The pack's own DOM `click` listeners in `js/ue_nodes2.js` see the slot double-click.

## What the author should change
On Nodes 2.0, open the restrictions editor from the node's `onDblClick` callback, which Nodes 2.0 calls for double clicks on the node body but not on slots or widgets. Skip `pos[1] < 0` (the title), as the classic path does. Delete the DOM `click` listeners that the callback replaces, so the pack no longer depends on the frontend's element structure. The patch is the first commit of `upstream.patch`: +5 / -18 lines.

The patch depends on frontend PR Comfy-Org/ComfyUI_frontend#25156 (FRONT-4481, NC-18). On frontend main, a slot-label double-click still reaches `onDblClick`, because the slot label replaces itself with its editor before the event reaches the node. With that fix, `onDblClick` no longer sees slot double-clicks.

No compat node is provided: the fix is the upstream patch plus the frontend fix.

## Errors raised while a prompt is built
While a prompt is queued, `call_function_with_modified_graph` in `js/use_everywhere_graph_analysis.js` wraps the frontend's `app.graphToPrompt`. It logs any error and returns `undefined`. So a node's queue-time error never reaches the frontend, for example Custom-Scripts Preset Text's "Preset text '…' not found". The queue then fails on the undefined prompt, and the frontend can mark the failing node (FRONT-5176) but can't show its message.

The second patch commit restores the graphs as before, then rethrows the error. It touches 3 lines and depends on nothing in the frontend.

## Evidence
Frontend main d1983d5710, `packs.useeverywhere.spec.ts` and a local check that a body double-click still opens the editor and a title double-click edits the title:

| Setup | Result |
|---|---|
| Base commit + `upstream.patch` | Body double-click opens the restrictions editor; title double-click edits the title without it. The Nodes 2.0 slot rename fails 3/3 until the frontend fix lands. |
| Base commit, unpatched | Nodes 2.0 rename fails ("slot label editor" not visible) |
| Base commit + `upstream.patch`, frontend #25156 (d39d92aa4b) | 6/6 pass, including the Nodes 2.0 slot rename; on frontend main the same run gives 5/6 (the Nodes 2.0 rename fails) |
