// the same pointer script on the live reference and on the exported recreation, recorded
import { chromium } from 'playwright'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
const starts = {}
const out = '/home/node/judge'
const W = 960, H = 540
const browser = await chromium.launch()
const caption = (text) => `<div style="position:fixed;left:0;right:0;bottom:22px;text-align:center;font:500 15px/1 system-ui,sans-serif;color:#5d616b;z-index:99999">${text}</div>`
async function take(name, setup) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, recordVideo: { dir: `${out}/v-${name}`, size: { width: W, height: H } } })
  const page = await ctx.newPage()
  const t0 = Date.now()
  const btn = await setup(page)
  const b = await btn.boundingBox()
  const c = { x: b.x + b.width / 2, y: b.y + b.height / 2 }
  await page.mouse.move(8, 8)
  starts[name] = (Date.now() - t0) / 1000
  await page.waitForTimeout(900)
  await page.mouse.move(c.x, c.y, { steps: 8 })
  await page.waitForTimeout(900)
  await page.mouse.down()
  await page.waitForTimeout(500)
  await page.mouse.up()
  await page.waitForTimeout(1000)
  await page.mouse.move(8, 8, { steps: 8 })
  await page.waitForTimeout(1100)
  const v = page.video()
  await ctx.close()
  renameSync(await v.path(), `${out}/${name}.webm`)
}
await take('ref', async (p) => {
  await p.goto('https://www.joshwcomeau.com/animation/3d-button/', { waitUntil: 'domcontentloaded' })
  await p.waitForTimeout(3000)
  let btn
  for (let i = 0; i < 40; i++) {
    btn = p.getByRole('button', { name: /^push me$/i }).first()
    if (await btn.count()) break
    await p.mouse.wheel(0, 700)
    await p.waitForTimeout(400)
  }
  // the button at twice its size, in the middle of the frame; the sale banner hidden
  await p.evaluate(() => document.querySelectorAll('header, [class*="anner"]').forEach((e) => (e.style.visibility = 'hidden')))
  await btn.evaluate((e) => (e.style.zoom = '2'))
  for (let i = 0; i < 3; i++) {
    await btn.evaluate((e) => e.scrollIntoView({ block: 'center', inline: 'center' }))
    await p.waitForTimeout(500)
  }
  console.log('ref button at', JSON.stringify(await btn.boundingBox()))
  await p.evaluate((html) => document.body.insertAdjacentHTML('beforeend', html), caption('joshwcomeau.com, the live button'))
  await p.waitForTimeout(800)
  return btn
})
await take('ours', async (p) => {
  const html = readFileSync(`${out}/pushable.html`, 'utf8').replace('</body>', caption('Rebuilt on the stage, exported HTML') + '</body>').replace('</head>', '<style>html,body{background:#fff!important}</style></head>')
  await p.setContent(html.replace('</head>', '<style>button{zoom:2}</style></head>'), { waitUntil: 'networkidle' })
  await p.waitForTimeout(800)
  const b = p.locator('button').first()
  console.log('our button at', JSON.stringify(await b.boundingBox()))
  return b
})
await browser.close()
writeFileSync(`${out}/starts.json`, JSON.stringify(starts))
console.log('starts', JSON.stringify(starts))
