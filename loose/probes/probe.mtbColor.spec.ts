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
  addPackNode,
  expectPackLoaded,
  keepMixlabOffNodeDrawHooks,
  legacyWidgetPoint,
  showEmptyGraphAtZoomOne
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks'

const PROBE = 'mtb colour probe'

const STAND_INS = [
  { original: 'Text To Image (mtb)', colours: 2 },
  { original: 'Batch Shape (mtb)', colours: 3 },
  { original: 'Mask To Image (mtb)', colours: 2 }
].map((node) => ({ ...node, standIn: `${node.original} (Compat)` }))

const PICKED = '#12ab34'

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

function colourWidgets(comfyPage: ComfyPage, id: NodeId) {
  return comfyPage.page.evaluate(
    (id) =>
      window
        .app!.graph.getNodeById(id)!
        .widgets!.filter((w) => w.type.toLowerCase() === 'color')
        .map((w) => ({ name: w.name, type: w.type, value: String(w.value) })),
    id
  )
}

async function watchNativePickers(comfyPage: ComfyPage) {
  await comfyPage.page.evaluate(() => {
    const opened: string[] = []
    Reflect.set(window, '__n2aNativePickers', opened)
    const proto = HTMLInputElement.prototype
    for (const method of ['click', 'showPicker'] as const) {
      const original = proto[method]
      proto[method] = function (this: HTMLInputElement) {
        if (this.type === 'color') opened.push(method)
        return original.call(this)
      }
    }
  })
  return () =>
    comfyPage.page.evaluate(() => {
      const opened: unknown = Reflect.get(window, '__n2aNativePickers')
      return Array.isArray(opened) ? opened.length : -1
    })
}

async function removeNativePickers(comfyPage: ComfyPage) {
  await comfyPage.page.evaluate(() => {
    for (const input of document.querySelectorAll<HTMLInputElement>(
      'input[type="color"]'
    )) {
      if (!input.isConnected) continue
      try {
        input.blur()
      } catch {
        continue
      }
    }
  })
}

function vueColourTrigger(comfyPage: ComfyPage, id: NodeId, name: string) {
  return comfyPage.vueNodes
    .getNodeLocator(id)
    .locator(`[data-widget-name="${name}"]`)
    .getByRole('button')
    .first()
}

