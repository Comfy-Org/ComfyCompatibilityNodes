// The "Power Lora Loader (rgthree) (Compat)" stand-in. It runs on rgthree-comfy's own modules, loaded when its type
// registers, and copies from rgthree-comfy at bc48c6a (MIT, see LICENSE) only what rgthree doesn't export: the node's
// methods and its two row widgets, from web/comfyui/power_lora_loader.js, and the help text, edited to name the node
// menu's "LoRA rows". If any module or name it needs is missing, the node keeps each saved row unedited, with no
// controls, shows that rgthree-comfy is missing or changed, and the console names what is missing. An API JSON load
// keeps the rows only if rgthree.js loaded with its loadingApiJson; otherwise the marker says those rows are dropped.
// Limits: a swap to or from the original keeps the rows only on a frontend that configures the swapped node from the
// saved one (FRONT-5193), so this folder ships with or after that. Until rgthree takes upstream.patch, Power Puter
// doesn't see the stand-in, and dropping a workflow onto it finds the node only if the row counts match. Left out:
// rgthree's nodeCreated extension hook, key events other than '?', onModeChange, the configuring flag, the
// structured clone of properties in clone(), the initial 1.5x width, and the RgthreeBaseNode fields these methods
// don't read. Changed: onAdded configures from the API JSON at once, where rgthree waits 16 ms, and Remove calls the
// frontend's removeWidget (powerLoraRows.js).
import { app } from '../../../scripts/app.js'
import { originalModule, originalRoute, scopedExtension } from '../compatExtension.js'
import { isLoraRow, loraRowItems, loraRowsEntry } from './powerLoraRows.js'

const TYPE = 'Power Lora Loader (rgthree) (Compat)'
const PROP_LABEL_SHOW_STRENGTHS = 'Show Strengths'
const PROP_LABEL_LORA_MATCH = 'Match'
const PROP_VALUE_SHOW_STRENGTHS_SINGLE = 'Single Strength'
const PROP_VALUE_SHOW_STRENGTHS_SEPARATE = 'Separate Model & Clip'
const DEFAULT_LORA_WIDGET_DATA = { on: true, lora: null, strength: 1, strengthTwo: null }
const OUT_OF_RANGE_COLOR = '#c66'

/** rgthree's modules, each the instance rgthree itself runs, or null where one failed to load. */
export async function loadRgthree() {
  const [modelInfo, api, dialog, config, shared, main, utils, dialogInfo, canvas, widgets, menu, baseNode] =
    await Promise.all([
      originalRoute('rgthree-comfy', 'rgthree/common/model_info_service.js'),
      originalRoute('rgthree-comfy', 'rgthree/common/rgthree_api.js'),
      originalRoute('rgthree-comfy', 'rgthree/common/dialog.js'),
      originalRoute('rgthree-comfy', 'rgthree/config.js'),
      originalRoute('rgthree-comfy', 'rgthree/common/shared_utils.js'),
      originalModule('rgthree-comfy', 'rgthree.js'),
      originalModule('rgthree-comfy', 'utils.js'),
      originalModule('rgthree-comfy', 'dialog_info.js'),
      originalModule('rgthree-comfy', 'utils_canvas.js'),
      originalModule('rgthree-comfy', 'utils_widgets.js'),
      originalModule('rgthree-comfy', 'utils_menu.js'),
      originalModule('rgthree-comfy', 'base_node.js')
    ])
  return { modelInfo, api, dialog, config, shared, main, utils, dialogInfo, canvas, widgets, menu, baseNode }
}

