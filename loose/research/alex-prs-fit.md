# Open DrJKL / AustinMroz PRs vs. five custom-node needs (Nodes 2.0, pack-only patches)

Sources: `gh pr view/diff` on Comfy-Org/ComfyUI_frontend (read 2026-12-08), `gh api .../contents` on main, and the local checkout
`/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-acceptance` (26 commits ahead of main; every main claim below was re-checked via `gh api`).
Pack sources: `~/comfy/ComfyUI/custom_nodes/ComfyUI-mxToolkit.disabled`, `~/comfy/v4-realpack/packs-popular/ComfyUI-Easy-Use`.

## 1. mxSlider (one value; widgets `Xi` INT, `Xf` FLOAT, `isfloatX`; properties min/max/step/decimals/snap)

### PR #23187 "expose shared number controls for extension widgets" (DrJKL, draft). Fit: NO for a slider. PARTIAL for a number field.
What the diff adds:
- `createNumberInput(options: NumberInputOptions)` is exported from `src/scripts/widgets.ts`, so packs can import it from `/scripts/widgets.js`. It returns
  `{ element, mount(), update(partial), edit(), destroy() }`. `element` is a `<div>` holding a Vue `ScrubableNumberInput` plus a `WidgetLayoutFieldLabel`. The pack puts that element inside `node.addDOMWidget(...)`.
- `NumberInputOptions = { name, value, onInteraction, action?: {icon:'reset'|'disable', label, onClick, disabled?}, annotation?, disabled?, displayValue?, unit? }`.
- `NumberInputInteraction = {kind:'text', value:string} | {kind:'step', delta:number} | {kind:'drag', delta:number}`.
- New DOM widget option `callbackOnSet?: boolean`. When it is `false`, writing `widget.value = x` no longer calls `widget.callback`.
- The options have no `min`, `max`, `step` or `precision`. The extension applies the bounds itself in `onInteraction` and then calls `update({value})`.
- It renders a scrub/stepper text field (−/+ buttons plus a horizontal drag). It does not render a slider track.

How a pack would use it:
```js
const c = createNumberInput({ name: 'X', value, onInteraction: i => { /* clamp/snap with props */ c.update({ value: v }) } })
node.addDOMWidget('X_ui', 'mx-number', c.element, { getValue, setValue, callbackOnSet: false })
```

### Core slider on main. Fit: YES. This is the official path today and needs no PR.
- `widgetRegistry.ts` maps the `'slider'` and `'gradientslider'` widget types to `WidgetInputNumber`.
- `WidgetInputNumber.vue` switches on `widgetType(widgetId)`: `'slider'` gives `WidgetInputNumberSlider`, which is a design-system `Slider` plus a `NumberField`.
- The slider reads `options.min`, `options.max` and `options.precision`. Its step comes from `useNumberStepCalculation`: `step2` if set, otherwise `step/10` when `step > 10`, otherwise derived from `precision`.
- Core INT/FLOAT inputs get the slider type when the spec has `display: 'slider'` and the setting `Comfy.DisableSliders` is off (see `useIntWidget.ts` and `useFloatWidget.ts`).
- FLOAT `round` is applied in `useFloatWidget.roundToOption`.

How a pack would use it:
- At definition time, in `beforeRegisterNodeDef`, add `display:'slider'`, `min`, `max`, `step` (and `round`/`precision` for FLOAT) to `nodeData.input.required.Xi[1]` and `.Xf[1]`.
- Alternatively, call `node.addWidget('slider', name, v, cb, {min, max, step2, precision})` directly.
- When a property changes at runtime, assign a new object: `widget.options = {...widget.options, min, max, step2, precision}`. The `BaseWidget` options setter writes it into the widget's reactive state.
- Show the active widget and hide the other one with `widget.hidden` or `setHidden`.

Gaps:
- `snap` and `decimals` are applied only through `precision`/`round`. There is no custom snap hook.
- The INT/FLOAT switch is done by the pack toggling which widget is visible.
- No mx-specific look.
- If the user sets `Comfy.DisableSliders`, the widget falls back to a number input.

