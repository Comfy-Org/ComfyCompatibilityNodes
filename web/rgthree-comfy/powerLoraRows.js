// The Power Lora Loader stand-in's row menu: rgthree-comfy's row items (web/comfyui/power_lora_loader.js, MIT, see
// LICENSE) as compat/rgthree-comfy/upstream.patch makes them, and the "LoRA rows" node menu entry that lists them per
// row. One difference: Remove calls the node's removeWidget, which on the stand-in is the frontend's, so the frontend
// drops the row's state too; rgthree's node removes the widget from the list itself.
import { rowsSubmenu } from '../shared/rowMenu.js'

export function isLoraRow(widget) {
  return !!widget?.name?.startsWith('lora_')
}

function hasRowBeside(node, widget, step) {
  return isLoraRow(node.widgets[node.widgets.indexOf(widget) + step])
}

/** The row menu of one lora row; each change is one canvas change, so undo captures it.
 *  Each item finds its row when clicked, and does nothing once the row is gone. */
export function loraRowItems(node, widget, canvas, moveArrayItem) {
  const change = (mutate) => () => {
    if (!node.widgets.includes(widget)) return
    canvas.emitBeforeChange?.()
    mutate()
    node.setDirtyCanvas(true, true)
    canvas.emitAfterChange?.()
  }
  const move = (step) => () => {
    if (hasRowBeside(node, widget, step)) moveArrayItem(node.widgets, widget, node.widgets.indexOf(widget) + step)
  }
  return [
    { content: 'ℹ️ Show Info', callback: () => widget.showLoraInfoDialog() },
    null,
    {
      content: `${widget.value.on ? '⚫' : '🟢'} Toggle ${widget.value.on ? 'Off' : 'On'}`,
      callback: change(() => {
        widget.value.on = !widget.value.on
      })
    },
    { content: '⬆️ Move Up', disabled: !hasRowBeside(node, widget, -1), callback: change(move(-1)) },
    { content: '⬇️ Move Down', disabled: !hasRowBeside(node, widget, 1), callback: change(move(1)) },
    { content: '🗑️ Remove', callback: change(() => node.removeWidget(widget)) }
  ]
}

export function loraRowsEntry(node, canvas, moveArrayItem) {
  return rowsSubmenu({
    title: 'LoRA rows',
    rows: node.widgets.filter(isLoraRow),
    rowLabel: (widget, index) =>
      `${index + 1}. ${widget.value.lora || 'None'} (${widget.value.on ? 'on' : 'off'})`,
    rowItems: (widget) => loraRowItems(node, widget, canvas, moveArrayItem)
  })
}
