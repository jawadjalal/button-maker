// The outside judge: rebuild a reference button through the stage UI only, export it,
// render the export on the reference's ground and diff it against the reference pixels.
//   node judge.mjs <refs dir> <out dir> [id]
import { chromium } from 'playwright'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { PNG } from 'pngjs'
import pixelmatch from 'pixelmatch'

const refs = process.argv[2] || '/home/node/refs'
const out = process.argv[3] || '/home/node/judge'
const only = process.argv[4]
const APP = 'http://127.0.0.1:4173/'
const PAD = 20

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })

/** A UI driver that counts every action a person would take. */
function driver(page) {
  let n = 0
  const log = []
  const act = async (what, fn) => {
    n++
    log.push(what)
    await fn()
    await page.waitForTimeout(120)
  }
  const btn = async () => {
    const b = await page.locator('.st-frame > button').first().boundingBox()
    return { ...b, cx: b.x + b.width / 2, cy: b.y + b.height / 2 }
  }
  return {
    act,
    count: () => n,
    log,
    key: (k) => act(`key ${k}`, () => page.keyboard.press(k)),
    click: (loc, what) => act(`click ${what}`, () => loc.click()),
    clickAt: (x, y, what) => act(`click ${what}`, () => page.mouse.click(x, y)),
    type: (text) => act(`type ${text}`, () => page.keyboard.type(text)),
    fill: (loc, text, what) => act(`type ${what} ${text}`, () => loc.fill(text)),
    /** A number: click the row, type the value, Enter. Three actions. */
    number: async (name, v) => {
      // these read as percent in the panel, so a person types 20 for 0.2
      if (PCT.has(name)) v = +(v * 100).toFixed(2)
      await act(`click ${name}`, () => page.getByRole('slider', { name, exact: true }).first().click())
      await act(`type ${v}`, () => page.keyboard.type(String(v)))
      await act('key Enter', () => page.keyboard.press('Enter'))
    },
    drag: async (from, to, what) =>
      act(`drag ${what}`, async () => {
        await page.mouse.move(from.x, from.y)
        await page.mouse.down()
        // a real hand overshoots and comes back; a drag under 3 px would read as a click
        await page.mouse.move(from.x + 12, from.y + 12, { steps: 3 })
        for (let i = 1; i <= 12; i++) await page.mouse.move(from.x + ((to.x - from.x) * i) / 12, from.y + ((to.y - from.y) * i) / 12)
        await page.mouse.up()
      }),
    btn,
    /** Hover the button so its corner handles show, then drag one corner in to a pill. */
    /** Double-click a corner: squircle corners turn round (and back). */
    roundCorners: async () => {
      const b = await btn()
      await page.mouse.move(b.x + 8, b.cy)
      await page.waitForTimeout(200)
      await act('double-click corner (round)', () => page.locator('.st-corner[data-corner="tl"]').dblclick())
    },
    pill: async () => {
      const b = await btn()
      await page.mouse.move(b.x + 8, b.cy)
      await page.waitForTimeout(200)
      const c = await page.locator('.st-corner[data-corner="tl"]').boundingBox()
      const from = { x: c.x + c.width / 2, y: c.y + c.height / 2 }
      await act('drag corner to pill', async () => {
        await page.mouse.move(from.x, from.y)
        await page.mouse.down()
        for (let i = 1; i <= 12; i++) await page.mouse.move(from.x + (b.height * i) / 12, from.y + (b.height * i) / 12)
        await page.mouse.up()
      })
    },
  }
}

const K_ROUND = 1 - Math.SQRT1_2

/**
 * A recipe is what the reference's computed style says, entered the way a person would:
 * grips for size and corners, the label typed in place, then one panel per part.
 */
