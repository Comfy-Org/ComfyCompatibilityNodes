import { app } from '../../../scripts/app.js'
import { api } from '../../../scripts/api.js'
import { scopedExtension } from '../compatExtension.js'

const COMPAT_TYPE = 'easy imageChooser (Compat)'
const MESSAGE_ROUTE = '/easyuse/image_chooser_message'
const MODES_THAT_WAIT = ['Always Pause', 'Keep Last Selection']

const GALLERY_MIN_HEIGHT = 200

const isChooser = (node) => node?.comfyClass === COMPAT_TYPE
const galleryMinHeight = (node) =>
  node.imageData?.length ? GALLERY_MIN_HEIGHT : 0

function viewUrl({ filename, subfolder, type }) {
  const query = new URLSearchParams({ filename, subfolder, type })
  return api.apiURL(`/view?${query}`)
}

function postSelection(node, action, selected) {
  return api
    .fetchApi(MESSAGE_ROUTE, {
      method: 'POST',
      body: JSON.stringify({ node_id: String(node.id), action, selected })
    })
    .catch(() => {})
}

function gridColumns(count) {
  return Math.max(1, Math.ceil(Math.sqrt(count)))
}

function renderGallery(node) {
  const gallery = node.chooserGallery
  const images = node.imageData ?? []
  gallery.style.minHeight = `${galleryMinHeight(node)}px`
  gallery.style.gridTemplateColumns = `repeat(${gridColumns(images.length)}, minmax(0, 1fr))`
  gallery.replaceChildren(
    ...images.map((image, index) => {
      const img = document.createElement('img')
      img.src = viewUrl(image)
      img.alt = `${index + 1}`
      img.draggable = false
      img.dataset.index = String(index)
      img.style.cssText =
        'width:100%;height:100%;min-height:0;object-fit:contain;cursor:pointer;box-sizing:border-box;border:2px solid transparent;background:#000'
      if (node.selected_images.has(index)) img.style.borderColor = 'green'
      else if (node.anti_selected.has(index)) img.style.borderColor = '#F88'
      img.addEventListener('click', () => node.toggleImageSelection(index))
      return img
    })
  )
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
    confirm.label =
      selected > 0 && node.currentMode === 'Always Pause'
        ? 'Please run first'
        : (idle[node.currentMode] ?? 'Unknown Mode')
    cancel.label = ' '
    confirm.disabled = true
    cancel.disabled = true
  }
}

function refresh(node) {
  updateButtons(node)
  renderGallery(node)
  node.setDirtyCanvas(true, true)
}

function showImages(node, urls) {
  node.selected_images.clear()
  node.anti_selected.clear()
  node.isWaitingSelection = MODES_THAT_WAIT.includes(node.currentMode)
  node.isCanceling = false
  node.imageData = (urls ?? []).map(({ filename, subfolder, type }, index) => ({
    index,
    filename,
    subfolder,
    type
  }))
  refresh(node)
  growToFit(node)
}

function growToFit(node) {
  const [width, height] = node.computeSize()
  if (node.size[1] < height) node.setSize([Math.max(node.size[0], width), height])
}

function setUpChooser(node) {
  node.selected_images = new Set()
  node.anti_selected = new Set()
  node.currentMode = 'Always Pause'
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

  node.chooserGallery = document.createElement('div')
  node.chooserGallery.style.cssText =
    'display:grid;gap:4px;width:100%;height:100%;grid-auto-rows:minmax(0,1fr)'
  const galleryWidget = node.addDOMWidget('chooser', 'easyuse_chooser', node.chooserGallery, {
    serialize: false,
    hideOnZoom: false,
    getMinHeight: () => galleryMinHeight(node)
  })
  galleryWidget.serialize = false

  const modeWidget = node.widgets.find((widget) => widget.name === 'mode')
  if (modeWidget) {
    node.currentMode = modeWidget.value || 'Always Pause'
    const modeCallback = modeWidget.callback
    modeWidget.callback = function (value, ...rest) {
      node.currentMode = value
      refresh(node)
      return modeCallback?.call(this, value, ...rest)
    }
  }
  refresh(node)
}

function onImagesToChoose({ detail }) {
  const node = app.graph?.getNodeById(detail.id)
  if (isChooser(node)) showImages(node, detail.urls)
}

function onSelectionKept({ detail }) {
  const node = app.graph?.getNodeById(detail.id)
  if (!isChooser(node)) return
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

const liveChoosers = new Set()

function trackChooser(node) {
  if (liveChoosers.size === 0) {
    for (const [type, listener] of Object.entries(SOCKET_LISTENERS))
      api.addEventListener(type, listener)
  }
  liveChoosers.add(node)
}

function untrackChooser(node) {
  if (!liveChoosers.delete(node) || liveChoosers.size > 0) return
  for (const [type, listener] of Object.entries(SOCKET_LISTENERS))
    api.removeEventListener(type, listener)
}

app.registerExtension(
  scopedExtension({
    pack: 'comfyui-easy-use',
    name: 'imageChooser',
    types: [COMPAT_TYPE],
    nodeCreated(node) {
      trackChooser(node)
      const onRemoved = node.onRemoved
      node.onRemoved = function (...args) {
        untrackChooser(this)
        return onRemoved?.apply(this, args)
      }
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
        data.currentMode = this.currentMode
        if (this.imageData?.length) data.imageData = this.imageData
        if (this.selected_images?.size)
          data.selected_images = [...this.selected_images]
      }

      const onConfigure = proto.onConfigure
      proto.onConfigure = function (data) {
        onConfigure?.call(this, data)
        this.currentMode = data.currentMode ?? this.currentMode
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
