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

/** The row menu of one lora row; each change is one canvas change, so undo captures it. */
export function loraRowItems(node, widget, canvas) {
  const index = node.widgets.indexOf(widget)
  const canMoveUp = isLoraRow(node.widgets[index - 1])
  const canMoveDown = isLoraRow(node.widgets[index + 1])
  const change = (mutate) => () => {
    canvas.emitBeforeChange?.()
    mutate()
    node.setDirtyCanvas(true, true)
    canvas.emitAfterChange?.()
  }
  return [
    {
      content: `${widget.value.on ? '⚫' : '🟢'} Toggle ${widget.value.on ? 'Off' : 'On'}`,
      callback: change(() => {
        widget.value.on = !widget.value.on
      })
    },
    {
      content: '⬆️ Move Up',
      disabled: !canMoveUp,
      callback: change(() => moveArrayItem(node.widgets, widget, index - 1))
    },
    {
      content: '⬇️ Move Down',
      disabled: !canMoveDown,
      callback: change(() => moveArrayItem(node.widgets, widget, index + 1))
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
