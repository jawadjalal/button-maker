// The film: the real app, driven by real mouse and keyboard input, one frame at a time.
// Runs on a render box, never the Mac. Needs Playwright 1.56+ (Chromium with corner-shape).
// usage: node film.mjs <base-url> <frames-dir>     DRY=1 skips screenshots; EVERY=n keeps every nth frame
//
// The page's clock is replaced (performance.now, Date, rAF, timers, CSS animations and transitions)
// and stepped 1/30 s per frame, so every frame is exact however slow the box draws it.
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'

const [BASE = 'http://127.0.0.1:4173/', DIR = 'f'] = process.argv.slice(2)
const FPS = 30
const DT = 1000 / FPS
const DRY = !!process.env.DRY
// START=n steps through the first n frames without saving them: re-render the tail of a take
const START = +(process.env.START || 0)
const EVERY = +(process.env.EVERY || 0)
const ZOOM = 16.75 // a 40 px button fills 62% of 1080
mkdirSync(DIR, { recursive: true })

const CLOCK = () => {
  let now = 0
  const t0 = Date.now()
  let raf = []
  let rid = 1
  let timers = []
  let tid = 1
  performance.now = () => now
  Date.now = () => t0 + now
  window.requestAnimationFrame = (cb) => (raf.push({ id: rid, cb }), rid++)
  window.cancelAnimationFrame = (id) => void (raf = raf.filter((r) => r.id !== id))
  window.setTimeout = (fn, ms = 0, ...a) => (timers.push({ id: tid, at: now + Math.max(0, +ms || 0), fn, a }), tid++)
  window.clearTimeout = (id) => void (timers = timers.filter((t) => t.id !== id))
  window.setInterval = (fn, ms = 0, ...a) => {
    const id = tid++
    timers.push({ id, at: now + Math.max(1, +ms || 1), every: Math.max(1, +ms || 1), fn, a })
    return id
  }
  window.clearInterval = window.clearTimeout
  const seen = new WeakMap()
  const animate = () => {
    for (const a of document.getAnimations()) {
      if (a.playState === 'idle') continue
      if (!seen.has(a)) {
        seen.set(a, now)
        a.pause()
      }
      const t = now - seen.get(a)
      const tm = a.effect && a.effect.getComputedTiming()
      const total = tm ? tm.endTime : 0
      if (total !== Infinity && t >= total) {
        try {
          a.finish()
        } catch {
          a.currentTime = total
        }
      } else a.currentTime = t
    }
  }
  window.__step = (ms) => {
    const end = now + ms
    for (;;) {
      timers.sort((a, b) => a.at - b.at)
      const t = timers[0]
      if (!t || t.at > end) break
      now = Math.max(now, t.at)
      if (t.every) t.at += t.every
      else timers.shift()
      try {
        t.fn(...t.a)
      } catch (e) {
        console.error(e)
      }
    }
    now = end
    animate()
    const q = raf
    raf = []
    for (const r of q) {
      try {
        r.cb(now)
      } catch (e) {
        console.error(e)
      }
    }
    animate()
  }
  // a cursor people can see: drawn by the page, moved by the real mouse events
  addEventListener('DOMContentLoaded', () => {
    const c = document.createElement('div')
    c.id = 'film-cursor'
    c.innerHTML =
      '<svg width="40" height="40" viewBox="0 0 24 24"><path d="M4 2.5v17.2l4.6-4.4 3 6.6 3.2-1.4-3-6.5h6.4z" fill="#fff" stroke="#111214" stroke-width="1.6" stroke-linejoin="round"/></svg>'
    Object.assign(c.style, { position: 'fixed', left: '0', top: '0', zIndex: '99999', pointerEvents: 'none', transformOrigin: '6px 4px', filter: 'drop-shadow(0 3px 6px rgb(0 0 0 / .28))' })
    document.body.appendChild(c)
    const at = (e) => (c.style.translate = `${e.clientX - 6}px ${e.clientY - 4}px`)
    addEventListener('pointermove', at, true)
    addEventListener('pointerdown', (e) => (at(e), (c.style.scale = '0.86')), true)
    addEventListener('pointerup', () => (c.style.scale = '1'), true)
  })
}

// default flags: SwiftShader rasters as a GPU would, so backdrop-filter (Glass) is drawn for real
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })
page.on('pageerror', (e) => console.log('PAGEERROR', e.message))
page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()))
await page.addInitScript(CLOCK)
await page.addInitScript(() => localStorage.clear())
await page.goto(`${BASE}?film&zoom=${ZOOM}`, { waitUntil: 'networkidle' })

const step = () => page.evaluate((ms) => window.__step(ms), DT)
// let React's scheduler (a real MessageChannel) run after an input
const flush = () => page.evaluate(() => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0) }))
const box = async (sel) => {
  const b = await page.locator(sel).first().boundingBox()
  if (!b) throw new Error(`no box for ${sel}`)
  return b
}
const at = async (sel, fx = 0.5, fy = 0.5) => {
  const b = await box(sel)
  return [b.x + b.width * fx, b.y + b.height * fy]
}
for (let i = 0; i < 20; i++) await step()
await page.evaluate(() => document.fonts.ready)
await page.evaluate(() => document.fonts.load('600 60px "JetBrains Mono"'))

// off camera: square corners, and the cursor already holding the top-left handle
await page.evaluate(() => {
  const bm = window.__bm
  bm.edit((d) => void (d.shape.radii = { tl: 0, tr: 0, br: 0, bl: 0 }))
  bm.view({ shaped: true })
})
for (let i = 0; i < 6; i++) await step()
let pos = await at('.st-frame', 0.5, 0.5)
await page.mouse.move(...pos)
for (let i = 0; i < 4; i++) await step()
pos = await at('.st-corner[data-corner="tl"]')
await page.mouse.move(...pos)
await page.mouse.down()
await flush()
for (let i = 0; i < 2; i++) await step()

