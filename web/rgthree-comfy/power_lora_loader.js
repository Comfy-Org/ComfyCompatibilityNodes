// Pruned from rgthree-comfy at bc48c6a (MIT, see LICENSE), for the "Power Lora Loader (rgthree) (Compat)" stand-in:
// web/comfyui/power_lora_loader.js, base_node.js, utils_widgets.js, utils_canvas.js and utils_menu.js,
// and web/common/shared_utils.js.
// rgthree's own modules are imported by the URLs rgthree and the extension loader import them by,
// so they are the instances already running, never a second copy.
import { app } from '../../../scripts/app.js'
import { api } from '../../../scripts/api.js'
import { LORA_INFO_SERVICE } from '../../../rgthree/common/model_info_service.js'
import { rgthreeApi } from '../../../rgthree/common/rgthree_api.js'
import { RgthreeHelpDialog } from '../../../rgthree/common/dialog.js'
import { rgthreeConfig } from '../../../rgthree/config.js'
import { scopedExtension } from '../compatExtension.js'
import {
  isLoraRow,
  loraRowItems,
  loraRowsEntry,
  moveArrayItem
} from './powerLoraRows.js'

const TYPE = 'Power Lora Loader (rgthree) (Compat)'
const PROP_LABEL_SHOW_STRENGTHS = 'Show Strengths'
const PROP_LABEL_LORA_MATCH = 'Match'
const PROP_VALUE_SHOW_STRENGTHS_SINGLE = 'Single Strength'
const PROP_VALUE_SHOW_STRENGTHS_SEPARATE = 'Separate Model & Clip'
const DEFAULT_LORA_WIDGET_DATA = { on: true, lora: null, strength: 1, strengthTwo: null }
const OUT_OF_RANGE_COLOR = '#c66'
const RGTHREE_ENTRY = /^\/extensions\/[^/]+\/rgthree\.js$/

let rgthree = {}
let rgthreeFolderModules = null

function loadRgthreeFolderModules() {
  rgthreeFolderModules ??= api
    .getExtensions()
    .then((extensions) => {
      const entry = extensions.find((extension) => RGTHREE_ENTRY.test(extension))
      if (!entry) return {}
      const sibling = (file) => import(api.fileURL(entry.replace(/rgthree\.js$/, file)))
      return Promise.all([sibling('rgthree.js'), sibling('utils.js'), sibling('dialog_info.js')]).then(
        (modules) => Object.assign({}, ...modules)
      )
    })
    .catch(() => ({}))
  return rgthreeFolderModules
}

function showInfoBadge() {
  return !!rgthreeConfig?.nodes?.power_lora_loader?.show_info_badge
}

function outOfRange(info, strength) {
  return (
    (info?.strengthMax != null && strength > info.strengthMax) ||
    (info?.strengthMin != null && strength < info.strengthMin)
  )
}

function helpFor(node) {
  return `
      <p>
        The ${node.type.replace('(rgthree)', '')} is a powerful node that condenses 100s of pixels
        of functionality in a single, dynamic node that allows you to add loras, change strengths,
        and quickly toggle on/off all without taking up half your screen.
      </p>
      <ul>
        <li><p>
          Add as many Lora's as you would like by clicking the "+ Add Lora" button.
          There's no real limit!
        </p></li>
        <li><p>
          Right-click on a Lora widget for special options to move the lora up or down
          (no image affect, only presentational), toggle it on/off, or delete the row all together.
        </p></li>
        <li>
          <p>
            <strong>Properties.</strong> You can change the following properties (by right-clicking
            on the node, and select "Properties" or "Properties Panel" from the menu):
          </p>
          <ul>
            <li><p>
              <code>${PROP_LABEL_SHOW_STRENGTHS}</code> - Change between showing a single, simple
              strength (which will be used for both model and clip), or a more advanced view with
              both model and clip strengths being modifiable.
            </p></li>
          </ul>
        </li>
      </ul>`
}

function binarySearch(max, getValue, match) {
  let min = 0
  while (min <= max) {
    const guess = Math.floor((min + max) / 2)
    const compareVal = getValue(guess)
    if (compareVal === match) return guess
    if (compareVal < match) min = guess + 1
    else max = guess - 1
  }
  return max
}

