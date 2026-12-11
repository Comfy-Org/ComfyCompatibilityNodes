import {
  comfyExpect as expect,
  comfyPageFixture as test
} from '@e2e/fixtures/ComfyPage'
import {
  PACK_TAGS,
  addPackNode,
  expectPackLoaded,
  showEmptyGraphAtZoomOne
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks'

test.describe(
  'DIRK4 VideoHelperSuite help on Nodes 2.0',
  { tag: [...PACK_TAGS, '@node', '@vue-nodes'] },
  () => {
    test.use({
      initialSettings: {
        'Comfy.Canvas.SelectionToolbox': true,
        'Comfy.UseNewMenu': 'Top',
        'Comfy.NodeLibrary.NewDesign': true,
        'Comfy.RightSidePanel.IsOpen': false
      }
    })

    test('Node Info shows the VHS documentation', async ({ comfyPage }) => {
      await expectPackLoaded(comfyPage, 'ComfyUI-VideoHelperSuite')
      await showEmptyGraphAtZoomOne(comfyPage)
      const id = await addPackNode(
        comfyPage,
        'VHS_LoadVideo',
        [300, 200],
        [320, 400]
      )
      await comfyPage.vueNodes.getNodeLocator(id).getByText('Load Video').first().click()

      const infoButton = comfyPage.selectionToolbox.getByRole('button', {
        name: 'Node Info',
        exact: true
      })
      await infoButton.click()
      const panel = comfyPage.menu.propertiesPanel.root
      await expect(panel).toBeVisible()
      await expect(panel).toContainText('Loads a video from the input folder')
      await expect(panel).toContainText(
        'Drops or duplicates frames so that the produced output has the target frame rate'
      )
      await comfyPage.page.screenshot({
        path: '/Users/ben/popbot/workspaces/dirk4/evidence/vhs-node-info.png'
      })
    })
  }
)
