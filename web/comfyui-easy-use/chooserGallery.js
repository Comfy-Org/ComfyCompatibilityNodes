const GALLERY_MIN_HEIGHT = 200

export const NODES2_ONLY = { canvas: 'never', vueNode: 'shown', panel: 'never' }

const galleryMinHeight = (node) =>
  node.imageData?.length ? GALLERY_MIN_HEIGHT : 0

function viewUrl(api, { filename, subfolder, type }) {
  const query = new URLSearchParams({ filename, subfolder, type })
  return api.apiURL(`/view?${query}`)
}

function imageBorder(node, index) {
  if (node.selected_images?.has(index)) return 'green'
  if (node.anti_selected?.has(index)) return '#F88'
  return 'transparent'
}

function growToFit(node) {
  const [width, height] = node.computeSize()
  if (node.size[1] < height) node.setSize([Math.max(node.size[0], width), height])
}

export function addGallery(node, { surfaces, before } = {}) {
  const gallery = document.createElement('div')
  gallery.style.cssText =
    'display:grid;gap:4px;width:100%;height:100%;grid-auto-rows:minmax(0,1fr)'
  const widget = node.addDOMWidget('chooser', 'easyuse_chooser', gallery, {
    serialize: false,
    hideOnZoom: false,
    getMinHeight: () => galleryMinHeight(node),
    ...(surfaces && { surfaces })
  })
  widget.serialize = false
  if (before && node.widgets.includes(before)) {
    node.widgets.splice(node.widgets.indexOf(widget), 1)
    node.widgets.splice(node.widgets.indexOf(before), 0, widget)
  }
  node.chooserGallery = gallery
}

export function renderGallery(node, api) {
  const gallery = node.chooserGallery
  if (!gallery) return
  const images = node.imageData ?? []
  const columns = Math.max(1, Math.ceil(Math.sqrt(images.length)))
  gallery.style.minHeight = `${galleryMinHeight(node)}px`
  gallery.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`
  gallery.replaceChildren(
    ...images.map((image, index) => {
      const img = document.createElement('img')
      img.src = viewUrl(api, image)
      img.alt = `${index + 1}`
      img.draggable = false
      img.dataset.index = String(index)
      img.style.cssText =
        'width:100%;height:100%;min-height:0;object-fit:contain;cursor:pointer;box-sizing:border-box;border:2px solid transparent;background:#000'
      img.style.borderColor = imageBorder(node, index)
      img.addEventListener('click', () => node.toggleImageSelection(index))
      return img
    })
  )
  growToFit(node)
}
