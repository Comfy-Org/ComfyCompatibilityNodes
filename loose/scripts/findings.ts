import fs from 'node:fs'
import { layoutFindings, findingText } from '/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-acceptance/browser_tests/reporters/nodes2Acceptance/layout'

const [dir, ...types] = process.argv.slice(2)
for (const file of fs.readdirSync(dir)) {
  const data = JSON.parse(fs.readFileSync(`${dir}/${file}`, 'utf8'))
  for (const node of data.nodes) {
    if (types.length && !types.includes(node.type)) continue
    const findings = layoutFindings(node).map((f) => `${f.kind}: ${findingText(f)}`)
    console.log(`${data.pack} | ${node.type} | drawCalls=${node.nodes2.drawCalls} found=${node.nodes2.drawingFound} classicPx=${node.classic.drawing?.distinctPixels ?? null} | ${findings.join(' ; ') || 'NO FINDINGS'}`)
  }
}
