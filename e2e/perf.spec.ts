import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

/**
 * A corner drag is the edit people make most: one radius change per frame. For 240 frames
 * we change the radius the way a drag does (one store edit) and record the time from the
 * edit to React's commit (the <style> the canvas reads changes), and every frame interval.
 * Runs: Paper (plain CSS), Glass (backdrop blur), Dither (a WebGL shader running).
 */
type Bm = { edit(r: (d: { shape: { radii: Record<string, number> } }) => void, k?: string): void }

async function run(page: Page, key: string, editing: boolean) {
  await page.keyboard.press(key)
  await page.waitForTimeout(400)
  const b = (await page.locator('.st-frame > button').boundingBox())!
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  await page.waitForTimeout(400)
  return page.evaluate(async (editing) => {
    const bm = (window as unknown as { __bm: Bm }).__bm
    const root = document.querySelector('.st')!
    const apply: number[] = []
    const frames: number[] = []
    let last = performance.now()
    let i = 0
    let t0 = 0
    const mo = new MutationObserver(() => {
      if (t0) apply.push(performance.now() - t0)
      t0 = 0
    })
    mo.observe(root, { subtree: true, childList: true, characterData: true })
    await new Promise<void>((done) => {
      const tick = (now: number) => {
        frames.push(now - last)
        last = now
        if (i++ > 240) return done()
        if (editing) {
          const r = 2 + (i % 40) * 0.5
          t0 = performance.now()
          bm.edit((d) => void (d.shape.radii = { tl: r, tr: r, br: r, bl: r }), 'perf')
        }
        requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })
    mo.disconnect()
    const q = (a: number[], p: number) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))]! : 0)
    const f = frames.slice(5)
    const r = (n: number) => Math.round(n * 10) / 10
    return {
      edits: apply.length,
      applyP50: r(q(apply, 0.5)),
      applyP95: r(q(apply, 0.95)),
      fps: r(1000 / (f.reduce((a, b) => a + b, 0) / f.length)),
      frameP95: r(q(f, 0.95)),
      framesOver20ms: f.filter((x) => x > 20).length,
      frames: f.length,
    }
  }, editing)
}

test('dragging a corner, with and without a shader running', async ({ page }) => {
  test.setTimeout(180_000)
  await page.addInitScript(() => localStorage.clear())
  await page.goto('/')
  await page.locator('html[data-ready]').waitFor({ state: 'attached' })
  const out = {
    ua: await page.evaluate(() => navigator.userAgent),
    gl: await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl')
      const ext = gl?.getExtension('WEBGL_debug_renderer_info')
      return ext ? String(gl!.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'unknown'
    }),
    paperDrag: await run(page, '1', true),
    glassDrag: await run(page, '3', true),
    ditherIdle: await run(page, '4', false),
    ditherDrag: await run(page, '4', true),
  }
  mkdirSync('test-results', { recursive: true })
  writeFileSync('test-results/perf.json', JSON.stringify(out, null, 2))
  console.log('perf', JSON.stringify(out))
  // an edit's own work fits in one 60 fps frame
  expect(out.paperDrag.edits).toBeGreaterThan(200)
  expect(out.paperDrag.applyP95).toBeLessThan(16)
  expect(out.glassDrag.applyP95).toBeLessThan(16)
  expect(out.ditherDrag.applyP95).toBeLessThan(16)
})