function fitString(ctx, str, maxWidth) {
  const width = ctx.measureText(str).width
  const ellipsis = '…'
  const ellipsisWidth = ctx.measureText(ellipsis).width
  if (width <= maxWidth || width <= ellipsisWidth) return str
  const index = binarySearch(
    str.length,
    (guess) => ctx.measureText(str.substring(0, guess)).width,
    maxWidth - ellipsisWidth
  )
  return str.substring(0, index) + ellipsis
}

function isLowQuality() {
  return (app.canvas.ds?.scale || 1) <= 0.5
}

function drawRoundedRectangle(ctx, options) {
  const lowQuality = isLowQuality()
  ctx.save()
  ctx.strokeStyle = options.colorStroke || LiteGraph.WIDGET_OUTLINE_COLOR
  ctx.fillStyle = options.colorBackground || LiteGraph.WIDGET_BGCOLOR
  ctx.beginPath()
  ctx.roundRect(
    ...options.pos,
    ...options.size,
    lowQuality ? [0] : options.borderRadius ? [options.borderRadius] : [options.size[1] * 0.5]
  )
  ctx.fill()
  if (!lowQuality) ctx.stroke()
  ctx.restore()
}

const NUMBER_PART_WIDTH = 9 + 3 + 32 + 3 + 9

function drawNumberWidgetPart(ctx, { posX: startX, posY, height, value, direction, textColor }) {
  const arrowWidth = 9
  const arrowHeight = 10
  const innerMargin = 3
  const numberWidth = 32
  ctx.save()
  let posX = direction === -1 ? startX - NUMBER_PART_WIDTH : startX
  const midY = posY + height / 2
  ctx.fill(new Path2D(`M ${posX} ${midY} l ${arrowWidth} ${arrowHeight / 2} l 0 -${arrowHeight} L ${posX} ${midY} z`))
  const less = [posX, arrowWidth]
  posX += arrowWidth + innerMargin
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const oldTextColor = ctx.fillStyle
  if (textColor) ctx.fillStyle = textColor
  ctx.fillText(fitString(ctx, value.toFixed(2), numberWidth), posX + numberWidth / 2, midY)
  ctx.fillStyle = oldTextColor
  const number = [posX, numberWidth]
  posX += numberWidth + innerMargin
  ctx.fill(new Path2D(`M ${posX} ${midY - arrowHeight / 2} l ${arrowWidth} ${arrowHeight / 2} l -${arrowWidth} ${arrowHeight / 2} v -${arrowHeight} z`))
  const more = [posX, arrowWidth]
  ctx.restore()
  return [less, number, more]
}

function drawTogglePart(ctx, { posX, posY, height, value }) {
  const lowQuality = isLowQuality()
  ctx.save()
  const toggleRadius = height * 0.36
  const toggleBgWidth = height * 1.5
  if (!lowQuality) {
    ctx.beginPath()
    ctx.roundRect(posX + 4, posY + 4, toggleBgWidth - 8, height - 8, [height * 0.5])
    ctx.globalAlpha = app.canvas.editor_alpha * 0.25
    ctx.fillStyle = 'rgba(255,255,255,0.45)'
    ctx.fill()
    ctx.globalAlpha = app.canvas.editor_alpha
  }
  ctx.fillStyle = value === true ? '#89B' : '#888'
  const toggleX =
    lowQuality || value === false
      ? posX + height * 0.5
      : value === true
        ? posX + height
        : posX + height * 0.75
  ctx.beginPath()
  ctx.arc(toggleX, posY + height * 0.5, toggleRadius, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  return [posX, toggleBgWidth]
}

function drawInfoIcon(ctx, x, y, size, treatment) {
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x, y, size, size, [size * 0.1])
  ctx.fillStyle = ctx.strokeStyle = treatment === 'GRAYED' ? '#aaa' : '#2f82ec'
  if (treatment === 'FILLED') ctx.fill()
  else ctx.stroke()
  ctx.strokeStyle = '#FFF'
  ctx.lineWidth = 2
  const midX = x + size / 2
  const serifSize = size * 0.175
  ctx.stroke(
    new Path2D(`M ${midX} ${y + size * 0.15} v 2 M ${midX - serifSize} ${y + size * 0.45} h ${serifSize} v ${size * 0.325} h ${serifSize} h -${serifSize * 2}`)
  )
  ctx.restore()
}

