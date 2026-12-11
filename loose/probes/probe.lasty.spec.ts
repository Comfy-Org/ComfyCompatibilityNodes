import type { NodeId } from '@comfyorg/graph-model/nodeId'
import type { TestInfo } from '@playwright/test'

import type { ComfyPage } from '@e2e/fixtures/ComfyPage'
import {
  comfyExpect as expect,
  comfyPageFixture as test
} from '@e2e/fixtures/ComfyPage'
import { decodePng, matchingPixels } from '@e2e/fixtures/helpers/decodedImage'
import type { ClientRect } from '@e2e/fixtures/helpers/nodes2AcceptancePacks'
import {
  PACK_RENDERERS,
  PACK_TAGS,
  addPackNode,
  dispatchExecuted,
  expectPackLoaded,
  graphToClient,
  keepMixlabOffNodeDrawHooks,
  legacyWidgetPoint,
  nodeScreenRect,
  padRect,
  redrawCanvas,
  showEmptyGraphAtZoomOne,
  widgetState
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks'
import { nodeLocalPoint } from '@e2e/fixtures/helpers/nodes2AcceptancePacks.a1'

const PROBE = 'last_y probe'

interface WidgetRow {
  name: string
  top: number
  bottom: number
}

interface LoraRowValue {
  enabled: unknown
  strength: unknown
}

interface LoraRowsSubject {
  rowName: (index: number) => string
  toggleArea: string
  incrementArea: string
  valueArea: string
  values: () => Promise<LoraRowValue[]>
}

function record(testInfo: TestInfo, description: string) {
  testInfo.annotations.push({ type: PROBE, description })
}

function clampToViewport(comfyPage: ComfyPage, rect: ClientRect): ClientRect {
  const viewport = comfyPage.page.viewportSize()!
  const x = Math.max(0, Math.floor(rect.x))
  const y = Math.max(0, Math.floor(rect.y))
  return {
    x,
    y,
    width: Math.max(1, Math.min(viewport.width - x, Math.ceil(rect.width))),
    height: Math.max(1, Math.min(viewport.height - y, Math.ceil(rect.height)))
  }
}

async function attachNodeShot(
  comfyPage: ComfyPage,
  testInfo: TestInfo,
  id: NodeId,
  label: string
) {
  await redrawCanvas(comfyPage)
  const rect = padRect(await nodeScreenRect(comfyPage, id), 16)
  await testInfo.attach(`${label}.png`, {
    body: await comfyPage.page.screenshot({
      clip: clampToViewport(comfyPage, { ...rect, height: rect.height + 60 })
    }),
    contentType: 'image/png'
  })
}

async function requireNodeType(comfyPage: ComfyPage, type: string) {
  const registered = await comfyPage.page.evaluate(
    (type) => !!window.LiteGraph!.registered_node_types[type],
    type
  )
  // oxlint-disable-next-line playwright/no-skipped-test -- pack availability differs by backend
  test.skip(!registered, `${type} is not registered on this backend`)
}

/** Client rows of the widgets the user sees, top to bottom. */
async function widgetRows(
  comfyPage: ComfyPage,
  id: NodeId
): Promise<WidgetRow[]> {
  if (comfyPage.isVueNodes)
    return comfyPage.vueNodes
      .getNodeLocator(id)
      .locator('[data-widget-name]')
      .evaluateAll((elements) =>
        elements
          .map((element) => {
            const box = element.getBoundingClientRect()
            return {
              name: element.getAttribute('data-widget-name') ?? '',
              top: box.top,
              bottom: box.bottom
            }
          })
          .filter((row) => row.bottom > row.top)
      )
  await redrawCanvas(comfyPage)
  return comfyPage.page.evaluate((id) => {
    const app = window.app!
    const node = app.graph.getNodeById(id)!
    const clientY = (y: number) =>
      app.canvasPosToClientPos([node.pos[0], node.pos[1] + y])[1]
    const widgets =
      typeof node.getLayoutWidgets === 'function'
        ? node.getLayoutWidgets()
        : (node.widgets ?? [])
    return widgets.flatMap((widget) => {
      if (widget.hidden || typeof widget.last_y !== 'number') return []
      const height =
        widget.computedHeight ?? window.LiteGraph!.NODE_WIDGET_HEIGHT
      if (!(height > 0)) return []
      return [
        {
          name: widget.name,
          top: clientY(widget.last_y),
          bottom: clientY(widget.last_y + height)
        }
      ]
    })
  }, id)
}

async function headerBottom(comfyPage: ComfyPage, id: NodeId) {
  if (comfyPage.isVueNodes) {
    const box = await comfyPage.vueNodes
      .getNodeLocator(id)
      .locator('.lg-node-header')
      .first()
      .boundingBox()
    if (!box) throw new Error(`Node ${id} has no header box`)
    return box.y + box.height
  }
  const pos = await comfyPage.page.evaluate(
    (id) => [...window.app!.graph.getNodeById(id)!.pos] as [number, number],
    id
  )
  return (await graphToClient(comfyPage, pos)).y
}

async function boxOf(comfyPage: ComfyPage, selector: string) {
  const locator = comfyPage.page.locator(selector).first()
  await expect(locator, `${selector} shown`).toBeVisible()
  const box = await locator.boundingBox()
  if (!box) throw new Error(`${selector} has no box`)
  return box
}

const isDenoCardGreen = (r: number, g: number, b: number) =>
  g >= 140 && g - r >= 90 && g - b >= 40

async function colourBounds(
  comfyPage: ComfyPage,
  area: ClientRect,
  matches: (r: number, g: number, b: number) => boolean
) {
  await redrawCanvas(comfyPage)
  const clip = clampToViewport(comfyPage, area)
  const pixels = matchingPixels(
    await decodePng(comfyPage, await comfyPage.page.screenshot({ clip })),
    matches
  )
  if (pixels.length === 0) return null
  const ys = pixels.map((pixel) => pixel.y)
  return {
    count: pixels.length,
    top: clip.y + Math.min(...ys),
    bottom: clip.y + Math.max(...ys) + 1
  }
}

async function hitAreaPoint(
  comfyPage: ComfyPage,
  id: NodeId,
  row: string,
  area: string
) {
  await expect
    .poll(
      async () => {
        await redrawCanvas(comfyPage)
        return widgetState(comfyPage, id, row, [
          'hitAreas',
          area,
          'bounds',
          '1'
        ])
      },
      { message: `${row} ${area} laid out` }
    )
    .toBeGreaterThan(0)
  const bounds = await widgetState(comfyPage, id, row, [
    'hitAreas',
    area,
    'bounds'
  ])
  if (!Array.isArray(bounds)) throw new Error(`${row} ${area} has no bounds`)
  const [x, width] = bounds.map(Number)
  return legacyWidgetPoint(comfyPage, id, row, x + width / 2, 10)
}

async function checkLoraRows(
  comfyPage: ComfyPage,
  testInfo: TestInfo,
  id: NodeId,
  subject: LoraRowsSubject
) {
  const { mouse } = comfyPage.page
  const initial = await subject.values()
  record(testInfo, `initial rows: ${JSON.stringify(initial)}`)
  expect(initial.map((row) => typeof row.enabled)).toEqual([
    'boolean',
    'boolean',
    'boolean'
  ])
  const expected = initial.map((row) => ({ ...row }))

  for (const index of [2, 3]) {
    const row = subject.rowName(index)
    const toggle = await hitAreaPoint(comfyPage, id, row, subject.toggleArea)
    await mouse.click(toggle.x, toggle.y)
    await comfyPage.canvasOps.moveMouseToEmptyArea()
    expected[index - 1].enabled = !initial[index - 1].enabled
    await expect
      .poll(subject.values, { message: `toggle of row ${index} lands on it` })
      .toEqual(expected)

    const increment = await hitAreaPoint(
      comfyPage,
      id,
      row,
      subject.incrementArea
    )
    await mouse.click(increment.x, increment.y)
    await comfyPage.canvasOps.moveMouseToEmptyArea()
    expected[index - 1].strength =
      Math.round((Number(initial[index - 1].strength) + 0.05) * 100) / 100
    await expect
      .poll(subject.values, {
        message: `strength step of row ${index} lands on it`
      })
      .toEqual(expected)
    record(
      testInfo,
      `row ${index}: toggle at ${toggle.x.toFixed(0)},${toggle.y.toFixed(0)}, increment at ${increment.x.toFixed(0)},${increment.y.toFixed(0)}`
    )
  }
  await attachNodeShot(comfyPage, testInfo, id, 'rows-after-clicks')

  const beforeDrag = await subject.values()
  const start = await hitAreaPoint(
    comfyPage,
    id,
    subject.rowName(2),
    subject.valueArea
  )
  await mouse.move(start.x, start.y)
  await mouse.down()
  await mouse.move(start.x + 24, start.y, { steps: 6 })
  await mouse.move(start.x + 48, start.y + 60, { steps: 6 })
  await mouse.up()
  await comfyPage.canvasOps.moveMouseToEmptyArea()
  const afterDrag = await subject.values()
  const downedAfterDrag = await widgetState(comfyPage, id, subject.rowName(2), [
    'mouseDowned'
  ])
  record(
    testInfo,
    `drag out of row 2: before ${JSON.stringify(beforeDrag)}, after ${JSON.stringify(afterDrag)}, row 2 mouseDowned after release ${JSON.stringify(downedAfterDrag)}`
  )
  await attachNodeShot(comfyPage, testInfo, id, 'rows-after-drag')

  expect(afterDrag[0], 'row 1 untouched by the drag').toEqual(beforeDrag[0])
  expect(afterDrag[2], 'row 3 untouched by the drag').toEqual(beforeDrag[2])
  expect(afterDrag[1].enabled, 'row 2 toggle untouched by the drag').toBe(
    beforeDrag[1].enabled
  )
  expect(
    Number(afterDrag[1].strength),
    'row 2 strength follows the drag'
  ).toBeGreaterThan(Number(beforeDrag[1].strength))
  expect(downedAfterDrag, 'row 2 released the pointer').toBeNull()
  await expect(
    comfyPage.page.locator('.graphdialog'),
    'no value prompt opened by the drag'
  ).toHaveCount(0)

  await mouse.move(start.x, start.y)
  await mouse.move(start.x + 40, start.y, { steps: 6 })
  await comfyPage.canvasOps.moveMouseToEmptyArea()
  expect(await subject.values(), 'hover after release changes nothing').toEqual(
    afterDrag
  )
}

async function showDenoLoraRows(
  comfyPage: ComfyPage,
  id: NodeId,
  rowPrefix: string,
  count: number
) {
  const shown = await comfyPage.page.evaluate(
    ({ id, count }) => {
      const field = (value: unknown, key: string): unknown =>
        typeof value === 'object' && value !== null
          ? Reflect.get(value, key)
          : undefined
      const node = window.app!.graph.getNodeById(id)!
      const active = node.widgets?.find((w) => w.name === 'active_loras')
      const getExtraMenuOptions: unknown = Reflect.get(
        node,
        'getExtraMenuOptions'
      )
      if (!active || typeof getExtraMenuOptions !== 'function') return false
      active.value = count + 1
      const options: unknown[] = []
      getExtraMenuOptions.call(node, window.app!.canvas, options)
      const removeSlot = options.find(
        (option) => field(option, 'content') === 'Remove LoRA Slot'
      )
      const slots = field(field(removeSlot, 'submenu'), 'options')
      if (!Array.isArray(slots)) return false
      const removeLast = field(slots[count], 'callback')
      if (typeof removeLast !== 'function') return false
      removeLast()
      return true
    },
    { id, count }
  )
  expect(shown, 'rows added through the pack Remove LoRA Slot menu').toBe(true)
  await expect
    .poll(() =>
      comfyPage.page.evaluate(
        ({ id, rowPrefix }) =>
          window
            .app!.graph.getNodeById(id)!
            .widgets!.filter((w) => w.name.startsWith(rowPrefix)).length,
        { id, rowPrefix }
      )
    )
    .toBe(count)
}

async function denoRowValues(
  comfyPage: ComfyPage,
  id: NodeId,
  strengthKey: string
): Promise<LoraRowValue[]> {
  return comfyPage.page.evaluate(
    ({ id, strengthKey }) => {
      const node = window.app!.graph.getNodeById(id)!
      const value = (name: string) =>
        node.widgets?.find((w) => w.name === name)?.value
      return [1, 2, 3].map((index) => ({
        enabled: value(`enabled_${index}`),
        strength: value(`${strengthKey}_${index}`)
      }))
    },
    { id, strengthKey }
  )
}

async function rgthreeRowValues(
  comfyPage: ComfyPage,
  id: NodeId
): Promise<LoraRowValue[]> {
  return comfyPage.page.evaluate((id) => {
    const node = window.app!.graph.getNodeById(id)!
    return [1, 2, 3].map((index) => {
      const value: unknown = node.widgets?.find(
        (w) => w.name === `lora_${index}`
      )?.value
      const field = (key: string): unknown =>
        typeof value === 'object' && value !== null
          ? Reflect.get(value, key)
          : undefined
      return { enabled: field('on'), strength: field('strength') }
    })
  }, id)
}

async function contextMenuTitled(comfyPage: ComfyPage, title: string) {
  return comfyPage.page
    .locator('.litecontextmenu .litemenu-title', { hasText: title })
    .first()
    .waitFor({ state: 'visible', timeout: 3_000 })
    .then(
      () => true,
      () => false
    )
}

const DENO_LORA_LOADERS = [
  {
    type: 'DenoMultiLoraLoader',
    rowPrefix: 'deno_multi_lora_row_',
    strengthKey: 'model_strength',
    incrementArea: 'modelStrengthInc',
    valueArea: 'modelStrengthVal'
  },
  {
    type: 'DenoLTXMultiLoraLoader',
    rowPrefix: 'deno_ltx_multi_lora_row_',
    strengthKey: 'strength',
    incrementArea: 'strengthInc',
    valueArea: 'strengthVal'
  }
] as const

const EASY_USE_PATH = '/extensions/ComfyUI-Easy-Use/'

function easyUseWebVersion(urls: readonly string[]) {
  const v2 = urls.some((url) =>
    /\/extensions\/ComfyUI-Easy-Use\/(easyuse\.js|assets\/)/.test(url)
  )
  const v1 = urls.some((url) =>
    /\/extensions\/ComfyUI-Easy-Use\/js\//.test(url)
  )
  return v1 && v2 ? 'v1+v2' : v2 ? 'v2' : v1 ? 'v1' : 'none'
}

function colorInputCount(definition: unknown): number {
  const field = (value: unknown, key: string): unknown =>
    typeof value === 'object' && value !== null
      ? Reflect.get(value, key)
      : undefined
  const input = field(definition, 'input')
  return ['required', 'optional']
    .flatMap((group) => {
      const specs = field(input, group)
      return typeof specs === 'object' && specs !== null
        ? Object.values(specs)
        : []
    })
    .filter((spec) => Array.isArray(spec) && spec[0] === 'COLOR').length
}

for (const renderer of PACK_RENDERERS) {
  test.describe(
    `${PROBE} on ${renderer.name}`,
    { tag: [...PACK_TAGS, ...renderer.tags] },
    () => {
      test.beforeEach(async ({ comfyPage }) => {
        await keepMixlabOffNodeDrawHooks(comfyPage)
        await showEmptyGraphAtZoomOne(comfyPage)
      })

      test('Easy-Use: served web dir, and linking a widget input leaves the other rows in place', async ({
        comfyPage
      }, testInfo) => {
        await expectPackLoaded(comfyPage, 'ComfyUI-Easy-Use')
        const response = await comfyPage.request.get(
          `${comfyPage.url}/api/extensions`
        )
        expect(response.ok(), '/api/extensions').toBe(true)
        const listed: unknown = await response.json()
        const served = (Array.isArray(listed) ? listed : [])
          .map(String)
          .filter((url) => url.includes(EASY_USE_PATH))
        const { loaded, resourceEntries } = await comfyPage.page.evaluate(
          (path) => {
            const entries = performance.getEntriesByType('resource')
            return {
              loaded: entries
                .map((entry) => entry.name)
                .filter((name) => name.includes(path)),
              resourceEntries: entries.length
            }
          },
          EASY_USE_PATH
        )
        const easyExtensions = await comfyPage.page.evaluate(() =>
          window
            .app!.extensions.map((extension) => extension.name)
            .filter((name) => /easy/i.test(name))
        )
        record(
          testInfo,
          `served (${easyUseWebVersion(served)}): ${served.join(', ')}`
        )
        record(
          testInfo,
          `loaded (${easyUseWebVersion(loaded)}, ${resourceEntries} resource entries in the buffer): ${loaded.join(', ')}`
        )
        record(testInfo, `Easy-Use extensions: ${easyExtensions.join(', ')}`)
        expect(
          ['v1', 'v2'],
          'exactly one Easy-Use web dir is served'
        ).toContain(easyUseWebVersion(served))

        await requireNodeType(comfyPage, 'easy imageInsetCrop')
        const sourceType = await comfyPage.page.evaluate(
          (types) =>
            types.find(
              (type) => !!window.LiteGraph!.registered_node_types[type]
            ),
          ['easy int', 'PrimitiveInt']
        )
        // oxlint-disable-next-line playwright/no-skipped-test -- pack availability differs by backend
        test.skip(!sourceType, 'no INT source node registered')
        const id = await addPackNode(
          comfyPage,
          'easy imageInsetCrop',
          [420, 80]
        )
        const sourceId = await addPackNode(comfyPage, sourceType!, [60, 80])
        const relativeRows = async () => {
          const top = (await nodeScreenRect(comfyPage, id)).y
          return (await widgetRows(comfyPage, id)).map((row) => ({
            name: row.name,
            top: row.top - top,
            bottom: row.bottom - top
          }))
        }
        const before = await relativeRows()
        await attachNodeShot(comfyPage, testInfo, id, 'before-link')

        const linked = await comfyPage.page.evaluate(
          ({ id, sourceId }) => {
            const graph = window.app!.graph
            const target = graph.getNodeById(id)!
            const slot = target.inputs.findIndex(
              (input) => input.widget?.name === 'right'
            )
            if (slot < 0) return false
            graph.getNodeById(sourceId)!.connect(0, target, slot)
            window.app!.canvas.setDirty(true, true)
            return target.inputs[slot].link != null
          },
          { id, sourceId }
        )
        expect(linked, 'right widget input linked').toBe(true)
        await comfyPage.nextFrame()
        const after = await relativeRows()
        await attachNodeShot(comfyPage, testInfo, id, 'after-link')
        record(testInfo, `rows before: ${JSON.stringify(before)}`)
        record(testInfo, `rows after: ${JSON.stringify(after)}`)

        const others = before.filter((row) => row.name !== 'right')
        expect(others.length, 'other widget rows measured').toBeGreaterThan(2)
        for (const row of others) {
          const moved = after.find((candidate) => candidate.name === row.name)
          expect(moved, `${row.name} row still shown`).toBeDefined()
          expect(
            Math.abs(moved!.top - row.top),
            `${row.name} row shift (px)`
          ).toBeLessThanOrEqual(2)
        }
        const ordered = [...after].sort((a, b) => a.top - b.top)
        for (const [index, row] of ordered.slice(1).entries())
          expect(
            row.top,
            `${row.name} starts below ${ordered[index].name}`
          ).toBeGreaterThanOrEqual(ordered[index].bottom - 1)
      })

      test('deno Resize Box: the preview card sits below the last widget and inside the node', async ({
        comfyPage
      }, testInfo) => {
        await expectPackLoaded(comfyPage, 'comfyui-deno-custom-nodes')
        const id = await addPackNode(
          comfyPage,
          'DenoResolutionSetup',
          [150, 60]
        )
        await expect
          .poll(
            async () => {
              await redrawCanvas(comfyPage)
              return comfyPage.page.evaluate(
                (id) =>
                  Reflect.get(
                    window.app!.graph.getNodeById(id)!,
                    '__denoPreviewRect'
                  ) != null,
                id
              )
            },
            { message: 'preview card drawn by onDrawForeground' }
          )
          .toBe(true)
        await attachNodeShot(comfyPage, testInfo, id, 'resize-box')

        const node = await nodeScreenRect(comfyPage, id)
        const rows = await widgetRows(comfyPage, id)
        const widgetsBottom = Math.max(...rows.map((row) => row.bottom))
        const lastRow = rows.find((row) => row.bottom === widgetsBottom)
        const card = await colourBounds(
          comfyPage,
          {
            x: node.x - 4,
            y: widgetsBottom - 40,
            width: node.width + 8,
            height: node.y + node.height + 200 - (widgetsBottom - 40)
          },
          isDenoCardGreen
        )
        const pack = await comfyPage.page.evaluate((id) => {
          const node = window.app!.graph.getNodeById(id)!
          const widgets = node.widgets ?? []
          const last = widgets
            .filter((w) => w.type !== 'converted-widget' && w.type !== 'hidden')
            .at(-1)
          const widgetBottom = last
            ? (last.last_y ??
                window.LiteGraph!.NODE_WIDGET_HEIGHT *
                  (widgets.indexOf(last) + 1)) + 12
            : 170
          return {
            lastWidget: last?.name,
            lastWidgetLastY: last?.last_y,
            cardY: Math.max(widgetBottom, 180),
            previewRect: Reflect.get(node, '__denoPreviewRect'),
            size: [...node.size]
          }
        }, id)
        record(
          testInfo,
          `node client ${JSON.stringify(node)}; last widget row ${JSON.stringify(lastRow)}; card pixels ${JSON.stringify(card)}`
        )
        record(testInfo, `pack state ${JSON.stringify(pack)}`)

        expect(card, 'preview card visible').not.toBeNull()
        expect(card!.count, 'preview card pixels').toBeGreaterThan(200)
        expect(
          card!.top,
          `card top vs bottom of ${lastRow?.name}`
        ).toBeGreaterThanOrEqual(widgetsBottom - 1)
        expect(card!.bottom, 'card bottom vs node bottom').toBeLessThanOrEqual(
          node.y + node.height + 1
        )
      })

      for (const loader of DENO_LORA_LOADERS)
        test(`deno ${loader.type}: toggle, strength step and drag-out land on rows 2 and 3`, async ({
          comfyPage
        }, testInfo) => {
          await expectPackLoaded(comfyPage, 'comfyui-deno-custom-nodes')
          await requireNodeType(comfyPage, loader.type)
          const id = await addPackNode(comfyPage, loader.type, [100, 60])
          await showDenoLoraRows(comfyPage, id, loader.rowPrefix, 3)
          await attachNodeShot(comfyPage, testInfo, id, 'rows')

          await checkLoraRows(comfyPage, testInfo, id, {
            rowName: (index) => `${loader.rowPrefix}${index}`,
            toggleArea: 'toggle',
            incrementArea: loader.incrementArea,
            valueArea: loader.valueArea,
            values: () => denoRowValues(comfyPage, id, loader.strengthKey)
          })

          const row = await legacyWidgetPoint(
            comfyPage,
            id,
            `${loader.rowPrefix}2`,
            90,
            10
          )
          await comfyPage.page.mouse.click(row.x, row.y, { button: 'right' })
          const shown = await contextMenuTitled(comfyPage, 'LoRA Slot 2')
          record(testInfo, `right-click row 2 opens "LoRA Slot 2": ${shown}`)
          await testInfo.attach('right-click-row-2.png', {
            body: await comfyPage.page.screenshot(),
            contentType: 'image/png'
          })
          await comfyPage.page.keyboard.press('Escape')
        })

      test('rgthree Power Lora Loader: toggle, strength step and drag-out land on rows 2 and 3, and the row menu opens', async ({
        comfyPage
      }, testInfo) => {
        await expectPackLoaded(comfyPage, 'rgthree-comfy')
        const id = await addPackNode(
          comfyPage,
          'Power Lora Loader (rgthree)',
          [100, 80],
          [460, 220]
        )
        const added = await comfyPage.page.evaluate((id) => {
          const node = window.app!.graph.getNodeById(id)!
          const addRow: unknown = Reflect.get(node, 'addNewLoraWidget')
          if (typeof addRow !== 'function') return false
          for (const index of [1, 2, 3])
            addRow.call(node, `n2a_${index}.safetensors`)
          node.setSize([
            node.size[0],
            Math.max(node.size[1], node.computeSize()[1])
          ])
          window.app!.canvas.setDirty(true, true)
          return true
        }, id)
        expect(added, 'addNewLoraWidget is the pack API').toBe(true)
        await attachNodeShot(comfyPage, testInfo, id, 'rows')

        await checkLoraRows(comfyPage, testInfo, id, {
          rowName: (index) => `lora_${index}`,
          toggleArea: 'toggle',
          incrementArea: 'strengthInc',
          valueArea: 'strengthVal',
          values: () => rgthreeRowValues(comfyPage, id)
        })

        const row = await legacyWidgetPoint(comfyPage, id, 'lora_2', 120, 10)
        await comfyPage.page.mouse.click(row.x, row.y, { button: 'right' })
        const shown = await contextMenuTitled(comfyPage, 'LORA WIDGET')
        const menus = await comfyPage.page
          .locator('.litecontextmenu, [role="menu"]')
          .evaluateAll((elements) =>
            elements
              .filter((element) => element.getBoundingClientRect().height > 0)
              .map((element) => (element.textContent ?? '').slice(0, 80))
          )
        record(
          testInfo,
          `right-click row 2 opens rgthree "LORA WIDGET" menu: ${shown}; visible menus: ${JSON.stringify(menus)}`
        )
        await testInfo.attach('right-click-row-2.png', {
          body: await comfyPage.page.screenshot(),
          contentType: 'image/png'
        })
        await comfyPage.page.keyboard.press('Escape')
        expect(shown, 'rgthree row context menu on right-click').toBe(true)
      })

      test('RMBG Canvas: the panel sits below the title and widgets, and the node fits it', async ({
        comfyPage
      }, testInfo) => {
        await expectPackLoaded(comfyPage, 'ComfyUI-RMBG')
        await requireNodeType(comfyPage, 'AILab_Canvas')
        const id = await addPackNode(comfyPage, 'AILab_Canvas', [60, 160])
        const panel = await boxOf(comfyPage, '.alc-root')
        await comfyPage.nextFrame()
        await attachNodeShot(comfyPage, testInfo, id, 'canvas-node')

        const node = await nodeScreenRect(comfyPage, id)
        const title = await headerBottom(comfyPage, id)
        const rows = (await widgetRows(comfyPage, id)).filter(
          (row) => row.name !== 'AILab_Canvas_UI'
        )
        const above = Math.max(title, ...rows.map((row) => row.bottom))
        const pack = await comfyPage.page.evaluate((id) => {
          const node = window.app!.graph.getNodeById(id)!
          const headerHeight: unknown = Reflect.get(
            node,
            'getNativeHeaderHeight'
          )
          return {
            nativeHeaderHeight:
              typeof headerHeight === 'function'
                ? headerHeight.call(node)
                : null,
            panelLastY: node.widgets?.find((w) => w.name === 'AILab_Canvas_UI')
              ?.last_y,
            size: [...node.size]
          }
        }, id)
        const nodeBottom = node.y + node.height
        const panelBottom = panel.y + panel.height
        record(
          testInfo,
          `node ${JSON.stringify(node)}; title bottom ${title}; rows ${JSON.stringify(rows)}; panel ${JSON.stringify(panel)}; empty below panel ${(nodeBottom - panelBottom).toFixed(1)}`
        )
        record(testInfo, `pack state ${JSON.stringify(pack)}`)

        expect(
          panel.y,
          'panel top vs title and widget rows'
        ).toBeGreaterThanOrEqual(above - 1)
        expect(panelBottom, 'panel bottom vs node bottom').toBeLessThanOrEqual(
          nodeBottom + 1
        )
        expect(
          nodeBottom - panelBottom,
          'empty space under the panel'
        ).toBeLessThanOrEqual(40)
      })

      test('RMBG Image Compare View: the compare path matches the renderer and the image area sits below the widgets', async ({
        comfyPage
      }, testInfo) => {
        await expectPackLoaded(comfyPage, 'ComfyUI-RMBG')
        const id = await addPackNode(
          comfyPage,
          'AILab_ImageCompareView',
          [100, 80]
        )
        await redrawCanvas(comfyPage)
        await comfyPage.nextFrame()
        const path = await comfyPage.page.evaluate((id) => {
          const node = window.app!.graph.getNodeById(id)!
          return {
            vueNodesMode: !!window.LiteGraph!.vueNodesMode,
            domViewer: !!node.widgets?.some((w) => w.name === 'compare_viewer'),
            domRendered: typeof Reflect.get(node, '_cmpDomW') === 'number',
            imgTop: Reflect.get(node, '_cmpImgTop'),
            lastWidget: node.widgets?.at(-1)?.name,
            lastWidgetLastY: node.widgets?.at(-1)?.last_y
          }
        }, id)
        const pathName = path.domViewer ? 'V2 (DOM widget)' : 'V1 (LiteGraph)'
        record(testInfo, `path ${pathName}: ${JSON.stringify(path)}`)
        await attachNodeShot(comfyPage, testInfo, id, 'compare-view')

        expect(pathName, 'compare path for this renderer').toBe(
          comfyPage.isVueNodes ? 'V2 (DOM widget)' : 'V1 (LiteGraph)'
        )
        const node = await nodeScreenRect(comfyPage, id)
        const title = await headerBottom(comfyPage, id)
        const rows = (await widgetRows(comfyPage, id)).filter(
          (row) => row.name !== 'compare_viewer'
        )
        const above = Math.max(title, ...rows.map((row) => row.bottom))
        const imageTop = path.domViewer
          ? (await boxOf(comfyPage, '.ailab-cmp-root')).y
          : (await nodeLocalPoint(comfyPage, id, [0, Number(path.imgTop)])).y
        record(
          testInfo,
          `title bottom ${title}; rows ${JSON.stringify(rows)}; image area top ${imageTop}; node ${JSON.stringify(node)}`
        )
        expect(
          imageTop,
          'image area top vs title and widgets'
        ).toBeGreaterThanOrEqual(above - 1)
        expect(imageTop, 'image area top inside the node').toBeLessThan(
          node.y + node.height
        )
      })

      test('COLOR widget (LayerStyle dz_mtb_widgets / mtb): clicking the second colour edits the second', async ({
        comfyPage
      }, testInfo) => {
        await expectPackLoaded(comfyPage, 'ComfyUI_LayerStyle')
        const response = await comfyPage.request.get(
          `${comfyPage.url}/api/object_info`
        )
        const objectInfo: Record<string, unknown> = await response.json()
        const candidates = Object.entries(objectInfo)
          .filter(([, definition]) => colorInputCount(definition) >= 2)
          .map(([type]) => type)
        const surveyed = await comfyPage.page.evaluate((types) => {
          const layerStyleMarker = 'mousedown'
          const plain = window.LiteGraph!.createNode(
            'LayerUtility: ExtendCanvas'
          )
          const plainColour = plain?.widgets?.find((w) => w.type === 'COLOR')
          return {
            plainColourImpl: plainColour
              ? String(Reflect.get(plainColour, 'mouse')).includes(
                  layerStyleMarker
                )
                ? 'LayerStyle'
                : 'other'
              : 'none',
            nodes: types.flatMap((type) => {
              try {
                const node = window.LiteGraph!.createNode(type)
                const colours = (node?.widgets ?? []).filter(
                  (w) => w.type === 'COLOR'
                )
                return [
                  {
                    type,
                    colours: colours.length,
                    layerStyle: colours.filter((w) =>
                      String(Reflect.get(w, 'mouse')).includes(layerStyleMarker)
                    ).length
                  }
                ]
              } catch {
                return []
              }
            })
          }
        }, candidates)
        record(testInfo, `COLOR survey ${JSON.stringify(surveyed)}`)
        const chosen =
          surveyed.nodes.find((node) => node.layerStyle >= 2) ??
          surveyed.nodes.find((node) => node.colours >= 2)
        // oxlint-disable-next-line playwright/no-skipped-test -- pack availability differs by backend
        test.skip(!chosen, 'no registered node has two COLOR widgets')
        record(
          testInfo,
          `using ${chosen!.type}: ${chosen!.layerStyle >= 2 ? 'LayerStyle dz_mtb_widgets.js COLOR' : 'not LayerStyle (comfy_mtb mtb_widgets.js COLOR, same last_y hit-test)'}`
        )

        const id = await addPackNode(comfyPage, chosen!.type, [100, 60])
        const colourNames = await comfyPage.page.evaluate(
          (id) =>
            window
              .app!.graph.getNodeById(id)!
              .widgets!.filter((w) => w.type === 'COLOR')
              .map((w) => w.name),
          id
        )
        const colourValues = () =>
          comfyPage.page.evaluate(
            ({ id, names }) => {
              const node = window.app!.graph.getNodeById(id)!
              return names.map((name) =>
                String(node.widgets!.find((w) => w.name === name)!.value)
              )
            },
            { id, names: colourNames }
          )
        const before = await colourValues()
        await attachNodeShot(comfyPage, testInfo, id, 'colour-widgets')

        await comfyPage.page.evaluate(() => {
          const created: HTMLInputElement[] = []
          Reflect.set(window, '__n2aColourPickers', created)
          new MutationObserver((mutations) => {
            for (const mutation of mutations)
              for (const added of mutation.addedNodes)
                if (added instanceof HTMLInputElement && added.type === 'color')
                  created.push(added)
          }).observe(document.body, { childList: true })
        })
        const createdPickers = () =>
          comfyPage.page.evaluate(() => {
            const created: unknown = Reflect.get(window, '__n2aColourPickers')
            return Array.isArray(created) ? created.length : -1
          })
        const {
          size: [width]
        } = await comfyPage.page.evaluate((id) => {
          const node = window.app!.graph.getNodeById(id)!
          return { size: [...node.size] }
        }, id)
        const second = await legacyWidgetPoint(
          comfyPage,
          id,
          colourNames[1],
          width / 2,
          16
        )
        await comfyPage.page.mouse.click(second.x, second.y)
        await expect
          .poll(createdPickers, { message: 'a colour picker opened' })
          .toBeGreaterThan(0)
        await comfyPage.nextFrame()
        const pickers = await createdPickers()

        const chosenColour = '#12ab34'
        await comfyPage.page.evaluate((colour) => {
          const created: unknown = Reflect.get(window, '__n2aColourPickers')
          const picker: unknown = Array.isArray(created) ? created[0] : null
          if (!(picker instanceof HTMLInputElement)) return
          picker.value = colour
          picker.dispatchEvent(new Event('input', { bubbles: true }))
          picker.dispatchEvent(new Event('change', { bubbles: true }))
        }, chosenColour)
        await expect
          .poll(async () => (await colourValues())[1].toLowerCase(), {
            message: `${colourNames[1]} takes the picked colour`
          })
          .toBe(chosenColour)
        const after = await colourValues()
        await comfyPage.page.evaluate(() => {
          const created: unknown = Reflect.get(window, '__n2aColourPickers')
          if (Array.isArray(created))
            for (const picker of created) {
              if (!(picker instanceof HTMLElement) || !picker.isConnected)
                continue
              try {
                picker.remove()
              } catch {
                continue
              }
            }
        })
        await attachNodeShot(comfyPage, testInfo, id, 'after-pick')
        record(
          testInfo,
          `clicked ${colourNames[1]} at ${second.x.toFixed(0)},${second.y.toFixed(0)}; pickers created ${pickers}; before ${JSON.stringify(before)}; after ${JSON.stringify(after)}`
        )

        for (const [index, name] of colourNames.entries())
          if (index !== 1)
            expect(after[index], `${name} unchanged`).toBe(before[index])
        expect(pickers, 'one picker per click').toBe(1)
      })

      test('QwenVL HuggingFace Downloader: the download card sits below the inputs and inside the node', async ({
        comfyPage
      }, testInfo) => {
        await expectPackLoaded(comfyPage, 'ComfyUI-QwenVL')
        await requireNodeType(comfyPage, 'AILab_HuggingFaceDownloader')
        const id = await addPackNode(
          comfyPage,
          'AILab_HuggingFaceDownloader',
          [120, 60]
        )
        await comfyPage.nextFrame()
        await dispatchExecuted(comfyPage, id, {
          text: [
            'Download Summary',
            '• Repository: n2a/probe',
            '• Save Location: models/LLM/probe'
          ],
          summary: [
            {
              status: 'success',
              repo_id: 'n2a/probe',
              save_folder: 'models/LLM/probe',
              files: ['model.safetensors', 'config.json']
            }
          ]
        })
        const card = await boxOf(comfyPage, '.ailab-download-card')
        await comfyPage.nextFrame()
        await comfyPage.nextFrame()
        await attachNodeShot(comfyPage, testInfo, id, 'downloader')

        const settledCard = await boxOf(comfyPage, '.ailab-download-card')
        const node = await nodeScreenRect(comfyPage, id)
        const rows = (await widgetRows(comfyPage, id)).filter(
          (row) => row.name !== 'download_display'
        )
        const inputsBottom = Math.max(
          await headerBottom(comfyPage, id),
          ...rows.map((row) => row.bottom)
        )
        const pack = await comfyPage.page.evaluate((id) => {
          const node = window.app!.graph.getNodeById(id)!
          let maxBottom = 0
          for (const widget of node.widgets ?? []) {
            if (widget.name === 'download_display') continue
            if (typeof widget.last_y !== 'number') continue
            const height =
              (typeof widget.computeSize === 'function'
                ? widget.computeSize(node.size[0])[1]
                : 0) || 26
            maxBottom = Math.max(maxBottom, widget.last_y + height)
          }
          return {
            inputsBottom: maxBottom > 50 ? maxBottom + 10 : 210,
            usedFallback: !(maxBottom > 50),
            size: [...node.size]
          }
        }, id)
        record(
          testInfo,
          `card first ${JSON.stringify(card)}, settled ${JSON.stringify(settledCard)}; inputs bottom ${inputsBottom}; node ${JSON.stringify(node)}`
        )
        record(
          testInfo,
          `pack getInputsBottom (replicated) ${JSON.stringify(pack)}`
        )

        expect(
          settledCard.y,
          'card top vs bottom of the inputs'
        ).toBeGreaterThanOrEqual(inputsBottom - 1)
        expect(
          settledCard.y + settledCard.height,
          'card bottom vs node bottom'
        ).toBeLessThanOrEqual(node.y + node.height + 1)
      })
    }
  )
}
