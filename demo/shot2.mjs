import { chromium } from '@playwright/test'
const [out, ...names] = process.argv.slice(2)
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 })
await p.goto('http://127.0.0.1:4173/')
await p.locator('html[data-ready]').waitFor({ state: 'attached' })
await p.evaluate(() => document.fonts.ready)
for (const n of names) {
  await p.evaluate((n) => { const s = window.__bm; s.select(s.get().doc.designs.find((d) => d.name === n).id) }, n)
  await p.waitForTimeout(700)
  const bb = await p.locator('.bm-stage-zoom button').first().boundingBox()
  await p.mouse.move(bb.x + bb.width * 0.3, bb.y + bb.height * 0.35)
  await p.waitForTimeout(900)
  await p.screenshot({ path: `${out}/${n.replace(/ /g, '-')}-stage.png`, clip: { x: bb.x - 140, y: bb.y - 90, width: bb.width + 280, height: bb.height + 180 } })
  await p.mouse.move(5, 500)
}
await b.close()