### Related: PR #24558 "draw node foreground hooks above Vue nodes" (DrJKL, open)
- It would let the existing canvas-drawn slider keep working unchanged on Vue nodes: `onDrawForeground` is drawn on the shared overlay canvas.
- Main already forwards `onMouseDown`, `onMouseMove`, `onMouseEnter`, `onMouseLeave` and `onDblClick` from Vue nodes (`useNodeMouseCallbacks.ts`).
- Main does not forward `onMouseUp`. The pack would need a `window` `pointerup` listener.
- The overlay draws above Vue widgets.

## 2. mxSlider2D (X,Y pad). Fit: NO. This is an API gap.
- I checked #23187, every open DrJKL PR (~100), the AustinMroz PRs, and title searches. Nothing provides a 2D or XY control.
- #23187 is one-dimensional.
- Core has no `slider2d`/`xy` widget type.
- The only routes today:
  - a custom `addDOMWidget` with the pack's own canvas or DOM. This works now and needs no PR.
  - after #24558, the existing `onDrawForeground` code plus mouse callbacks, with `pointerup` handled through `window`.

## 3. mxSeed vs. PR #24789 "run value controls through one queue-time system" (DrJKL). Fit: PARTIAL. There is no new pack API.
What #24789 changes is internal:
- `valueControl.beforeQueued` and `afterQueued` now call `runWidgetControl({node, widget, target}, phase)` in the new `src/core/graph/widgets/widgetControlSystem.ts`.
- `applyPromotedWidgetControl` and the separate pass over promoted subgraph widgets in `queueSubmission` are removed.
- `widgetValueStore.getWidgetControls(graphId)` now returns `Map<controlId, targetIds[]>`.
- `isValueControlWidget` is deleted, along with `nextValueForLinkedTarget` (not used by packs).
- Behavior changes:
  - Hooks run once per node per prompt.
  - A control whose value is not a known mode does nothing.
- The pack-facing contract it states: extensions may wrap the control widget's `beforeQueued`/`afterQueued` to hold back or replace advancement.

What mxSeed could use is already on main:
- Option A: in `beforeRegisterNodeDef`, set `nodeData.input.required.X[1].control_after_generate = 'randomize'`. `useIntWidget` then calls `addValueControlWidget(node, widget, 'randomize', ...)` and sets `widget.linkedWidgets = [control]`.
- Option B: in `nodeCreated`, call `addValueControlWidget(node, node.widgets[0], 'randomize')` from `/scripts/widgets.js`, and set `targetWidget.linkedWidgets = [ctrl]`. With #24789 that assignment is required, because `runWidgetControl` returns early unless `target.linkedWidgets.includes(control)`.
- Modes are `fixed`, `increment`, `decrement`, `randomize` (`CONTROL_OPTIONS`). Randomize draws `floor(rand*range)*step2 + min`, clamped to `[min, max]`. The widget's `options.min`/`max` must therefore mirror `properties.min`/`max`.
- On Vue nodes the control combo is `vueNode:'never'`. It shows as the core `ValueControlButton`/popover. #24771 also lists it in the properties panel with a "Set all to fixed" action.

What it does not cover:
- Click-to-roll now (an explicit "new seed" button): it only advances at queue time.
- The seed history list.
- Auto-queue after a roll. For that the pack still calls `app.queuePrompt(0)`, which exists on main.
- Optional workaround: a "roll" button via `node.addTitleButton({name, iconClass, label})` plus `onTitleButtonClick`, from #24644.

## 4. Easy-Use "easy imageChooser". Fit: NO, from any of the four PRs.
- #24260 "let image and video pickers declare min/max selection counts" (DrJKL):
  - It turns on list mode for a COMBO input that has `image_upload` or `video_upload` and declares `min`/`max`. The value is `string[]`, wrapped as `{"__value__":[...]}` when queued.
  - It adds the ordered selection strip `FormDropdownSelectionOrder`.
  - The selection is a picker over input or uploaded files in the dropdown. It is not a selection over the preview images the node received during execution.
  - It needs ComfyUI#17974 on the backend.
  - The only way a pack could reuse it is a hack: put the temp preview filenames in the combo's values, read `widget.value`, then POST. That is not an official "pick from previews" mechanism.
