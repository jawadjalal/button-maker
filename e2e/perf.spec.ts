import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { store } from './helpers'

/**
 * Three runs of 240 frames each, the pointer on the stage button:
 *   shader, idle        the shader runs, nothing is edited (what the GPU costs)
 *   glass, editing      a slider changes every frame, no shader (what an edit costs)
 *   shader, editing     both at once
 * Per edit we record the main-thread time from the input event to React's commit,
 * and the time to the next frame. We record every frame interval.
 */
async function run(page: Page, design: string, slider: string | null) {
  await store(page).select(design)
  await page.waitForTimeout(400)
  const box = (await page.locator('.bm-stage-zoom button').boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.waitForTimeout(500)
  const handle = slider ? await page.getByRole('slider', { name: slider }).elementHandle() : null
  if (handle) await handle.scrollIntoViewIfNeeded()
  return page.evaluate(async (el) => {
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
        if (el) {
          const input = el as HTMLInputElement
          const min = +input.min
          const max = +input.max
          const t0 = performance.now()
          set.call(input, String(min + ((i % 60) / 60) * (max - min)))
          input.dispatchEvent(new Event('input', { bubbles: true }))
          apply.push(performance.now() - t0)
          requestAnimationFrame((t) => toFrame.push(t - t0))
        }
        requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })
    const q = (a: number[], p: number) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))]! : 0)
    const f = frames.slice(5)
    const r = (n: number) => Math.round(n * 10) / 10
    return {
      edits: apply.length,
      applyP50: r(q(apply, 0.5)),
      applyP95: r(q(apply, 0.95)),
      applyMax: r(apply.length ? Math.max(...apply) : 0),
      toFrameP95: r(q(toFrame, 0.95)),
      fps: r(1000 / (f.reduce((a, b) => a + b, 0) / f.length)),
      frameP95: r(q(f, 0.95)),
      framesOver20ms: f.filter((x) => x > 20).length,
      frames: f.length,
    }
  }, handle)
}

test('editing with a shader running', async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto('/')
  await page.locator('html[data-ready]').waitFor({ state: 'attached' })
  const out = {
    ua: await page.evaluate(() => navigator.userAgent),
    gl: await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl')
      const ext = gl?.getExtension('WEBGL_debug_renderer_info')
      return ext ? String(gl!.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'unknown'
    }),
    shaderIdle: await run(page, 'Liquid metal', null),
    glassEditing: await run(page, 'Glass', 'Blur'),
    shaderEditing: await run(page, 'Liquid metal', 'Flow'),
  }
  mkdirSync('test-results', { recursive: true })
  writeFileSync('test-results/perf.json', JSON.stringify(out, null, 2))
  console.log('perf', JSON.stringify(out))
  // the bar we hold everywhere: an edit's own work fits in one 60 fps frame
  expect(out.glassEditing.applyP95).toBeLessThan(16)
  expect(out.shaderEditing.applyP95).toBeLessThan(16)
})