function drawWidgetButton(ctx, options, text, isMouseDownedAndOver) {
  const lowQuality = isLowQuality()
  const borderRadius = lowQuality ? 0 : 4
  const pressed = isMouseDownedAndOver ? 1 : 0
  ctx.save()
  if (!lowQuality && !isMouseDownedAndOver) {
    drawRoundedRectangle(ctx, {
      size: [options.size[0] - 2, options.size[1]],
      pos: [options.pos[0] + 1, options.pos[1] + 1],
      borderRadius,
      colorBackground: '#000000aa',
      colorStroke: '#000000aa'
    })
  }
  drawRoundedRectangle(ctx, {
    size: options.size,
    pos: [options.pos[0], options.pos[1] + pressed],
    borderRadius,
    colorBackground: isMouseDownedAndOver ? '#444' : LiteGraph.WIDGET_BGCOLOR,
    colorStroke: 'transparent'
  })
  if (lowQuality) {
    ctx.restore()
    return
  }
  if (!isMouseDownedAndOver) {
    const inner = [options.size[0] - 0.75, options.size[1] - 0.75]
    drawRoundedRectangle(ctx, { size: inner, pos: options.pos, borderRadius: borderRadius - 0.5, colorBackground: 'transparent', colorStroke: '#00000044' })
    drawRoundedRectangle(ctx, { size: inner, pos: [options.pos[0] + 0.75, options.pos[1] + 0.75], borderRadius: borderRadius - 0.5, colorBackground: 'transparent', colorStroke: '#ffffff11' })
  }
  drawRoundedRectangle(ctx, {
    size: options.size,
    pos: [options.pos[0], options.pos[1] + pressed],
    borderRadius,
    colorBackground: 'transparent'
  })
  if (text) {
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    ctx.fillStyle = LiteGraph.WIDGET_TEXT_COLOR
    ctx.fillText(text, options.size[0] / 2, options.pos[1] + options.size[1] / 2 + pressed)
  }
  ctx.restore()
}

class BaseWidget {
  constructor(name) {
    this.name = name
    this.type = 'custom'
    this.options = {}
    this.y = 0
    this.last_y = 0
    this.disabled = false
    this.mouseDowned = null
    this.isMouseDownedAndOver = false
    this.hitAreas = {}
    this.downedHitAreasForMove = []
    this.downedHitAreasForClick = []
  }

  serializeValue() {
    return this.value
  }

  clickWasWithinBounds(pos, bounds) {
    const xStart = bounds[0]
    const xEnd = xStart + (bounds.length > 2 ? bounds[2] : bounds[1])
    const clickedX = pos[0] >= xStart && pos[0] <= xEnd
    if (bounds.length === 2) return clickedX
    return clickedX && pos[1] >= bounds[1] && pos[1] <= bounds[1] + bounds[3]
  }

