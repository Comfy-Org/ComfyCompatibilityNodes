import type { NodeId } from '@comfyorg/graph-model/nodeId'
import { toNodeId } from '@comfyorg/graph-model/nodeId'
import type { TestInfo } from '@playwright/test'

import type { ComfyPage } from '@e2e/fixtures/ComfyPage'
import {
  comfyExpect as expect,
  comfyPageFixture as test
} from '@e2e/fixtures/ComfyPage'
import {
  PACK_RENDERERS,
  PACK_TAGS,
  expectPackLoaded,
  keepMixlabOffNodeDrawHooks,
  showEmptyGraphAtZoomOne
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks'

const PROBE = 'deno refresh probe'
const H3_LOADERS = [
  'DenoMiniMaxH3ReferenceImageLoader',
  'DenoMiniMaxH3ReferenceImageLoader (Compat)'
]
const LOADERS = [
  'DenoMultiImageLoader',
  'DenoMultiImageLoader (Compat)',
  ...H3_LOADERS
]
const PATHS = ['n2a_refresh_a.png', 'n2a_refresh_b.png']
const AUDIO = [
  { id: 'n2a-audio-1', path: 'n2a_probe_1.wav', enabled: true },
  { id: 'n2a-audio-2', path: 'n2a_probe_2.wav', enabled: false }
]

function record(testInfo: TestInfo, description: string) {
  testInfo.annotations.push({ type: PROBE, description })
  console.log(`[deno refresh] ${testInfo.title}: ${description}`)
}

async function addLoader(
  comfyPage: ComfyPage,
  type: string
): Promise<NodeId | null> {
  const id = await comfyPage.page.evaluate((type) => {
    const { app, LiteGraph } = window
    if (!(type in LiteGraph!.registered_node_types)) return null
    const node = LiteGraph!.createNode(type)!
    node.pos = [100, 160]
    node.setSize([380, 620])
    app!.graph.add(node)
    app!.canvas.setDirty(true, true)
    return String(node.id)
  }, type)
  if (id == null) return null
  const nodeId = toNodeId(id)
  if (comfyPage.isVueNodes)
    await expect(comfyPage.vueNodes.getNodeLocator(nodeId)).toBeVisible()
  await comfyPage.nextFrame()
  return nodeId
}

function valueDescriptor(comfyPage: ComfyPage, id: NodeId, name: string) {
  return comfyPage.page.evaluate(
    ({ id, name }) => {
      const widget = window
        .app!.graph.getNodeById(id)!
        .widgets!.find((w) => w.name === name)!
      const own = Object.getOwnPropertyDescriptor(widget, 'value')
      return own
        ? `own get=${!!own.get} set=${!!own.set} configurable=${own.configurable}`
        : 'inherited'
    },
    { id, name }
  )
}

function setWithCanvasPaused(
  comfyPage: ComfyPage,
  id: NodeId,
  name: string,
  value: string
) {
  return comfyPage.page.evaluate(
    ({ id, name, value }) => {
      const canvas = window.app!.canvas
      canvas.pause_rendering = true
      const widget = window
        .app!.graph.getNodeById(id)!
        .widgets!.find((w) => w.name === name)!
      let callbacks = 0
      const callback = widget.callback
      widget.callback = function (...args) {
        callbacks++
        return callback?.apply(this, args)
      }
      widget.value = value
      return callbacks
    },
    { id, name, value }
  )
}

function resumeCanvas(comfyPage: ComfyPage) {
  return comfyPage.page.evaluate(() => {
    window.app!.canvas.pause_rendering = false
  })
}

function cardCount(comfyPage: ComfyPage) {
  return comfyPage.page.evaluate(
    (paths) =>
      paths.filter((path) => document.querySelector(`[data-path="${path}"]`))
        .length,
    PATHS
  )
}

function audioRows(comfyPage: ComfyPage, id: NodeId) {
  return comfyPage.page.evaluate((id) => {
    const node = window.app!.graph.getNodeById(id)! as unknown as {
      __denoH3Audio?: { section: HTMLElement }
      outputs: unknown[]
    }
    const rows =
      node.__denoH3Audio?.section.querySelectorAll('[data-deno-audio-id]')
        .length ?? -1
    return `rows=${rows} outputs=${node.outputs.length}`
  }, id)
}

for (const renderer of PACK_RENDERERS) {
  test.describe(
    `${PROBE} on ${renderer.name}`,
    { tag: [...PACK_TAGS, ...renderer.tags] },
    () => {
      test.beforeEach(async ({ comfyPage }) => {
        await keepMixlabOffNodeDrawHooks(comfyPage)
        await expectPackLoaded(comfyPage, 'comfyui-deno-custom-nodes')
        await showEmptyGraphAtZoomOne(comfyPage)
      })

      test.afterEach(async ({ comfyPage }) => {
        await resumeCanvas(comfyPage)
      })

      for (const type of LOADERS) {
        test(`a scripted image_paths set renders the cards with the canvas paused (${type})`, async ({
          comfyPage
        }, testInfo) => {
          const id = await addLoader(comfyPage, type)
          // oxlint-disable-next-line playwright/no-skipped-test -- stand-ins differ by run
          test.skip(id == null, `${type} is not registered in this run`)
          const descriptor = await valueDescriptor(
            comfyPage,
            id!,
            'image_paths'
          )
          const callbacks = await setWithCanvasPaused(
            comfyPage,
            id!,
            'image_paths',
            PATHS.join('\n')
          )
          let cards = 0
          await expect
            .poll(async () => (cards = await cardCount(comfyPage)), {
              timeout: 2_000
            })
            .toBe(PATHS.length)
            .catch(() => undefined)
          record(
            testInfo,
            `value ${descriptor}; callbacks on set ${callbacks}; cards with the canvas paused ${cards}/${PATHS.length}`
          )
          expect(cards, 'cards rendered without a canvas draw').toBe(
            PATHS.length
          )
        })
      }

      for (const type of H3_LOADERS) {
        test(`a scripted audio_sources set renders the rows and outputs with the canvas paused (${type})`, async ({
          comfyPage
        }, testInfo) => {
          const id = await addLoader(comfyPage, type)
          // oxlint-disable-next-line playwright/no-skipped-test -- stand-ins differ by run
          test.skip(id == null, `${type} is not registered in this run`)
          const descriptor = await valueDescriptor(
            comfyPage,
            id!,
            'audio_sources'
          )
          const callbacks = await setWithCanvasPaused(
            comfyPage,
            id!,
            'audio_sources',
            JSON.stringify(AUDIO)
          )
          let rows = ''
          await expect
            .poll(async () => (rows = await audioRows(comfyPage, id!)), {
              timeout: 2_000
            })
            .toBe('rows=2 outputs=4')
            .catch(() => undefined)
          record(
            testInfo,
            `value ${descriptor}; callbacks on set ${callbacks}; with the canvas paused ${rows}`
          )
          expect(rows, 'rows and outputs without a canvas draw').toBe(
            'rows=2 outputs=4'
          )
        })
      }
    }
  )
}
