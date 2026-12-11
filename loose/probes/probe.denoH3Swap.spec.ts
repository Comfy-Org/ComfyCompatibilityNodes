import {
  comfyExpect as expect,
  comfyPageFixture as test
} from '@e2e/fixtures/ComfyPage'
import type { NodeId } from '@comfyorg/graph-model/nodeId'
import { toNodeId } from '@comfyorg/graph-model/nodeId'

import type { ComfyPage } from '@e2e/fixtures/ComfyPage'
import type { WorkspaceStore } from '@e2e/types/globals'
import {
  PACK_TAGS,
  expectPackLoaded,
  keepMixlabOffNodeDrawHooks,
  showEmptyGraphAtZoomOne
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks'

const LOADER = 'DenoMiniMaxH3ReferenceImageLoader'
const H3 = 'DenoMiniMaxH3ReferenceToVideo'
const AUDIO_SOURCES = JSON.stringify([
  { id: 'n2a-audio-1', path: 'n2a_probe_1.wav', enabled: true },
  { id: 'n2a-audio-2', path: 'n2a_probe_2.wav', enabled: false }
])

async function addWithoutSwap(
  comfyPage: ComfyPage,
  type: string,
  pos: readonly [number, number],
  size: readonly [number, number]
) {
  const id = await comfyPage.page.evaluate(
    ({ type, pos, size }) => {
      const node = window.LiteGraph!.createNode(type)!
      node.pos = [pos[0], pos[1]]
      window.app!.graph.add(node)
      node.setSize([size[0], size[1]])
      window.app!.canvas.setDirty(true, true)
      return String(node.id)
    },
    { type, pos, size }
  )
  const nodeId = toNodeId(id)
  await expect(comfyPage.vueNodes.getNodeLocator(nodeId)).toBeVisible()
  return nodeId
}

async function buildAudioPair(comfyPage: ComfyPage) {
  const loaderId = await addWithoutSwap(
    comfyPage,
    LOADER,
    [40, 160],
    [380, 620]
  )
  const h3Id = await addWithoutSwap(comfyPage, H3, [480, 160], [420, 520])
  await comfyPage.page.evaluate(
    ([loaderId, h3Id, sources]) => {
      const graph = window.app!.graph
      const loader = graph.getNodeById(loaderId)!
      const h3 = graph.getNodeById(h3Id)!
      loader.widgets!.find((w) => w.name === 'audio_sources')!.value = sources
      for (const slot of [2, 3]) {
        const target = h3.inputs.findIndex(
          (input) => input.name.startsWith('ref_audios.') && input.link == null
        )
        if (target < 0) throw new Error('H3 has no free ref_audios input')
        loader.connect(slot, h3, target)
      }
      graph.setDirtyCanvas(true, true)
    },
    [loaderId, h3Id, AUDIO_SOURCES] as const
  )
  return { loaderId, h3Id }
}

function snapshot(comfyPage: ComfyPage) {
  return comfyPage.page.evaluate(() => {
    const graph = window.app!.graph
    const nodes = graph.nodes.map((node) => ({
      id: node.id,
      type: node.type,
      widgets_values: node.serialize().widgets_values
    }))
    const links = [...graph.links.values()].map((link) => [
      link.origin_id,
      link.origin_slot,
      link.target_id,
      graph.getNodeById(link.target_id)!.inputs[link.target_slot].name
    ])
    return { nodes, links }
  })
}

function undoQueueLength(comfyPage: ComfyPage) {
  return comfyPage.page.evaluate(
    () =>
      (window.app!.extensionManager as WorkspaceStore).workflow.activeWorkflow
        ?.changeTracker.undoQueue.length ?? -1
  )
}

function promptClassTypes(comfyPage: ComfyPage, ids: NodeId[]) {
  return comfyPage.page.evaluate(async (ids) => {
    const { output } = await window.app!.graphToPrompt()
    return ids.map((id) => output[String(id)]?.class_type)
  }, ids)
}

test.describe(
  'deno H3 swap probe on Nodes 2.0',
  { tag: [...PACK_TAGS, '@node', '@vue-nodes'] },
  () => {
    test.beforeEach(async ({ comfyPage }) => {
      await keepMixlabOffNodeDrawHooks(comfyPage)
      await expectPackLoaded(comfyPage, 'comfyui-deno-custom-nodes')
      await showEmptyGraphAtZoomOne(comfyPage)
    })

    test('the H3 loader and Reference to Video swap to their stand-ins in one step', async ({
      comfyPage
    }, testInfo) => {
      const registered = await comfyPage.page.evaluate(
        (types) =>
          types.every(
            (type) => type in window.LiteGraph!.registered_node_types
          ),
        [`${LOADER} (Compat)`, `${H3} (Compat)`]
      )
      test.skip(!registered, 'both H3 stand-ins must be registered')
      const { loaderId, h3Id } = await buildAudioPair(comfyPage)
      await comfyPage.page.evaluate(() =>
        (
          window.app!.extensionManager as WorkspaceStore
        ).workflow.activeWorkflow?.changeTracker.captureCanvasState()
      )
      const before = await snapshot(comfyPage)
      const queueBefore = await undoQueueLength(comfyPage)

      await comfyPage.page.evaluate(
        ([loaderId, h3Id]) => {
          const { canvas, graph } = window.app!
          canvas.deselectAll()
          canvas.select(graph.getNodeById(loaderId)!)
          canvas.select(graph.getNodeById(h3Id)!)
        },
        [loaderId, h3Id] as const
      )
      await comfyPage.vueNodes
        .getNodeLocator(loaderId)
        .getByTestId(`node-header-${loaderId}`)
        .click({ button: 'right' })
      await comfyPage.page
        .getByRole('menuitem', { name: /Use Compatible Replacement/ })
        .click()

      let after = await snapshot(comfyPage)
      await expect
        .poll(async () =>
          (after = await snapshot(comfyPage)).nodes.map((n) => n.type)
        )
        .toEqual([`${LOADER} (Compat)`, `${H3} (Compat)`])
      const queueAfter = await undoQueueLength(comfyPage)
      const classTypes = await promptClassTypes(
        comfyPage,
        after.nodes.map((node) => node.id)
      )
      testInfo.annotations.push({
        type: 'h3 swap',
        description: JSON.stringify({
          before,
          after,
          queueBefore,
          queueAfter,
          classTypes
        })
      })

      expect(after.links, 'links survive the swap').toEqual(before.links)
      expect(
        after.nodes.map((node) => node.widgets_values),
        'widget values survive the swap'
      ).toEqual(before.nodes.map((node) => node.widgets_values))
      expect(queueAfter - queueBefore, 'the swap is one undo step').toBe(1)
      expect(classTypes).toEqual([`${LOADER} (Compat)`, `${H3} (Compat)`])
    })
  }
)
