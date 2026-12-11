
    it('R4 a declined Vue-mode press leaves no pointer capture on the canvas', () => {
      LiteGraph.vueNodesMode = true
      const forwarding = forwardingNodeElement()
      forwarding.widgetElement.dispatchEvent(
        pointerEvent('pointerdown', ...A_BODY, { bubbles: true, buttons: 1 })
      )
      expect(canvas.canvas.hasPointerCapture(1)).toBe(false)
    })

    it('R4 control: a classic press captures', () => {
      const forwarding = forwardingNodeElement()
      forwarding.widgetElement.dispatchEvent(
        pointerEvent('pointerdown', ...A_BODY, { bubbles: true, buttons: 1 })
      )
      expect(canvas.canvas.hasPointerCapture(1)).toBe(true)
    })
  })
})