  mouse(event, pos, node) {
    if (event.type == 'pointerdown') {
      this.mouseDowned = [...pos]
      this.isMouseDownedAndOver = true
      this.downedHitAreasForMove.length = 0
      this.downedHitAreasForClick.length = 0
      let anyHandled = false
      for (const part of Object.values(this.hitAreas)) {
        if (!this.clickWasWithinBounds(pos, part.bounds)) continue
        if (part.onMove) this.downedHitAreasForMove.push(part)
        if (part.onClick) this.downedHitAreasForClick.push(part)
        if (part.onDown) anyHandled = part.onDown.apply(this, [event, pos, node, part]) == true || anyHandled
        part.wasMouseClickedAndIsOver = true
      }
      return this.onMouseDown(event, pos, node) ?? anyHandled
    }
    if (event.type == 'pointerup') {
      if (!this.mouseDowned) return true
      this.downedHitAreasForMove.length = 0
      const wasMouseDownedAndOver = this.isMouseDownedAndOver
      this.cancelMouseDown()
      let anyHandled = false
      for (const part of Object.values(this.hitAreas)) {
        if (part.onUp && this.clickWasWithinBounds(pos, part.bounds))
          anyHandled = part.onUp.apply(this, [event, pos, node, part]) == true || anyHandled
        part.wasMouseClickedAndIsOver = false
      }
      for (const part of this.downedHitAreasForClick) {
        if (this.clickWasWithinBounds(pos, part.bounds))
          anyHandled = part.onClick.apply(this, [event, pos, node, part]) == true || anyHandled
      }
      this.downedHitAreasForClick.length = 0
      if (wasMouseDownedAndOver) anyHandled = this.onMouseClick(event, pos, node) == true || anyHandled
      return this.onMouseUp(event, pos, node) ?? anyHandled
    }
    if (event.type == 'pointermove') {
      this.isMouseDownedAndOver = !!this.mouseDowned
      if (
        this.mouseDowned &&
        (pos[0] < 15 ||
          pos[0] > node.size[0] - 15 ||
          pos[1] < this.last_y ||
          pos[1] > this.last_y + LiteGraph.NODE_WIDGET_HEIGHT)
      ) {
        this.isMouseDownedAndOver = false
      }
      for (const part of Object.values(this.hitAreas)) {
        if (this.downedHitAreasForMove.includes(part)) part.onMove.apply(this, [event, pos, node, part])
        if (this.downedHitAreasForClick.includes(part))
          part.wasMouseClickedAndIsOver = this.clickWasWithinBounds(pos, part.bounds)
      }
      return this.onMouseMove(event, pos, node) ?? true
    }
    return false
  }

  cancelMouseDown() {
    this.mouseDowned = null
    this.isMouseDownedAndOver = false
    this.downedHitAreasForMove.length = 0
  }

  onMouseDown() {}
  onMouseUp() {}
  onMouseClick() {}
  onMouseMove() {}
}

class ButtonWidget extends BaseWidget {
  constructor(name, mouseClickCallback) {
    super(name)
    this.value = ''
    this.label = name
    this.mouseClickCallback = mouseClickCallback
  }

  draw(ctx, node, width, y, height) {
    drawWidgetButton(ctx, { size: [width - 30, height], pos: [15, y] }, this.label, this.isMouseDownedAndOver)
  }

  onMouseClick(event, pos, node) {
    return this.mouseClickCallback(event, pos, node)
  }
}

class DividerWidget extends BaseWidget {
  constructor() {
    super('divider')
    this.value = {}
    this.options = { serialize: false }
    this.widgetOptions = { marginTop: 4, marginBottom: 0, thickness: 0 }
  }

  draw() {}

  computeSize(width) {
    return [width, this.widgetOptions.marginTop + this.widgetOptions.marginBottom + this.widgetOptions.thickness]
  }
}

class HeaderWidget extends BaseWidget {
  constructor() {
    super('PowerLoraLoaderHeaderWidget')
    this.value = { type: 'PowerLoraLoaderHeaderWidget' }
    this.hitAreas = { toggle: { bounds: [0, 0], onDown: this.onToggleDown } }
    this.showModelAndClip = null
  }

  draw(ctx, node, w, posY, height) {
    if (!node.widgets.some(isLoraRow)) return
    this.showModelAndClip = node.properties[PROP_LABEL_SHOW_STRENGTHS] === PROP_VALUE_SHOW_STRENGTHS_SEPARATE
    const margin = 10
    const innerMargin = margin * 0.33
    const allLoraState = allLorasState(node)
    posY += 2
    const midY = posY + height * 0.5
    let posX = 10
    ctx.save()
    this.hitAreas.toggle.bounds = drawTogglePart(ctx, { posX, posY, height, value: allLoraState })
    if (!isLowQuality()) {
      posX += this.hitAreas.toggle.bounds[1] + innerMargin
      ctx.globalAlpha = app.canvas.editor_alpha * 0.55
      ctx.fillStyle = LiteGraph.WIDGET_TEXT_COLOR
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText('Toggle All', posX, midY)
      let rposX = node.size[0] - margin - innerMargin - innerMargin
      ctx.textAlign = 'center'
      ctx.fillText(this.showModelAndClip ? 'Clip' : 'Strength', rposX - NUMBER_PART_WIDTH / 2, midY)
      if (this.showModelAndClip) {
        rposX = rposX - NUMBER_PART_WIDTH - innerMargin * 2
        ctx.fillText('Model', rposX - NUMBER_PART_WIDTH / 2, midY)
      }
    }
    ctx.restore()
  }