/** The names the stand-in uses that the loaded rgthree lacks, so a rename upstream is reported, not silently dropped. */
export function missingFromRgthree(m) {
  const needs = [
    ['rgthree/common/model_info_service.js LORA_INFO_SERVICE.getInfo', m.modelInfo?.LORA_INFO_SERVICE?.getInfo],
    ['rgthree/common/rgthree_api.js rgthreeApi.getLoras', m.api?.rgthreeApi?.getLoras],
    ['rgthree/common/dialog.js RgthreeHelpDialog', m.dialog?.RgthreeHelpDialog],
    ['rgthree/config.js rgthreeConfig', m.config?.rgthreeConfig],
    ['rgthree/common/shared_utils.js moveArrayItem', m.shared?.moveArrayItem],
    ['rgthree.js rgthree.loadingApiJson', m.main?.rgthree && 'loadingApiJson' in m.main.rgthree ? true : null],
    ['utils.js addConnectionLayoutSupport', m.utils?.addConnectionLayoutSupport],
    ['utils.js addHelpMenuItem', m.utils?.addHelpMenuItem],
    ['dialog_info.js RgthreeLoraInfoDialog', m.dialogInfo?.RgthreeLoraInfoDialog],
    ['utils_canvas.js drawInfoIcon', m.canvas?.drawInfoIcon],
    ['utils_canvas.js drawNumberWidgetPart.WIDTH_TOTAL', m.canvas?.drawNumberWidgetPart?.WIDTH_TOTAL],
    ['utils_canvas.js drawRoundedRectangle', m.canvas?.drawRoundedRectangle],
    ['utils_canvas.js drawTogglePart', m.canvas?.drawTogglePart],
    ['utils_canvas.js fitString', m.canvas?.fitString],
    ['utils_canvas.js isLowQuality', m.canvas?.isLowQuality],
    ['utils_widgets.js RgthreeBaseWidget', m.widgets?.RgthreeBaseWidget],
    ['utils_widgets.js RgthreeBaseWidget.prototype.cancelMouseDown', m.widgets?.RgthreeBaseWidget?.prototype?.cancelMouseDown],
    ['utils_widgets.js RgthreeBaseWidget.prototype.onMouseUp', m.widgets?.RgthreeBaseWidget?.prototype?.onMouseUp],
    ['utils_widgets.js RgthreeBetterButtonWidget', m.widgets?.RgthreeBetterButtonWidget],
    ['utils_widgets.js RgthreeDividerWidget', m.widgets?.RgthreeDividerWidget],
    ['utils_menu.js showLoraChooser', m.menu?.showLoraChooser],
    [
      'base_node.js RgthreeBaseNode.prototype.defaultGetSlotMenuOptions',
      m.baseNode?.RgthreeBaseNode?.prototype?.defaultGetSlotMenuOptions
    ]
  ]
  return needs.filter(([, found]) => found == null).map(([name]) => name)
}

