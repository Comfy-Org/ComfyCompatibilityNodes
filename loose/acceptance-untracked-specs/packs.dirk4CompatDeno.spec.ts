import {
  comfyExpect as expect,
  comfyPageFixture as test
} from '@e2e/fixtures/ComfyPage'
import {
  PACK_TAGS,
  RED,
  addPackNode,
  countColour,
  expectPackLoaded,
  keepMixlabOffNodeDrawHooks,
  showEmptyGraphAtZoomOne,
  uploadSolidImage
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks'
import { widgetValue } from '@e2e/fixtures/helpers/nodes2AcceptancePacks.deno'

const PREVIEW_WIDGET = 'resolution_preview'

const CASES = [
  { type: 'DenoResolutionSetup (Compat)', renderer: 'Nodes 2.0', tags: ['@vue-nodes'] },
  { type: 'DenoResolutionSetup', renderer: 'Nodes 2.0', tags: ['@vue-nodes'] },
  { type: 'DenoResolutionSetup', renderer: 'classic', tags: [] }
] as const

for (const { type, renderer, tags } of CASES) {
  const shot = `${type.includes('Compat') ? 'compat' : 'patched-original'}-${renderer === 'classic' ? 'classic' : 'nodes2'}`
  test.describe(
    `DIRK4 deno compat: ${type} on ${renderer}`,
    { tag: [...PACK_TAGS, '@node', ...tags] },
    () => {
      test.beforeEach(async ({ comfyPage }) => {
        await expectPackLoaded(comfyPage, 'comfyui-deno-custom-nodes')
        await keepMixlabOffNodeDrawHooks(comfyPage)
        await showEmptyGraphAtZoomOne(comfyPage)
      })

      test('Resize Box draws its size summary and crop preview, and a crop drag moves crop_y', async ({
        comfyPage,
        comfyFiles
      }) => {
        const filename = await uploadSolidImage(
          comfyPage,
          comfyFiles,
          'n2a_deno_source.png',
          RED
        )
        const loaderId = await addPackNode(comfyPage, 'LoadImage', [60, 40])
        const id = await addPackNode(comfyPage, type, [480, 40])
        await comfyPage.page.evaluate(
          ({ loaderId, id, filename }) => {
            const graph = window.app!.graph
            const loader = graph.getNodeById(loaderId)!
            const box = graph.getNodeById(id)!
            const image = loader.widgets!.find((w) => w.name === 'image')!
            image.value = filename
            image.callback?.(image.value)
            loader.connect(0, box, 'image')
            const method = box.widgets!.find((w) => w.name === 'resize_method')!
            method.value = 'Crop Position (Fill)'
            method.callback?.(method.value)
            window.app!.canvas.setDirty(true, true)
          },
          { loaderId, id, filename }
        )
        expect(await widgetValue(comfyPage, id, 'crop_y')).toBe(0.5)

        const preview = comfyPage.page
          .locator('div')
          .filter({ has: comfyPage.page.locator('canvas') })
          .filter({ hasText: 'divisible by 32' })
          .last()
        const canvas = preview.locator('canvas')
        await expect(canvas).toBeVisible()
        await expect(preview).toContainText('MP')
        if (comfyPage.isVueNodes)
          await expect(
            comfyPage.vueNodes
              .getNodeLocator(id)
              .locator(`[data-widget-name="${PREVIEW_WIDGET}"]`)
          ).toContainText('divisible by 32')

        await expect
          .poll(
            async () => {
              const box = await canvas.boundingBox()
              return box ? countColour(comfyPage, box, RED) : 0
            },
            { message: 'source image drawn in the crop preview' }
          )
          .toBeGreaterThan(4_000)
        await comfyPage.page.screenshot({
          path: `/Users/ben/popbot/workspaces/dirk4/evidence/deno-${shot}-before-drag.png`
        })

        const cropCentre = await comfyPage.page.evaluate((nodeId) => {
          const box = window.app!.graph.getNodeById(nodeId)!
          const crop: {
            cropRect: Record<'x' | 'y' | 'width' | 'height', number>
          } | null = Reflect.get(box, '__denoCropPreview')
          return crop
            ? ([
                crop.cropRect.x + crop.cropRect.width / 2,
                crop.cropRect.y + crop.cropRect.height / 2
              ] as const)
            : null
        }, id)
        expect(cropCentre, 'crop box laid out by the preview').not.toBeNull()
        const box = (await canvas.boundingBox())!
        const localWidth = await canvas.evaluate(
          (element) => (element as HTMLCanvasElement).clientWidth
        )
        const scale = box.width / localWidth
        const from = {
          x: box.x + cropCentre![0] * scale,
          y: box.y + cropCentre![1] * scale
        }

        const { mouse } = comfyPage.page
        await mouse.move(from.x, from.y)
        await mouse.down()
        await mouse.move(from.x, from.y + 150, { steps: 8 })
        await mouse.up()

        await expect.poll(() => widgetValue(comfyPage, id, 'crop_y')).toBe(1)
        await comfyPage.page.screenshot({
          path: `/Users/ben/popbot/workspaces/dirk4/evidence/deno-${shot}-after-drag.png`
        })
      })
    }
  )
}