async function build(u, page, r) {
  const st = { h: 40, padX: 15, radius: 4 }
  const grips = async () => {
    const b = await u.btn()
    await page.mouse.move(b.x + b.width - 3, b.cy - b.height * 0.3)
    await page.waitForTimeout(150)
    return b
  }
  const zoom = (b) => b.height / st.h
  if (r.dark) await u.key('t')
  if (r.h && r.h !== st.h) {
    const b = await grips()
    const g = await page.locator('.st-edge[data-edge="b"]').boundingBox()
    const from = { x: g.x + g.width / 2, y: g.y + g.height / 2 }
    await u.drag(from, { x: from.x, y: from.y + ((r.h - st.h) / 2) * zoom(b) }, `bottom edge to height ${r.h}`)
    st.h = r.h
  }
  if (r.padX && r.padX !== st.padX) {
    const b = await grips()
    const g = await page.locator('.st-edge[data-edge="r"]').boundingBox()
    const from = { x: g.x + g.width / 2, y: g.y + g.height / 2 }
    await u.drag(from, { x: from.x + (r.padX - st.padX) * zoom(b), y: from.y }, `right edge to padding ${r.padX}`)
  }
  if (r.round) {
    await grips()
    await u.act('double-click a corner: round', () => page.locator('.st-corner[data-corner="tl"]').dblclick())
    await page.waitForTimeout(350)
  }
  if (r.radius) {
    const b = await grips()
    const c = await page.locator('.st-corner[data-corner="tl"]').boundingBox()
    const from = { x: c.x + c.width / 2, y: c.y + c.height / 2 }
    const want = r.radius === 'pill' ? st.h : r.radius * K_ROUND
    await u.drag(from, { x: b.x + want * zoom(b), y: b.y + want * zoom(b) }, `corner to ${r.radius === 'pill' ? 'a pill' : `radius ${r.radius}`}`)
  }
  // the label, then the text panel it opens
  const lb = await page.locator('.st-frame > button [class$="__label"]').boundingBox()
  await u.clickAt(lb.x + lb.width / 2, lb.y + lb.height / 2, 'label')
  await u.type(r.label)
  await u.key('Enter')
  if (r.font) await u.click(page.getByRole('option', { name: r.font, exact: true }), `font ${r.font}`)
  await u.click(page.getByRole('radio', { name: 'Sentence' }), 'Sentence case')
  if (r.size && r.size !== 14) await u.number('Size', r.size)
  if (r.weight && r.weight !== 500) await u.number('Weight', r.weight)
  if (r.tracking) await u.number('Tracking', r.tracking)
  if (r.text) await u.fill(page.getByLabel('Colour hex'), r.text, 'text colour')
  if (r.icon) {
    await page.evaluate(() => document.activeElement?.blur())
    await u.key('Tab')
    await u.click(page.getByRole('radio', { name: r.icon.side === 'end' ? 'After' : 'Before' }), 'icon before')
    await u.fill(page.getByPlaceholder('Paste an svg here'), r.icon.svg, 'pasted svg')
    if (r.icon.size) await u.number('Size', r.icon.size)
    if (r.icon.gap !== undefined) await u.number('Gap', r.icon.gap)
  }
  if (r.fill) {
    const b = await u.btn()
    const band = Math.min(14, Math.max(6, b.height * 0.11))
    await u.clickAt(b.x + b.width - band - 4, b.cy, 'fill')
    await u.fill(page.getByLabel('Colour hex'), r.fill, 'fill colour')
  }
  if (r.border) {
    const b = await u.btn()
    await u.clickAt(b.x + b.width * 0.3, b.y + 2, 'edge')
    await u.number('Border', r.border.w)
    await u.fill(page.getByLabel('Border colour hex'), r.border.color, 'border colour')
  }
  if (r.shadows) {
    await page.keyboard.press('Escape')
    const b = await u.btn()
    await u.clickAt(b.cx, b.y + b.height + 16, 'shadow')
    for (const l of r.shadows) {
      await u.click(page.getByRole('button', { name: l.inset ? 'Add inner shadow' : 'Add drop shadow' }), l.inset ? 'add inner shadow' : 'add drop shadow')
      const def = l.inset ? { x: 0, y: 2, blur: 4, spread: 0, opacity: 0.25 } : { x: 0, y: 6, blur: 14, spread: -4, opacity: 0.2 }
      for (const [k, name] of [['x', 'X'], ['y', 'Y'], ['blur', 'Blur'], ['spread', 'Spread'], ['opacity', 'Opacity']]) {
        if ((l[k] ?? 0) !== def[k]) await u.number(name, l[k] ?? 0)
      }
      if (l.color && l.color !== '#000000') await u.fill(page.getByLabel('Colour hex'), l.color, 'shadow colour')
    }
  }
  if (r.states) await states(u, page, r)
}

/** A state's shadows, look and motion, through the strip, the shadow panel and the motion panel. */
async function states(u, page, r) {
  const WORD = { rest: 'Rest', hover: 'Hover', press: 'Press' }
  for (const [name, st] of Object.entries(r.states)) {
    await u.click(page.getByRole('radio', { name: new RegExp(`^${WORD[name]}`) }), `state ${name}`)
    if (st.shadowY) {
      const b = await u.btn()
      await u.clickAt(b.cx, b.y + b.height + 16, 'shadow')
      for (const [i, y] of st.shadowY.entries()) {
        await u.click(page.locator('.pn-layer').nth(i), `layer ${i + 1}`)
        await u.number('Y', y)
      }
    }
    await u.click(page.getByRole('button', { name: 'Motion', exact: true }), 'Motion')
    if (st.curve) {
      for (const i of [0, 1]) {
        const svg = await page.locator('.pn-curve').boundingBox()
        const k = svg.width / 236
        const h = await page.locator('.pn-curve-handle').nth(i).boundingBox()
        const to = { x: svg.x + (14 + st.curve[i * 2] * 208) * k, y: svg.y + (150 - 28 - st.curve[i * 2 + 1] * 94) * k }
        await u.drag({ x: h.x + h.width / 2, y: h.y + h.height / 2 }, to, `curve handle ${i + 1}`)
      }
    }
    if (st.ms) await u.number('Duration', st.ms)
    if (st.scale !== undefined) await u.number('Scale', st.scale)
    if (st.lift !== undefined) await u.number('Lift', st.lift)
    if (st.bright !== undefined) await u.number('Brightness', st.bright)
    await page.keyboard.press('Escape')
  }
  await u.click(page.getByRole('radio', { name: /^Rest/ }), 'back to rest')
}

