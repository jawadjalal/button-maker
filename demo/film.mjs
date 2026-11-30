// The film: the real app, driven by real mouse and keyboard input, one frame at a time.
// The app runs once through a 25 s timeline at 1152 x 648 CSS px. Only the shot windows are filmed: each frame is
// a capture of the shot's crop with the device scale set so the crop comes out 1920 px wide: Chromium rasters
// text and edges at that zoom, so a 6x close-up stays sharp. The shots, played back to back, are the film (about 14 s).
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
const VW = 1152
const VH = 648
const page = await browser.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1 })
const cdp = await page.context().newCDPSession(page)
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
await page.evaluate(() => Promise.all(['600 54px "JetBrains Mono"', '500 40px "Fraunces"'].map((f) => document.fonts.load(f))))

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
await page.mouse.click(...(await role('button', 'Long')))
await settle(14)
// the swing has to read in a close-up: a long shadow, twice as dark (setup, off camera)
await page.evaluate(() =>
  window.__bm.edit((d) => {
    const up = (ls) => ls && ls.forEach((l) => !l.inset && ((l.opacity = Math.min(0.6, l.opacity * 2)), (l.blur = Math.round(l.blur * 0.6))))
    up(d.depth.shadows)
    for (const k of Object.keys(d.states)) up(d.states[k].patch.shadows)
  }),
)
await settle(6)
let pos = await at('.st-light')
await page.mouse.move(...pos)
await settle(4)
await page.mouse.down()
await settle(2)
const b = await box(BTN)
const c = [b.x + b.width / 2, b.y + b.height / 2]
const L = Math.hypot(pos[0] - c[0], pos[1] - c[1])
const arc = (deg, k = 1) => [c[0] + Math.sin((deg * Math.PI) / 180) * L * k, c[1] - Math.cos((deg * Math.PI) / 180) * L * k]
// the drag is already under way when the film starts: the light is out at the upper left, moving
for (let i = 1; i <= 14; i++) {
  pos = arc(-5 * i, 1 + 0.022 * i)
  await page.mouse.move(...pos)
  await settle(1)
}

// ---- the timeline, in seconds
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2)
// for a move already under way at frame 0: full speed at the start, soft at the end
const easeOut = (x) => 1 - (1 - x) ** 3
const click = (t, target, dur = 0.5) => [
  { t, move: target, dur },
  { t: t + dur + 0.12, down: true },
  { t: t + dur + 0.19, up: true },
]
const T = [
  // 1. the light, moving from frame 0: from the upper left over the top to the upper right (140°), so the
  //    shadow flips sides; then partway back while the layer rows change
  { t: 0, move: () => arc(70, 1.3), dur: 2.0, ez: easeOut },
  { t: 2.3, move: () => arc(-25, 1.15), dur: 1.2 },
  { t: 3.55, up: true },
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
  // a mid-grey button with dark letters for this beat, where the cut reads (setup, off camera)
  { t: 10.3, run: () => page.evaluate(() => window.__bm.edit((d) => { d.fill.color = '#a3a8b2'; d.type.color = '#1d1f24' })) },
  ...click(10.75, () => role('radio', 'Engraved'), 0.5),
  // 3. the press: pin it, open motion, pull the curve into an overshoot, then play it slowed down
  ...click(12.6, () => role('radio', /^Press/), 0.55),
  ...click(13.5, () => role('button', 'Motion'), 0.45),
  { t: 14.4, move: async () => { const h = await page.locator('.pn-curve-handle').nth(1).boundingBox(); return [h.x + h.width / 2, h.y + h.height / 2] }, dur: 0.5 },
  { t: 15.0, down: true },
  { t: 15.1, move: async () => { const s = await box('.pn-curve'); const k = s.width / 236; return [s.x + (14 + 0.32 * 208) * k, s.y + (150 - 28 - 1.45 * 94) * k] }, dur: 0.9 },
  { t: 16.15, up: true },
  // the face sinks 3 px on press and the release springs back past rest (setup, off camera)
  { t: 16.4, run: () => page.evaluate(() => window.__bm.edit((d) => { d.states.press.look.y = 3; d.states.hover.look.brightness = 1.05; d.states.rest.motion = { kind: 'spring', stiffness: 520, damping: 13, mass: 1 } })) },
  ...click(16.5, () => role('radio', /^Rest/), 0.5),
  // three real-time presses
  { t: 17.3, move: () => at(BTN, 0.82, 0.62), dur: 0.5 },
  { t: 18.0, down: true },
  { t: 18.38, up: true },
  { t: 18.68, down: true },
  { t: 19.06, up: true },
  { t: 19.36, down: true },
  { t: 19.74, up: true },
  // the install command, held
  { t: 20.4, cut: 'end' },
  { t: 23.0, stop: true },
]

