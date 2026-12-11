import type { NodeId } from '@comfyorg/graph-model/nodeId'
import { toNodeId } from '@comfyorg/graph-model/nodeId'
import type { Locator, TestInfo } from '@playwright/test'

import type { ComfyPage } from '@e2e/fixtures/ComfyPage'
import {
  comfyExpect as expect,
  comfyPageFixture as test
} from '@e2e/fixtures/ComfyPage'
import type { WorkspaceStore } from '@e2e/types/globals'
import {
  PACK_RENDERERS,
  PACK_TAGS,
  UPSTREAM_PATCHES_APPLIED,
  addPackNode,
  expectPackLoaded,
  graphToClient,
  keepMixlabOffNodeDrawHooks,
  showEmptyGraphAtZoomOne
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks'

const PROBE = 'row menu probe'
const ORIGINAL = 'Power Lora Loader (rgthree)'
const STAND_IN = 'Power Lora Loader (rgthree) (Compat)'
const LORAS = ['n2a_1.safetensors', 'n2a_2.safetensors', 'n2a_3.safetensors']

interface LoraRow {
  lora: unknown
  on: unknown
}

function record(testInfo: TestInfo, description: string) {
  testInfo.annotations.push({ type: 'row menu', description })
  console.log(`[row menu] ${testInfo.title}: ${description}`)
}

async function isRegistered(comfyPage: ComfyPage, type: string) {
  return comfyPage.page.evaluate(
    (type) => !!window.LiteGraph!.registered_node_types[type],
    type
  )
}

async function addWithoutSwap(
  comfyPage: ComfyPage,
  type: string,
  pos: readonly [number, number]
) {
  const id = await comfyPage.page.evaluate(
    ({ type, pos }) => {
      const node = window.LiteGraph!.createNode(type)!
      node.pos = [pos[0], pos[1]]
      window.app!.graph.add(node)
      node.setSize([460, 220])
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

/** Gives the node lora rows the way loading a workflow does. */
async function addLoader(
  comfyPage: ComfyPage,
  type: string,
  loras: readonly string[] = LORAS,
  pos: readonly [number, number] = [100, 200],
  { keepType = false } = {}
) {
  const id = keepType
    ? await addWithoutSwap(comfyPage, type, pos)
    : await addPackNode(comfyPage, type, pos, [460, 220])
  await comfyPage.page.evaluate(
    ({ id, loras }) => {
      const node = window.app!.graph.getNodeById(id)!
      const info = node.serialize()
      info.widgets_values = loras.map((lora, index) => ({
        on: true,
        lora,
        strength: 1 + index / 10
      }))
      node.configure(info)
      node.setSize([
        node.size[0],
        Math.max(node.size[1], node.computeSize()[1])
      ])
      window.app!.canvas.setDirty(true, true)
    },
    { id, loras }
  )
  return id
}

function loraRows(comfyPage: ComfyPage, id: NodeId): Promise<LoraRow[]> {
  return comfyPage.page.evaluate((id) => {
    const node = window.app!.graph.getNodeById(id)!
    return (node.widgets ?? [])
      .filter((widget) => widget.name.startsWith('lora_'))
      .map((widget) => {
        const value: unknown = widget.value
        const field = (key: string): unknown =>
          typeof value === 'object' && value !== null
            ? Reflect.get(value, key)
            : undefined
        return { lora: field('lora'), on: field('on') }
      })
  }, id)
}

function rowNames(comfyPage: ComfyPage, id: NodeId): Promise<string[]> {
  return comfyPage.page.evaluate(
    (id) =>
      (window.app!.graph.getNodeById(id)!.widgets ?? [])
        .map((widget) => widget.name)
        .filter((name) => name.startsWith('lora_')),
    id
  )
}

function renderedRowNames(comfyPage: ComfyPage, id: NodeId) {
  return comfyPage.vueNodes
    .getNodeLocator(id)
    .locator('[data-widget-name^="lora_"]')
    .evaluateAll((rows) =>
      rows.map((row) => row.getAttribute('data-widget-name'))
    )
}

function savedNode(comfyPage: ComfyPage, id: NodeId) {
  return comfyPage.page.evaluate((id) => {
    const node = window.app!.graph.getNodeById(id)
    if (!node) return null
    const { type, widgets_values } = node.serialize()
    return { type, widgets_values }
  }, id)
}

/** Right-clicks the node's title; with keepSelection, without first selecting only this node. */
async function openNodeMenu(
  comfyPage: ComfyPage,
  id: NodeId,
  { keepSelection = false } = {}
) {
  if (comfyPage.isVueNodes) {
    const header = comfyPage.vueNodes
      .getNodeLocator(id)
      .locator('.lg-node-header')
    if (!keepSelection) await header.click()
    await header.click({ button: 'right' })
    await comfyPage.contextMenu.ariaMenu.waitFor({ state: 'visible' })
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
  if (!keepSelection) await comfyPage.page.mouse.click(point.x, point.y)
  await comfyPage.page.mouse.click(point.x, point.y, { button: 'right' })
}

/** Matches a menu entry's whole text, allowing a trailing submenu marker. */
function exactEntryText(name: string) {
  return new RegExp(
    `^\\s*${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s*[>›])?\\s*$`
  )
}

function litegraphEntry(comfyPage: ComfyPage, name: string) {
  return comfyPage.page
    .locator('.litemenu-entry')
    .filter({ hasText: exactEntryText(name) })
}

async function clickEntry(
  comfyPage: ComfyPage,
  testInfo: TestInfo,
  name: string
) {
  const entry = comfyPage.contextMenu
    .menuItem(name)
    .or(litegraphEntry(comfyPage, name))
    .last()
  const shown = await entry.waitFor({ state: 'visible', timeout: 3_000 }).then(
    () => true,
    () => false
  )
  if (!shown) {
    const visible = await comfyPage.contextMenu.menuItems.evaluateAll(
      (elements) =>
        elements
          .filter((element) => element.getBoundingClientRect().height > 0)
          .map((element) => (element.textContent ?? '').trim().slice(0, 60))
    )
    record(
      testInfo,
      `"${name}" not in the menu; visible items: ${JSON.stringify(visible)}`
    )
    await testInfo.attach(`menu-missing-${name}.png`, {
      body: await comfyPage.page.screenshot(),
      contentType: 'image/png'
    })
  }
  expect(shown, `menu item "${name}"`).toBe(true)
  await entry.click()
}

/** The open menu whose items include `item`: the aria submenu named `name`, or the litegraph menu. */
function openSubmenu(comfyPage: ComfyPage, name: string, item: string) {
  return comfyPage.page
    .getByRole('menu', { name, exact: true })
    .or(
      comfyPage.page
        .locator('.litecontextmenu')
        .filter({ has: litegraphEntry(comfyPage, item) })
    )
    .last()
}

/** Entries of a menu in order; a separator reads as "—", a disabled item ends in " (disabled)". */
function menuEntries(menu: Locator) {
  return menu
    .locator('[role="menuitem"], [role="separator"], .litemenu-entry')
    .evaluateAll((entries) =>
      entries.map((entry) => {
        if (
          entry.getAttribute('role') === 'separator' ||
          entry.classList.contains('separator')
        )
          return '—'
        const disabled =
          entry.getAttribute('aria-disabled') === 'true' ||
          entry.hasAttribute('data-disabled') ||
          entry.classList.contains('disabled')
        const text = (entry.textContent ?? '').trim()
        return disabled ? `${text} (disabled)` : text
      })
    )
}

/** Opens the node menu, then "LoRA rows" › the row; returns the row's submenu. */
async function openRowSubmenu(
  comfyPage: ComfyPage,
  testInfo: TestInfo,
  id: NodeId,
  rowLabel: string
) {
  await openNodeMenu(comfyPage, id)
  await clickEntry(comfyPage, testInfo, 'LoRA rows')
  await clickEntry(comfyPage, testInfo, rowLabel)
  const submenu = openSubmenu(comfyPage, rowLabel, 'ℹ️ Show Info')
  await expect(submenu).toBeVisible()
  return submenu
}

/** Opens the node menu and clicks through "LoRA rows" › the row › the item. */
async function chooseRowItem(
  comfyPage: ComfyPage,
  testInfo: TestInfo,
  id: NodeId,
  rowLabel: string,
  item: string
) {
  await openRowSubmenu(comfyPage, testInfo, id, rowLabel)
  await clickEntry(comfyPage, testInfo, item)
  await comfyPage.nextFrame()
}

async function expectRenderedRows(comfyPage: ComfyPage, id: NodeId) {
  if (!comfyPage.isVueNodes) return
  await expect
    .poll(() => renderedRowNames(comfyPage, id))
    .toEqual(await rowNames(comfyPage, id))
}

function undo(comfyPage: ComfyPage) {
  return comfyPage.page.evaluate(async () => {
    const tracker = (window.app!.extensionManager as WorkspaceStore).workflow
      .activeWorkflow?.changeTracker
    if (!tracker) throw new Error('the workflow has no change tracker')
    await tracker.undo()
  })
}

function checkpoint(comfyPage: ComfyPage) {
  return comfyPage.page.evaluate(() =>
    (
      window.app!.extensionManager as WorkspaceStore
    ).workflow.activeWorkflow?.changeTracker.captureCanvasState()
  )
}

async function skipUnlessAvailable(comfyPage: ComfyPage, type: string) {
  await expectPackLoaded(comfyPage, 'rgthree-comfy')
  // oxlint-disable-next-line playwright/no-skipped-test -- the original has the menu only with the upstream patch
  test.skip(
    type === ORIGINAL && !UPSTREAM_PATCHES_APPLIED,
    'the original gets LoRA rows from the upstream patch (Run B)'
  )
  // oxlint-disable-next-line playwright/no-skipped-test -- the stand-in exists only with the compat pack
  test.skip(
    !(await isRegistered(comfyPage, type)),
    `${type} is not registered on this backend`
  )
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

      for (const type of [ORIGINAL, STAND_IN]) {
        test(`${type}: the node menu's LoRA rows reach Toggle, Move and Remove, each one undo step`, async ({
          comfyPage
        }, testInfo) => {
          await skipUnlessAvailable(comfyPage, type)
          const id = await addLoader(comfyPage, type)
          await checkpoint(comfyPage)
          expect(await loraRows(comfyPage, id)).toEqual(
            LORAS.map((lora) => ({ lora, on: true }))
          )

          await test.step('A row submenu opens two levels down, with its separator and disabled Move Up', async () => {
            const submenu = await openRowSubmenu(
              comfyPage,
              testInfo,
              id,
              `1. ${LORAS[0]} (on)`
            )
            const entries = await menuEntries(submenu)
            record(testInfo, `row 1 submenu: ${JSON.stringify(entries)}`)
            expect(entries).toEqual([
              'ℹ️ Show Info',
              '—',
              '⚫ Toggle Off',
              '⬆️ Move Up (disabled)',
              '⬇️ Move Down',
              '🗑️ Remove'
            ])
            await submenu
              .getByRole('menuitem', { name: '⬆️ Move Up', exact: true })
              .or(submenu.locator('.litemenu-entry', { hasText: '⬆️ Move Up' }))
              // oxlint-disable-next-line playwright/no-force-option -- clicking the disabled item is the check
              .click({ force: true })
            await comfyPage.nextFrame()
            expect(await rowNames(comfyPage, id)).toEqual([
              'lora_1',
              'lora_2',
              'lora_3'
            ])
            await comfyPage.page.keyboard.press('Escape')
            await comfyPage.contextMenu.waitForHidden()
          })

          await test.step('Toggle row 2 off, then undo it', async () => {
            await chooseRowItem(
              comfyPage,
              testInfo,
              id,
              `2. ${LORAS[1]} (on)`,
              '⚫ Toggle Off'
            )
            expect(
              (await loraRows(comfyPage, id)).map((row) => row.on)
            ).toEqual([true, false, true])
            await undo(comfyPage)
            await expect
              .poll(async () =>
                (await loraRows(comfyPage, id)).map((row) => row.on)
              )
              .toEqual([true, true, true])
          })

          await test.step('Move row 2 up; the node shows the new order', async () => {
            await chooseRowItem(
              comfyPage,
              testInfo,
              id,
              `2. ${LORAS[1]} (on)`,
              '⬆️ Move Up'
            )
            expect(
              (await loraRows(comfyPage, id)).map((row) => row.lora)
            ).toEqual([LORAS[1], LORAS[0], LORAS[2]])
            await expectRenderedRows(comfyPage, id)
          })

          await test.step('Move the first row down; the node shows the new order', async () => {
            await chooseRowItem(
              comfyPage,
              testInfo,
              id,
              `1. ${LORAS[1]} (on)`,
              '⬇️ Move Down'
            )
            expect(
              (await loraRows(comfyPage, id)).map((row) => row.lora)
            ).toEqual(LORAS)
            await expectRenderedRows(comfyPage, id)
          })

          await test.step('Remove row 3, the node drops it, then undo it', async () => {
            await chooseRowItem(
              comfyPage,
              testInfo,
              id,
              `3. ${LORAS[2]} (on)`,
              '🗑️ Remove'
            )
            expect(
              (await loraRows(comfyPage, id)).map((row) => row.lora)
            ).toEqual(LORAS.slice(0, 2))
            await expectRenderedRows(comfyPage, id)
            await undo(comfyPage)
            await expect
              .poll(async () =>
                (await loraRows(comfyPage, id)).map((row) => row.lora)
              )
              .toEqual(LORAS)
          })

          await testInfo.attach('after-row-menu.png', {
            body: await comfyPage.page.screenshot(),
            contentType: 'image/png'
          })
        })

        test(`${type}: with two loaders selected, LoRA rows lists only the clicked node's rows`, async ({
          comfyPage
        }, testInfo) => {
          await skipUnlessAvailable(comfyPage, type)
          const first = await addLoader(comfyPage, type, LORAS, [100, 200])
          const second = await addLoader(
            comfyPage,
            type,
            [LORAS[2]],
            [100, 480]
          )
          await comfyPage.page.evaluate(
            (ids) => {
              const graph = window.app!.graph
              window.app!.canvas.selectItems(
                ids.map((id) => graph.getNodeById(id)!)
              )
            },
            [first, second]
          )
          await openNodeMenu(comfyPage, second, { keepSelection: true })
          await clickEntry(comfyPage, testInfo, 'LoRA rows')
          const rows = openSubmenu(
            comfyPage,
            'LoRA rows',
            `1. ${LORAS[2]} (on)`
          )
          const entries = await menuEntries(rows)
          record(
            testInfo,
            `LoRA rows with two selected: ${JSON.stringify(entries)}`
          )
          expect(entries).toEqual([`1. ${LORAS[2]} (on)`])
        })
      }

      test('Repair swaps original → stand-in → original through the menu and keeps every row', async ({
        comfyPage
      }, testInfo) => {
        await skipUnlessAvailable(comfyPage, STAND_IN)
        const id = await addLoader(comfyPage, ORIGINAL, LORAS, [100, 200], {
          keepType: true
        })
        const start = await savedNode(comfyPage, id)
        record(testInfo, `start: ${JSON.stringify(start)}`)

        await test.step('Use Compatible Replacement', async () => {
          await openNodeMenu(comfyPage, id)
          if (!comfyPage.isVueNodes)
            await clickEntry(comfyPage, testInfo, 'Repair')
          await clickEntry(comfyPage, testInfo, 'Use Compatible Replacement')
          await expect
            .poll(async () => (await savedNode(comfyPage, id))?.type)
            .toBe(STAND_IN)
          const asStandIn = await savedNode(comfyPage, id)
          record(testInfo, `as stand-in: ${JSON.stringify(asStandIn)}`)
          expect(await loraRows(comfyPage, id)).toEqual(
            LORAS.map((lora) => ({ lora, on: true }))
          )
          expect(asStandIn?.widgets_values).toEqual(start?.widgets_values)
        })

        await test.step('Use Original Node', async () => {
          await openNodeMenu(comfyPage, id)
          if (!comfyPage.isVueNodes)
            await clickEntry(comfyPage, testInfo, 'Repair')
          await clickEntry(comfyPage, testInfo, 'Use Original Node')
          await expect
            .poll(async () => (await savedNode(comfyPage, id))?.type)
            .toBe(ORIGINAL)
          const back = await savedNode(comfyPage, id)
          record(testInfo, `back: ${JSON.stringify(back)}`)
          expect(back).toEqual(start)
        })
      })
    }
  )
}