  onToggleDown(event, pos, node) {
    toggleAllLoras(node)
    this.cancelMouseDown()
    return true
  }
}

class LoraWidget extends BaseWidget {
  constructor(name) {
    super(name)
    this.haveMouseMovedStrength = false
    this.loraInfoPromise = null
    this.loraInfo = null
    this.showModelAndClip = null
    this.hitAreas = {
      toggle: { bounds: [0, 0], onDown: this.onToggleDown },
      lora: { bounds: [0, 0], onClick: this.onLoraClick },
      info: { bounds: [0, 0], onDown: () => this.showLoraInfoDialog() },
      strengthDec: { bounds: [0, 0], onClick: () => this.stepStrength(-1, false) },
      strengthVal: { bounds: [0, 0], onClick: (event) => this.doOnStrengthValUp(event, false) },
      strengthInc: { bounds: [0, 0], onClick: () => this.stepStrength(1, false) },
      strengthAny: { bounds: [0, 0], onMove: (event) => this.doOnStrengthAnyMove(event, false) },
      strengthTwoDec: { bounds: [0, 0], onClick: () => this.stepStrength(-1, true) },
      strengthTwoVal: { bounds: [0, 0], onClick: (event) => this.doOnStrengthValUp(event, true) },
      strengthTwoInc: { bounds: [0, 0], onClick: () => this.stepStrength(1, true) },
      strengthTwoAny: { bounds: [0, 0], onMove: (event) => this.doOnStrengthAnyMove(event, true) }
    }
    this._value = { ...DEFAULT_LORA_WIDGET_DATA }
  }

  set value(v) {
    this._value = v
    if (typeof this._value !== 'object') {
      this._value = { ...DEFAULT_LORA_WIDGET_DATA }
      if (this.showModelAndClip) this._value.strengthTwo = this._value.strength
    }
    this.getLoraInfo()
  }

  get value() {
    return this._value
  }

