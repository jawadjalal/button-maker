import { expect, test, type Page } from '@playwright/test'
import { axe, settle } from './helpers'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.clear())
})

const open = async (page: Page, q = '') => {
  await page.goto('/' + q)
  await page.locator('html[data-ready]').waitFor({ state: 'attached' })
  await page.evaluate(() => document.fonts.ready)
}
const button = (page: Page) => page.locator('.st-frame > button')
const label = (page: Page) => page.locator('.st-frame > button [class$="__label"]')
/** Tab from the stage (not from inside a panel, where Tab moves between its controls). */
const tab = async (page: Page) => {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press('Tab')
}
const radius = (page: Page) => button(page).evaluate((b) => parseFloat(getComputedStyle(b).borderTopLeftRadius))
type Design = { depth: { shadows: { x: number; y: number; blur: number; inset: boolean; opacity: number }[]; light: { x: number; y: number } }; states: Record<string, { patch: { fill: string | null; shadows: unknown[] | null; micro: string[] } }>; type: { font: string; case: string; effect: string }; content: { icon: string; iconSvg: string; layout: string }; shape: { gap: number } }
const design = (page: Page) => page.evaluate(() => (window as unknown as { __bm: { selected: () => unknown } }).__bm.selected()) as Promise<Design>
const box = async (page: Page) => {
  const b = (await button(page).boundingBox())!
  return { ...b, cx: b.x + b.width / 2, cy: b.y + b.height / 2 }
}
/** A point on the fill: inside the button, clear of the label and the edge band. */
const onFill = async (page: Page) => {
  const b = await box(page)
  return { x: b.x + Math.max(20, b.width * 0.08), y: b.cy }
}

test('opens on one paper button, alone, with no console errors', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(e.message))
  await open(page)
  await expect(page.locator('.st-frame > button')).toHaveCount(1)
  await expect(label(page)).toHaveText('get started')
  await expect(page.getByRole('radio', { name: 'Paper' })).toBeChecked()
  // at rest the handles are hidden: the button stands alone
  await page.mouse.move(5, 5)
  await settle(page)
  expect(await page.locator('.st-corner').first().evaluate((e) => getComputedStyle(e).opacity)).toBe('0')
  for (const [key, name] of [['2', 'Squircle'], ['3', 'Glass'], ['4', 'Dither'], ['1', 'Paper']] as const) {
    await page.keyboard.press(key)
    await expect(page.getByRole('radio', { name })).toBeChecked()
  }
  await page.keyboard.press('4')
  await expect(page.locator('.st-frame canvas')).toBeVisible()
  await page.waitForTimeout(300)
  expect(errors).toEqual([])
})

test('zero axe violations: each material, light and dark, feel, export, editing the label', async ({ page }) => {
  await open(page)
  const v: string[] = []
  for (const ground of ['light', 'dark']) {
    for (const [key, name] of [['1', 'paper'], ['2', 'squircle'], ['3', 'glass'], ['4', 'dither']]) {
      await page.keyboard.press(key!)
      v.push(...(await axe(page, `${ground} ${name}`)))
    }
    if (ground === 'light') await page.keyboard.press('t')
  }
  // every part's panel, through Tab
  for (const p of ['fill', 'edge', 'shadow', 'label', 'icon', 'motion']) {
    await tab(page)
    await expect(page.locator(`.pn[data-panel="${p}"]`)).toBeVisible()
    v.push(...(await axe(page, `panel ${p}`)))
  }
  await page.keyboard.press('Escape')
  await page.keyboard.press('Shift+Digit3')
  v.push(...(await axe(page, 'press pinned')))
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Ground' }).click()
  v.push(...(await axe(page, 'ground menu')))
  await page.getByRole('menuitemradio', { name: 'In a dialog' }).click()
  v.push(...(await axe(page, 'in a dialog')))
  await page.getByRole('button', { name: 'Export' }).click()
  v.push(...(await axe(page, 'export')))
  await page.keyboard.press('Escape')
  await page.locator('.st-frame > button span', { hasText: 'get started' }).click()
  await expect(page.getByRole('textbox', { name: 'Label' })).toBeFocused()
  v.push(...(await axe(page, 'editing label')))
  expect(v).toEqual([])
})

test('zero axe violations on a phone', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const page = await ctx.newPage()
  await open(page)
  const v = await axe(page, 'phone')
  await page.getByRole('button', { name: 'Export' }).click()
  v.push(...(await axe(page, 'phone export')))
  expect(v).toEqual([])
  // the bar fits the width
  const bar = (await page.locator('.st-bar').boundingBox())!
  expect(bar.x).toBeGreaterThanOrEqual(0)
  expect(bar.x + bar.width).toBeLessThanOrEqual(390)
})