const cut = async (what) => {
  if (what === 'end') {
    await page.evaluate(() => {
      document.getElementById('film-cursor').style.display = 'none'
      const e = document.createElement('div')
      Object.assign(e.style, {
        position: 'fixed', inset: '0', zIndex: '100000', background: '#f7f8fa', color: '#111214',
      })
      // the end card is filmed full frame (x1.67): the command at 90 px, the URL as big as one line allows (64 px)
      const card = document.createElement('div')
      Object.assign(card.style, {
        position: 'absolute', inset: '0', display: 'grid', placeContent: 'center', justifyItems: 'center',
        gap: '16px', whiteSpace: 'nowrap', font: '600 38px/1.15 "JetBrains Mono", ui-monospace, monospace', letterSpacing: '-0.035em',
      })
      e.appendChild(card)
      card.innerHTML = '<div style="font-size:54px">npx shadcn add</div><div style="color:#5d616b">https://captain-buttons.vercel.app/r/depth.json</div>'
      document.body.appendChild(e)
    })
  }
}
// ---- the camera: shot windows on the timeline above, each with a crop in CSS px (16:9) found at its first frame
const fit = (cx, cy, h) => {
  const w = (h * 16) / 9
  return { x: cx - w / 2, y: cy - h / 2, w, h }
}
const wide = async () => ({ x: 0, y: 0, w: VW, h: VH })
const SHOTS = [
  // 1. tight on the button and the light: the button is 60% of the frame, the light swings over and the shadow flips
  { a: 0, b: 2.25, push: 0.04, rect: async () => { const q = await box(BTN); const h = q.height / 0.5; return fit(q.x + q.width / 2, q.y + q.height / 2 + h * 0.08, h) } },
  // wider, just enough for the shadow layers changing as the light comes back
  { a: 2.25, b: 3.55, push: 0.03, rect: async () => {
      const q = await box(BTN)
      const p = await box('.pn-layers')
      const x0 = q.x + q.width * 0.42
      const x1 = p.x + p.width + 14
      const w = x1 - x0
      return { x: x0, y: (q.y + q.height / 2 + p.y + p.height / 2) / 2 - (w * 9) / 32, w, h: (w * 9) / 16 }
    } },
  // 2. the label being typed, close
  { a: 7.45, b: 8.55, push: 0.04, rect: async () => { const q = await box(BTN); return fit(q.x + q.width / 2, q.y + q.height / 2, q.height / 0.6) } },
  // flat, then engraved mid-shot: one close-up on the letters, the pick made off frame
  { a: 10.65, b: 12.35, push: 0.03, rect: async () => { const q = await box(BTN); const l = await box(LABEL); const w = Math.max(l.width * 1.45, q.width * 0.7); return fit(l.x + l.width / 2, l.y + l.height / 2, (w * 9) / 16) } },
  // 3. the press curve pulled into an overshoot
  { a: 14.85, b: 16.35, push: 0.04, rect: async () => { const c = await box('.pn-curve'); return fit(c.x + c.width / 2, c.y + c.height / 2 + 6, ((c.width * 1.4) * 9) / 16) } },
  // three real-time presses: the shadow collapses, the face sinks, the release springs back
  { a: 17.85, b: 19.95, push: 0.03, bare: true, rect: async () => { const q = await box(BTN); return fit(q.x + q.width / 2, q.y + q.height / 2 + q.height * 0.12, q.height / 0.55) } },
  // 4. the install command, held 2.5 s
  { a: 20.45, b: 22.95, push: 0, rect: wide },
]
const clampRect = (r) => {
  const w = Math.min(r.w, VW)
  const h = Math.min(r.h, VH)
  return { x: Math.max(0, Math.min(VW - w, r.x)), y: Math.max(0, Math.min(VH - h, r.y)), w, h }
}
let shot = null
let out = 0
const film = async (t) => {
  const s = SHOTS.find((x) => t >= x.a - 1e-6 && t < x.b - 1e-6)
  if (!s) return (shot = null)
  if (shot?.s !== s) {
    shot = { s, r: clampRect(await s.rect()) }
    shot.dsf = 1920 / shot.r.w
    // render at the zoom the crop needs; CSS layout is unchanged
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: VW, height: VH, deviceScaleFactor: shot.dsf, mobile: false })
    // the cursor keeps one on-screen size whatever the zoom; a bare shot hides the shape handles
    await page.evaluate(
      ([k, bare]) => {
        const c = document.getElementById('film-cursor')
        if (c) c.style.transform = `scale(${k})`
        let st = document.getElementById('film-bare')
        if (!st) document.head.appendChild(Object.assign((st = document.createElement('style')), { id: 'film-bare' }))
        st.textContent = bare ? '.st-handles{opacity:0!important}' : ''
      },
      [Math.max(0.3, shot.r.w / VW), !!s.bare],
    )
    await flush()
  }
  const k = (t - s.a) / (s.b - s.a)
  const r0 = shot.r
  const z = 1 - s.push * k
  const r = clampRect({ x: r0.x + (r0.w * (1 - z)) / 2, y: r0.y + (r0.h * (1 - z)) / 2, w: r0.w * z, h: r0.h * z })
  const n = out++
  if (DRY && !(EVERY && n % EVERY === 0)) return
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 93, clip: { x: r.x, y: r.y, width: r.w, height: r.h, scale: 1 } })
  writeFileSync(`${DIR}/${String(n).padStart(5, '0')}.jpg`, Buffer.from(data, 'base64'))
}

const N = Math.round(SHOTS[SHOTS.length - 1].b * FPS)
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
      moves.push({ from: [...pos], to, t0: a.t, dur: a.dur, ez: a.ez })
    }
    if (a.down) await page.mouse.down()
    if (a.up) await page.mouse.up()
    if (a.key) await page.keyboard.press(a.key)
    if (a.wheel) await page.mouse.wheel(0, a.wheel)
    if (a.type) typing = { text: a.type, t0: a.t, every: a.every, done: 0 }
    if (a.cut) await cut(a.cut)
    if (a.run) await a.run()
  }
  for (const m of moves) {
    const k = Math.min(1, Math.max(0, (t - m.t0) / m.dur))
    if (k <= 0 || m.done) continue
    const e = (m.ez || ease)(k)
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
  await film(t)
  if (f % 30 === 0) console.log('frame', f, '/', N, ((Date.now() - t0) / (f + 1)).toFixed(0), 'ms/frame')
}
writeFileSync(`${DIR}/frames.txt`, String(out))
await browser.close()
console.log('done', f, 'steps,', out, 'film frames')
