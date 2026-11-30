// capture reference buttons from their real pages at 2x, with their computed styles
import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'
const out = process.argv[2] || '/home/node/refs'
const only = process.argv[3]
const REFS = [
  { id: 'vercel', url: 'https://vercel.com/', find: (p) => p.getByRole('link', { name: /deploy now/i }).first() },
  { id: 'linear', url: 'https://linear.app/', find: (p) => p.getByRole('link', { name: /start building|get started|sign up/i }).first() },
  {
    id: 'stripe',
    url: 'https://checkout.stripe.dev/preview',
    find: async (p) => {
      await p.getByRole('button', { name: 'View demo' }).click()
      for (let i = 0; i < 25; i++) {
        for (const f of p.frames()) {
          if (!f.url().includes('embedded-checkout-inner')) continue
          const b = f.locator('button', { hasText: /^\s*Pay\s*Processing/ })
          if ((await b.count().catch(() => 0)) > 0) return b.first()
        }
        await p.waitForTimeout(1000)
      }
      throw new Error('no Pay button in any frame')
    },
  },
  { id: 'apple', url: 'https://www.apple.com/iphone/', find: (p) => p.locator('a.button:not(.button-secondary):visible', { hasText: /^\s*buy\s*$/i }).first() },
  { id: 'raycast', url: 'https://www.raycast.com/', find: async (p) => {
      // tag the visible one from inside the page: the WebGL hero keeps the main thread busy
      const ok = await p.evaluate(() => {
        const a = [...document.querySelectorAll('a')].find((e) => e.innerText.trim() === 'Download for Mac' && e.getBoundingClientRect().width > 100)
        if (a) a.setAttribute('data-cap', '')
        return !!a
      })
      if (!ok) throw new Error('no Download for Mac')
      return p.locator('a[data-cap]')
    } },
  {
    id: 'pushable',
    url: 'https://www.joshwcomeau.com/animation/3d-button/',
    find: async (p) => {
      for (let y = 0; y < 30; y++) {
        const b = p.getByRole('button', { name: /^push me$/i })
        if ((await b.count()) > 0) return b.first()
        await p.mouse.wheel(0, 900)
        await p.waitForTimeout(500)
      }
      throw new Error('no Push me button')
    },
  },
]
/** The element's look, its children's, and the ground it sits on. */
const capture = (n) => {
      const pick = (e) => {
        const c = getComputedStyle(e)
        const keys = ['background-color', 'background-image', 'color', 'border-radius', 'border', 'box-shadow', 'font-family', 'font-size', 'font-weight', 'letter-spacing', 'text-transform', 'height', 'padding', 'gap', 'text-shadow', 'backdrop-filter', 'transition', 'line-height']
        return Object.fromEntries(keys.map((k) => [k, c.getPropertyValue(k)]))
      }
      const r = n.getBoundingClientRect()
      const kids = [...n.querySelectorAll('*')].slice(0, 8).map((k) => ({ tag: k.tagName, cls: String(k.className?.baseVal ?? k.className).slice(0, 60), ...pick(k) }))
      // the ground the button sits on: walk up to the first opaque background
      let g = n.parentElement
      let ground = ''
      while (g && !ground) {
        const bg = getComputedStyle(g).backgroundColor
        if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') ground = bg
        g = g.parentElement
      }
      return { text: n.innerText, w: r.width, h: r.height, ground, self: pick(n), kids, html: n.outerHTML.slice(0, 1500) }
}
const browser = await chromium.launch({ args: process.env.NOGL ? ['--disable-3d-apis', '--disable-webgl'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, reducedMotion: process.env.RM ? 'reduce' : 'no-preference', userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Safari/537.36' })
for (const r of REFS) {
  if (only && only !== r.id) continue
  const page = await ctx.newPage()
  try {
    await page.goto(r.url, { waitUntil: 'domcontentloaded', timeout: 45000 })
    await page.waitForTimeout(r.id === 'raycast' ? 9000 : 3500)
    const el = await r.find(page)
    await el.waitFor({ state: 'attached', timeout: 30000 })
    await el.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {})
    const shotPage = el.page()
    await shotPage.waitForTimeout(800)
    await shotPage.mouse.move(2, 2)
    await shotPage.waitForTimeout(400)
    const b = (await el.boundingBox({ timeout: 5000 }).catch(() => null)) ?? (await el.evaluate((n) => { const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height } }))
    const pad = 20
    const clip = { x: b.x - pad, y: b.y - pad, width: b.width + pad * 2, height: b.height + pad * 2 }
    await shotPage.screenshot({ path: `${out}/${r.id}.png`, clip, timeout: 20000 }).catch(async () => {
      // a page that never settles its fonts: take the pixels straight from the compositor
      const cdp = await shotPage.context().newCDPSession(shotPage)
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: 2 }, captureBeyondViewport: false })
      writeFileSync(`${out}/${r.id}.png`, Buffer.from(data, 'base64'))
    })
    const info = r.id === 'raycast' ? await shotPage.evaluate(`(${capture})(document.querySelector('a[data-cap]'))`) : await el.evaluate(capture)
    writeFileSync(`${out}/${r.id}.json`, JSON.stringify(info, null, 2))
    console.log(r.id, 'ok', Math.round(b.width), 'x', Math.round(b.height))
  } catch (e) {
    console.log(r.id, 'failed', String(e.message).split('\n')[0])
    await page.screenshot({ path: `${out}/${r.id}-page.png` }).catch(() => {})
  }
  await page.close()
}
await browser.close()