// ---- the timeline, in seconds
const LABEL = '.st-frame > button span:not([aria-hidden])'
const BTN = '.st-frame > button'
const corner0 = [...pos]
const R = 14 // 35% of the 40 px height
const off = R * (1 - 2 ** -0.25) * ZOOM
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2)
const T = [
  // 0 to 1.3: square to squircle, moving from frame 0
  { t: 0, move: () => [corner0[0] + off, corner0[1] + off], dur: 1.25 },
  { t: 1.75, up: true },
  { t: 1.85, move: () => at(LABEL, 0.55, 0.62), dur: 0.65 },
  { t: 2.6, down: true },
  { t: 2.67, up: true },
  { t: 2.95, type: 'ship it', every: 0.11 },
  { t: 4.0, key: 'Enter' },
  { t: 4.15, move: () => at(BTN, 0.62, 0.7), dur: 0.6 },
  // beat cuts on the material, the camera locked
  { t: 5.0, wheel: -120 }, // dither
  { t: 5.1, move: () => at(BTN, 0.18, 0.4), dur: 1.0 },
  { t: 6.2, move: () => at(BTN, 0.85, 0.55), dur: 1.2 },
  { t: 7.5, wheel: -120 }, // glass
  { t: 7.55, move: () => at(BTN, 0.62, 0.42), dur: 0.7 },
  { t: 8.7, down: true },
  { t: 9.7, up: true },
  { t: 10.5, key: 't' }, // dark: glass over the night side
  { t: 10.6, move: () => at(BTN, 0.4, 0.45), dur: 0.9 },
  { t: 11.7, down: true },
  { t: 12.4, up: true },
  // a close-up of the press
  { t: 13.0, key: 't' }, // back to the daylight photo, on the cut
  { t: 13.0, cut: 'close' },
  { t: 13.6, down: true },
  { t: 15.0, up: true },
  // the handle: the install command, held
  { t: 16.5, cut: 'end' },
  { t: 20.5, stop: true },
]

const cut = async (what) => {
  if (what === 'close') {
    const b = await box(BTN)
    // the top-left corner and the start of the label: the curve, the rim and the frost
    const ox = b.x + b.width * 0.12
    const oy = b.y + b.height * 0.2
    await page.evaluate(
      ([ox, oy]) => {
        const s = document.querySelector('.st-stage')
        s.style.transformOrigin = `${ox}px ${oy}px`
        s.style.scale = '2.3'
        document.querySelector('.st-bar').style.visibility = 'hidden'
      },
      [ox, oy],
    )
    // the cursor sits on the label in the close-up
    const p = await at(BTN, 0.24, 0.5)
    await page.mouse.move(...p)
  }
  if (what === 'end') {
    await page.evaluate(() => {
      document.getElementById('film-cursor').style.display = 'none'
      const e = document.createElement('div')
      Object.assign(e.style, {
        position: 'fixed', inset: '0', zIndex: '100000', background: '#f7f8fa', color: '#111214', display: 'grid', placeContent: 'center',
        gap: '26px', padding: '0 50px', whiteSpace: 'nowrap', font: '600 68px/1.1 "JetBrains Mono", ui-monospace, monospace', letterSpacing: '-0.035em',
      })
      e.innerHTML = '<div style="color:#8b8f99">npx shadcn add</div><div>https://captain-buttons.vercel.app/r/glass.json</div>'
      document.body.appendChild(e)
    })
  }
}

const N = Math.round(T[T.length - 1].t * FPS)
const started = new Set()
const moves = []
let typing = null
const t0 = Date.now()
let f = 0
for (; f < N; f++) {
  const t = f / FPS
  for (let i = 0; i < T.length; i++) {
    const a = T[i]
    if (started.has(i) || a.t > t + 1e-6) continue
    started.add(i)
    if (a.move) {
      const to = await a.move()
      moves.push({ from: [...pos], to, t0: a.t, dur: a.dur })
    }
    if (a.down) await page.mouse.down()
    if (a.up) await page.mouse.up()
    if (a.key) await page.keyboard.press(a.key)
    if (a.wheel) await page.mouse.wheel(0, a.wheel)
    if (a.type) typing = { text: a.type, t0: a.t, every: a.every, done: 0 }
    if (a.cut) await cut(a.cut)
  }
  for (const m of moves) {
    const k = Math.min(1, Math.max(0, (t - m.t0) / m.dur))
    if (k <= 0 || m.done) continue
    const e = ease(k)
    pos = [m.from[0] + (m.to[0] - m.from[0]) * e, m.from[1] + (m.to[1] - m.from[1]) * e]
    await page.mouse.move(...pos)
    if (k >= 1) m.done = true
  }
  if (typing) {
    const n = Math.min(typing.text.length, Math.floor((t - typing.t0) / typing.every) + 1)
    while (typing.done < n) await page.keyboard.type(typing.text[typing.done++])
    if (typing.done >= typing.text.length) typing = null
  }
  await flush()
  await step()
  if ((!DRY && f >= START) || (EVERY && f % EVERY === 0)) await page.screenshot({ path: `${DIR}/${String(f).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 93, timeout: 0 })
  if (f % 30 === 0) console.log('frame', f, '/', N, ((Date.now() - t0) / (f + 1)).toFixed(0), 'ms/frame')
}
writeFileSync(`${DIR}/frames.txt`, String(f))
await browser.close()
console.log('done', f, 'frames')
