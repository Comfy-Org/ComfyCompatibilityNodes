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
  graphToClient,
  keepMixlabOffNodeDrawHooks,
  showEmptyGraphAtZoomOne
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks'

const PROBE = 'rmbg swap probe'
const ORIGINAL = 'AILab_Canvas'
const STAND_IN = 'AILab_Canvas (Compat)'
const LAYOUT = JSON.stringify({
  layers: [
    {
      id: 'layer_1',
      x: 40,
      y: 30,
      scaleX: 0.5,
      scaleY: 0.5,
      angle: 15,
      flipX: false,
      flipY: true,
      opacity: 0.75,
      zIndex: 1
    }
  ]
})

function record(testInfo: TestInfo, description: string) {
  testInfo.annotations.push({ type: PROBE, description })
}

async function addOriginal(
  comfyPage: ComfyPage,
  type: string,
  pos: readonly [number, number]
): Promise<NodeId> {
  const id = await comfyPage.page.evaluate(
    ({ type, pos }) => {
      const node = window.LiteGraph!.createNode(type)!
      node.pos = [pos[0], pos[1]]
      window.app!.graph.add(node)
      window.app!.canvas.setDirty(true, true)
      return String(node.id)
    },
    { type, pos }
  )
  const nodeId = toNodeId(id)
  if (comfyPage.isVueNodes)
    await expect(comfyPage.vueNodes.getNodeLocator(nodeId)).toBeVisible()
  return nodeId
}

async function requireNodeType(comfyPage: ComfyPage, type: string) {
  const registered = await comfyPage.page.evaluate(
    (type) => !!window.LiteGraph!.registered_node_types[type],
    type
  )
  // oxlint-disable-next-line playwright/no-skipped-test -- pack availability differs by backend
  test.skip(!registered, `${type} is not registered on this backend`)
}

async function linkImages(
  comfyPage: ComfyPage,
  canvasId: NodeId,
  inputNames: string[]
) {
  await comfyPage.page.evaluate(
    ({ canvasId, inputNames, layout }) => {
      const { app, LiteGraph } = window
      const graph = app!.graph
      const canvas = graph.getNodeById(canvasId)!
      inputNames.forEach((name, index) => {
        const source = LiteGraph!.createNode('LoadImage')!
        source.pos = [-320, 40 + index * 340]
        graph.add(source)
        source.connect(0, canvas, canvas.findInputSlot(name))
      })
      const state = canvas.widgets!.find((w) => w.name === 'canvas_state')!
      state.value = layout
    },
    { canvasId, inputNames, layout: LAYOUT }
  )
}

function savedCanvas(comfyPage: ComfyPage, id: NodeId) {
  return async () => {
    const { nodes, links } = await comfyPage.workflow.getExportedWorkflow()
    const entry = nodes.find((saved) => String(saved.id) === String(id))
    const linkedFrom = Object.fromEntries(
      (entry?.inputs ?? [])
        .filter((input) => input.link != null)
        .map((input) => {
          const link = (links ?? []).find((saved) => saved[0] === input.link)
          return [input.name, link ? String(link[1]) : 'missing']
        })
    )
    return {
      type: entry?.type,
      widgets_values: entry?.widgets_values,
      linkedFrom
    }
  }
}

type SavedCanvas = Awaited<ReturnType<ReturnType<typeof savedCanvas>>>

function withLayersById<T>(value: T): T | string {
  if (typeof value !== 'string') return value
  try {
    const state: unknown = JSON.parse(value)
    const layers: unknown = Reflect.get(Object(state), 'layers')
    if (!Array.isArray(layers)) return value
    const byId = [...layers].sort((a, b) =>
      String(a?.id).localeCompare(String(b?.id))
    )
    return JSON.stringify({ ...Object(state), layers: byId })
  } catch {
    return value
  }
}

function layersById(saved: SavedCanvas): SavedCanvas {
  return {
    ...saved,
    widgets_values: Array.isArray(saved.widgets_values)
      ? saved.widgets_values.map(withLayersById)
      : saved.widgets_values
  }
}

function inputNames(comfyPage: ComfyPage, id: NodeId) {
  return comfyPage.page.evaluate(
    (id) =>
      window.app!.graph.getNodeById(id)!.inputs.map((input) => input.name),
    id
  )
}

function canvasLayers(comfyPage: ComfyPage, id: NodeId) {
  return comfyPage.page.evaluate((id) => {
    const node = window.app!.graph.getNodeById(id)!
    const layers: unknown = Reflect.get(node, 'canvasLayers')
    return JSON.stringify(layers ?? null)
  }, id)
}

/** Right-clicks the node's title and picks Repair's `item`; on classic, Repair is a submenu. */
async function repair(comfyPage: ComfyPage, id: NodeId, item: string) {
  if (comfyPage.isVueNodes) {
    await comfyPage.contextMenu.openFor(
      comfyPage.vueNodes.getNodeLocator(id).locator('.lg-node-header').first()
    )
    await comfyPage.contextMenu.clickMenuItemExact(item)
    return
  }
  const [x, y] = await comfyPage.page.evaluate((id) => {
    const node = window.app!.graph.getNodeById(id)!
    return [
      node.pos[0] + 60,
      node.pos[1] - window.LiteGraph!.NODE_TITLE_HEIGHT / 2
    ]
  }, id)
  const point = await graphToClient(comfyPage, [x, y])
  await comfyPage.page.mouse.click(point.x, point.y)
  await comfyPage.page.mouse.click(point.x, point.y, { button: 'right' })
  for (const name of ['Repair', item]) {
    await comfyPage.page
      .locator('.litemenu-entry')
      .filter({ hasText: new RegExp(`^\\s*${name}(\\s*[>›])?\\s*$`) })
      .last()
      .click()
  }
}