function openHexFields(comfyPage: ComfyPage) {
  return comfyPage.page.getByRole('textbox', { name: 'Hex', exact: true })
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

      for (const node of STAND_INS) {
        test(`${node.standIn}: core colour widgets, and one click on the last colour opens one picker`, async ({
          comfyPage
        }, testInfo) => {
          await expectPackLoaded(comfyPage, 'comfy_mtb')
          await requireNodeType(comfyPage, node.standIn)
          const id = await addPackNode(comfyPage, node.standIn, [100, 160])
          const colours = await colourWidgets(comfyPage, id)
          record(testInfo, `colour widgets ${JSON.stringify(colours)}`)
          expect(
            colours.map((colour) => colour.type),
            "every colour is core's widget"
          ).toEqual(Array(node.colours).fill('color'))

          const last = colours[colours.length - 1]
          const nativePickers = await watchNativePickers(comfyPage)
          if (comfyPage.isVueNodes) {
            await vueColourTrigger(comfyPage, id, last.name).click()
            await expect(openHexFields(comfyPage)).toHaveCount(1)
          } else {
            const width = await comfyPage.page.evaluate(
              (id) => window.app!.graph.getNodeById(id)!.size[0],
              id
            )
            const point = await legacyWidgetPoint(
              comfyPage,
              id,
              last.name,
              width / 2,
              10
            )
            await comfyPage.page.mouse.click(point.x, point.y)
            await expect.poll(nativePickers).toBeGreaterThan(0)
            await comfyPage.nextFrame()
          }
          const native = await nativePickers()
          record(testInfo, `native pickers opened ${native}`)
          expect(native, 'native pickers opened').toBe(
            comfyPage.isVueNodes ? 0 : 1
          )
          await removeNativePickers(comfyPage)
        })

        test(`${node.standIn}: values survive a swap to the stand-in and back`, async ({
          comfyPage
        }, testInfo) => {
          await expectPackLoaded(comfyPage, 'comfy_mtb')
          await requireNodeType(comfyPage, node.original)
          await requireNodeType(comfyPage, node.standIn)
          const swapped = await comfyPage.page.evaluate(
            ({ original, standIn, picked }) => {
              const { app, LiteGraph } = window
              const graph = app!.graph
              const source = LiteGraph!.createNode(original)!
              graph.add(source)
              const colours = source.widgets!.filter((w) => w.type === 'COLOR')
              colours.forEach((widget, index) => {
                widget.value =
                  index === 0 ? picked : `#0${index}0${index}0${index}`
              })
              const swapTo = (node: typeof source, type: string) => {
                const data = node.serialize()
                const next = LiteGraph!.createNode(type)!
                graph.add(next)
                next.configure({ ...data, id: next.id, type })
                graph.remove(node)
                return next
              }
              const standInNode = swapTo(source, standIn)
              const back = swapTo(standInNode, original)
              const valuesOf = (node: typeof source) =>
                node.widgets!.map((w) => [w.name, w.type, w.value] as const)
              return {
                original: valuesOf(source),
                standIn: valuesOf(standInNode),
                back: valuesOf(back),
                originalSerialised: source.serialize().widgets_values,
                backSerialised: back.serialize().widgets_values
              }
            },
            { original: node.original, standIn: node.standIn, picked: PICKED }
          )
          record(testInfo, `swap ${JSON.stringify(swapped)}`)
          const valuesOnly = (rows: (typeof swapped)['original']) =>
            rows.map(([name, , value]) => [name, value])
          expect(valuesOnly(swapped.standIn)).toEqual(
            valuesOnly(swapped.original)
          )
          expect(valuesOnly(swapped.back)).toEqual(valuesOnly(swapped.original))
          expect(swapped.backSerialised).toEqual(swapped.originalSerialised)
        })

        test(`${node.original}: the Repair menu offers the stand-in, and the swap there and back keeps widgets_values`, async ({
          comfyPage
        }, testInfo) => {
          // oxlint-disable-next-line playwright/no-skipped-test -- the Repair menu is the Nodes 2.0 node menu
          test.skip(!comfyPage.isVueNodes, 'the Repair menu is on Nodes 2.0')
          await expectPackLoaded(comfyPage, 'comfy_mtb')
          await requireNodeType(comfyPage, node.original)
          await requireNodeType(comfyPage, node.standIn)
          const id = await addOriginal(comfyPage, node.original, [100, 160])
          await comfyPage.page.evaluate(
            ({ id, picked }) => {
              const colours = window
                .app!.graph.getNodeById(id)!
                .widgets!.filter((w) => w.type === 'COLOR')
              colours.forEach((widget, index) => {
                widget.value =
                  index === 0 ? picked : `#0${index}0${index}0${index}`
              })
            },
            { id, picked: PICKED }
          )
          const saved = async () => {
            const { nodes } = await comfyPage.workflow.getExportedWorkflow()
            const entry = nodes.find((saved) => String(saved.id) === String(id))
            return { type: entry?.type, widgets_values: entry?.widgets_values }
          }
          const before = await saved()
          expect(before.type).toBe(node.original)
          const header = () =>
            comfyPage.vueNodes
              .getNodeLocator(id)
              .locator('.lg-node-header')
              .first()

          await test.step('the original is offered its stand-in', async () => {
            await comfyPage.contextMenu.openFor(header())
            await expect(comfyPage.contextMenu.menuItem('Repair')).toBeVisible()
            await expect(
              comfyPage.contextMenu.menuItem('Use Compatible Replacement')
            ).toBeVisible()
            await comfyPage.contextMenu.clickMenuItemExact(
              'Use Compatible Replacement'
            )
            await expect.poll(saved).toEqual({ ...before, type: node.standIn })
          })

          const standInColours = await colourWidgets(comfyPage, id)
          record(
            testInfo,
            `before ${JSON.stringify(before)}; stand-in colours ${JSON.stringify(standInColours)}`
          )
          expect(
            standInColours.map((colour) => colour.type),
            "the stand-in's colours are core's widget"
          ).toEqual(Array(node.colours).fill('color'))

          await test.step('the stand-in goes back to the original', async () => {
            await comfyPage.contextMenu.openFor(header())
            await comfyPage.contextMenu.clickMenuItemExact('Use Original Node')
            await expect.poll(saved).toEqual(before)
          })
        })
      }

      test('Text To Image (mtb) (Compat): a named default shows in the picker and is stored unchanged after the picker opens and closes', async ({
        comfyPage
      }, testInfo) => {
        // oxlint-disable-next-line playwright/no-skipped-test -- the hex field is the Nodes 2.0 picker's
        test.skip(!comfyPage.isVueNodes, "the classic picker is the browser's")
        await expectPackLoaded(comfyPage, 'comfy_mtb')
        const { standIn } = STAND_INS[0]
        await requireNodeType(comfyPage, standIn)
        const id = await addPackNode(comfyPage, standIn, [100, 160])
        const saved = async () => {
          const { nodes } = await comfyPage.workflow.getExportedWorkflow()
          return nodes.find((entry) => String(entry.id) === String(id))
            ?.widgets_values
        }
        const before = await colourWidgets(comfyPage, id)
        const savedBefore = await saved()
        const shown: Record<string, string> = {}
        for (const colour of before) {
          await vueColourTrigger(comfyPage, id, colour.name).click()
          const hex = openHexFields(comfyPage)
          await expect(hex).toHaveCount(1)
          shown[colour.name] = (await hex.inputValue())
            .replace('#', '')
            .toLowerCase()
          await comfyPage.page.keyboard.press('Escape')
          await expect(hex).toHaveCount(0)
        }
        const after = await colourWidgets(comfyPage, id)
        const savedAfter = await saved()
        record(
          testInfo,
          `values ${JSON.stringify(before.map((c) => c.value))}; picker shows ${JSON.stringify(shown)}; after open and close ${JSON.stringify(after.map((c) => c.value))}; saved ${JSON.stringify(savedBefore)} -> ${JSON.stringify(savedAfter)}`
        )
        expect(
          after,
          'opening and closing the picker keeps the values'
        ).toEqual(before)
        expect(savedAfter, 'the saved widgets_values are unchanged').toEqual(
          savedBefore
        )
        expect
          .soft(shown, 'the picker shows each named colour as its hex')
          .toEqual(
            Object.fromEntries(
              before.map((c) => [
                c.name,
                (
                  { black: '000000', white: 'ffffff' } as Record<string, string>
                )[c.value] ?? c.value.replace('#', '')
              ])
            )
          )
      })

      test('Batch Shape (mtb) (Compat): picking a colour without touching alpha stores seven characters', async ({
        comfyPage
      }, testInfo) => {
        // oxlint-disable-next-line playwright/no-skipped-test -- the alpha slider is the Nodes 2.0 picker's
        test.skip(!comfyPage.isVueNodes, "the classic picker is the browser's")
        await expectPackLoaded(comfyPage, 'comfy_mtb')
        const { standIn } = STAND_INS[1]
        await requireNodeType(comfyPage, standIn)
        const id = await addPackNode(comfyPage, standIn, [100, 160])
        const [first] = await colourWidgets(comfyPage, id)

        await vueColourTrigger(comfyPage, id, first.name).click()
        const hex = openHexFields(comfyPage)
        await expect(hex).toHaveCount(1)
        await hex.fill(PICKED)
        await hex.press('Enter')
        await comfyPage.page.keyboard.press('Escape')

        await expect
          .poll(async () => (await colourWidgets(comfyPage, id))[0].value)
          .not.toBe(first.value)
        const [stored] = await colourWidgets(comfyPage, id)
        record(
          testInfo,
          `typed ${PICKED}, stored ${JSON.stringify(stored.value)}`
        )
        expect(stored.value).toHaveLength(7)
        expect
          .soft(stored.value, 'the typed hex is stored as typed')
          .toBe(PICKED)
      })
    }
  )
}