  draw(ctx, node, w, posY, height) {
    const currentShowModelAndClip =
      node.properties[PROP_LABEL_SHOW_STRENGTHS] === PROP_VALUE_SHOW_STRENGTHS_SEPARATE
    if (this.showModelAndClip !== currentShowModelAndClip) {
      const oldShowModelAndClip = this.showModelAndClip
      this.showModelAndClip = currentShowModelAndClip
      if (this.showModelAndClip) {
        if (oldShowModelAndClip != null) this.value.strengthTwo = this.value.strength ?? 1
      } else {
        this.value.strengthTwo = null
        for (const part of ['strengthTwoDec', 'strengthTwoVal', 'strengthTwoInc', 'strengthTwoAny'])
          this.hitAreas[part].bounds = [0, -1]
      }
    }
    ctx.save()
    const margin = 10
    const innerMargin = margin * 0.33
    const midY = posY + height * 0.5
    let posX = margin
    drawRoundedRectangle(ctx, { pos: [posX, posY], size: [node.size[0] - margin * 2, height] })
    this.hitAreas.toggle.bounds = drawTogglePart(ctx, { posX, posY, height, value: this.value.on })
    posX += this.hitAreas.toggle.bounds[1] + innerMargin
    if (isLowQuality()) {
      ctx.restore()
      return
    }
    if (!this.value.on) ctx.globalAlpha = app.canvas.editor_alpha * 0.4
    ctx.fillStyle = LiteGraph.WIDGET_TEXT_COLOR
    let rposX = node.size[0] - margin - innerMargin - innerMargin
    const strengthValue = this.showModelAndClip ? (this.value.strengthTwo ?? 1) : (this.value.strength ?? 1)
    const [leftArrow, text, rightArrow] = drawNumberWidgetPart(ctx, {
      posX: rposX,
      posY,
      height,
      value: strengthValue,
      direction: -1,
      textColor: outOfRange(this.loraInfo, strengthValue) ? OUT_OF_RANGE_COLOR : undefined
    })
    this.hitAreas.strengthDec.bounds = leftArrow
    this.hitAreas.strengthVal.bounds = text
    this.hitAreas.strengthInc.bounds = rightArrow
    this.hitAreas.strengthAny.bounds = [leftArrow[0], rightArrow[0] + rightArrow[1] - leftArrow[0]]
    rposX = leftArrow[0] - innerMargin
    if (this.showModelAndClip) {
      rposX -= innerMargin
      this.hitAreas.strengthTwoDec.bounds = this.hitAreas.strengthDec.bounds
      this.hitAreas.strengthTwoVal.bounds = this.hitAreas.strengthVal.bounds
      this.hitAreas.strengthTwoInc.bounds = this.hitAreas.strengthInc.bounds
      this.hitAreas.strengthTwoAny.bounds = this.hitAreas.strengthAny.bounds
      const [leftArrow, text, rightArrow] = drawNumberWidgetPart(ctx, {
        posX: rposX,
        posY,
        height,
        value: this.value.strength ?? 1,
        direction: -1,
        textColor: outOfRange(this.loraInfo, this.value.strength) ? OUT_OF_RANGE_COLOR : undefined
      })
      this.hitAreas.strengthDec.bounds = leftArrow
      this.hitAreas.strengthVal.bounds = text
      this.hitAreas.strengthInc.bounds = rightArrow
      this.hitAreas.strengthAny.bounds = [leftArrow[0], rightArrow[0] + rightArrow[1] - leftArrow[0]]
      rposX = leftArrow[0] - innerMargin
    }
    if (showInfoBadge()) {
      const infoIconSize = height * 0.66
      rposX -= innerMargin
      const treatment = this.loraInfo?.raw?.civitai ? 'FILLED' : this.loraInfo?.hasInfoFile ? 'OUTLINED' : 'GRAYED'
      drawInfoIcon(ctx, rposX - infoIconSize, posY + (height - infoIconSize) / 2, infoIconSize, treatment)
      this.hitAreas.info.bounds = [rposX - infoIconSize, infoIconSize + innerMargin + innerMargin]
      rposX = rposX - infoIconSize - innerMargin
    } else {
      this.hitAreas.info.bounds = [0, 0]
    }
    const loraWidth = rposX - posX
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(fitString(ctx, String(this.value?.lora || 'None'), loraWidth), posX, midY)
    this.hitAreas.lora.bounds = [posX, loraWidth]
    ctx.globalAlpha = app.canvas.editor_alpha
    ctx.restore()
  }

  serializeValue() {
    const v = { ...this.value }
    if (!this.showModelAndClip) {
      delete v.strengthTwo
    } else {
      this.value.strengthTwo = this.value.strengthTwo ?? 1
      v.strengthTwo = this.value.strengthTwo
    }
    return v
  }

  onToggleDown() {
    this.value.on = !this.value.on
    this.cancelMouseDown()
    return true
  }

  onLoraClick(event, pos, node) {
    showLoraChooser(node, event, (value) => this.setLora(value))
    this.cancelMouseDown()
  }

  doOnStrengthAnyMove(event, isTwo) {
    if (!event.deltaX) return
    const prop = isTwo ? 'strengthTwo' : 'strength'
    this.haveMouseMovedStrength = true
    this.value[prop] = (this.value[prop] ?? 1) + event.deltaX * 0.05
  }

  doOnStrengthValUp(event, isTwo) {
    if (this.haveMouseMovedStrength) return
    const prop = isTwo ? 'strengthTwo' : 'strength'
    app.canvas.prompt('Value', this.value[prop], (v) => (this.value[prop] = Number(v)), event)
  }

  onMouseUp() {
    this.haveMouseMovedStrength = false
  }

  stepStrength(direction, isTwo) {
    const prop = isTwo ? 'strengthTwo' : 'strength'
    const strength = (this.value[prop] ?? 1) + 0.05 * direction
    this.value[prop] = Math.round(strength * 100) / 100
  }

  setLora(lora) {
    this.value.lora = lora
    this.loraInfo = null
    this.loraInfoPromise = null
    this.getLoraInfo()
  }