- #24640 (reserve a preview zone before the first run), #24760 (Fit Preview to Image while resizing) and #25103 (full-resolution previews within a pixel budget) change preview layout, sizing and resolution only. None adds selection.
- On main, `ImagePreview.vue` keeps `currentIndex` as a component-local `ref`. It is not synced to `node.imageIndex`, not emitted, and not stored, so the pack cannot read which image the user picked.
- Easy-Use relies on `node.imgs`, a `defineProperty` on `imageIndex`, `onMouseDown` and `onDrawBackground`:
  - `onDrawBackground` is not drawn on Vue nodes; #24558 covers only `onDrawForeground`.
  - `onMouseDown` is forwarded on main.
- Gap: an API that exposes the preview selection and lets a node require choosing among its previews, for example a selection set in a store keyed by node, multi-select, and a callback.

## 5. Impact-Subpack UltralyticsDetectorProvider vs. PR #23056 "Implement node warning event" (AustinMroz). Fit: PARTIAL.
The API:
- Websocket message `execution_warning`, typed `ExecutionWarningWsMessage extends StampedWorkflowId { node: NodeExecutionId; text: string; prompt_id: JobId }`.
- `executionStore.handleExecutionWarning` calls `executionErrorStore.recordNodeWarning(jobId, execId, text)`.
- Warnings are stored per job. They show when that job becomes active (`showActiveJobProgress` calls `showNodeWarningsOfJob`) and are pruned once the job is no longer live and not shown.
- `removeNodeWarnings(execId)` runs from the error-clearing hooks.
- The store exposes `hasNodeWarning(node)` and `lastNodeWarnings`.

Who can trigger it:
- It is designed for the backend: Python calls `PromptServer.instance.send_sync('execution_warning', {node: unique_id, text, prompt_id})` during a run.
- The frontend could fake it with `api.dispatchCustomEvent('execution_warning', {...})`, but it needs a real live `prompt_id`. It is not a supported frontend API, and it does nothing outside a run.

How it renders:
- Vue nodes: `getNodeErrorSeverity` returns `'warning'`, which gives the `ring-warning` outline on `LGraphNode.vue`. The `NodeFooter` button reads "Errors" and opens the Errors tab, which lists the warnings.
- Classic canvas: `LGraphCanvas` is not changed, so there is no node mark there.

Fit for Impact-Subpack:
- Impact's Python can send `execution_warning` while it executes, when it loads an unsafe or missing model. That gives an official per-run warning ring.
- It cannot show the warning before a run, or keep it as a property of the model choice. That needs:
  - #24558, so the existing `onDrawForeground` red cross keeps working, or
  - a node badge or status API. That only exists in the draft extApi proposals, for example `ctx.present.forNode` badges in #24857/#24859, which are not available to packs.

## Other open DrJKL / AustinMroz PRs that matter here
- #24558 (DrJKL) "draw node foreground hooks above Vue nodes": restores the `onDrawForeground` hooks used by mxSlider, mxSlider2D, mxSeed and the Impact-Subpack cross. It does not cover `onDrawBackground` or `onMouseUp`.
- #24644 (DrJKL) "render node title buttons in Vue node headers": `node.addTitleButton({name, text, iconClass, label})` plus `onTitleButtonClick`. This could carry mxSeed's roll button or a warning/help icon. Icons must be classes Tailwind already generates.
- #24771 (DrJKL) "list value controls in the properties panel": exposes control_after_generate rows in the properties panel. #24789 is stacked on it.
- #23087 (DrJKL) "unify numeric precision gating": shared number-input step and clamp policy. It affects how a slider or number field behaves at its bounds.
- #23164 (DrJKL) "unify DOM widget value commits": relevant if mxSlider moves to a DOM widget built with #23187.
- #23413 (DrJKL, draft) "declarative widget augmentations": for text widgets only. Not relevant beyond the pattern.
- #24732 / #24857 / #24859 / #24951 (DrJKL, drafts) are extApi proposals (`@comfyorg/ext`, `STABLE=false`):
  - `ctx.present.forNode` (badges and widget state), `ctx.queue.*`, `ctx.widgets.attachToNodeTypes`.
  - Easy-Use and Impact Pack exist only as in-repo simulacra. Packs cannot use them.
- #12518 (AustinMroz, draft) "Prevent desktop touch scrubbing of number widgets": minor, about number input behavior.
- #21085 (AustinMroz) "Simplify image preview logic": preview plumbing. It adds no selection.
