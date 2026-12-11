import type { TestInfo } from '@playwright/test'

import {
  comfyExpect as expect,
  comfyPageFixture as test
} from '@e2e/fixtures/ComfyPage'
import type { NodeId } from '@comfyorg/graph-model/nodeId'

import type { ComfyPage } from '@e2e/fixtures/ComfyPage'
import {
  PACK_RENDERERS,
  PACK_TAGS,
  addPackNode,
  expectPackLoaded,
  keepMixlabOffNodeDrawHooks,
  showEmptyGraphAtZoomOne
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks'

const H3_LOADERS = [
  'DenoMiniMaxH3ReferenceImageLoader',
  'DenoMiniMaxH3ReferenceImageLoader (Compat)'
]
const VIDEO_COMPARES = ['DenoVideoCompare', 'DenoVideoCompare (Compat)']
const LOADERS = [
  'DenoMultiImageLoader',
  'DenoMultiImageLoader (Compat)',
  ...H3_LOADERS
]
const PIXEL_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

function report(testInfo: TestInfo, description: string) {
  testInfo.annotations.push({ type: 'deno more', description })
  console.log(`[deno more] ${testInfo.title}: ${description}`)
}

function isRegistered(comfyPage: ComfyPage, type: string) {
  return comfyPage.page.evaluate(
    (type) => type in window.LiteGraph!.registered_node_types,
    type
  )
}

function audioRows(comfyPage: ComfyPage, nodeId: NodeId) {
  return comfyPage.page.evaluate((id) => {
    const node = window.app!.graph.getNodeById(id)! as unknown as {
      __denoH3Audio?: { section: HTMLElement }
      outputs: unknown[]
    }
    const rows =
      node.__denoH3Audio?.section.querySelectorAll('[data-deno-audio-id]')
        .length ?? -1
    return `rows=${rows} outputs=${node.outputs.length}`
  }, nodeId)
}

interface PlaybackState {
  playing: boolean
  detached: boolean
  resumeOnAttach: boolean
  raf: number
  t: number
  dom: { root: HTMLElement } | null
}

function playback(comfyPage: ComfyPage, nodeId: NodeId) {
  return comfyPage.page.evaluate((id) => {
    const node = window.app!.graph.getNodeById(id)! as unknown as {
      __dvp?: PlaybackState
    }
    const s = node.__dvp
    return {
      playing: s?.playing ?? false,
      detached: s?.detached ?? false,
      looping: (s?.raf ?? 0) !== 0,
      attached: s?.dom?.root.isConnected ?? false,
      t: s?.t ?? 0
    }
  }, nodeId)
}

function startFakePlayback(comfyPage: ComfyPage, nodeId: NodeId) {
  return comfyPage.page.evaluate((id) => {
    const node = window.app!.graph.getNodeById(id)! as unknown as {
      __dvp?: PlaybackState & {
        frameCount: number
        fps: number
        loop: boolean
        startT: number
        playMs: number
      }
    }
    const s = node.__dvp
    if (!s?.dom) throw new Error('Video Compare has no panel')
    Object.assign(s, {
      frameCount: 240,
      fps: 24,
      loop: true,
      t: 0,
      startT: 0,
      playMs: performance.now(),
      playing: true
    })
  }, nodeId)
}

async function expectAdvancing(comfyPage: ComfyPage, nodeId: NodeId) {
  const { t } = await playback(comfyPage, nodeId)
  await expect
    .poll(async () => (await playback(comfyPage, nodeId)).t, {
      timeout: 3_000
    })
    .toBeGreaterThan(t)
}

function selectOnly(comfyPage: ComfyPage, nodeId: NodeId | null) {
  return comfyPage.page.evaluate((id) => {
    const canvas = window.app!.canvas
    canvas.deselectAll()
    if (id != null) canvas.select(window.app!.graph.getNodeById(id)!)
  }, nodeId)
}

function imagePaths(comfyPage: ComfyPage, nodeId: NodeId) {
  return comfyPage.page.evaluate(
    (id) =>
      String(
        window
          .app!.graph.getNodeById(id)!
          .widgets!.find((w) => w.name === 'image_paths')!.value ?? ''
      ),
    nodeId
  )
}

function pasteImage(comfyPage: ComfyPage) {
  return comfyPage.page.evaluate((png) => {
    const data = new DataTransfer()
    const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0))
    data.items.add(new File([bytes], 'n2a_paste.png', { type: 'image/png' }))
    const event = new ClipboardEvent('paste', {
      clipboardData: data,
      bubbles: true,
      cancelable: true
    })
    document.body.dispatchEvent(event)
    return event.defaultPrevented
  }, PIXEL_PNG)
}

