import {
  comfyExpect as expect,
  comfyPageFixture as test
} from '@e2e/fixtures/ComfyPage'
import type { ComfyPage } from '@e2e/fixtures/ComfyPage'
import type { NodeId } from '@comfyorg/graph-model/nodeId'
import {
  PACK_RENDERERS,
  PACK_TAGS,
  addPackNode,
  dispatchPackEvent,
  expectPackLoaded,
  keepMixlabOffNodeDrawHooks,
  showEmptyGraphAtZoomOne
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks'

const CHOOSE_EVENT = 'easyuse-image-choose'
const STAND_IN = 'easy imageChooser (Compat)'

function imageUrls(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    filename: `n2a_easyuse_${index}.png`,
    subfolder: '',
    type: 'input'
  }))
}

function chooserState(comfyPage: ComfyPage, id: NodeId) {
  return comfyPage.page.evaluate((id) => {
    const node = window.app!.graph.getNodeById(id)
    if (!node) return null
    const images: unknown = Reflect.get(node, 'imageData')
    return {
      images: Array.isArray(images) ? images.length : -1,
      savedMode: Reflect.get(node.serialize(), 'currentMode')
    }
  }, id)
}

async function countChooseListeners(comfyPage: ComfyPage) {
  await comfyPage.page.evaluate((type) => {
    const live = new Set<unknown>()
    Reflect.set(window, '__n2aChooseListeners', live)
    const add = EventTarget.prototype.addEventListener
    const remove = EventTarget.prototype.removeEventListener
    EventTarget.prototype.addEventListener = function (
      name,
      listener,
      ...rest
    ) {
      if (name === type) live.add(listener)
      return add.call(this, name, listener, ...rest)
    }
    EventTarget.prototype.removeEventListener = function (
      name,
      listener,
      ...rest
    ) {
      if (name === type) live.delete(listener)
      return remove.call(this, name, listener, ...rest)
    }
  }, CHOOSE_EVENT)
  return () =>
    comfyPage.page.evaluate(() => {
      const live: unknown = Reflect.get(window, '__n2aChooseListeners')
      return live instanceof Set ? live.size : -1
    })
}

async function sendImages(comfyPage: ComfyPage, id: NodeId, count: number) {
  await dispatchPackEvent(comfyPage, CHOOSE_EVENT, {
    id: Number(id),
    urls: imageUrls(count)
  })
}

for (const renderer of PACK_RENDERERS) {
  test.describe(
    `Easy-Use chooser listeners on ${renderer.name}`,
    { tag: [...PACK_TAGS, ...renderer.tags] },
    () => {
      test.beforeEach(async ({ comfyPage }) => {
        await expectPackLoaded(comfyPage, 'ComfyUI-Easy-Use')
        await keepMixlabOffNodeDrawHooks(comfyPage)
        await showEmptyGraphAtZoomOne(comfyPage)
      })

      test('an event for one chooser touches only that chooser, and the other still works after the first is removed', async ({
        comfyPage
      }) => {
        const first = await addPackNode(
          comfyPage,
          STAND_IN,
          [100, 60],
          [400, 300]
        )
        const second = await addPackNode(
          comfyPage,
          STAND_IN,
          [600, 60],
          [400, 300]
        )

        await sendImages(comfyPage, first, 2)
        await expect
          .poll(async () => (await chooserState(comfyPage, first))?.images)
          .toBe(2)
        expect((await chooserState(comfyPage, second))?.images).toBe(0)

        await comfyPage.page.evaluate((id) => {
          const graph = window.app!.graph
          graph.remove(graph.getNodeById(id)!)
        }, first)
        await sendImages(comfyPage, second, 3)
        await expect
          .poll(async () => (await chooserState(comfyPage, second))?.images)
          .toBe(3)
      })

      test('chooser listeners live only while a chooser is in the graph', async ({
        comfyPage
      }) => {
        const liveListeners = await countChooseListeners(comfyPage)
        await comfyPage.page.evaluate((type) => {
          const node = window.LiteGraph!.createNode(type)
          if (!node) throw new Error('compat chooser type is not registered')
        }, STAND_IN)
        const id = await addPackNode(comfyPage, STAND_IN, [100, 60], [400, 300])
        expect(await liveListeners()).toBe(1)

        await comfyPage.page.evaluate((id) => {
          const graph = window.app!.graph
          graph.remove(graph.getNodeById(id)!)
        }, id)
        expect(await liveListeners()).toBe(0)
      })

      test('the saved mode follows the mode widget', async ({ comfyPage }) => {
        const id = await addPackNode(comfyPage, STAND_IN, [100, 60], [400, 300])
        await comfyPage.page.evaluate((id) => {
          const node = window.app!.graph.getNodeById(id)!
          node.widgets!.find((widget) => widget.name === 'mode')!.value =
            'Keep Last Selection'
        }, id)
        expect((await chooserState(comfyPage, id))?.savedMode).toBe(
          'Keep Last Selection'
        )
      })
    }
  )
}
