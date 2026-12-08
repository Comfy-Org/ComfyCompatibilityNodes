// Nodes 2.0-safe frontend for the compatibility nodes in this folder.
// Use only supported APIs: DOM widgets (node.addDOMWidget), the standard widget API, badges.
// Never canvas draw hooks (onDrawForeground, onDrawBackground, widget.draw) or widget.last_y.
import { app } from '../../../../scripts/app.js'

const COMPAT_TYPES = new Set(['<OriginalType> (Compat)'])

app.registerExtension({
  name: 'ComfyCompatibilityNodes.<cnr_id>',
  beforeRegisterNodeDef(nodeType, nodeData) {
    if (!COMPAT_TYPES.has(nodeData.name)) return
    const onNodeCreated = nodeType.prototype.onNodeCreated
    nodeType.prototype.onNodeCreated = function () {
      onNodeCreated?.apply(this, arguments)
      // Build the node's controls here.
    }
  }
})

// A compat extension (CompatExtension in __init__.py) must switch itself off unless active:
//   const status = await (await api.fetchApi('/comfy_compat/status')).json()
//   if (!status['<cnr_id>']?.items['<extension name>']?.active) return
// (import { api } from '../../../../scripts/api.js')
