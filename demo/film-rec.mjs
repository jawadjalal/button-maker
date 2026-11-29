// Records public/film.html at 1920x1080, 30 fps, on a render box (never the Mac).
// Replaces the clock in every frame (performance.now, Date, rAF, timers, CSS animations)
// and steps it one frame at a time, so each frame is exact. After the composer and transcript films.
// usage: node demo/film-rec.mjs <url> <framesdir> [maxSeconds=42] [fps=30]
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

const [url, dir, MAX = '42', FPS = '30'] = process.argv.slice(2)
const fps = +FPS
const dt = 1000 / fps
const N = Math.round(+MAX * fps)
mkdirSync(dir, { recursive: true })

const CLOCK = () => {
  let now = 0
  const t0 = Date.now()
  let raf = []
  let rid = 1
  let timers = []
  let tid = 1
  performance.now = () => now
  Date.now = () => t0 + now
  window.requestAnimationFrame = (cb) => {
    raf.push({ id: rid, cb })
    return rid++
  }
  window.cancelAnimationFrame = (id) => {
    raf = raf.filter((r) => r.id !== id)
  }
  window.setTimeout = (fn, ms = 0, ...a) => {
    timers.push({ id: tid, at: now + Math.max(0, +ms || 0), fn, a })
    return tid++
  }
  window.clearTimeout = (id) => {
    timers = timers.filter((t) => t.id !== id)
  }
  window.setInterval = (fn, ms = 0, ...a) => {
    const id = tid++
    timers.push({ id, at: now + Math.max(1, +ms || 1), every: Math.max(1, +ms || 1), fn, a })
    return id
  }
  window.clearInterval = window.clearTimeout
  const seen = new WeakMap()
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
        if (typeof t.fn === 'function') t.fn(...t.a)
      } catch (e) {
        console.error(e)
      }
    }
    now = end
    // advance CSS animations and transitions first, as a browser does before animation frames,
    // so a rAF callback that reads a transitioning element sees this frame, not the last one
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
  function animate() {
    for (const a of document.getAnimations()) {
      // a cancelled animation must stay cancelled: setting its time would bring it back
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
}

// CPU raster and compositing (Skia), WebGL on SwiftShader: big scaled blurs cost 0.7 s a frame here,
// against 50 s when SwiftShader rasters them as a GPU would
const browser = await chromium.launch({
  args: ['--disable-gpu-compositing', '--disable-gpu-rasterization', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })
page.on('pageerror', (e) => console.log('PAGEERROR', e.message))
page.on('console', (m) => {
  if (m.type() === 'error') console.log('CONSOLE', m.text())
})
await page.addInitScript(CLOCK)
await page.goto(url, { waitUntil: 'networkidle' })
// the film page drives the app frame, so step the page first, then the app
const step = async (ms) => {
  for (const f of page.frames()) await f.evaluate((m) => window.__step && window.__step(m), ms).catch(() => {})
}
for (let i = 0; i < 300 && !(await page.evaluate(() => !!window.__ready)); i++) {
  await step(33)
  await new Promise((r) => setTimeout(r, 50))
}
for (const f of page.frames()) await f.evaluate(() => document.fonts.ready)
for (let i = 0; i < 10; i++) await step(33)
await page.evaluate(() => {
  window.__film().catch((e) => {
    console.error('FILM ' + e.message + ' ' + e.stack)
    window.__done = true
  })
})
// frame 0 is the hero: step (unrecorded) until the film has put the camera on it
for (let i = 0; i < 60 && !(await page.evaluate(() => !!window.__rolling)); i++) await step(dt)
// DRY=1 steps the film without screenshots: the length and the smallest text, in seconds, not hours
const DRY = !!process.env.DRY
// EVERY=n saves every nth frame even in a dry run: a 2 s check without the whole take
const EVERY = +(process.env.EVERY || 0)
const text = []
let f = 0
let hold = -1
const t0 = Date.now()
for (; f < N; f++) {
  await step(dt)
  const ts = Date.now()
  if (!DRY || (EVERY && f % EVERY === 0)) await page.screenshot({ path: `${dir}/${String(f).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 93, timeout: 0 })
  if (DRY && EVERY && f % EVERY === 0) console.log('shot', f, Date.now() - ts, 'ms')
  if (f % 5 === 0) {
    const m = await page.evaluate(() => window.__minText && window.__minText()).catch(() => null)
    if (m) text.push({ f, t: +(f / fps).toFixed(2), ...m })
  }
  if (hold < 0 && (await page.evaluate(() => !!window.__done))) hold = 6
  if (hold >= 0 && hold-- === 0) {
    f++
    break
  }
  if (f % 30 === 0) console.log('frame', f, '/', N, ((Date.now() - t0) / (f + 1)).toFixed(0), 'ms/frame')
}
writeFileSync(`${dir}/frames.txt`, String(f))
writeFileSync(`${dir}/text.json`, JSON.stringify(text))
const worst = text.reduce((a, b) => (b.px < a.px ? b : a), { px: Infinity })
console.log('smallest text', JSON.stringify(worst), 'under 18px at', text.filter((x) => x.px < 18).length, 'samples')
await browser.close()
console.log('done', f, 'frames')