test('drag a corner to set the radius; one undo step undoes the drag', async ({ page }) => {
  await open(page)
  const before = await radius(page)
  const f = (await page.locator('.st-frame').boundingBox())!
  await page.mouse.move(f.x + f.width / 2, f.y + f.height / 2)
  const c = (await page.locator('.st-corner[data-corner="tl"]').boundingBox())!
  await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2)
  await page.mouse.down()
  await page.mouse.move(c.x + 30, c.y + 30, { steps: 8 })
  await expect(page.locator('.st-readout')).toContainText(/radius \d+/)
  await page.mouse.up()
  const after = await radius(page)
  expect(after).toBeGreaterThan(before + 2)
  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(() => radius(page)).toBe(before)
})

test('drag an edge to set the padding; the corners stay put', async ({ page }) => {
  await open(page)
  const w0 = (await button(page).boundingBox())!.width
  const f = (await page.locator('.st-frame').boundingBox())!
  await page.mouse.move(f.x + f.width / 2, f.y + f.height / 2)
  const e = (await page.locator('.st-edge[data-edge="r"]').boundingBox())!
  await page.mouse.move(e.x + e.width / 2, e.y + e.height / 2)
  await page.mouse.down()
  await page.mouse.move(e.x + e.width / 2 + 120, e.y + e.height / 2, { steps: 6 })
  await expect(page.locator('.st-readout')).toContainText(/padding \d+/)
  await page.mouse.up()
  expect((await button(page).boundingBox())!.width).toBeGreaterThan(w0 + 100)
})

test('click the label to type into it', async ({ page }) => {
  await open(page)
  await page.locator('.st-frame > button span', { hasText: 'get started' }).click()
  const input = page.getByRole('textbox', { name: 'Label' })
  await expect(input).toBeFocused()
  await page.keyboard.type('ship it')
  await page.keyboard.press('Enter')
  await expect(input).toHaveCount(0)
  await expect(label(page)).toHaveText('ship it')
})

test('scroll on the fill changes material; scroll on the label sizes the text', async ({ page }) => {
  await open(page)
  const f = await onFill(page)
  await page.mouse.move(f.x, f.y)
  await page.mouse.wheel(0, 120)
  await expect(page.getByRole('radio', { name: 'Squircle' })).toBeChecked()
  await page.waitForTimeout(400)
  const b = await box(page)
  const size0 = await page.locator('.st-frame > button [class$="__label"]').evaluate((e) => parseFloat(getComputedStyle(e).fontSize))
  await page.mouse.move(b.cx, b.cy)
  await page.mouse.wheel(0, -60)
  await expect.poll(() => page.locator('.st-frame > button [class$="__label"]').evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBe(size0 + 1)
})

test('motion is crisp: hover and press finish under 300 ms; the press is scale 0.97', async ({ page }) => {
  await open(page)
  const b = (await button(page).boundingBox())!
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  await page.mouse.down()
  const ms = await button(page).evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration) * 1000)
  expect(ms).toBeLessThanOrEqual(300)
  await page.waitForTimeout(350)
  const scale = await button(page).evaluate((el) => +getComputedStyle(el).getPropertyValue('--bm-scale'))
  expect(scale).toBeCloseTo(0.97, 3)
  await page.mouse.up()
})