  showLoraInfoDialog() {
    if (!this.value.lora || this.value.lora === 'None' || !rgthree.RgthreeLoraInfoDialog) return
    const infoDialog = new rgthree.RgthreeLoraInfoDialog(this.value.lora).show()
    infoDialog.addEventListener('close', (e) => {
      if (e.detail.dirty) this.getLoraInfo(true)
    })
  }

  getLoraInfo(force = false) {
    if (!this.loraInfoPromise || force) {
      const promise =
        this.value.lora && this.value.lora != 'None'
          ? LORA_INFO_SERVICE.getInfo(this.value.lora, force, true)
          : Promise.resolve(null)
      this.loraInfoPromise = promise.then((v) => (this.loraInfo = v))
    }
    return this.loraInfoPromise
  }
}

function allLorasState(node) {
  let allOn = true
  let allOff = true
  for (const widget of node.widgets) {
    if (!isLoraRow(widget)) continue
    const on = widget.value?.on
    allOn = allOn && on === true
    allOff = allOff && on === false
    if (!allOn && !allOff) return null
  }
  return allOn && node.widgets?.length ? true : false
}

function toggleAllLoras(node) {
  const toggledTo = !allLorasState(node)
  for (const widget of node.widgets) {
    if (isLoraRow(widget) && widget.value?.on != null) widget.value.on = toggledTo
  }
}

async function showLoraChooser(node, event, onChoose) {
  let loras = (await rgthreeApi.getLoras()).map((l) => l.file)
  let prefix = ''
  if (node.properties[PROP_LABEL_LORA_MATCH]) {
    const rgx = new RegExp(node.properties[PROP_LABEL_LORA_MATCH])
    loras = loras.filter((l) => l.match(rgx))
    if (loras[0]) {
      prefix = loras[0]
      for (const lora of loras) {
        let similar = ''
        let i = 0
        while (prefix[i] && prefix[i] === lora[i]) similar += prefix[i++]
        prefix = similar
        if (!prefix) break
      }
      if (prefix) loras = loras.map((l) => l.replace(prefix, ''))
    }
  }
  new LiteGraph.ContextMenu(loras, {
    event,
    title: 'Choose a lora',
    scale: Math.max(1, app.canvas.ds?.scale ?? 1),
    className: 'dark',
    callback: (value) => {
      if (typeof value === 'string') onChoose(prefix + value)
      node.setDirtyCanvas(true, true)
    }
  })
}

function addNewLoraWidget(node, lora) {
  node.loraWidgetsCounter++
  const widget = node.addCustomWidget(new LoraWidget('lora_' + node.loraWidgetsCounter))
  if (lora) widget.setLora(lora)
  if (node.widgetButtonSpacer) moveArrayItem(node.widgets, widget, node.widgets.indexOf(node.widgetButtonSpacer))
  return widget
}

function addNonLoraWidgets(node) {
  moveArrayItem(node.widgets, node.addCustomWidget(new DividerWidget()), 0)
  moveArrayItem(node.widgets, node.addCustomWidget(new HeaderWidget()), 1)
  node.widgetButtonSpacer = node.addCustomWidget(new DividerWidget())
  node.addCustomWidget(
    new ButtonWidget('➕ Add Lora', (event) => {
      showLoraChooser(node, event, (value) => {
        if (value.includes('Power Lora Chooser') || value === 'NONE') return
        addNewLoraWidget(node, value)
        const computed = node.computeSize()
        node.size[1] = Math.max(node._tempHeight ?? 15, computed[1])
        node.setDirtyCanvas(true, true)
      })
      return true
    })
  )
}

function defaultSlotMenuItems(slot) {
  const items = []
  if (slot?.output?.links?.length) items.push({ content: 'Disconnect Links', slot })
  const inputOrOutput = slot.input || slot.output
  if (inputOrOutput) {
    if (inputOrOutput.removable)
      items.push(inputOrOutput.locked ? { content: 'Cannot remove' } : { content: 'Remove Slot', slot })
    if (!inputOrOutput.nameLocked) items.push({ content: 'Rename Slot', slot })
  }
  return items
}

