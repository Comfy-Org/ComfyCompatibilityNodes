/* Derived from shadowcz007/comfyui-mixlab-nodes, Copyright (c) 2024 shadow, MIT License (see LICENSE). */
import { app } from '../../../scripts/app.js'
import { scopedExtension } from '../compatExtension.js'
import { $el } from '../../../scripts/ui.js'

const BUTTON_STYLE = `cursor: pointer;
  font-weight: 300;
  margin: 2px;
  color: var(--descrip-text);
  background-color: var(--comfy-input-bg);
  border-radius: 8px;
  border-color: var(--border-color);
  border-style: solid;height: 30px;min-width: 122px;`

function createButton (text, onClick) {
  const button = document.createElement('button')
  button.innerText = text
  button.style = BUTTON_STYLE
  button.addEventListener('click', onClick)
  return button
}

function createSelectWithOptions (options) {
  const select = document.createElement('select')

  options.forEach(option => {
    const optionElement = document.createElement('option')
    optionElement.text = option
    optionElement.value = option
    select.appendChild(optionElement)
  })

  select.style = `cursor: pointer;
  font-weight: 300;
  height: 30px;
  min-width: 122px;
  position: absolute;
  top: 24px;
  left: 88px;
  z-index: 999999999999999;`

  return select
}

function drawCanvasWithText (w, h, tag, color = 'rgba(255,255,255,0.4)') {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  canvas.width = w
  canvas.height = h
  ctx.fillStyle = color
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#000000'
  ctx.font = '20px Arial'
  ctx.fillText(tag, 50, 50)
  return canvas.toDataURL()
}

