import type { Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

/** Let every finite animation finish so axe reads settled colours. */
export async function settle(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready
    const finite = document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
    await Promise.all(finite.map((a) => a.finished.catch(() => undefined)))
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  })
}

export async function axe(page: Page, label: string) {
  await settle(page)
  const r = await new AxeBuilder({ page: page as never }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  return r.violations.map((v) => `${label}: ${v.id} (${v.nodes.length}) ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')} :: ${(v.nodes[0]?.failureSummary ?? '').replace(/\s+/g, ' ').slice(0, 300)}`)
}

type Store = {
  get(): { doc: { designs: { id: string; name: string; content: { label: string } }[]; selected: string }; view: Record<string, unknown> }
  select(id: string): void
  view(p: Record<string, unknown>): void
}
export const store = (page: Page) => ({
  select: (name: string) =>
    page.evaluate((n) => {
      const s = (window as unknown as { __bm: Store }).__bm
      s.select(s.get().doc.designs.find((d) => d.name === n)!.id)
    }, name),
  view: (p: Record<string, unknown>) => page.evaluate((v) => (window as unknown as { __bm: Store }).__bm.view(v), p),
})
