/* Derived from shadowcz007/comfyui-mixlab-nodes, Copyright (c) 2024 shadow, MIT License (see LICENSE). */
import { app } from '../../../scripts/app.js'
import { scopedExtension } from '../compatExtension.js'
import { api } from '../../../scripts/api.js'
import { $el } from '../../../scripts/ui.js'

const SVG_URLS_KEY = 'Comfy.Compat.comfyui-mixlab-nodes.svg_image'

function getSvgUrls () {
  try {
    return JSON.parse(localStorage.getItem(SVG_URLS_KEY)) || {}
  } catch (error) {
    return {}
  }
}

async function uploadSvg (svgContent) {
  const body = new FormData()
  const blob = new Blob([svgContent], { type: 'image/svg+xml' })
  body.append('image', new File([blob], `${Date.now()}.svg`))
  const resp = await api.fetchApi('/upload/image', { method: 'POST', body })
  const { name, subfolder } = await resp.json()
  return api.apiURL(
    `/view?filename=${encodeURIComponent(
      name
    )}&type=input&subfolder=${subfolder}${app.getPreviewFormatParam()}${app.getRandParam()}`
  )
}

function showSvg (preview, svgContent) {
  const container = document.createElement('div')
  container.innerHTML = svgContent
  const svgElement = container.querySelector('svg')
  svgElement.style = 'width: 90%;padding: 5%;height: auto;'
  preview.replaceChildren(svgElement)
  return svgElement
}

async function restoreSvg (node) {
  const url = getSvgUrls()[node.id]
  if (!url) return
  const svgContent = await (await fetch(url)).text()
  const previewWidget = node.widgets.find(w => w.name === 'upload-preview')
  showSvg(previewWidget.element.querySelector('.preview'), svgContent)

  const uploadWidget = uploadWidgetOf(node)
  uploadWidget.value = await uploadWidget.serializeValue()
}

function uploadWidgetOf (node) {
  return node.widgets.find(w => w.name == 'upload')
}

app.registerExtension(scopedExtension({ pack: 'comfyui-mixlab-nodes',
  name: 'SvgImage',
  types: ['SvgImage (Compat)'],
  async beforeRegisterNodeDef (nodeType) {
    const onNodeCreated = nodeType.prototype.onNodeCreated
    nodeType.prototype.onNodeCreated = function () {
      onNodeCreated?.apply(this, arguments)

      const uploadWidget = uploadWidgetOf(this)
      uploadWidget.hidden = true

      const preview = $el('div.preview', {
        style: { background: '#eee', marginTop: '12px' }
      })
      const input = $el('input.comfy-multiline-input.Svg', {
        type: 'file',
        placeholder: 'Svg',
        style: {
          outline: 'none',
          border: 'none',
          padding: '4px',
          width: '60%',
          cursor: 'pointer',
          height: '32px'
        }
      })
      input.addEventListener('change', event => {
        const reader = new FileReader()
        reader.onload = async e => {
          const svgContent = e.target.result
          const url = await uploadSvg(svgContent)
          localStorage.setItem(
            SVG_URLS_KEY,
            JSON.stringify({ ...getSvgUrls(), [this.id]: url })
          )

          const svgElement = showSvg(preview, svgContent)
          const h = ~~getComputedStyle(svgElement).height.replace('px', '')
          if (this.size[1] < h) {
            this.setSize([this.size[0], this.size[1] + h])
            this.setDirtyCanvas(true, true)
          }

          uploadWidget.value = await uploadWidget.serializeValue()
        }
        reader.readAsText(event.target.files[0])
      })

      this.addDOMWidget(
        'upload-preview',
        'div',
        $el(
          'div',
          {
            style: {
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'flex-start'
            }
          },
          [
            $el(
              'div',
              {
                style: {
                  display: 'flex',
                  alignItems: 'center',
                  margin: '0 8px 6px'
                }
              },
              [
                $el('label', {
                  textContent: 'Svg',
                  style: { fontSize: '10px', minWidth: '32px' }
                }),
                input
              ]
            ),
            preview
          ]
        ),
        { getMinHeight: () => 88 }
      )
    }

    const onConfigure = nodeType.prototype.onConfigure
    nodeType.prototype.onConfigure = function () {
      const r = onConfigure?.apply(this, arguments)
      void restoreSvg(this)
      return r
    }
  }
}))
