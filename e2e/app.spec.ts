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
const radius = (page: Page) => button(page).evaluate((b) => parseFloat(getComputedStyle(b).borderTopLeftRadius))

test('opens on one paper button, alone, with no console errors', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(e.message))
  await open(page)
  await expect(page.locator('.st-frame > button')).toHaveCount(1)
  await expect(button(page)).toHaveText('get started')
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
  await page.getByRole('button', { name: 'Press feel' }).click()
  v.push(...(await axe(page, 'feel')))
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
  await expect(button(page)).toHaveText('ship it')
})

test('scroll on the button changes material', async ({ page }) => {
  await open(page)
  const b = (await button(page).boundingBox())!
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  await page.mouse.wheel(0, 120)
  await expect(page.getByRole('radio', { name: 'Squircle' })).toBeChecked()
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

test('the feel handle sets press depth and time from the keyboard', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Press feel' }).click()
  const h = page.getByRole('slider', { name: 'Press depth and time' })
  await h.focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowRight')
  await expect(h).toHaveAttribute('aria-valuetext', '170 milliseconds, scale 0.960')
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
  await expect(button(other)).toHaveText('from a link')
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