const PCT = new Set(['Opacity', 'Scale', 'Brightness', 'Grain', 'Top light', 'Gloss', 'Inner rim', 'Pointer light', 'Tint amount', 'Saturate', 'Light amount'])

/** Each recipe is the reference's computed style, nothing else. */
const RECIPES = {
  linear: { dark: true, h: 32, padX: 12, round: true, radius: 'pill', label: 'Sign up', font: 'Inter', size: 13, weight: 510, text: '#08090a', fill: '#e5e5e6', border: { w: 1, color: '#e5e5e6' } },
  vercel: { h: 40, padX: 18, round: true, radius: 'pill', label: 'Deploy now', font: 'Geist', size: 16, text: '#ffffff', fill: '#171717' },
  stripe: {
    h: 55,
    padX: 175,
    round: true,
    radius: 6,
    label: 'Pay',
    font: 'Helvetica',
    size: 16,
    text: '#ffffff',
    fill: '#0073e6',
    shadows: [
      { y: 2, blur: 5, spread: 0, opacity: 0.1, color: '#32325d' },
      { y: 1, blur: 1, spread: 0, opacity: 0.07 },
      { inset: true, y: 0, blur: 0, spread: 1, opacity: 0.1, color: '#32325d' },
    ],
  },
  apple: { h: 44, padX: 20, round: true, radius: 'pill', label: 'Buy', font: 'Helvetica', size: 17, weight: 400, tracking: -0.02, text: '#0066cc', fill: '#ffffff', border: { w: 1, color: '#0066cc' } },
  raycast: {
    dark: true,
    h: 36,
    padX: 12,
    round: true,
    radius: 8,
    label: 'Download for Mac',
    font: 'Inter',
    size: 14,
    // 0.2px in the reference; Google's Inter sets narrower than Raycast's build, so matched by eye to the width
    tracking: 0.045,
    text: '#2f3031',
    icon: {
      side: 'start',
      size: 16,
      gap: 8,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 16 16"><path fill="currentColor" d="M12.665 15.358c-.905.844-1.893.711-2.843.311-1.006-.409-1.93-.427-2.991 0-1.33.551-2.03.391-2.825-.31C-.498 10.886.166 4.078 5.28 3.83c1.246.062 2.114.657 2.843.71 1.09-.213 2.133-.826 3.296-.746 1.393.107 2.446.64 3.138 1.6-2.88 1.662-2.197 5.315.443 6.337-.526 1.333-1.21 2.657-2.345 3.635zM8.03 3.778C7.892 1.794 9.563.16 11.483 0c.268 2.293-2.16 4-3.452 3.777"></path></svg>',
    },
    fill: '#e6e6e6',
    shadows: [
      { x: 0, y: 0, blur: 0, spread: 2, opacity: 0.5 },
      { x: 0, y: 0, blur: 14, spread: 0, opacity: 0.19, color: '#ffffff' },
      { inset: true, y: -1, blur: 0.5, spread: 0, opacity: 0.2 },
      { inset: true, y: 1, blur: 0.5, spread: 0, opacity: 1, color: '#ffffff' },
    ],
  },
  pushable: {
    h: 54,
    // 42 in the reference; DM Sans is narrower than Wotfard, so matched to the width
    padX: 49,
    round: true,
    radius: 12,
    label: 'Push Me',
    font: 'DM Sans',
    size: 20,
    weight: 700,
    text: '#ffffff',
    fill: '#ed003b',
    shadows: [
      { y: 4, blur: 0, spread: 0, opacity: 1, color: '#a30036' },
      { y: 7, blur: 4, spread: 0, opacity: 0.22 },
    ],
    // joshwcomeau.com: hover lifts 2px over 250 ms with an overshoot, press drops 4px in 34 ms, release takes 600 ms
    states: {
      hover: { shadowY: [6, 10], curve: [0.3, 0.7, 0.4, 1.5], ms: 250, lift: 2, bright: 1.1 },
      press: { shadowY: [2, 4], ms: 34, scale: 1, lift: -2, bright: 1.1 },
      rest: { curve: [0.3, 0.7, 0.4, 1], ms: 600 },
    },
  },
}

