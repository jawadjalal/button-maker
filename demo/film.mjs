// The film: the real app, driven by real mouse and keyboard input, one frame at a time.
// 1152 x 648 CSS px at 2.35x; the encode scales the whole frame (button, panel, strip, bar) to 1920 x 1080.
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
      // slow-mo sets playbackRate on the animation; honour it, since currentTime is set by hand
      const t = (now - seen.get(a)) * (a.playbackRate || 1)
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
const page = await browser.newPage({ viewport: { width: 1152, height: 648 }, deviceScaleFactor: 2.35 })
page.on('pageerror', (e) => console.log('PAGEERROR', e.message))
page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()))
await page.addInitScript(CLOCK)
await page.addInitScript(() => localStorage.clear())
await page.goto(`${BASE}?film`, { waitUntil: 'networkidle' })

const step = () => page.evaluate((ms) => window.__step(ms), DT)
// let React's scheduler (a real MessageChannel) run after an input
const flush = () => page.evaluate(() => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0) }))
const settle = async (n = 12) => {
  for (let i = 0; i < n; i++) {
    await flush()
    await step()
  }
}
const box = async (sel) => {
  const b = await page.locator(sel).first().boundingBox()
  if (!b) throw new Error(`no box for ${sel}`)
  return b
}
const at = async (sel, fx = 0.5, fy = 0.5) => {
  const b = await box(sel)
  return [b.x + b.width * fx, b.y + b.height * fy]
}
const role = async (r, name) => {
  const b = await page.getByRole(r, { name }).first().boundingBox()
  if (!b) throw new Error(`no ${r} ${name}`)
  return [b.x + b.width / 2, b.y + b.height / 2]
}
await settle(20)
await page.evaluate(() => document.fonts.ready)
await page.evaluate(() => Promise.all(['600 36px "JetBrains Mono"', '500 40px "Fraunces"'].map((f) => document.fonts.load(f))))

// off camera: Squircle, lifted shadows, the shadow panel open, the cursor already holding the light
const BTN = '.st-frame > button'
const LABEL = '.st-frame > button [class$="__label"]'
await page.keyboard.press('2')
await settle()
let b0 = await box(BTN)
await page.mouse.move(b0.x + b0.width / 2, b0.y + b0.height + 18)
await page.mouse.down()
await page.mouse.up()
await settle(14)
await page.mouse.click(...(await role('button', 'Lifted')))
await settle(14)
let pos = await at('.st-light')
await page.mouse.move(...pos)
await settle(4)
await page.mouse.down()
await settle(2)
const b = await box(BTN)
const c = [b.x + b.width / 2, b.y + b.height / 2]
const L = Math.hypot(pos[0] - c[0], pos[1] - c[1])
const arc = (deg, k = 1) => [c[0] + Math.sin((deg * Math.PI) / 180) * L * k, c[1] - Math.cos((deg * Math.PI) / 180) * L * k]
// the drag is already under way when the film starts: frame 0 has the shadow mid-swing
for (let i = 1; i <= 6; i++) {
  pos = arc(-3 * i, 1 + 0.01 * i)
  await page.mouse.move(...pos)
  await settle(1)
}

// ---- the timeline, in seconds
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2)
const click = (t, target, dur = 0.5) => [
  { t, move: target, dur },
  { t: t + dur + 0.12, down: true },
  { t: t + dur + 0.19, up: true },
]
const T = [
  // 1. the light, moving from frame 0: round to the upper left, then across to the upper right
  { t: 0, move: () => arc(-48, 1.05), dur: 1.3 },
  { t: 1.6, move: () => arc(42, 0.85), dur: 1.5 },
  { t: 3.4, up: true },
  // scroll on the shadow to blur it, then drag it
  { t: 3.6, move: async () => { const q = await box(BTN); return [q.x + q.width * 0.72, q.y + q.height + Math.min(40, q.height * 0.35)] }, dur: 0.6 },
  ...[4.35, 4.5, 4.65, 4.8].map((t) => ({ t, wheel: -80 })),
  { t: 5.2, down: true },
  { t: 5.3, move: async () => [pos[0] - 46, pos[1] + 22], dur: 0.7 },
  { t: 6.2, up: true },
  // 2. text: click the label, type, a serif, Sentence case, then cut it into the surface
  ...click(6.6, () => at(LABEL, 0.5, 0.55), 0.6),
  { t: 7.6, type: 'ship it', every: 0.1 },
  { t: 8.5, key: 'Enter' },
  ...click(8.8, () => role('option', 'Fraunces'), 0.55),
  ...click(9.8, () => role('radio', 'Sentence'), 0.45),
  ...click(10.7, () => role('radio', 'Engraved'), 0.5),
  // 3. the press: pin it, open motion, pull the curve into an overshoot, then play it slowed down
  ...click(12.6, () => role('radio', /^Press/), 0.55),
  ...click(13.5, () => role('button', 'Motion'), 0.45),
  { t: 14.4, move: async () => { const h = await page.locator('.pn-curve-handle').nth(1).boundingBox(); return [h.x + h.width / 2, h.y + h.height / 2] }, dur: 0.5 },
  { t: 15.0, down: true },
  { t: 15.1, move: async () => { const s = await box('.pn-curve'); const k = s.width / 236; return [s.x + (14 + 0.32 * 208) * k, s.y + (150 - 28 - 1.45 * 94) * k] }, dur: 0.9 },
  { t: 16.15, up: true },
  ...click(16.5, () => role('radio', /^Rest/), 0.5),
  ...click(17.3, () => role('button', 'Slow-mo'), 0.5),
  // the press, at a tenth of the speed, so the overshoot shows
  { t: 18.2, move: () => at(BTN, 0.8, 0.5), dur: 0.55 },
  { t: 18.9, down: true },
  { t: 20.9, up: true },
  // the install command, held
  { t: 22.4, cut: 'end' },
  { t: 25.4, stop: true },
]

const cut = async (what) => {
  if (what === 'end') {
    await page.evaluate(() => {
      document.getElementById('film-cursor').style.display = 'none'
      const e = document.createElement('div')
      Object.assign(e.style, {
        position: 'fixed', inset: '0', zIndex: '100000', background: '#f7f8fa', color: '#111214',
      })
      // the command as big as the frame allows: the URL runs nearly edge to edge
      const card = document.createElement('div')
      Object.assign(card.style, {
        position: 'absolute', inset: '0', display: 'grid', placeContent: 'center',
        gap: '18px', whiteSpace: 'nowrap', font: '600 36px/1.15 "JetBrains Mono", ui-monospace, monospace', letterSpacing: '-0.035em',
      })
      e.appendChild(card)
      card.innerHTML = '<div style="color:#6b6f79">npx shadcn add</div><div>https://captain-buttons.vercel.app/r/depth.json</div>'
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
      // a new move starts where the pointer is now
      for (const m of moves) m.done = true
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
