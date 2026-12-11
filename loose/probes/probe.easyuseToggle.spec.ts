import {
  comfyExpect as expect,
  comfyPageFixture as test
} from '@e2e/fixtures/ComfyPage'
import type { ComfyPage } from '@e2e/fixtures/ComfyPage'
import {
  BLUE,
  PACK_TAGS,
  RED,
  addPackNode,
  colourCentre,
  countColour,
  expectPackLoaded,
  keepMixlabOffNodeDrawHooks,
  nodeScreenRect,
  showEmptyGraphAtZoomOne
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks'
import {
  CHOOSER,
  pauseWithTwoImages,
  selectedImages
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks.easyuse'

async function expectBothImagesShown(comfyPage: ComfyPage, id: string) {
  await expect(async () => {
    const area = await nodeScreenRect(comfyPage, id)
    expect(await countColour(comfyPage, area, RED), 'image 1').toBeGreaterThan(
      5_000
    )
    expect(
      await countColour(comfyPage, area, BLUE),
      'image 2'
    ).toBeGreaterThan(5_000)
  }).toPass({ timeout: 10_000 })
}

const visibleGalleryImages = (comfyPage: ComfyPage) =>
  comfyPage.page.locator('img[data-index]:visible')

async function pickFirstImage(comfyPage: ComfyPage, id: string) {
  const area = await nodeScreenRect(comfyPage, id)
  const red = await colourCentre(comfyPage, area, RED)
  await comfyPage.page.mouse.click(red!.x, red!.y)
  await expect.poll(() => selectedImages(comfyPage, id)).toEqual([0])
}

test.describe('Easy-Use chooser renderer toggle', { tag: [...PACK_TAGS] }, () => {
  test.beforeEach(async ({ comfyPage }) => {
    await expectPackLoaded(comfyPage, 'ComfyUI-Easy-Use')
    await keepMixlabOffNodeDrawHooks(comfyPage)
    await showEmptyGraphAtZoomOne(comfyPage)
  })

  test('classic, then Nodes 2.0, then classic again', async ({
    comfyPage,
    comfyFiles
  }) => {
    const id = await addPackNode(comfyPage, CHOOSER, [100, 60], [400, 500])
    await pauseWithTwoImages(comfyPage, comfyFiles, id)
    await expectBothImagesShown(comfyPage, id)
    await expect(visibleGalleryImages(comfyPage)).toHaveCount(0)

    await comfyPage.vueNodes.setEnabled(true)
    await expect(visibleGalleryImages(comfyPage)).toHaveCount(2)
    await expectBothImagesShown(comfyPage, id)
    await pickFirstImage(comfyPage, id)

    await comfyPage.vueNodes.setEnabled(false)
    await expect(visibleGalleryImages(comfyPage)).toHaveCount(0)
    await expectBothImagesShown(comfyPage, id)
  })

  test('Nodes 2.0, then classic', async ({ comfyPage, comfyFiles }) => {
    await comfyPage.vueNodes.setEnabled(true)
    const id = await addPackNode(comfyPage, CHOOSER, [100, 60], [400, 500])
    await pauseWithTwoImages(comfyPage, comfyFiles, id)
    await expectBothImagesShown(comfyPage, id)
    await pickFirstImage(comfyPage, id)

    await comfyPage.vueNodes.setEnabled(false)
    await expect(visibleGalleryImages(comfyPage)).toHaveCount(0)
    await expectBothImagesShown(comfyPage, id)
  })
})