test.describe(`${PROBE} layer order`, { tag: [...PACK_TAGS] }, () => {
  const layer = (id: string, zIndex: number) => ({ id, x: 320, zIndex })
  const saved = (layers: unknown[]): SavedCanvas => ({
    type: ORIGINAL,
    widgets_values: [640, JSON.stringify({ canvas_width: 640, layers })],
    linkedFrom: {}
  })
  const asSaved = saved([layer('layer_2', 2), layer('layer_1', 1)])

  test('only the order of the layers is ignored', () => {
    expect(
      layersById(saved([layer('layer_1', 1), layer('layer_2', 2)]))
    ).toEqual(layersById(asSaved))
  })

  test('a changed zIndex still differs once the layers are sorted', () => {
    expect(
      layersById(saved([layer('layer_1', 1), layer('layer_2', 3)]))
    ).not.toEqual(layersById(asSaved))
  })
})

for (const renderer of PACK_RENDERERS) {
  test.describe(
    `${PROBE} on ${renderer.name}`,
    { tag: [...PACK_TAGS, ...renderer.tags] },
    () => {
      test.beforeEach(async ({ comfyPage }) => {
        await keepMixlabOffNodeDrawHooks(comfyPage)
        await showEmptyGraphAtZoomOne(comfyPage)
        await expectPackLoaded(comfyPage, 'ComfyUI-RMBG')
        await requireNodeType(comfyPage, ORIGINAL)
        await requireNodeType(comfyPage, STAND_IN)
      })

      for (const linked of [
        ['Background', 'layer_1'],
        ['layer_1', 'layer_2']
      ]) {
        test(`a Canvas linked on ${linked.join(' and ')} swaps to the stand-in and back keeping links, layout, widgets_values and slots`, async ({
          comfyPage
        }, testInfo) => {
          const id = await addOriginal(comfyPage, ORIGINAL, [100, 160])
          await linkImages(comfyPage, id, linked)
          const saved = savedCanvas(comfyPage, id)
          const before = await saved()
          const namesBefore = await inputNames(comfyPage, id)
          record(
            testInfo,
            `before ${JSON.stringify(before)} inputs ${JSON.stringify(namesBefore)}`
          )
          expect(Object.keys(before.linkedFrom)).toEqual(
            expect.arrayContaining(linked)
          )
          expect(Object.keys(before.linkedFrom)).toHaveLength(linked.length)

          await test.step('to the stand-in', async () => {
            await repair(comfyPage, id, 'Use Compatible Replacement')
            await expect
              .poll(async () => layersById(await saved()))
              .toEqual(layersById({ ...before, type: STAND_IN }))
          })

          const namesStandIn = await inputNames(comfyPage, id)
          const layersStandIn = await canvasLayers(comfyPage, id)
          record(
            testInfo,
            `stand-in ${JSON.stringify(await saved())} inputs ${JSON.stringify(namesStandIn)} layers ${layersStandIn}`
          )

          await test.step('back to the original', async () => {
            await repair(comfyPage, id, 'Use Original Node')
            await expect
              .poll(async () => layersById(await saved()))
              .toEqual(layersById(before))
          })

          const namesBack = await inputNames(comfyPage, id)
          record(
            testInfo,
            `back ${JSON.stringify(await saved())} inputs ${JSON.stringify(namesBack)}`
          )

          expect
            .soft(namesStandIn, 'the stand-in keeps every input slot')
            .toEqual(namesBefore)
          expect
            .soft(namesBack, 'the original keeps every input slot')
            .toEqual(namesBefore)
        })
      }

      test('reload controls: a Canvas linked on layer_1 and layer_2 loads back as saved, as the original and as the stand-in', async ({
        comfyPage
      }, testInfo) => {
        const id = await addOriginal(comfyPage, ORIGINAL, [100, 160])
        await linkImages(comfyPage, id, ['layer_1', 'layer_2'])
        const saved = savedCanvas(comfyPage, id)
        const before = await saved()
        const workflow = await comfyPage.workflow.getExportedWorkflow()
        const load = (type: string) =>
          comfyPage.page.evaluate(
            async ({ workflow, id, type }) => {
              const copy = structuredClone(workflow)
              const node = copy.nodes.find(
                (saved: { id: unknown }) => String(saved.id) === id
              )!
              node.type = type
              await window.app!.loadGraphData(copy)
            },
            { workflow, id: String(id), type }
          )
        const settled = async (expected: SavedCanvas) => {
          let last: SavedCanvas | undefined
          await expect
            .poll(async () => layersById((last = await saved())))
            .toEqual(layersById(expected))
            .catch(() => undefined)
          return last
        }

        await load(ORIGINAL)
        const asOriginal = await settled(before)
        await load(STAND_IN)
        const asStandIn = await settled({ ...before, type: STAND_IN })
        record(
          testInfo,
          `saved ${JSON.stringify(before)}; (a) reloaded as the original ${JSON.stringify(asOriginal)}; (b) loaded as the stand-in ${JSON.stringify(asStandIn)}`
        )
        expect
          .soft(
            asOriginal && layersById(asOriginal),
            '(a) the original loads back as saved'
          )
          .toEqual(layersById(before))
        expect
          .soft(
            asStandIn && layersById(asStandIn),
            '(b) the stand-in loads the saved node unchanged'
          )
          .toEqual(layersById({ ...before, type: STAND_IN }))
      })
    }
  )
}
