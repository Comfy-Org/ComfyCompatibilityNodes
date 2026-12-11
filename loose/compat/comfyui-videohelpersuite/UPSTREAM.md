# VideoHelperSuite on Nodes 2.0: node help

Pinned commit: `4d907bee61e92c2e65af3bd6383a4e4d356126d1` (1.7.9).
Decision: **SKIP** (no replacement node). Apply `upstream.patch`.

## What users see

On Nodes 2.0 the "?" button VHS draws in the title bar of every `VHS_*` node
is missing, so the VHS help popup can't be opened. Nodes 2.0 does not call
`onDrawForeground` and does not route title clicks to `onMouseDown`.

## Why no replacement node

Nodes 2.0 already has node help. The node's **Info** tab (selection toolbox
"Node Info" button, or the right side panel) and the Node Library help page
render `/extensions/<pack>/docs/<NodeName>.md`, falling back to the
one-line description. VHS keeps its full docs as HTML in Python
`DESCRIPTION`, and `VHS.core.js` shortens the copy the frontend sees to one
line, so the native help shows only that line today.

## The change

- `videohelpersuite/documentation.py`: `as_markdown()` renders each entry of
  `descriptions` as markdown, and `write_markdown_docs()` writes
  `web/docs/<node>.md`.
- `scripts/generate_docs.py`: regenerates the files. Run it after editing
  `documentation.py`.
- `web/docs/*.md`: the 37 generated pages. They are committed because packs
  can be installed read-only (Comfy Cloud).

The "?" popup and its JS are unchanged, so classic behaves exactly as before.
The three `VHS_Select{Images,Latents,Masks}` nodes set `DESCRIPTION` directly
and are not in `descriptions`; they keep the plain-text fallback.

## Verified

Nodes 2.0, ComfyUI_frontend acceptance branch `d0052fb2ff`: Load Video →
Node Info shows the full VHS docs (inputs, outputs, widget help). Without
the patch the Info tab shows only "Loads a video from the input folder" and
"-" for every input.
