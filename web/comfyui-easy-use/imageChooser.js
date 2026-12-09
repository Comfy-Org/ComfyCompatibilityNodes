import { app } from '../../../scripts/app.js'
import { api } from '../../../scripts/api.js'
import { scopedExtension } from '../compatExtension.js'
import { addGallery, renderGallery } from './chooserGallery.js'

const COMPAT_TYPE = 'easy imageChooser (Compat)'
const MESSAGE_ROUTE = '/easyuse/image_chooser_message'
const MODES_THAT_WAIT = ['Always Pause', 'Keep Last Selection']

const modeWidget = (node) =>
  node.widgets?.find((widget) => widget.name === 'mode')

const currentMode = (node) => modeWidget(node)?.value || 'Always Pause'

function postSelection(node, action, selected) {
  return api
    .fetchApi(MESSAGE_ROUTE, {
      method: 'POST',
      body: JSON.stringify({ node_id: String(node.id), action, selected })
    })
    .catch(() => {})
}

function updateButtons(node) {
  const confirm = node.confirm_button_widget
  const cancel = node.cancel_button_widget
  const selected = node.selected_images.size
  const total = node.imageData?.length ?? 0
  if (node.isCanceling) {
    confirm.label = 'Canceling'
    cancel.label = ' '
    confirm.disabled = true
    cancel.disabled = true
  } else if (node.isWaitingSelection) {
    if (selected > 0) {
      confirm.label =
        selected > 1
          ? `Progress selected (${selected}/${total})`
          : 'Progress selected image'
      confirm.disabled = false
    } else {
      confirm.label = 'Please select images to continue'
      confirm.disabled = true
    }
    cancel.label = 'Cancel current run'
    cancel.disabled = false
  } else {
    const idle = {
      'Always Pause': 'Waiting for selection...',
      'Keep Last Selection': 'Using last selection'
    }
    const mode = currentMode(node)
    confirm.label =
      selected > 0 && mode === 'Always Pause'
        ? 'Please run first'
        : (idle[mode] ?? 'Unknown Mode')
    cancel.label = ' '
    confirm.disabled = true
    cancel.disabled = true
  }
}

function refresh(node) {
  updateButtons(node)
  renderGallery(node, api)
  node.setDirtyCanvas(true, true)
}

function showImages(node, urls) {
  node.selected_images.clear()
  node.anti_selected.clear()
  node.isWaitingSelection = MODES_THAT_WAIT.includes(currentMode(node))
  node.isCanceling = false
  node.imageData = (urls ?? []).map(({ filename, subfolder, type }, index) => ({
    index,
    filename,
    subfolder,
    type
  }))
  refresh(node)
}

function setUpChooser(node) {
  node.selected_images = new Set()
  node.anti_selected = new Set()
  node.isWaitingSelection = false
  node.isCanceling = false
  node.imageData = []

  node.confirm_button_widget = node.addWidget('button', 'confirm', null, () =>
    node.confirmSelection()
  )
  node.cancel_button_widget = node.addWidget('button', 'cancel', null, () =>
    node.cancelSelection()
  )
  node.confirm_button_widget.serialize = false
  node.cancel_button_widget.serialize = false

  addGallery(node)

  const mode = modeWidget(node)
  if (mode) {
    const modeCallback = mode.callback
    mode.callback = function (...args) {
      const result = modeCallback?.apply(this, args)
      refresh(node)
      return result
    }
  }
  refresh(node)
}

function onImagesToChoose(node, detail) {
  showImages(node, detail.urls)
}

function onSelectionKept(node, detail) {
  node.isWaitingSelection = false
  node.isCanceling = false
  if (Array.isArray(detail.selected)) {
    node.selected_images.clear()
    for (const index of detail.selected) node.selected_images.add(index)
  }
  refresh(node)
}

const SOCKET_LISTENERS = {
  'easyuse-image-choose': onImagesToChoose,
  'easyuse-image-keep-selection': onSelectionKept
}

function listenWhileInGraph(node) {
  const listeners = Object.entries(SOCKET_LISTENERS).map(([type, handle]) => [
    type,
    ({ detail }) => {
      if (app.graph?.getNodeById(detail.id) === node) handle(node, detail)
    }
  ])
  const onAdded = node.onAdded
  node.onAdded = function (...args) {
    for (const [type, listener] of listeners)
      api.addEventListener(type, listener)
    return onAdded?.apply(this, args)
  }
  const onRemoved = node.onRemoved
  node.onRemoved = function (...args) {
    for (const [type, listener] of listeners)
      api.removeEventListener(type, listener)
    return onRemoved?.apply(this, args)
  }
}

app.registerExtension(
  scopedExtension({
    pack: 'comfyui-easy-use',
    name: 'imageChooser',
    types: [COMPAT_TYPE],
    nodeCreated(node) {
      listenWhileInGraph(node)
    },
    beforeRegisterNodeDef(nodeType) {
      const proto = nodeType.prototype

      proto.toggleImageSelection = function (index) {
        if (this.selected_images.has(index)) this.selected_images.delete(index)
        else this.selected_images.add(index)
        refresh(this)
      }
      proto.confirmSelection = function () {
        return postSelection(this, 'select', [...this.selected_images]).finally(
          () => {
            this.isWaitingSelection = false
            refresh(this)
          }
        )
      }
      proto.cancelSelection = function () {
        this.isCanceling = true
        refresh(this)
        return postSelection(this, 'cancel', []).finally(() => {
          this.isCanceling = false
          this.isWaitingSelection = false
          refresh(this)
        })
      }

      const onNodeCreated = proto.onNodeCreated
      proto.onNodeCreated = function (...args) {
        const result = onNodeCreated?.apply(this, args)
        setUpChooser(this)
        return result
      }

      const onSerialize = proto.onSerialize
      proto.onSerialize = function (data) {
        onSerialize?.call(this, data)
        data.currentMode = currentMode(this)
        if (this.imageData?.length) data.imageData = this.imageData
        if (this.selected_images?.size)
          data.selected_images = [...this.selected_images]
      }

      const onConfigure = proto.onConfigure
      proto.onConfigure = function (data) {
        onConfigure?.call(this, data)
        this.imageData = Array.isArray(data.imageData) ? data.imageData : []
        this.selected_images = new Set(
          Array.isArray(data.selected_images) ? data.selected_images : []
        )
        this.isWaitingSelection = false
        refresh(this)
      }
    }
  })
)