async function rebuild(id) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
  page.on('pageerror', (e) => console.log('pageerror:', e.message))
  await page.goto(APP)
  await page.evaluate(() => localStorage.clear())
  await page.goto(APP)
  await page.locator('html[data-ready]').waitFor({ state: 'attached' })
  await page.waitForTimeout(500)
  const u = driver(page)
  try {
    await build(u, page, RECIPES[id])
  } catch (e) {
    await page.screenshot({ path: `${out}/${id}-fail.png` })
    console.log(id, 'failed at', u.log[u.log.length - 1], String(e.message).split('\n')[0])
    await page.close()
    return null
  }
  // export: two more actions
  await u.click(page.getByRole('button', { name: 'Export' }), 'Export')
  await u.click(page.getByRole('tab', { name: 'HTML' }), 'HTML tab')
  const html = await page.locator('#export-code').innerText()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  await page.mouse.move(5, 5)
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${out}/${id}-stage.png` })
  await page.close()
  return { html, actions: u.count(), log: u.log }
}

async function renderExport(html, ground, size) {
  const page = await browser.newPage({ viewport: { width: 600, height: 300 }, deviceScaleFactor: 2 })
  await page.setContent(html.replace('</head>', `<style>html,body{background:${ground}!important}</style></head>`), { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(400)
  const el = page.locator('button').first()
  const b = await el.boundingBox()
  const png = await page.screenshot({ clip: { x: b.x - PAD, y: b.y - PAD, width: size.w + PAD * 2, height: size.h + PAD * 2 } })
  await page.close()
  return { png, w: b.width, h: b.height }
}

const rows = []
for (const id of Object.keys(RECIPES)) {
  if (only && only !== id) continue
  const info = JSON.parse(readFileSync(`${refs}/${id}.json`, 'utf8'))
  const ref = PNG.sync.read(readFileSync(`${refs}/${id}.png`))
  const built = await rebuild(id)
  if (!built) continue
  const { html, actions, log } = built
  writeFileSync(`${out}/${id}.html`, html)
  // the ground is whatever the reference sits on: its corner pixel
  const g = (3 * ref.width + 3) * 4
  const ground = `rgb(${ref.data[g]}, ${ref.data[g + 1]}, ${ref.data[g + 2]})`
  const ex = await renderExport(html, ground, { w: info.w, h: info.h })
  writeFileSync(`${out}/${id}-export.png`, ex.png)
  const got = PNG.sync.read(ex.png)
  // where the button sits on its page is not a property of the button: try small shifts, keep the best
  const M = 8
  const w = Math.min(ref.width, got.width) - M * 2
  const h = Math.min(ref.height, got.height) - M * 2
  const crop = (img, ox, oy) => {
    const o = new PNG({ width: w, height: h })
    PNG.bitblt(img, o, ox, oy, w, h, 0, 0)
    return o
  }
  const a = crop(ref, M, M)
  let best = null
  for (let dy = -M; dy <= M; dy++)
    for (let dx = -M; dx <= M; dx++) {
      const b = crop(got, M + dx, M + dy)
      const n = pixelmatch(a.data, b.data, null, w, h, { threshold: 0.1 })
      if (!best || n < best.n) best = { n, dx, dy, b }
    }
  // score the button and 6px round it (its shadow), not the page around it
  const R = 2 * (PAD - 6)
  const rw = Math.round(info.w * 2) + 24
  const rh = Math.round(info.h * 2) + 24
  const region = (img) => {
    const o = new PNG({ width: rw, height: rh })
    PNG.bitblt(img, o, R - M, R - M, rw, rh, 0, 0)
    return o
  }
  const diff = new PNG({ width: rw, height: rh })
  const bad = pixelmatch(region(a).data, region(best.b).data, diff.data, rw, rh, { threshold: 0.1 })
  writeFileSync(`${out}/${id}-diff.png`, PNG.sync.write(diff))
  // against the button's own area at 2x: the ground around it does not dilute the score
  const area = info.w * info.h * 4
  const pct = +((bad / area) * 100).toFixed(2)
  const row = { id, actions, diffPct: pct, shift: [best.dx, best.dy], size: [Math.round(ex.w), Math.round(ex.h)], refSize: [Math.round(info.w), Math.round(info.h)], log }
  rows.push(row)
  console.log(JSON.stringify(row))
}
writeFileSync(`${out}/results${only ? '-' + only : ''}.json`, JSON.stringify(rows, null, 2))
await browser.close()