function setAreaTags (cw, ch, grids, fn) {
  const base64 = drawCanvasWithText(cw, ch, '', 'white')
  const displayHeight = Math.round(window.screen.availHeight * 0.8)
  const div = document.createElement('div')
  div.innerHTML = `
    <div id='ml_overlay' style='position: absolute;top:0;background: #251f1fc4;
    height: 100vh;
    z-index:999999;
    width: 100%;'>
      <img id='ml_video' style='position: absolute;
      height: ${displayHeight}px;user-select: none;
      -webkit-user-drag: none;
      outline: 2px solid #eaeaea;
      box-shadow: 8px 9px 17px #575757;' />
      ${Array.from(grids, g => {
        const { label: tag, grid } = g
        const [dx, dy, dw, dh] = grid
        const base64Data = drawCanvasWithText(dw, dh, tag)

        let x = 0,
          y = 0,
          width = (cw * displayHeight) / ch,
          height = displayHeight

        if (dw > 0 && dh > 0) {
          x = (width * dx) / cw
          y = (height * dy) / ch
          width = (width * dw) / cw
          height = (height * dh) / ch
        }

        return `<div class='ml_selection'
          data-tag="${tag}"
          style='position:absolute;
          border: 2px dashed red;
          pointer-events: none;
          background-image: url("${base64Data}");
                background-repeat: no-repeat;
                background-size: cover;
                left:${x}px;
                top:${y}px;
                width:${width}px;
                height:${height}px;
                '></div>`
      }).join('')}
      <div class="mx_close"> X </div>
    </div>`
  document.body.appendChild(div)

  const select = createSelectWithOptions(Array.from(grids, g => g.label))
  document.body.appendChild(select)

  const img = div.querySelector('#ml_video')
  const selections = [...div.querySelectorAll('.ml_selection')]

  let selection = selections.find(
    s => s.getAttribute('data-tag') === select.value
  )

  select.addEventListener('change', () => {
    selection = selections.find(
      s => s.getAttribute('data-tag') === select.value
    )
  })

  const close = div.querySelector('.mx_close')
  let startX, startY, endX, endY
  let start = false
  let setDone = false
  img.src = base64
  close.style = `cursor: pointer;
  position: fixed;
  left: 12px;
  top: 12px;
  z-index: 99999999;
  background: black;
  width: 44px;
  height: 44px;
  text-align: center;
  line-height: 44px;`

  img.addEventListener('mousedown', startSelection)
  img.addEventListener('mousemove', updateSelection)
  img.addEventListener('mouseup', endSelection)

  const removeDiv = () => {
    div.remove()
    select.remove()
    close.removeEventListener('click', removeDiv)
    img.removeEventListener('mousedown', startSelection)
    img.removeEventListener('mousemove', updateSelection)
    img.removeEventListener('mouseup', endSelection)
    img.removeEventListener('mousedown', setDoneCheck)
  }
  close.addEventListener('click', removeDiv)

  const setDoneCheck = event => {
    if (setDone) {
      img.addEventListener('mousedown', startSelection)
      img.addEventListener('mousemove', updateSelection)
      img.addEventListener('mouseup', endSelection)
      setDone = false
      start = false
      startX = event.clientX
      startY = event.clientY
    }
  }
  img.addEventListener('mousedown', setDoneCheck)

  return removeDiv

  function remove () {
    img.removeEventListener('mousedown', startSelection)
    img.removeEventListener('mousemove', updateSelection)
    img.removeEventListener('mouseup', endSelection)
    setDone = true
  }

  function startSelection (event) {
    if (!start) {
      startX = event.clientX
      startY = event.clientY
      updateSelection(event)
      start = true
    }
  }

  function updateSelection (event) {
    endX = event.clientX
    endY = event.clientY
    selection.style.left = Math.min(startX, endX) + 'px'
    selection.style.top = Math.min(startY, endY) + 'px'
    selection.style.width = Math.abs(endX - startX) + 'px'
    selection.style.height = Math.abs(endY - startY) + 'px'
  }

  function endSelection (event) {
    const scaleX = img.naturalWidth / img.offsetWidth
    const scaleY = img.naturalHeight / img.offsetHeight
    startX *= scaleX
    startY *= scaleY
    endX = event.clientX * scaleX
    endY = event.clientY * scaleY
    const width = Math.round(Math.abs(endX - startX))
    const height = Math.round(Math.abs(endY - startY))
    const left = Math.round(Math.min(startX, endX))
    const top = Math.round(Math.min(startY, endY))

    if (width <= 0 && height <= 0) return remove()

    fn(select.value, left, top, width, height)

    remove()
  }
}

function setGrids (gridsWidget, value) {
  gridsWidget.value = JSON.stringify(value, null, 2)
}

app.registerExtension(scopedExtension({ pack: 'comfyui-mixlab-nodes',
  name: 'GridInput',
  types: ['GridInput (Compat)'],
  async beforeRegisterNodeDef (nodeType) {
    const onNodeCreated = nodeType.prototype.onNodeCreated
    nodeType.prototype.onNodeCreated = function () {
      onNodeCreated?.apply(this, arguments)

      const gridsWidget = this.widgets.find(w => w.name == 'grids')

      const addBox = createButton('Add Box', () => {
        const { width, height, grids } = JSON.parse(gridsWidget.value)
        grids.push({
          label: 'background',
          grid: [12, 12, width - 24, height - 24]
        })
        setGrids(gridsWidget, { width, height, grids })
      })

      let closeAreaTags = () => {}
      const setBox = createButton('Set Box', () => {
        const { width, height, grids } = JSON.parse(gridsWidget.value)
        closeAreaTags = setAreaTags(width, height, grids, (tag, x, y, w, h) => {
          setGrids(gridsWidget, {
            width,
            height,
            grids: Array.from(grids, g => {
              if (g.label === tag) {
                g.grid = [x, y, w, h]
              }
              return g
            })
          })
        })
      })

      const uploadJson = createButton('Upload JSON', () => {
        const inp = document.createElement('input')
        inp.type = 'file'
        inp.accept = '.json'
        inp.click()
        inp.addEventListener('change', event => {
          const file = event.target.files[0]
          this.title = file.name.split('.')[0]
          const reader = new FileReader()
          reader.onload = event => {
            setGrids(gridsWidget, JSON.parse(event.target.result))
            inp.remove()
          }
          reader.readAsText(file)
        })
      })

      this.addDOMWidget(
        'upload',
        'div',
        $el(
          'div',
          { style: { display: 'flex', justifyContent: 'flex-start' } },
          [addBox, setBox, uploadJson]
        ),
        { getMinHeight: () => 36 }
      )

      const onRemoved = this.onRemoved
      this.onRemoved = function () {
        closeAreaTags()
        return onRemoved?.apply(this, arguments)
      }
    }

    const onExecuted = nodeType.prototype.onExecuted
    nodeType.prototype.onExecuted = function (message) {
      const r = onExecuted?.apply(this, arguments)
      const json = message.json
      if (json) {
        setGrids(this.widgets.find(w => w.name == 'grids'), {
          width: json[0],
          height: json[1],
          grids: json[2]
        })
      }
      return r
    }
  }
}))
