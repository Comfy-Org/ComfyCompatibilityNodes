import { chromium } from '@playwright/test'
const url = process.argv[2]
const browser = await chromium.launch()
const page = await browser.newPage()
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('console', m.type(), m.text().slice(0, 300)) })
page.on('response', (r) => { if (r.status() >= 400) console.log('http', r.status(), r.url()) })
page.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 400)))
await page.goto(url)
await page.waitForFunction(() => window['app']?.extensions?.length > 0, null, { timeout: 30000 }).catch(() => {})
await page.waitForTimeout(3000)
console.log(await page.evaluate(() => window['app']?.extensions?.map((e) => e.name).filter((n) => /EasyUse/.test(n)).join(',')))
await browser.close()