app.registerExtension(
  scopedExtension({
    pack: 'rgthree-comfy',
    name: 'powerLoraLoader',
    types: [TYPE],
    async beforeRegisterNodeDef(nodeType) {
      rgthree = await loadRgthreeFolderModules()
      rgthree.addConnectionLayoutSupport?.(nodeType, app, [
        ['Left', 'Right'],
        ['Right', 'Left']
      ])
      nodeType[`@${PROP_LABEL_SHOW_STRENGTHS}`] = {
        type: 'combo',
        values: [PROP_VALUE_SHOW_STRENGTHS_SINGLE, PROP_VALUE_SHOW_STRENGTHS_SEPARATE]
      }
      nodeType[`@${PROP_LABEL_LORA_MATCH}`] = { type: 'string' }
      const proto = nodeType.prototype
      const { onNodeCreated, onAdded, configure, getExtraMenuOptions, getSlotInPosition } = proto

      proto.onNodeCreated = function () {
        const result = onNodeCreated?.apply(this, arguments)
        this.serialize_widgets = true
        this.loraWidgetsCounter = 0
        this.widgetButtonSpacer = null
        this.properties[PROP_LABEL_SHOW_STRENGTHS] = PROP_VALUE_SHOW_STRENGTHS_SINGLE
        this.properties[PROP_LABEL_LORA_MATCH] = ''
        void rgthreeApi.getLoras()
        addNonLoraWidgets(this)
        const computed = this.computeSize()
        this.size = this.size || [0, 0]
        this.size[0] = Math.max(this.size[0], computed[0])
        this.size[1] = Math.max(this.size[1], computed[1])
        this.setDirtyCanvas(true, true)
        return result
      }

      proto.onAdded = function () {
        const result = onAdded?.apply(this, arguments)
        const apiJson = rgthree.rgthree?.loadingApiJson
        const nodeData = apiJson?.[this.id]
        if (nodeData) {
          this.configure({
            widgets_values: Object.values(nodeData.inputs).filter((input) => typeof input?.lora === 'string')
          })
        }
        return result
      }

      proto.showHelp = function () {
        this.helpDialog = new RgthreeHelpDialog(this, helpFor(this)).show()
        this.helpDialog.addEventListener('close', () => (this.helpDialog = null))
      }

      proto.onKeyDown = function (event) {
        if (event.key == '?' && !this.helpDialog) this.showHelp()
      }

      proto.configure = function (info) {
        while (this.widgets?.length) this.removeWidget(this.widgets[0])
        this.widgetButtonSpacer = null
        if (info.id != null) configure.call(this, info)
        this._tempWidth = this.size[0]
        this._tempHeight = this.size[1]
        for (const widgetValue of info.widgets_values || []) {
          if (widgetValue?.lora !== undefined) addNewLoraWidget(this).value = { ...widgetValue }
        }
        addNonLoraWidgets(this)
        this.size[0] = this._tempWidth
        this.size[1] = Math.max(this._tempHeight, this.computeSize()[1])
      }

      proto.getExtraMenuOptions = function (canvas, options) {
        const result = getExtraMenuOptions?.apply(this, arguments)
        rgthree.addHelpMenuItem?.(this, helpFor(this), options)
        const entry = loraRowsEntry(this, app.canvas)
        if (entry) options.unshift(entry, null)
        return result
      }

      proto.getSlotInPosition = function (canvasX, canvasY) {
        const slot = getSlotInPosition.call(this, canvasX, canvasY)
        if (slot) return slot
        let lastWidget = null
        for (const widget of this.widgets) {
          if (!widget.last_y) return
          if (canvasY > this.pos[1] + widget.last_y) {
            lastWidget = widget
            continue
          }
          break
        }
        if (isLoraRow(lastWidget)) return { widget: lastWidget, output: { type: 'LORA WIDGET' } }
        return slot
      }

      proto.getSlotMenuOptions = function (slot) {
        if (isLoraRow(slot?.widget)) return loraRowItems(this, slot.widget, app.canvas)
        return defaultSlotMenuItems(slot)
      }

      proto.refreshComboInNode = function () {
        void rgthreeApi.getLoras(true)
      }
    }
  })
)
