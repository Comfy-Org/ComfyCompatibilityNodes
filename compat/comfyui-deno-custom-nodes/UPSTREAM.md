# deno-custom-nodes: upstream fix

Base commit: e5b4fe12eddd114164b74e1898f6d7150ee34762 (version 0.7.129), the acceptance pin. State: prepared.

## What breaks
**(Deno) Resize Box** (`DenoResolutionSetup`): in Preset Ratio and Keep Input Ratio modes the node hides `width` and `height` by setting their type to `converted-widget` and their `computeSize` to `[0, -4]`, without setting `hidden`. The classic canvas collapses those rows. Nodes 2.0 treats a widget as hidden only through `hidden`, so it still gives each one a socket row, and the node is about 50 px taller than on the classic canvas, with two empty rows between `megapixels` and `divisible_by`.

## What the author should change
Set `widget.hidden = true` whenever `toggleWidget` hides a widget, and restore the previous value when it shows it again. Before this change, only the crop widgets, which use the hard hide, set `hidden`. The patch is `upstream.patch` (`web/js/deno_res_helper.js`, 3 lines moved). The type and `computeSize` changes stay as they were, so the classic canvas is unchanged.

There is no stand-in: the pinned pack's other Resize Box rows pass on Nodes 2.0 with frontend #24558, so this folder carries only the patch. In Run A the row is punted as patch-only; Run B proves it.

## Evidence
Integration frontend build 4 (`7720e37aed`), pack at the pin with `upstream.patch` applied:
- `packs.deno.spec.ts`: 14/14 on classic and Nodes 2.0, including "Resize Box keeps the size widgets it hides in Preset Ratio mode out of the layout". Unpatched, that row measures 168 px from `mode` to `interpolation` against a limit of 150.
- On Nodes 2.0, `width` and `height` have no row in Preset Ratio, get their rows back in Manual Input, and lose them again on switching back.
