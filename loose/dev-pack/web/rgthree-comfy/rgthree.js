import { app } from '../../../scripts/app.js'

const REROUTE = 'Reroute (rgthree)'
const RELAY = 'Mute / Bypass Relay (rgthree)'
const DEFAULT_RELAY_MAPPING = {
  on_muted_inputs: 'MUTE',
  on_bypassed_inputs: 'BYPASS',
  on_any_active_inputs: 'ACTIVE'
}
const TEXT_STYLE =
  'overflow:hidden;white-space:nowrap;text-overflow:ellipsis;pointer-events:none;'

function compatType(type) {
  return `${type} (Compat)`
}

function addTextRow(node, name) {
  const widget = node.addDOMWidget(name, 'compat_text', document.createElement('div'), {
    hideOnZoom: false,
    getMinHeight: () => 17
  })
  widget.serialize = false
  widget.hidden = true
  return widget
}

/** Replaces the original's canvas-drawn text with a text row; subclasses supply its content and style. */
function withTextRow(Base, type, rowName) {
  return class extends Base {
    static type = compatType(type)
    comfyClass = compatType(type)
    compatText = addTextRow(this, rowName)

    get title() {
      return super.title
    }

    set title(value) {
      super.title = value
      this.refreshCompatText()
    }

    onPropertyChanged(...args) {
      const result = super.onPropertyChanged?.(...args)
      this.refreshCompatText()
      return result
    }

    getExtraMenuOptions(canvas, options) {
      const ownOptionsStart = options.length
      const result = super.getExtraMenuOptions?.(canvas, options)
      for (const option of options.slice(ownOptionsStart)) {
        const callback = option?.callback
        if (!callback) continue
        option.callback = (...args) => {
          const value = callback(...args)
          this.refreshCompatText()
          return value
        }
      }
      return result
    }

    onDrawForeground() {}

    refreshCompatText() {
      const row = this.compatText
      if (!row) return
      const text = this.compatTextContent()
      row.element.style.cssText = TEXT_STYLE + this.compatTextStyle()
      row.element.textContent = text
      row.hidden = !text
      this.setDirtyCanvas(true, true)
    }
  }
}

function rerouteCompat(Reroute) {
  return class extends withTextRow(Reroute, REROUTE, 'label') {
    applyNodeSize() {
      super.applyNodeSize()
      this.refreshCompatText()
    }

    compatTextContent() {
      if (!this.properties?.showLabel || this.size[0] <= 10) return ''
      return this.title && this.title !== REROUTE
        ? this.title
        : (this.outputs?.[0]?.type ?? '')
    }

    compatTextStyle() {
      return `color:#888;font:${Math.min(14, (this.size[1] * 0.65) | 0)}px Arial;text-align:center`
    }
  }
}

function relayCompat(Relay) {
  return class extends withTextRow(Relay, RELAY, 'status') {
    compatTextContent() {
      const isDefault = Object.entries(DEFAULT_RELAY_MAPPING).every(
        ([key, value]) => this.properties[key] === value
      )
      if (isDefault) return ''
      const {
        on_muted_inputs: muted,
        on_bypassed_inputs: bypassed,
        on_any_active_inputs: active
      } = this.properties
      return `*(MUTE > ${muted},  BYPASS > ${bypassed},  ACTIVE > ${active})`
    }

    compatTextStyle() {
      return `color:${LiteGraph.WIDGET_SECONDARY_TEXT_COLOR};font:italic ${LiteGraph.NODE_SUBTEXT_SIZE - 2}px Arial;padding-left:15px`
    }
  }
}

function registerCompat(type, makeCompat) {
  const Original = LiteGraph.registered_node_types[type]
  if (!Original) return
  const Compat = makeCompat(Original)
  LiteGraph.registerNodeType(Compat.type, Compat)
}

app.registerExtension({
  name: 'ComfyCompatibilityNodes.rgthree-comfy',
  setup() {
    registerCompat(REROUTE, rerouteCompat)
    registerCompat(RELAY, relayCompat)
  }
})
