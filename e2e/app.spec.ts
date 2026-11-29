import { expect, test } from '@playwright/test'
import { axe, settle, store } from './helpers'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.clear())
})

test('opens with the seven presets and no console errors', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await page.locator('html[data-ready]').waitFor({ state: 'attached' })
  await expect(page.locator('.bm-layer')).toHaveCount(7)
  await expect(page.locator('.bm-stage-zoom button')).toHaveText(/Continue/)
  for (const name of ['Liquid metal', 'Dither', 'Deploy', 'Print']) {
    await store(page).select(name)
    await expect(page.locator('.bm-stage-zoom canvas').first()).toBeVisible()
  }
  await page.waitForTimeout(300)
  expect(errors).toEqual([])
})

test('zero axe violations: light, dark, export, shortcuts, each state', async ({ page }) => {
  await page.goto('/')
  await page.locator('html[data-ready]').waitFor({ state: 'attached' })
  const v: string[] = []
  v.push(...(await axe(page, 'light')))
  await store(page).view({ theme: 'dark', ground: 'dark' })
  v.push(...(await axe(page, 'dark')))
  await store(page).view({ theme: 'light', ground: 'light', panel: 'export' })
  v.push(...(await axe(page, 'export')))
  await store(page).view({ panel: 'design' })
  for (const s of ['hover', 'press', 'focus', 'disabled', 'loading']) {
    await store(page).view({ pinned: s, editing: s })
    v.push(...(await axe(page, `state ${s}`)))
  }
  await page.keyboard.press('Shift+Slash')
  await expect(page.getByRole('dialog', { name: 'Shortcuts' })).toBeVisible()
  v.push(...(await axe(page, 'shortcuts')))
  expect(v).toEqual([])
})

test('zero axe violations on a phone, with the inspector as a sheet', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const page = await ctx.newPage()
  await page.goto('/')
  await page.locator('html[data-ready]').waitFor({ state: 'attached' })
  await expect(page.locator('.bm-sheet')).toBeVisible()
  const v = await axe(page, 'phone')
  await page.getByRole('radio', { name: 'Export' }).click()
  v.push(...(await axe(page, 'phone export')))
  expect(v).toEqual([])
})

test('edit, undo and redo from the keyboard', async ({ page }) => {
  await page.goto('/')
  await page.locator('html[data-ready]').waitFor({ state: 'attached' })
  const label = page.getByRole('textbox', { name: 'Label' })
  await label.fill('Ship it')
  await expect(page.locator('.bm-stage-zoom button')).toHaveText(/Ship it/)
  await page.locator('.bm-stage').click({ position: { x: 20, y: 20 } })
  await page.keyboard.press('ControlOrMeta+z')
  await expect(page.locator('.bm-stage-zoom button')).toHaveText(/Continue/)
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect(page.locator('.bm-stage-zoom button')).toHaveText(/Ship it/)
})

test('number keys pin states; the stage follows', async ({ page }) => {
  await page.goto('/')
  await page.locator('html[data-ready]').waitFor({ state: 'attached' })
  await page.keyboard.press('3')
  await expect(page.locator('.bm-stage-zoom button')).toHaveAttribute('data-force', 'press')
  await settle(page)
  const scale = await page.locator('.bm-stage-zoom button').evaluate((b) => getComputedStyle(b).getPropertyValue('--bm-scale'))
  expect(+scale).toBeLessThan(1)
  await page.keyboard.press('0')
  await expect(page.locator('.bm-stage-zoom button')).not.toHaveAttribute('data-force', /.*/)
})

test('a share link restores the design', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/')
  await page.locator('html[data-ready]').waitFor({ state: 'attached' })
  await page.getByRole('textbox', { name: 'Label' }).fill('From a link')
  await page.getByRole('button', { name: 'Copy share link' }).click()
  await expect(page).toHaveURL(/#d=/)
  const url = page.url()
  const other = await context.newPage()
  await other.addInitScript(() => localStorage.clear())
  await other.goto(url)
  await other.locator('html[data-ready]').waitFor({ state: 'attached' })
  await expect(other.locator('.bm-stage-zoom button')).toHaveText(/From a link/)
})

test('export shows every target and copies the prompt', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/')
  await page.locator('html[data-ready]').waitFor({ state: 'attached' })
  await page.getByRole('button', { name: 'export', exact: true }).click()
  for (const t of ['React + Tailwind', 'React + CSS', 'HTML', 'shadcn', 'Prompt']) {
    await page.getByRole('tab', { name: t }).click()
    await expect(page.locator('#export-code')).not.toBeEmpty()
  }
  await page.getByRole('button', { name: /copy prompt/ }).click()
  const clip = await page.evaluate(() => navigator.clipboard.readText())
  expect(clip).toContain('Build a React button component called Glass')
})

test('the timeline seeks the real transition', async ({ page }) => {
  await page.goto('/')
  await page.locator('html[data-ready]').waitFor({ state: 'attached' })
  await page.keyboard.press('3')
  await settle(page)
  const slider = page.getByRole('slider', { name: 'Scrub the move into press' })
  await slider.focus()
  await page.waitForTimeout(200)
  await slider.evaluate((el: HTMLInputElement) => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    set.call(el, '40')
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
  const mid = await page.locator('.bm-stage-zoom button').evaluate((b) => +getComputedStyle(b).getPropertyValue('--bm-scale'))
  // part way from hover (1.02) toward press (0.955)
  expect(mid).toBeLessThan(1.02)
  expect(mid).toBeGreaterThan(0.955)
})
