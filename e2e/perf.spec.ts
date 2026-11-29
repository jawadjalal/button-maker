import { expect, test } from '@playwright/test'
import { writeFileSync, mkdirSync } from 'node:fs'
import { store } from './helpers'

/**
 * Scrubs a shader parameter for 4 s while the shader runs and the pointer hovers the
 * button. Records, per change: the time React takes to apply it (input event to commit),
 * and the time to the next frame. Records every frame interval. Writes perf.json.
 */
test('editing with a shader running', async ({ page }) => {
  await page.goto('/')
  await page.locator('html[data-ready]').waitFor({ state: 'attached' })
  await store(page).select('Liquid metal')
  const box = (await page.locator('.bm-stage-zoom button').boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.waitForTimeout(500)
  const slider = page.getByRole('slider', { name: 'Flow' })
  await slider.scrollIntoViewIfNeeded()
  const r = await slider.evaluate(async (el: HTMLInputElement) => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    const apply: number[] = []
    const toFrame: number[] = []
    const frames: number[] = []
    let last = performance.now()
    let i = 0
    await new Promise<void>((done) => {
      const tick = (now: number) => {
        frames.push(now - last)
        last = now
        if (i++ > 240) return done()
        const t0 = performance.now()
        set.call(el, String(0.1 + (i % 60) / 40))
        el.dispatchEvent(new Event('input', { bubbles: true }))
        apply.push(performance.now() - t0)
        requestAnimationFrame((t) => toFrame.push(t - t0))
        requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })
    const q = (a: number[], p: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))]!
    const f = frames.slice(5)
    return {
      changes: apply.length,
      applyP50: q(apply, 0.5),
      applyP95: q(apply, 0.95),
      applyMax: Math.max(...apply),
      toFrameP95: q(toFrame, 0.95),
      fps: 1000 / (f.reduce((a, b) => a + b, 0) / f.length),
      frameP95: q(f, 0.95),
      over20: f.filter((x) => x > 20).length,
      frames: f.length,
    }
  })
  mkdirSync('test-results', { recursive: true })
  writeFileSync('test-results/perf.json', JSON.stringify(r, null, 2))
  console.log('perf', JSON.stringify(r))
  // the hard bar is the work per change; frame rate is reported, it depends on the GPU
  expect(r.applyP95).toBeLessThan(16)
})
