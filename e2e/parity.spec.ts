import { expect, test, type Page } from '@playwright/test'
import { PNG } from 'pngjs'
import pixelmatch from 'pixelmatch'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'

/**
 * The export matches the canvas. Every preset is drawn by the app's canvas (?render=all)
 * and by each exported build; we screenshot the same 320 × 160 cell around the button
 * at rest, hover and press, under reduced motion so the shader clock is still.
 */
const PRESETS = ['glass', 'paper', 'squircle', 'dither', 'metal', 'aurora', 'halftone']
const TARGETS = {
  'react-tailwind': 'http://127.0.0.1:4174/',
  'react-css': 'http://127.0.0.1:4175/',
  shadcn: 'http://127.0.0.1:4176/',
  html: 'http://127.0.0.1:4177/',
} as const

test.use({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })

async function shot(page: Page, url: string, preset: string, state: 'rest' | 'hover' | 'press') {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(url)
  await page.evaluate(() => document.fonts.ready)
  const cell = url.includes('4177') ? page.locator('body') : page.locator(`[data-preset="${preset}"]`)
  const btn = cell.locator('button').first()
  await btn.waitFor()
  await page.waitForTimeout(400)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(100)
  const b = (await btn.boundingBox())!
  const cx = b.x + b.width / 2
  const cy = b.y + b.height / 2
  if (state !== 'rest') await page.mouse.move(cx, cy)
  if (state === 'press') await page.mouse.down()
  await page.waitForTimeout(250)
  const png = await page.screenshot({ clip: { x: Math.round(cx - 160), y: Math.round(cy - 80), width: 320, height: 160 } })
  if (state === 'press') await page.mouse.up()
  await page.mouse.move(0, 0)
  return PNG.sync.read(png)
}

const results: Record<string, number> = {}

for (const preset of PRESETS) {
  for (const state of ['rest', 'hover', 'press'] as const) {
    test(`${preset} ${state}`, async ({ page }) => {
      const ref = await shot(page, '/?render=all', preset, state)
      for (const [target, base] of Object.entries(TARGETS)) {
        const url = target === 'html' ? `${base}${preset}.html` : base
        const img = await shot(page, url, preset, state)
        const diff = new PNG({ width: 320, height: 160 })
        const n = pixelmatch(ref.data, img.data, diff.data, 320, 160, { threshold: 0.1 })
        const ratio = n / (320 * 160)
        results[`${preset} ${state} ${target}`] = ratio
        mkdirSync('parity-out', { recursive: true })
        appendFileSync('parity-out/parity.jsonl', JSON.stringify({ preset, state, target, ratio }) + '\n')
        if (ratio > 0.01) {
          mkdirSync('parity-out', { recursive: true })
          writeFileSync(`parity-out/${preset}-${state}-${target}-diff.png`, PNG.sync.write(diff))
          writeFileSync(`parity-out/${preset}-${state}-${target}.png`, PNG.sync.write(img))
          writeFileSync(`parity-out/${preset}-${state}-canvas.png`, PNG.sync.write(ref))
        }
        expect.soft(ratio, `${preset} ${state} ${target}`).toBeLessThan(0.01)
      }
    })
  }
}

test.afterAll(() => {
  mkdirSync('parity-out', { recursive: true })
  writeFileSync('parity-out.json', JSON.stringify(results, null, 2))
})
