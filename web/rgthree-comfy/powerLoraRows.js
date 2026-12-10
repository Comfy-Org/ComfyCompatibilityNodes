// From rgthree-comfy at bc48c6a (MIT, see LICENSE): web/comfyui/power_lora_loader.js and web/common/shared_utils.js.
import { rowsSubmenu } from '../shared/rowMenu.js'

export function isLoraRow(widget) {
  return !!widget?.name?.startsWith('lora_')
}

export function moveArrayItem(array, item, to) {
  array.splice(to, 0, array.splice(array.indexOf(item), 1)[0])
}

export function removeArrayItem(array, item) {
  array.splice(array.indexOf(item), 1)
}

function hasRowBeside(node, widget, step) {
  return isLoraRow(node.widgets[node.widgets.indexOf(widget) + step])
}

function moveRow(node, widget, step) {
  if (hasRowBeside(node, widget, step)) moveArrayItem(node.widgets, widget, node.widgets.indexOf(widget) + step)
}

/** The row menu of one lora row; each change is one canvas change, so undo captures it.
 *  Each item finds its row when clicked, and does nothing once the row is gone. */
export function loraRowItems(node, widget, canvas) {
  const change = (mutate) => () => {
    if (!node.widgets.includes(widget)) return
    canvas.emitBeforeChange?.()
    mutate()
    node.setDirtyCanvas(true, true)
    canvas.emitAfterChange?.()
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
    {
      content: '⬆️ Move Up',
      disabled: !hasRowBeside(node, widget, -1),
      callback: change(() => moveRow(node, widget, -1))
    },
    {
      content: '⬇️ Move Down',
      disabled: !hasRowBeside(node, widget, 1),
      callback: change(() => moveRow(node, widget, 1))
    },
    {
      content: '🗑️ Remove',
      callback: change(() => removeArrayItem(node.widgets, widget))
    }
  ]
}

export function loraRowsEntry(node, canvas) {
  return rowsSubmenu({
    title: 'LoRA rows',
    rows: node.widgets.filter(isLoraRow),
    rowLabel: (widget, index) =>
      `${index + 1}. ${widget.value.lora || 'None'} (${widget.value.on ? 'on' : 'off'})`,
    rowItems: (widget) => loraRowItems(node, widget, canvas)
  })
}
