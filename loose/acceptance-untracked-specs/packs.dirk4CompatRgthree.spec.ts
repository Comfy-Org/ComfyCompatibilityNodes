import {
  comfyExpect as expect,
  comfyPageFixture as test
} from '@e2e/fixtures/ComfyPage'
import {
  PACK_TAGS,
  addPackNode,
  countColour,
  expectPackLoaded,
  nodeScreenRect,
  padRect,
  showEmptyGraphAtZoomOne
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks'
import {
  RELAY,
  REROUTE,
  greyLabelPixels
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks.rgthree'

const EVIDENCE = '/Users/ben/popbot/workspaces/dirk4/evidence'

const VARIANTS = [
  {
    name: 'compat',
    reroute: `${REROUTE} (Compat)`,
    relay: `${RELAY} (Compat)`
  },
  { name: 'patched original', reroute: REROUTE, relay: RELAY }
]

for (const variant of VARIANTS) {
  const evidence = variant.name.replace(' ', '-')

  test.describe(
    `DIRK4 rgthree ${variant.name} on Nodes 2.0`,
    { tag: [...PACK_TAGS, '@node', '@vue-nodes'] },
    () => {
      test.beforeEach(async ({ comfyPage }) => {
        await expectPackLoaded(comfyPage, 'rgthree-comfy')
        await showEmptyGraphAtZoomOne(comfyPage)
      })

      test('Reroute draws its title as a label when showLabel is set', async ({
        comfyPage
      }) => {
        const id = await addPackNode(
          comfyPage,
          variant.reroute,
          [300, 300],
          [160, 30]
        )
        await comfyPage.page.evaluate((nodeId) => {
          const node = window.app!.graph.getNodeById(nodeId)!
          node.title = 'HELLO'
          node.setProperty('showLabel', false)
        }, id)
        const withoutLabel = await greyLabelPixels(comfyPage, id)
        await comfyPage.page.evaluate((nodeId) => {
          window.app!.graph.getNodeById(nodeId)!.setProperty('showLabel', true)
        }, id)

        await expect
          .poll(
            async () => (await greyLabelPixels(comfyPage, id)) - withoutLabel,
            { message: 'label pixels added by showLabel' }
          )
          .toBeGreaterThan(30)
        await expect(
          comfyPage.vueNodes.getNodeLocator(id).getByText('HELLO')
        ).toBeVisible()
        await comfyPage.page.screenshot({
          path: `${EVIDENCE}/rgthree-${evidence}-reroute.png`
        })
      })

      test('Mute / Bypass Relay draws its mode mapping when it differs from the default', async ({
        comfyPage
      }) => {
        const id = await addPackNode(
          comfyPage,
          variant.relay,
          [300, 300],
          [360, 80]
        )
        const statusColour = await comfyPage.page.evaluate(() => {
          window.LiteGraph!.WIDGET_SECONDARY_TEXT_COLOR = '#ff00ff'
          return [255, 0, 255] as const
        })
        const area = padRect(await nodeScreenRect(comfyPage, id), 4)
        const defaultMapping = await countColour(
          comfyPage,
          area,
          statusColour,
          30
        )
        await comfyPage.page.evaluate((nodeId) => {
          window.app!.graph
            .getNodeById(nodeId)!
            .setProperty('on_muted_inputs', 'ACTIVE')
        }, id)

        await expect
          .poll(
            async () =>
              (await countColour(
                comfyPage,
                padRect(await nodeScreenRect(comfyPage, id), 4),
                statusColour,
                30
              )) - defaultMapping,
            { message: 'status text pixels' }
          )
          .toBeGreaterThan(40)
        await comfyPage.page.screenshot({
          path: `${EVIDENCE}/rgthree-${evidence}-relay.png`
        })
      })
    }
  )
}
