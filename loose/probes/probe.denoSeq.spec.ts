import { comfyPageFixture as test } from '@e2e/fixtures/ComfyPage'
import {
  PACK_TAGS,
  showEmptyGraphAtZoomOne
} from '@e2e/fixtures/helpers/nodes2AcceptancePacks'

test.describe('probe deno sequencer', { tag: [...PACK_TAGS, '@vue-nodes'] }, () => {
  test('sequencer size writes on Nodes 2.0', async ({ comfyPage }) => {
    await showEmptyGraphAtZoomOne(comfyPage)
    const id = await comfyPage.page.evaluate(() => {
      const log: string[] = []
      ;(window as unknown as { __seqLog: string[] }).__seqLog = log
      const proto = window.LiteGraph!.LGraphNode.prototype
      const desc = Object.getOwnPropertyDescriptor(proto, 'size')!
      const trace = (what: string, h: unknown) => {
        const stack = (new Error().stack ?? '').split('\n').slice(2, 9).map((l) => l.trim().replace(/https?:\/\/[^/]+/, '')).join(' | ')
        log.push(`${performance.now().toFixed(0)} ${what} h=${String(h)} :: ${stack}`)
      }
      Object.defineProperty(proto, 'size', {
        configurable: true,
        get: desc.get,
        set(value: number[]) {
          if (this.type === 'DenoLTXSequencer') trace('size=', value?.[1])
          desc.set!.call(this, value)
        }
      })
      const setSize = proto.setSize
      proto.setSize = function (size: number[]) {
        if (this.type === 'DenoLTXSequencer') trace('setSize', size?.[1])
        return setSize.call(this, size)
      }
      const node = window.LiteGraph!.createNode('DenoLTXSequencer')!
      trace('created, size', node.size[1])
      node.pos = [100, 60]
      window.app!.graph.add(node)
      trace('added, size', node.size[1])
      return node.id
    })
    await comfyPage.page.waitForTimeout(1500)
    const out = await comfyPage.page.evaluate((id) => {
      const node = window.app!.graph.getNodeById(id)!
      return { log: (window as unknown as { __seqLog: string[] }).__seqLog, size: [...node.size], computed: node.computeSize() }
    }, id)
    for (const line of out.log) console.log('LOG', line.slice(0, 900))
    console.log('FINAL', JSON.stringify({ size: out.size, computed: out.computed }))
  })
})