function pasteNodes(comfyPage: ComfyPage, nodeId: NodeId) {
  return comfyPage.page.evaluate((id) => {
    const app = window.app!
    app.canvas.copyToClipboard([app.graph.getNodeById(id)!])
    const before = app.graph.nodes.length
    const event = new ClipboardEvent('paste', {
      clipboardData: new DataTransfer(),
      bubbles: true,
      cancelable: true
    })
    document.body.dispatchEvent(event)
    return { before, prevented: event.defaultPrevented }
  }, nodeId)
}

function nodeCount(comfyPage: ComfyPage) {
  return comfyPage.page.evaluate(() => window.app!.graph.nodes.length)
}

for (const renderer of PACK_RENDERERS)
  test.describe(
    `deno more probe on ${renderer.name}`,
    { tag: [...PACK_TAGS, '@node', ...renderer.tags] },
    () => {
      test.beforeEach(async ({ comfyPage }) => {
        await keepMixlabOffNodeDrawHooks(comfyPage)
        await expectPackLoaded(comfyPage, 'comfyui-deno-custom-nodes')
        await showEmptyGraphAtZoomOne(comfyPage)
      })

      for (const type of H3_LOADERS)
        test(`a programmatic audio_sources change re-renders the H3 panel (${type})`, async ({
          comfyPage
        }, testInfo) => {
          test.skip(
            !(await isRegistered(comfyPage, type)),
            `${type} is not registered`
          )
          const nodeId = await addPackNode(
            comfyPage,
            type,
            [40, 160],
            [380, 620]
          )
          const before = await audioRows(comfyPage, nodeId)
          await comfyPage.page.evaluate((id) => {
            window
              .app!.graph.getNodeById(id)!
              .widgets!.find((w) => w.name === 'audio_sources')!.value =
              JSON.stringify([
                { id: 'n2a-audio-1', path: 'n2a_probe_1.wav', enabled: true },
                { id: 'n2a-audio-2', path: 'n2a_probe_2.wav', enabled: false }
              ])
          }, nodeId)
          let after = ''
          await expect
            .poll(async () => (after = await audioRows(comfyPage, nodeId)), {
              timeout: 3_000
            })
            .toBe('rows=2 outputs=4')
          report(testInfo, `before: ${before}; after: ${after}`)
        })

      for (const type of VIDEO_COMPARES) {
        test(`Video Compare keeps playing after its root is detached and re-attached (${type})`, async ({
          comfyPage
        }, testInfo) => {
          test.skip(
            !(await isRegistered(comfyPage, type)),
            `${type} is not registered`
          )
          const nodeId = await addPackNode(
            comfyPage,
            type,
            [40, 160],
            [560, 640]
          )
          await expect
            .poll(async () => (await playback(comfyPage, nodeId)).looping)
            .toBe(true)
          await startFakePlayback(comfyPage, nodeId)
          await expectAdvancing(comfyPage, nodeId)

          await comfyPage.page.evaluate((id) => {
            const node = window.app!.graph.getNodeById(id)! as unknown as {
              __dvp: PlaybackState
              __n2aReattach?: () => void
            }
            const root = node.__dvp.dom!.root
            const parent = root.parentNode!
            const next = root.nextSibling
            parent.removeChild(root)
            node.__n2aReattach = () => parent.insertBefore(root, next)
          }, nodeId)
          await expect
            .poll(async () => (await playback(comfyPage, nodeId)).detached)
            .toBe(true)
          const detached = await playback(comfyPage, nodeId)

          await comfyPage.page.evaluate((id) => {
            const node = window.app!.graph.getNodeById(id)! as unknown as {
              __n2aReattach: () => void
            }
            node.__n2aReattach()
          }, nodeId)
          let resumed = await playback(comfyPage, nodeId)
          await expect
            .poll(
              async () => (resumed = await playback(comfyPage, nodeId)).playing,
              {
                timeout: 3_000
              }
            )
            .toBe(true)
          await expectAdvancing(comfyPage, nodeId)
          report(
            testInfo,
            `detached: ${JSON.stringify(detached)}; re-attached: ${JSON.stringify(resumed)}`
          )
        })

        test(`Video Compare keeps playing after its node is collapsed and expanded (${type})`, async ({
          comfyPage
        }, testInfo) => {
          test.skip(
            !(await isRegistered(comfyPage, type)),
            `${type} is not registered`
          )
          const nodeId = await addPackNode(
            comfyPage,
            type,
            [40, 160],
            [560, 640]
          )
          await expect
            .poll(async () => (await playback(comfyPage, nodeId)).looping)
            .toBe(true)
          await startFakePlayback(comfyPage, nodeId)
          await expectAdvancing(comfyPage, nodeId)
          const collapse = () =>
            comfyPage.page.evaluate((id) => {
              window.app!.graph.getNodeById(id)!.collapse()
            }, nodeId)
          await collapse()
          await comfyPage.nextFrame()
          const collapsed = await playback(comfyPage, nodeId)
          await collapse()
          let expanded = await playback(comfyPage, nodeId)
          await expect
            .poll(
              async () =>
                (expanded = await playback(comfyPage, nodeId)).playing,
              {
                timeout: 3_000
              }
            )
            .toBe(true)
          await expectAdvancing(comfyPage, nodeId)
          report(
            testInfo,
            `collapsed: ${JSON.stringify(collapsed)}; expanded: ${JSON.stringify(expanded)}`
          )
        })
      }

      for (const type of LOADERS) {
        test(`an image paste with the loader as the only selected node loads it (${type})`, async ({
          comfyPage
        }, testInfo) => {
          test.skip(
            !(await isRegistered(comfyPage, type)),
            `${type} is not registered`
          )
          const nodeId = await addPackNode(
            comfyPage,
            type,
            [40, 160],
            [380, 560]
          )
          await selectOnly(comfyPage, nodeId)
          const before = await nodeCount(comfyPage)
          const prevented = await pasteImage(comfyPage)
          let paths = ''
          await expect
            .poll(async () => (paths = await imagePaths(comfyPage, nodeId)), {
              timeout: 5_000
            })
            .toContain('n2a_paste')
          report(
            testInfo,
            `prevented=${prevented} image_paths=${JSON.stringify(paths)} nodes ${before} -> ${await nodeCount(comfyPage)}`
          )
          expect(prevented, 'the loader takes the paste for itself').toBe(true)
          expect(await nodeCount(comfyPage), 'no node is pasted besides').toBe(
            before
          )
        })

        test(`with nothing selected a paste leaves the loader alone and a node paste works (${type})`, async ({
          comfyPage
        }, testInfo) => {
          test.skip(
            !(await isRegistered(comfyPage, type)),
            `${type} is not registered`
          )
          const nodeId = await addPackNode(
            comfyPage,
            type,
            [40, 160],
            [380, 560]
          )
          await selectOnly(comfyPage, null)
          const prevented = await pasteImage(comfyPage)
          await comfyPage.nextFrame()
          const pathsAfterImage = await imagePaths(comfyPage, nodeId)

          await selectOnly(comfyPage, null)
          const nodes = await pasteNodes(comfyPage, nodeId)
          await expect
            .poll(() => nodeCount(comfyPage), { timeout: 3_000 })
            .toBeGreaterThan(nodes.before)

          await selectOnly(comfyPage, nodeId)
          const selected = await pasteNodes(comfyPage, nodeId)
          await expect
            .poll(() => nodeCount(comfyPage), { timeout: 3_000 })
            .toBeGreaterThan(selected.before)
          report(
            testInfo,
            `image paste prevented=${prevented} image_paths=${JSON.stringify(pathsAfterImage)}; node paste with nothing selected: ${JSON.stringify(nodes)}; with the loader selected: ${JSON.stringify(selected)}`
          )
          expect(pathsAfterImage, 'the loader keeps its paths').not.toContain(
            'n2a_paste'
          )
          expect(selected.prevented, 'a node paste is not prevented').toBe(
            false
          )
        })
      }
    }
  )
