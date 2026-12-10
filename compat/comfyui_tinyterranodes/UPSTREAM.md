# ComfyUI_tinyterraNodes: upstream fix

The issue, patch, base commit and state are in `PACK` (`__init__.py`) and [PATCHES.md](../../PATCHES.md). Base commit: 15411635b1d49794372e730091654521e3155dce, the acceptance pin.

## What breaks on Nodes 2.0
`js/ttNxyPlotAdv.js` (`dropdownCreator`) completes the advanced xyPlot's `x_plot`, `y_plot` and `z_plot` boxes: node ids, widget names and widget values from the graph, and "Add Plot Line". It listens for `input` and `mouseup` on `widget.inputEl`. Nodes 2.0 shows its own textarea, not `inputEl`, so a click or a keystroke in a plot box opens nothing (FRONT-5123, differentResponse: on classic the click opens the pack's menu).

## What the author should change
The upstream patch is not prepared yet.

## The stand-in
`ttN advanced xyPlot (Compat)` ("advanced xyPlot (compatible)") has the original's inputs and outputs. `web/comfyui_tinyterranodes/xy_plot_adv.js` registers the same provider through `scopedExtension`, for the stand-in's plot boxes only, on both renderers. The pack's dropdown attaches only to nodes titled `advanced xyPlot`, so it never attaches to the stand-in. The provider is a port of the pack's code in `xy_plot_completion.js` (GPL-3.0, LICENSE copied). It adds no listeners.

### Execution
`ttNpy/ttNexecutor.py:237` runs a `class_type` of `"ttN advanced xyPlot"` as `ttN_Plotting` (`ttNexecutor.py:185`), whose `plot` returns `(None,)`. Every other type runs its registered class (`ttNexecutor.py:240`). A sampler with `adv_xyPlot` (`tinyterraNodes.py:1445`, `1932`, `2529`; `ttN advPlot images` at `2685`) plots in its own `xyExecutor`. It keeps itself and every node upstream of it, the xyPlot node included (`tinyterraNodes.py:588`, `679`), and executes that prompt once per point (`tinyterraNodes.py:783`, `ttNexecutor.py:253`). The fake class makes the sampler see `adv_xyPlot=None` in those runs, so it samples instead of plotting again.

A plain delegate would run the real `plot` in those runs. The inner sampler would then start another plot, which starts another, until Python's recursion limit. The executor reports that as a node error (`ttNexecutor.py:281`) and re-raises it (`ttNexecutor.py:443`), so the outer sampler fails and nothing is plotted.

The stand-in uses `CompatNode(run=...)` instead. When ComfyUI executes it, the executing node (`comfy_execution.utils.get_executing_context()`) is the stand-in itself, and it runs the original `plot`. Inside a plotting run the executing node is the sampler, because `xyExecutor` runs nodes inside the sampler's own call. There the stand-in returns `(None,)`, as `ttN_Plotting` does. Prompts and plot results are therefore the same as the original's, with `class_type` `ttN advanced xyPlot (Compat)`. The executor is not patched.

### What differs when the stand-in replaces the original
- Advanced plot helpers: `findUpstreamXYPlot` (`ttNxyPlotAdv.js:579`) looks for a node titled `advanced xyPlot`. An `advPlot range`, `advPlot string` or `advPlot combo` wired into a stand-in therefore never fills its `node` list from the stand-in's plot node.
- Embedding autocomplete: `ttNembedAC.js:283` skips nodes titled `advanced xyPlot`. On classic, the stand-in's plot boxes get ttN's `embedding:`, `<lora:` and `__` autocomplete, which the original's don't.
- Templates: the "xyPlot" and "Pipe xyPlot" groups in ttN's canvas menu (`ttN.js:495`, `ttN.js:527`) add the original type.
- Listing: `_recursiveGetInputIDs` and the menu skip the original's type and title (`ttNxyPlotAdv.js:90`, `125`). An original's menu whose plot node has a stand-in upstream lists that stand-in. The stand-in's own provider skips both types.
- Version check: `ttN.js:674` treats any type starting with `ttN`, so it covers the stand-in too. Its hidden `ttNnodeVersion` is the original's, so nothing changes.

## How the completion differs from the pack's dropdown
These apply to the stand-in on both renderers.
- One flat list at the caret, at most 8 items (the frontend's limit), instead of nested Add Plot Line / node / widget / value folders at the box's corner. A full point takes three picks (node, widget, value). Each pick closes the list. A click or a keystroke opens the next one.
- The first item is preselected, so Enter picks it. In the dropdown nothing is selected until an arrow key is pressed, and Enter types a newline. Up and Down move. There are no Left and Right folder keys. The wheel closes the list instead of scrolling it.
- The list opens only:
  - in an empty box;
  - inside an open `[` that starts on the caret's line;
  - after `<` at the start of a line.

  The dropdown opens its full menu on every click or keystroke outside an expression, and inside a malformed one, such as `[5:steps=` with no quote. A blank line or plain text in a filled box opens nothing, so Enter there still types a newline.
- Add Plot Line replaces the typed `<` on the caret's line. The dropdown always appends at the end of the box. Numbering is the same: the last axis plus 1, or 1 in an empty box. Neither offers it in a filled box with no numbered axis.
- From the dropdown's top menu, a value is written as a whole point on the caret's line if it is blank, or else on a new line below it. The list builds the point at the caret instead.
- Text after the caret is kept. The dropdown replaces it up to the next `]` (values), `=` (widgets) or `:` (nodes). The list only leaves out closing text already right after the caret.
- In the value list, Random Seed writes a random seed in the widget's range, as the dropdown's top menu does. The dropdown's value list writes the literal text `Random Seed`.
- With nothing connected, the dropdown shows "Connect to advanced xyPlot for options". The list has no such hint, because an item must insert text. It shows only Add Plot Line.
- The frontend's expanded text editor offers nothing, because the focused textarea there belongs to no node.
- The stand-in looks nodes up in the xyPlot's own graph. The pack uses the root graph for some lookups, so inside a subgraph they can list the wrong nodes or none.

## Evidence
Pending browser run. Unit tests: `tests/web/xyPlotCompletion.test.mjs` (provider) and `tests/test_comfyui_tinyterranodes.py` (stand-in execution).

We only prepare this patch. Nothing in this repo contacts the upstream repo; `sent` means a person sent it to the author from an official Comfy account.
