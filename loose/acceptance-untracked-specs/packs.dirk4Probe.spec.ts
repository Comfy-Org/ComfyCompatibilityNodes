import { comfyPageFixture as test } from '@e2e/fixtures/ComfyPage'
import {
  PACK_TAGS,
  addPackNode,
  expectPackLoaded,
  keepMixlabOffNodeDrawHooks,
  nodeGeometry,
  showEmptyGraphAtZoomOne
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks'
import {
  LOAD_VIDEO,
  previewVideo,
  loadVideoIntoNode
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks.videohelpersuite'

test.describe('DIRK4 probe', { tag: [...PACK_TAGS, '@vue-nodes'] }, () => {
  test('VHS preview press path', async ({ comfyPage, comfyFiles }) => {
    await expectPackLoaded(comfyPage, 'ComfyUI-VideoHelperSuite')
    await keepMixlabOffNodeDrawHooks(comfyPage)
    await showEmptyGraphAtZoomOne(comfyPage)
    const id = await addPackNode(comfyPage, LOAD_VIDEO, [100, 60], [340, 300])
    await loadVideoIntoNode(comfyPage, comfyFiles, id)
    const video = previewVideo(comfyPage, id)
    await video.waitFor()
    const info = await comfyPage.page.evaluate((nodeId) => {
      const node = window.app!.graph.getNodeById(nodeId)!
      const w = node.widgets!.find((x) => x.name === 'videopreview') as unknown as {
        onPointerDown?: unknown
        element?: HTMLElement
      }
      const root = document.querySelector(`[data-node-id="${nodeId}"]`)!
      const log: string[] = []
      ;(window as unknown as { __log: string[] }).__log = log
      const domEl = w.element?.parentElement
      for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
        domEl?.addEventListener(type, (e) => {
          if (type !== 'pointermove' || log.length < 40)
            log.push(`domEl ${type} target=${(e.target as Element).tagName} cancel=${e.cancelBubble}`)
        })
        root.addEventListener(type, (e) => {
          if (type !== 'pointermove' || log.length < 40)
            log.push(`root ${type} cancel=${e.cancelBubble}`)
        })
        document.addEventListener(type, (e) => {
          if (type !== 'pointermove' || log.length < 40)
            log.push(`doc ${type} target=${(e.target as Element).tagName}`)
        }, true)
      }
      return {
        hasHook: typeof w.onPointerDown,
        widgets: node.widgets!.map((x) => `${x.name}:${x.type}:${typeof (x as { onPointerDown?: unknown }).onPointerDown}`),
        elementTag: w.element?.tagName,
        elementClass: w.element?.className,
        domElClass: domEl?.className
      }
    }, id)
    console.log('INFO', JSON.stringify(info))
    const box = await video.boundingBox()
    const start = { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 }
    const before = await nodeGeometry(comfyPage, id)
    const { mouse } = comfyPage.page
    await mouse.move(start.x, start.y)
    await mouse.down()
    await mouse.move(start.x + 150, start.y + 80, { steps: 10 })
    await mouse.up()
    await comfyPage.nextFrame()
    const after = await nodeGeometry(comfyPage, id)
    const log = await comfyPage.page.evaluate(
      () => (window as unknown as { __log: string[] }).__log
    )
    console.log('MOVED', before.pos, after.pos)
    console.log('LOG\n' + log.join('\n'))
  })
})