function helpFor(node) {
  return `
      <p>
        The ${node.type.replace(' (rgthree)', '')} is a powerful node that condenses 100s of pixels
        of functionality in a single, dynamic node that allows you to add loras, change strengths,
        and quickly toggle on/off all without taking up half your screen.
      </p>
      <ul>
        <li><p>
          Add as many Lora's as you would like by clicking the "+ Add Lora" button.
          There's no real limit!
        </p></li>
        <li><p>
          Right-click on a Lora widget, or open its row under "LoRA rows" in the node's menu, for special
          options to move the lora up or down (no image affect, only presentational), toggle it on/off, or
          delete the row all together.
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

function outOfRange(info, strength) {
  return (
    (info?.strengthMax != null && strength > info.strengthMax) ||
    (info?.strengthMin != null && strength < info.strengthMin)
  )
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
  const toggledTo = !node.allLorasState()
  for (const widget of node.widgets) {
    if (isLoraRow(widget) && widget.value?.on != null) widget.value.on = toggledTo
  }
}

/** The node's parts that rgthree doesn't export, built on the rgthree modules `m`. */
function powerLoraLoaderParts(m) {
  const { drawInfoIcon, drawNumberWidgetPart, drawRoundedRectangle, drawTogglePart, fitString, isLowQuality } =
    m.canvas
  const { RgthreeBaseWidget, RgthreeBetterButtonWidget, RgthreeDividerWidget } = m.widgets
  const { LORA_INFO_SERVICE } = m.modelInfo
  const { rgthreeApi } = m.api
  const { moveArrayItem } = m.shared
  const numberPartWidth = drawNumberWidgetPart.WIDTH_TOTAL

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
    m.menu.showLoraChooser(
      event,
      (value) => {
        if (typeof value === 'string') onChoose(prefix + value)
        node.setDirtyCanvas(true, true)
      },
      null,
      [...loras]
    )
  }

  class HeaderWidget extends RgthreeBaseWidget {
    constructor() {
      super('PowerLoraLoaderHeaderWidget')
      this.value = { type: 'PowerLoraLoaderHeaderWidget' }
      this.type = 'custom'
      this.hitAreas = { toggle: { bounds: [0, 0], onDown: this.onToggleDown } }
      this.showModelAndClip = null
    }

    draw(ctx, node, w, posY, height) {
      if (!node.widgets.some(isLoraRow)) return
      this.showModelAndClip = node.properties[PROP_LABEL_SHOW_STRENGTHS] === PROP_VALUE_SHOW_STRENGTHS_SEPARATE
      const margin = 10
      const innerMargin = margin * 0.33
      const allLoraState = node.allLorasState()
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
        ctx.fillText(this.showModelAndClip ? 'Clip' : 'Strength', rposX - numberPartWidth / 2, midY)
        if (this.showModelAndClip) {
          rposX = rposX - numberPartWidth - innerMargin * 2
          ctx.fillText('Model', rposX - numberPartWidth / 2, midY)
        }
      }
      ctx.restore()
    }

    onToggleDown(event, pos, node) {
      node.toggleAllLoras()
      this.cancelMouseDown()
      return true
    }
  }

  class LoraWidget extends RgthreeBaseWidget {
    constructor(name) {
      super(name)
      this.type = 'custom'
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

    setLora(lora) {
      this._value.lora = lora
      this.getLoraInfo()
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
      if (m.config.rgthreeConfig.nodes?.power_lora_loader?.show_info_badge) {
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
      node.showLoraChooser(event, (value) => {
        this.value.lora = value
        this.loraInfo = null
        this.getLoraInfo()
      })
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

    onMouseUp(event, pos, node) {
      super.onMouseUp(event, pos, node)
      this.haveMouseMovedStrength = false
    }

    stepStrength(direction, isTwo) {
      const prop = isTwo ? 'strengthTwo' : 'strength'
      const strength = (this.value[prop] ?? 1) + 0.05 * direction
      this.value[prop] = Math.round(strength * 100) / 100
    }

    showLoraInfoDialog() {
      if (!this.value.lora || this.value.lora === 'None') return
      const infoDialog = new m.dialogInfo.RgthreeLoraInfoDialog(this.value.lora).show()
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

  function addNewLoraWidget(node, lora) {
    node.loraWidgetsCounter++
    const widget = node.addCustomWidget(new LoraWidget('lora_' + node.loraWidgetsCounter))
    if (lora) widget.setLora(lora)
    if (node.widgetButtonSpacer) moveArrayItem(node.widgets, widget, node.widgets.indexOf(node.widgetButtonSpacer))
    return widget
  }

  function addNonLoraWidgets(node) {
    const spacing = { marginTop: 4, marginBottom: 0, thickness: 0 }
    const divider = node.addCustomWidget(new RgthreeDividerWidget(spacing))
    moveArrayItem(node.widgets, divider, 0)
    const header = node.addCustomWidget(new HeaderWidget())
    moveArrayItem(node.widgets, header, 1)
    node.widgetButtonSpacer = node.addCustomWidget(new RgthreeDividerWidget(spacing))
    node.addCustomWidget(
      new RgthreeBetterButtonWidget('➕ Add Lora', (event) => {
        node.showLoraChooser(event, (value) => {
          if (value.includes('Power Lora Chooser') || value === 'NONE') return
          node.addNewLoraWidget(value)
          const computed = node.computeSize()
          node.size[1] = Math.max(node._tempHeight ?? 15, computed[1])
          node.setDirtyCanvas(true, true)
        })
        return true
      })
    )
  }

  return { addNewLoraWidget, addNonLoraWidgets, showLoraChooser }
}

function patchPowerLoraLoader(nodeType, m) {
  const { addNewLoraWidget, addNonLoraWidgets, showLoraChooser } = powerLoraLoaderParts(m)
  const { rgthreeApi } = m.api
  const { moveArrayItem } = m.shared
  m.utils.addConnectionLayoutSupport(nodeType, app, [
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
    this.addNonLoraWidgets()
    const computed = this.computeSize()
    this.size = this.size || [0, 0]
    this.size[0] = Math.max(this.size[0], computed[0])
    this.size[1] = Math.max(this.size[1], computed[1])
    this.setDirtyCanvas(true, true)
    return result
  }

  proto.onAdded = function () {
    const result = onAdded?.apply(this, arguments)
    const nodeData = m.main.rgthree.loadingApiJson?.[this.id]
    if (nodeData) {
      this.configure({
        widgets_values: Object.values(nodeData.inputs).filter((input) => typeof input?.lora === 'string')
      })
    }
    return result
  }

  proto.addNewLoraWidget = function (lora) {
    return addNewLoraWidget(this, lora)
  }

  proto.addNonLoraWidgets = function () {
    addNonLoraWidgets(this)
  }

  proto.showLoraChooser = function (event, onChoose) {
    return showLoraChooser(this, event, onChoose)
  }

  proto.hasLoraWidgets = function () {
    return !!this.widgets?.find((w) => w.name?.startsWith('lora_'))
  }

  proto.allLorasState = function () {
    return allLorasState(this)
  }

  proto.toggleAllLoras = function () {
    toggleAllLoras(this)
  }

  proto.getHelp = function () {
    return helpFor(this)
  }

  proto.showHelp = function () {
    this.helpDialog = new m.dialog.RgthreeHelpDialog(this, this.getHelp()).show()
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
      if (widgetValue?.lora !== undefined) this.addNewLoraWidget().value = { ...widgetValue }
    }
    this.addNonLoraWidgets()
    this.size[0] = this._tempWidth
    this.size[1] = Math.max(this._tempHeight, this.computeSize()[1])
  }

  proto.getExtraMenuOptions = function (canvas, options) {
    const result = getExtraMenuOptions?.apply(this, arguments)
    m.utils.addHelpMenuItem(this, this.getHelp(), options)
    const entry = loraRowsEntry(this, app.canvas, moveArrayItem)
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
    if (isLoraRow(slot?.widget)) return loraRowItems(this, slot.widget, app.canvas, moveArrayItem)
    return m.baseNode.RgthreeBaseNode.prototype.defaultGetSlotMenuOptions.call(this, slot)
  }

  proto.refreshComboInNode = function () {
    void rgthreeApi.getLoras(true)
  }
}

function keepRowsWithoutRgthree(nodeType, rgthree) {
  const proto = nodeType.prototype
  const { onNodeCreated, onAdded, configure } = proto
  proto.onNodeCreated = function () {
    const result = onNodeCreated?.apply(this, arguments)
    this.serialize_widgets = true
    this.addCustomWidget({
      type: 'button',
      name: rgthree
        ? 'rgthree-comfy is missing or changed: rows kept, not editable'
        : 'rgthree-comfy is missing or changed: workflow rows kept, not editable; API JSON rows dropped',
      value: null,
      serialize: false,
      options: { serialize: false },
      callback() {}
    })
    return result
  }
  proto.configure = function (info) {
    for (const widget of this.widgets?.filter((widget) => widget.name.startsWith('lora_')) ?? [])
      this.removeWidget(widget)
    configure.call(this, { ...info, widgets_values: [] })
    const rows = (info.widgets_values ?? []).filter((value) => value?.lora !== undefined)
    rows.forEach((value, index) =>
      this.addCustomWidget({ type: 'rgthree-lora-row', name: `lora_${index + 1}`, value: { ...value }, options: {} })
    )
  }
  proto.onAdded = function () {
    const result = onAdded?.apply(this, arguments)
    const nodeData = rgthree?.loadingApiJson?.[this.id]
    if (nodeData) this.configure({ widgets_values: Object.values(nodeData.inputs) })
    return result
  }
}

app.registerExtension(
  scopedExtension({
    pack: 'rgthree-comfy',
    name: 'powerLoraLoader',
    types: [TYPE],
    async beforeRegisterNodeDef(nodeType) {
      const modules = await loadRgthree()
      const missing = missingFromRgthree(modules)
      if (missing.length) {
        console.error(`${TYPE}: keeps its rows unedited; the loaded rgthree-comfy lacks ${missing.join(', ')}`)
        const rgthree = modules.main?.rgthree
        keepRowsWithoutRgthree(nodeType, rgthree && 'loadingApiJson' in rgthree ? rgthree : null)
        return
      }
      patchPowerLoraLoader(nodeType, modules)
    }
  })
)
