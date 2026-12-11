import type { TestInfo } from '@playwright/test'

import {
  comfyExpect as expect,
  comfyPageFixture as test
} from '@e2e/fixtures/ComfyPage'
import type { NodeId } from '@comfyorg/graph-model/nodeId'

import type { ComfyPage } from '@e2e/fixtures/ComfyPage'
import type { WorkspaceStore } from '@e2e/types/globals'
import {
  PACK_RENDERERS,
  PACK_TAGS,
  addPackNode,
  expectPackLoaded,
  keepMixlabOffNodeDrawHooks,
  showEmptyGraphAtZoomOne
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks'

const LOADER = 'DenoMultiImageLoader'
const SEQUENCER = 'DenoLTXSequencer'
const STAND_IN_CLASS = 'DenoLTXSequencer (Compat)'
const PATHS = ['n2a_sync_a.png', 'n2a_sync_b.png', 'n2a_sync_c.png']

type Variant = 'original' | 'stand-in class'

async function connectLoaderToSequencer(
  comfyPage: ComfyPage,
  sequencerType: string
) {
  const loaderId = await addPackNode(comfyPage, LOADER, [40, 160], [380, 540])
  const sequencerId = await addPackNode(
    comfyPage,
    sequencerType,
    [480, 160],
    [420, 400]
  )
  await comfyPage.page.evaluate(
    ([loaderId, sequencerId, paths]) => {
      const graph = window.app!.graph
      const loader = graph.getNodeById(loaderId)!
      const sequencer = graph.getNodeById(sequencerId)!
      const target = sequencer.inputs.findIndex(
        (slot) => slot.name === 'multi_input'
      )
      loader.connect(0, sequencer, target)
      loader.widgets!.find((w) => w.name === 'image_paths')!.value =
        paths.join('\n')
      graph.setDirtyCanvas(true, true)
    },
    [loaderId, sequencerId, PATHS] as const
  )
  return { loaderId, sequencerId }
}

function numImages(comfyPage: ComfyPage, sequencerId: NodeId) {
  return comfyPage.page.evaluate((id) => {
    const node = window.app!.graph.getNodeById(id)!
    const widget = node.widgets?.find((w) => w.name === 'num_images')
    return Number(node.properties.num_images ?? widget?.value)
  }, sequencerId)
}

async function disableOneImage(comfyPage: ComfyPage) {
  await comfyPage.page.locator(`[data-path="${PATHS[0]}"]`).first().click()
}

function loaderState(comfyPage: ComfyPage, loaderId: NodeId) {
  return comfyPage.page.evaluate(
    ([id, path]) => {
      const loader = window.app!.graph.getNodeById(id)! as unknown as {
        _denoImageCount?: number
        widgets?: { name: string; value: unknown }[]
      }
      const disabled = loader.widgets?.find(
        (w) => w.name === 'disabled_image_paths'
      )?.value
      const cards = document.querySelectorAll('[data-path]').length
      const pressed = document
        .querySelector(`[data-path="${path}"]`)
        ?.getAttribute('aria-pressed')
      return `loader count=${loader._denoImageCount} disabled=${JSON.stringify(disabled)} cards=${cards} first card pressed=${pressed}`
    },
    [loaderId, PATHS[0]] as const
  )
}

function report(testInfo: TestInfo, description: string) {
  testInfo.annotations.push({ type: 'sync', description })
  console.log(`[deno sync] ${testInfo.title}: ${description}`)
}

function checkpoint(comfyPage: ComfyPage) {
  return comfyPage.page.evaluate(() =>
    (
      window.app!.extensionManager as WorkspaceStore
    ).workflow.activeWorkflow?.changeTracker.captureCanvasState()
  )
}

function historyState(comfyPage: ComfyPage) {
  return comfyPage.page.evaluate(() => {
    const tracker = (window.app!.extensionManager as WorkspaceStore).workflow
      .activeWorkflow?.changeTracker
    const nodes = window.app!.graph.nodes.map(
      (node) => `${node.id}:${node.type}`
    )
    return `undo queue=${tracker?.undoQueue.length} nodes=[${nodes.join(', ')}]`
  })
}

function stepHistory(comfyPage: ComfyPage, direction: 'undo' | 'redo') {
  return comfyPage.page.evaluate(async (step) => {
    const tracker = (window.app!.extensionManager as WorkspaceStore).workflow
      .activeWorkflow?.changeTracker
    if (!tracker) throw new Error('the workflow has no change tracker')
    await tracker[step]()
  }, direction)
}

function undoQueueLength(comfyPage: ComfyPage) {
  return comfyPage.page.evaluate(
    () =>
      (window.app!.extensionManager as WorkspaceStore).workflow.activeWorkflow
        ?.changeTracker.undoQueue.length ?? -1
  )
}

function trackerDifference(comfyPage: ComfyPage) {
  return comfyPage.page.evaluate(() => {
    const tracker = (window.app!.extensionManager as WorkspaceStore).workflow
      .activeWorkflow?.changeTracker
    if (!tracker) return 'no change tracker'
    const { graphEqual } = tracker.constructor as unknown as {
      graphEqual: (a: unknown, b: unknown) => boolean
    }
    const serialised = window.app!.graph.serialize()
    const current: typeof serialised = JSON.parse(JSON.stringify(serialised))
    if (graphEqual(tracker.activeState, current)) return ''
    const saved = tracker.activeState as unknown as typeof current | null
    if (!saved) return 'no active state'
    const text = (value: unknown) => JSON.stringify(value ?? null)
    const savedNodes = new Map(saved.nodes.map((node) => [node.id, node]))
    const nodes = current.nodes.flatMap((node) => {
      const before = savedNodes.get(node.id)
      if (!before) return [`node ${node.id} added`]
      const keys = [...new Set([...Object.keys(node), ...Object.keys(before)])]
      return keys
        .filter(
          (key) =>
            text(Reflect.get(node, key)) !== text(Reflect.get(before, key))
        )
        .map(
          (key) =>
            `node ${node.id} ${key}: ${text(Reflect.get(before, key)).slice(0, 120)} -> ${text(Reflect.get(node, key)).slice(0, 120)}`
        )
    })
    const removed = saved.nodes
      .filter((node) => !current.nodes.some((now) => now.id === node.id))
      .map((node) => `node ${node.id} removed`)
    const links =
      text(saved.links) === text(current.links) ? [] : ['links differ']
    return (
      [...nodes, ...removed, ...links].join('; ') ||
      'graphEqual false with equal nodes and links'
    )
  })
}

function pairValues(
  comfyPage: ComfyPage,
  loaderId: NodeId,
  sequencerId: NodeId
) {
  return comfyPage.page.evaluate(
    (ids) =>
      JSON.stringify(
        ids.map(
          (id) =>
            window.app!.graph.getNodeById(id)?.widgets?.map((w) => w.value) ??
            null
        )
      ),
    [loaderId, sequencerId]
  )
}

function setDisabledProgrammatically(comfyPage: ComfyPage, loaderId: NodeId) {
  return comfyPage.page.evaluate(
    ([id, path]) => {
      const loader = window.app!.graph.getNodeById(id)!
      loader.widgets!.find((w) => w.name === 'disabled_image_paths')!.value =
        path
    },
    [loaderId, PATHS[1]] as const
  )
}

function copyAndPastePair(
  comfyPage: ComfyPage,
  loaderId: NodeId,
  sequencerId: NodeId
) {
  return comfyPage.page.evaluate(
    ([loaderId, sequencerId]) => {
      const graph = window.app!.graph
      const canvas = window.app!.canvas
      const before = new Set(graph.nodes.map((node) => node.id))
      const sequencer = graph.getNodeById(sequencerId)!
      canvas.copyToClipboard([graph.getNodeById(loaderId)!, sequencer])
      canvas.pasteFromClipboard({ position: [80, 640] })
      const pasted = graph.nodes.find(
        (node) => !before.has(node.id) && node.type === sequencer.type
      )
      if (!pasted) throw new Error('no Sequencer was pasted')
      return pasted.id
    },
    [loaderId, sequencerId] as const
  )
}

async function follows(
  comfyPage: ComfyPage,
  sequencerId: NodeId,
  count: number
) {
  try {
    await expect
      .poll(() => numImages(comfyPage, sequencerId), {
        timeout: 3_000,
        intervals: [50]
      })
      .toBe(count)
    return true
  } catch {
    return false
  }
}

async function connectedAtThree(comfyPage: ComfyPage, sequencerType: string) {
  const ids = await connectLoaderToSequencer(comfyPage, sequencerType)
  await expect
    .poll(() => numImages(comfyPage, ids.sequencerId), {
      message: 'the Sequencer takes the loader count of 3',
      timeout: 8_000
    })
    .toBe(PATHS.length)
  return ids
}

for (const renderer of PACK_RENDERERS)
  for (const sequencerType of [SEQUENCER, STAND_IN_CLASS]) {
    test.describe(
      `deno sync probe on ${renderer.name} with ${sequencerType}`,
      { tag: [...PACK_TAGS, '@node', ...renderer.tags] },
      () => {
        test.beforeEach(async ({ comfyPage }) => {
          await keepMixlabOffNodeDrawHooks(comfyPage)
          await expectPackLoaded(comfyPage, 'comfyui-deno-custom-nodes')
          await showEmptyGraphAtZoomOne(comfyPage)
          const registered = await comfyPage.page.evaluate(
            (type) => type in window.LiteGraph!.registered_node_types,
            sequencerType
          )
          test.skip(
            !registered,
            `${sequencerType} is not registered in this run`
          )
        })

        const variants: Variant[] =
          sequencerType === SEQUENCER
            ? ['original', 'stand-in class']
            : ['original']
        for (const variant of variants) {
          test(`a card click reaches the Sequencer (${variant})`, async ({
            comfyPage
          }, testInfo) => {
            const { loaderId, sequencerId } = await connectedAtThree(
              comfyPage,
              sequencerType
            )
            if (variant === 'stand-in class')
              await comfyPage.page.evaluate(
                ([id, cls]) => {
                  const node = window.app!.graph.getNodeById(
                    id
                  )! as unknown as {
                    comfyClass: string
                  }
                  node.comfyClass = cls
                },
                [sequencerId, STAND_IN_CLASS] as const
              )
            const before = await loaderState(comfyPage, loaderId)
            const start = Date.now()
            await disableOneImage(comfyPage)
            const followed = await follows(comfyPage, sequencerId, 2)
            report(
              testInfo,
              `followed=${followed} after ${Date.now() - start} ms, num_images=${await numImages(comfyPage, sequencerId)}; before: ${before}; after: ${await loaderState(comfyPage, loaderId)}`
            )
            await testInfo.attach(`${renderer.name}-${variant}`, {
              body: await comfyPage.page.screenshot(),
              contentType: 'image/png'
            })
            expect(followed, 'the Sequencer follows the card click to 2').toBe(
              true
            )
          })
        }

        const settleSetups = {
          'core nodes only': async (comfyPage: ComfyPage) => {
            await comfyPage.page.evaluate(() => {
              const { app, LiteGraph } = window
              const load = LiteGraph!.createNode('LoadImage')!
              load.pos = [40, 160]
              app!.graph.add(load)
              const preview = LiteGraph!.createNode('PreviewImage')!
              preview.pos = [480, 160]
              app!.graph.add(preview)
              load.connect(0, preview, 0)
            })
          },
          'loader alone': async (comfyPage: ComfyPage) => {
            await addPackNode(comfyPage, LOADER, [40, 160], [380, 540])
          },
          'Sequencer alone': async (comfyPage: ComfyPage) => {
            await addPackNode(comfyPage, sequencerType, [480, 160], [420, 400])
          },
          'loader into Sequencer': async (comfyPage: ComfyPage) => {
            await connectedAtThree(comfyPage, sequencerType)
          }
        }
        for (const [setup, build] of Object.entries(settleSetups)) {
          test(`after a capture the change tracker matches the graph (${setup})`, async ({
            comfyPage
          }, testInfo) => {
            await build(comfyPage)
            await comfyPage.nextFrame()
            await checkpoint(comfyPage)
            const serialisedTwice = await comfyPage.page.evaluate(() => {
              const graph = window.app!.graph
              return (
                JSON.stringify(graph.serialize()) ===
                JSON.stringify(graph.serialize())
              )
            })
            let difference = ''
            await expect
              .poll(
                async () => (difference = await trackerDifference(comfyPage)),
                { timeout: 3_000 }
              )
              .toBe('')
              .catch(() => undefined)
            await comfyPage.nextFrame()
            await comfyPage.nextFrame()
            const afterFrames = await trackerDifference(comfyPage)
            report(
              testInfo,
              `settle ${setup}: two serialisations equal=${serialisedTwice}; after capture: ${difference || 'equal'}; after two frames: ${afterFrames || 'equal'}`
            )
            expect(difference, 'tracker state after a capture').toBe('')
            expect(afterFrames, 'tracker state two frames later').toBe('')
          })
        }

        test('a card click is exactly one undo step that the Sequencer follows', async ({
          comfyPage
        }, testInfo) => {
          const { loaderId, sequencerId } = await connectedAtThree(
            comfyPage,
            sequencerType
          )
          await checkpoint(comfyPage)
          await expect.poll(() => trackerDifference(comfyPage)).toBe('')
          const queueBefore = await undoQueueLength(comfyPage)
          const valuesBefore = await pairValues(
            comfyPage,
            loaderId,
            sequencerId
          )
          await disableOneImage(comfyPage)
          const clicked = await follows(comfyPage, sequencerId, 2)
          const recorded = await expect
            .poll(() => undoQueueLength(comfyPage))
            .toBe(queueBefore + 1)
            .then(() => true)
            .catch(() => false)
          await expect.poll(() => trackerDifference(comfyPage)).toBe('')
          const queueAfter = await undoQueueLength(comfyPage)
          await stepHistory(comfyPage, 'undo')
          const loaderBack = await comfyPage.page.evaluate(
            (id) => window.app!.graph.getNodeById(id) != null,
            loaderId
          )
          const undone =
            loaderBack && (await follows(comfyPage, sequencerId, 3))
          const valuesRestored =
            loaderBack &&
            (await pairValues(comfyPage, loaderId, sequencerId)) ===
              valuesBefore
          const afterUndo = loaderBack
            ? await loaderState(comfyPage, loaderId)
            : await historyState(comfyPage)
          await stepHistory(comfyPage, 'redo')
          const redone =
            loaderBack && (await follows(comfyPage, sequencerId, 2))
          report(
            testInfo,
            `undo queue ${queueBefore} -> ${queueAfter} after the click (followed=${clicked}, recorded=${recorded}); after one undo: loader back=${loaderBack}, followed=${undone}, values restored=${valuesRestored}, ${afterUndo}; after redo: followed=${redone}`
          )
          expect(clicked, 'the Sequencer follows the card click to 2').toBe(
            true
          )
          expect(recorded, 'the card click records an undo step').toBe(true)
          expect(queueAfter, 'the card click records exactly one step').toBe(
            queueBefore + 1
          )
          expect(loaderBack, 'the undo keeps the loader').toBe(true)
          expect(undone, 'the Sequencer follows the undo back to 3').toBe(true)
          expect(
            valuesRestored,
            'one undo restores both nodes to before the click'
          ).toBe(true)
          expect(redone, 'the Sequencer follows the redo to 2').toBe(true)
        })

        test('a pasted loader and Sequencer keep the card click', async ({
          comfyPage
        }, testInfo) => {
          const { loaderId, sequencerId } = await connectedAtThree(
            comfyPage,
            sequencerType
          )
          await disableOneImage(comfyPage)
          const clicked = await follows(comfyPage, sequencerId, 2)
          const pastedId = await copyAndPastePair(
            comfyPage,
            loaderId,
            sequencerId
          )
          const pasted = await follows(comfyPage, pastedId, 2)
          report(
            testInfo,
            `click followed=${clicked}; pasted Sequencer at 2=${pasted}, num_images=${await numImages(comfyPage, pastedId)}`
          )
          expect(clicked, 'the Sequencer follows the card click to 2').toBe(
            true
          )
          expect(
            pasted,
            'the pasted Sequencer takes the pasted count of 2'
          ).toBe(true)
        })

        test('a programmatic disabled_image_paths change reaches the Sequencer', async ({
          comfyPage
        }, testInfo) => {
          const { loaderId, sequencerId } = await connectedAtThree(
            comfyPage,
            sequencerType
          )
          await setDisabledProgrammatically(comfyPage, loaderId)
          const followed = await follows(comfyPage, sequencerId, 2)
          report(
            testInfo,
            `followed=${followed}, num_images=${await numImages(comfyPage, sequencerId)}; ${await loaderState(comfyPage, loaderId)}`
          )
          expect(
            followed,
            'the Sequencer follows a widget value change to 2'
          ).toBe(true)
        })
      }
    )
  }
