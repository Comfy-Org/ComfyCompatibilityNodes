import { app } from '../../../scripts/app.js'
import { scopedExtension } from '../compatExtension.js'
import { PLOT_WIDGETS, focusedPlotSuggestions } from './xy_plot_completion.js'

const STAND_IN = 'ttN advanced xyPlot (Compat)'

app.registerExtension(
  scopedExtension({
    pack: 'comfyui_tinyterranodes',
    name: 'xyPlotCompletion',
    types: [STAND_IN],
    widgetAugmentations: [
      {
        id: 'plot',
        kind: 'text-completion',
        target: ({ widgetName }) => PLOT_WIDGETS.includes(widgetName),
        delimiters: '\n',
        minQueryLength: 0,
        openOnClick: true,
        suggest: (query, { textAfter }) =>
          focusedPlotSuggestions({
            graph: app.canvas?.graph,
            element: document.activeElement,
            type: STAND_IN,
            query,
            textAfter
          })
      }
    ]
  })
)