test('hover outlines a part; a click opens one panel beside the button; Tab cycles; Esc closes', async ({ page }) => {
  await open(page)
  const f = await onFill(page)
  await page.mouse.move(f.x, f.y)
  await expect(page.locator('.st-outline[data-p="fill"]')).toBeVisible()
  await expect(page.locator('.st-outline-tag')).toHaveText('Fill')
  await page.mouse.click(f.x, f.y)
  await expect(page.locator('.pn')).toHaveCount(1)
  await expect(page.locator('.pn[data-panel="fill"]')).toBeVisible()
  // beside the button, never over it (once the stage has eased aside)
  await page.waitForTimeout(450)
  const b = await box(page)
  const pn = (await page.locator('.pn').boundingBox())!
  expect(pn.x).toBeGreaterThanOrEqual(b.x + b.width)
  await tab(page)
  await expect(page.locator('.pn[data-panel="edge"]')).toBeVisible()
  await expect(page.locator('.pn')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(page.locator('.pn')).toHaveCount(0)
})

test('the light turns every shadow layer at once', async ({ page }) => {
  await open(page)
  await page.keyboard.press('2')
  await page.waitForTimeout(400)
  let b = await box(page)
  await page.mouse.click(b.cx, b.y + b.height + 20)
  await expect(page.locator('.pn[data-panel="shadow"]')).toBeVisible()
  await page.waitForTimeout(450)
  const before = (await design(page)).depth.shadows
  expect(before.every((l) => l.x === 0 && l.y > 0)).toBe(true)
  const l = (await page.locator('.st-light').boundingBox())!
  await page.mouse.move(l.x + l.width / 2, l.y + l.height / 2)
  await page.mouse.down()
  b = await box(page)
  // round to the left of the button: every drop shadow now falls to the right
  await page.mouse.move(b.x - 120, b.cy, { steps: 10 })
  await expect(page.locator('.st-readout')).toContainText(/light \d+°/)
  await page.mouse.up()
  const after = await design(page)
  expect(after.depth.light.x).toBeLessThan(0)
  for (const [i, x] of after.depth.shadows.entries()) if (!x.inset && before[i]!.y > 0) expect(x.x).toBeGreaterThan(0)
  // one undo step puts the light back
  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(async () => (await design(page)).depth.light.x).toBe(0)
})

test('shadow layers: a preset, an inner layer, drag a shadow on the stage, scroll to blur', async ({ page }) => {
  await open(page)
  const b = await box(page)
  await page.mouse.click(b.cx, b.y + b.height + 16)
  await page.getByRole('button', { name: 'Lifted' }).click()
  await expect(page.locator('.pn-layer')).toHaveCount(3)
  await page.getByRole('button', { name: 'Add inner shadow' }).click()
  await expect(page.locator('.pn-layer')).toHaveCount(4)
  expect((await design(page)).depth.shadows[3]!.inset).toBe(true)
  await page.getByRole('button', { name: 'Remove layer 4' }).click()
  await expect(page.locator('.pn-layer')).toHaveCount(3)
  const shadow = () => button(page).evaluate((e) => getComputedStyle(e).boxShadow)
  const s0 = await shadow()
  // drag in the shadow zone: the selected layer follows
  const y = b.y + b.height + 14
  await page.mouse.move(b.cx, y)
  await page.mouse.down()
  await page.mouse.move(b.cx + 60, y + 30, { steps: 6 })
  await expect(page.locator('.st-readout')).toContainText(/shadow -?\d+, -?\d+/)
  await page.mouse.up()
  expect(await shadow()).not.toBe(s0)
  const blur0 = (await design(page)).depth.shadows.map((l) => l.blur)
  await page.mouse.move(b.cx, y)
  await page.mouse.wheel(0, -100)
  await expect.poll(async () => (await design(page)).depth.shadows.map((l) => l.blur)).not.toEqual(blur0)
})

test('the state strip pins a state; edits then go to that state only', async ({ page }) => {
  await open(page)
  await page.getByRole('radio', { name: 'Press' }).click()
  await expect(button(page)).toHaveAttribute('data-force', 'press')
  const f = await onFill(page)
  await page.mouse.click(f.x, f.y)
  await page.getByLabel('Colour hex').fill('#2244aa')
  const d = await design(page)
  expect(d.states.press!.patch.fill).toBe('#2244aa')
  expect(d.states.hover!.patch.fill).toBe(null)
  await expect.poll(() => button(page).evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(34, 68, 170)')
  await page.getByRole('radio', { name: 'Rest' }).click()
  await expect(button(page)).not.toHaveAttribute('data-force', /.+/)
  await expect.poll(() => button(page).evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(17, 18, 20)')
})

test('motion: a curve per state, with a warning past 300 ms, and small motions', async ({ page }) => {
  await open(page)
  await page.keyboard.press('Shift+Digit3')
  await page.getByRole('button', { name: 'Motion' }).click()
  await expect(page.locator('.pn[data-panel="motion"] h2')).toHaveText('Motion, into press')
  const dur = page.getByRole('slider', { name: 'Duration' })
  await dur.focus()
  await page.keyboard.press('Shift+ArrowUp')
  await page.keyboard.press('Shift+ArrowUp')
  await expect(dur).toHaveAttribute('aria-valuetext', '360 ms')
  await expect(page.locator('.pn-note[data-warn]')).toContainText('reads as lag')
  // drag a curve handle
  const h = (await page.locator('.pn-curve-handle').first().boundingBox())!
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2)
  await page.mouse.down()
  await page.mouse.move(h.x + 40, h.y - 30, { steps: 5 })
  await page.mouse.up()
  await expect.poll(() => button(page).evaluate((e) => getComputedStyle(e).transitionTimingFunction)).not.toContain('cubic-bezier(0.23, 1, 0.32, 1)')
  await page.getByRole('button', { name: 'Ripple' }).click()
  expect((await design(page)).states.press!.patch.micro).toContain('ripple')
  await expect(page.locator('.st-frame > button [class$="__ripple"]')).toHaveCount(1)
  await page.getByRole('radio', { name: 'Loading' }).click()
  await page.getByRole('radio', { name: 'Dots' }).click()
  await expect(page.locator('.st-frame > button [class$="__dots"]')).toHaveCount(1)
})

test('text: font, case and an engraved look; icons from the set or pasted SVG, made safe', async ({ page }) => {
  await open(page)
  const lb = page.locator('.st-frame > button [class$="__label"]')
  await lb.click()
  await page.keyboard.press('Escape')
  await page.getByRole('option', { name: 'Geist Mono' }).click()
  await page.getByRole('radio', { name: 'UPPER' }).click()
  await page.getByRole('radio', { name: 'Engraved' }).click()
  await expect.poll(() => lb.evaluate((e) => getComputedStyle(e).fontFamily)).toContain('Geist Mono')
  expect(await lb.evaluate((e) => getComputedStyle(e).textTransform)).toBe('uppercase')
  expect(await lb.evaluate((e) => getComputedStyle(e).textShadow)).not.toBe('none')
  await tab(page)
  await expect(page.locator('.pn[data-panel="icon"]')).toBeVisible()
  await page.getByRole('option', { name: 'bolt' }).click()
  await page.getByRole('radio', { name: 'Before' }).click()
  await expect(page.locator('.st-frame > button > [class$="__icon"]')).toHaveCount(1)
  await page.getByPlaceholder('Paste an svg here').fill('<svg viewBox="0 0 10 10" onload="alert(1)"><script>alert(2)</script><path d="M0 0h10v10z" onclick="x()"/></svg>')
  const d = await design(page)
  expect(d.content.icon).toBe('custom')
  expect(d.content.iconSvg).toContain('<path d="M0 0h10v10z"/>')
  expect(d.content.iconSvg).not.toMatch(/script|onload|onclick/)
})

test('drag the label sideways to set the icon gap', async ({ page }) => {
  await open(page)
  await tab(page)
  for (let i = 0; i < 4; i++) await tab(page)
  await page.getByRole('radio', { name: 'After' }).click()
  await page.keyboard.press('Escape')
  const g0 = (await design(page)).shape.gap
  const lb = (await page.locator('.st-frame > button [class$="__label"]').boundingBox())!
  await page.mouse.move(lb.x + lb.width / 2, lb.y + lb.height / 2)
  await page.mouse.down()
  await page.mouse.move(lb.x + lb.width / 2 - 80, lb.y + lb.height / 2, { steps: 6 })
  await expect(page.locator('.st-readout')).toContainText(/gap \d+/)
  await page.mouse.up()
  expect((await design(page)).shape.gap).toBeGreaterThan(g0)
})

test('a share link restores the button', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await open(page)
  await page.keyboard.press('3')
  await page.locator('.st-frame > button span', { hasText: 'get started' }).click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('from a link')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Export' }).click()
  await page.getByRole('button', { name: 'copy link' }).click()
  await expect(page.getByRole('button', { name: 'link copied' })).toBeVisible()
  await expect(page).toHaveURL(/#d=/)
  const url = page.url()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url)
  const other = await context.newPage()
  await other.addInitScript(() => localStorage.clear())
  await open(other, url.slice(url.indexOf('#')))
  await expect(label(other)).toHaveText('from a link')
  await expect(other.getByRole('radio', { name: 'Glass' })).toBeChecked()
})

test('export shows every target and copies the prompt', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await open(page)
  await page.getByRole('button', { name: 'Export' }).click()
  for (const t of ['React + Tailwind', 'React + CSS', 'HTML', 'shadcn', 'Prompt']) {
    await page.getByRole('tab', { name: t }).click()
    await expect(page.locator('#export-code')).not.toBeEmpty()
  }
  await page.getByRole('button', { name: /copy prompt/ }).click()
  const clip = await page.evaluate(() => navigator.clipboard.readText())
  expect(clip).toContain('Build a React button component called Paper')
})
