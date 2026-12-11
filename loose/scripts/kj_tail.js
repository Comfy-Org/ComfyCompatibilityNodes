const HELP_BUTTON = 'kj-help'

/** Open popups, keyed by node */
const popups = new Map()

function closeHelp(node) {
  const popup = popups.get(node)
  if (!popup) return
  popup.docElement.remove()
  popup.abortCtrl.abort()
  cancelAnimationFrame(popup.animFrame)
  popups.delete(node)
}

function openHelp(node, description) {
  const abortCtrl = new AbortController()
  const { docElement } = createDocPopup(
    description,
    abortCtrl.signal,
    () => closeHelp(node),
    { scaleResize: false }
  )
  const popup = { docElement, abortCtrl, animFrame: 0 }
  popups.set(node, popup)

  // Follow the node's top-right corner as the canvas pans and zooms
  function updatePosition() {
    const canvasRect = app.canvas.canvas.getBoundingClientRect()
    const [x, y] = app.canvas.ds.convertCanvasToOffset([
      node.pos[0] + node.size[0],
      node.pos[1] - LiteGraph.NODE_TITLE_HEIGHT,
    ])
    docElement.style.left = `${canvasRect.left + x + 10}px`
    docElement.style.top = `${canvasRect.top + y}px`
    popup.animFrame = requestAnimationFrame(updatePosition)
  }
  updatePosition()
}

/** Add a help "?" title button that toggles the node's description popup */
export const addDocumentation = (nodeData, nodeType) => {
  const description = nodeData.description
  if (!description) {
    return
  }

  const onNodeCreated = nodeType.prototype.onNodeCreated
  nodeType.prototype.onNodeCreated = function () {
    const r = onNodeCreated?.apply(this, arguments)
    this.addTitleButton({
      name: HELP_BUTTON,
      text: '?',
      label: 'Show help',
      iconClass: 'icon-[lucide--circle-help]',
    })
    return r
  }

  const onTitleButtonClick = nodeType.prototype.onTitleButtonClick
  nodeType.prototype.onTitleButtonClick = function (button) {
    if (button.name !== HELP_BUTTON) {
      return onTitleButtonClick?.apply(this, arguments)
    }
    if (popups.has(this)) {
      closeHelp(this)
    } else {
      openHelp(this, description)
    }
  }

  const onRemoved = nodeType.prototype.onRemoved
  nodeType.prototype.onRemoved = function () {
    const r = onRemoved?.apply(this, arguments)
    closeHelp(this)
    return r
  }
}
