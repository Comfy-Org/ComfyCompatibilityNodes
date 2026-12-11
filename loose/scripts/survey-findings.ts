import fs from 'node:fs'
import path from 'node:path'

import {
  layoutFindings,
  findingText
} from '/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-acceptance/browser_tests/reporters/nodes2Acceptance/layout.ts'

const TYPES = new Set(process.argv.slice(3))
const dir = path.join(process.argv[2], 'layout', 'data')
for (const file of fs.readdirSync(dir)) {
  const data = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'))
  for (const node of data.nodes) {
    if (TYPES.size && !TYPES.has(node.type)) continue
    const findings = layoutFindings(node)
    console.log(
      `${data.pack} | ${node.type} | drawCalls=${node.nodes2.drawCalls} found=${node.nodes2.drawingFound} classicPx=${node.classic.drawing?.distinctPixels ?? null} | ${findings.map((f) => findingText(f)).join('; ') || 'OK'}`
    )
  }
}
