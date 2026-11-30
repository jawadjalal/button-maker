import { describe, expect, it } from 'vitest'
import { compile, slug, pascal, radii, textGround } from '../src/compile/compile'
import { emitCss, emitHtml } from '../src/compile/css'
import { twClasses } from '../src/export/tailwind'
import { PRESETS } from '../src/model/presets'
import { contrast } from '../src/compile/color'

const all = PRESETS.map((p) => p.make())

describe('compile', () => {
  it.each(all.map((d) => [d.name, d] as const))('%s compiles to CSS with every state in order', (_, d) => {
    const c = compile(d, 'x')
    const css = emitCss(c)
    const at = (s: string) => css.indexOf(s)
    expect(at('.x {')).toBeGreaterThan(-1)
    expect(at('.x:hover {')).toBeGreaterThan(at('.x {'))
    expect(at('.x:focus-visible {')).toBeGreaterThan(at('.x:hover {'))
    expect(at('.x:active {')).toBeGreaterThan(at('.x:focus-visible {'))
    expect(at('.x:disabled {')).toBeGreaterThan(at('.x:active {'))
    expect(at('.x[data-loading] {')).toBeGreaterThan(at('.x:disabled {'))
    expect(css).toContain('@media (hover: hover)')
    expect(css).toContain('@media (prefers-reduced-motion: reduce)')
    expect(css).toContain('@property --bm-scale')
    // no NaN or undefined leaks into the output
    expect(css).not.toMatch(/NaN|undefined/)
  })
  it('preview CSS lets the editor pin states', () => {
    const css = emitCss(compile(all[0]!, 'x'), { preview: true })
    expect(css).toContain('.x[data-force="press"]')
    expect(css).not.toContain('@media (hover: hover)')
  })
  it('markup: a real button, names for icon-only, a group for split', () => {
    const paper = compile(all[0]!, 'g')
    expect(emitHtml(paper)).toMatch(/^<button class="g" type="button">/)
    const iconOnly = { ...all[0]!, content: { ...all[0]!.content, layout: 'icon' as const, label: 'Quick action' } }
    expect(emitHtml(compile(iconOnly, 'j'))).toContain('aria-label="Quick action"')
    const split = { ...all[0]!, content: { ...all[0]!.content, layout: 'split' as const } }
    const html = emitHtml(compile(split, 's'))
    expect(html).toContain('role="group"')
    expect(html).toContain('aria-haspopup="menu"')
  })
  it('radii follow the shape', () => {
    const d = all[0]!
    expect(radii({ ...d, shape: { ...d.shape, kind: 'pill', height: 40 } }).tl).toBe(20)
    expect(radii({ ...d, shape: { ...d.shape, kind: 'custom', radii: { tl: 1, tr: 2, br: 3, bl: 4 } } })).toEqual({ tl: 1, tr: 2, br: 3, bl: 4 })
  })
  it('tailwind tokens contain no raw spaces and keep every declaration', () => {
    for (const d of all) {
      const c = compile(d, 'x')
      const cls = twClasses(c, 'root')
      for (const t of cls.split(' ')) expect(t).not.toBe('')
      const count = c.blocks.filter((b) => b.el === 'root').reduce((n, b) => n + b.decls.filter(([p]) => p !== 'content').length, 0)
      // the named group a child-in-state block hangs off is a token with no declaration
      expect(cls.split(' ').filter((t) => t !== 'group/bm').length).toBe(count)
    }
  })
  it('squircle corners compile to corner-shape, round ones do not', () => {
    const d = all[0]!
    const sq = emitCss(compile({ ...d, shape: { ...d.shape, corner: 'squircle' } }, 'x'))
    const rd = emitCss(compile({ ...d, shape: { ...d.shape, corner: 'round' } }, 'x'))
    expect(sq).toContain('corner-shape: squircle')
    expect(rd).not.toContain('corner-shape')
  })
  it('motion stays crisp: every state under 300 ms, press at 0.97', () => {
    for (const d of all) {
      for (const [name, s] of Object.entries(d.states)) {
        expect(s.motion.kind, `${d.name} ${name}`).toBe('ease')
        if (s.motion.kind === 'ease') expect(s.motion.duration, `${d.name} ${name}`).toBeLessThanOrEqual(300)
      }
      expect(d.states.press.look.scale).toBeGreaterThanOrEqual(0.96)
    }
  })
  it('names are safe identifiers', () => {
    expect(slug('Liquid metal!')).toBe('liquid-metal')
    expect(slug('3d')).toBe('button-3d')
    expect(pascal('liquid metal')).toBe('LiquidMetal')
    expect(pascal('3d')).toBe('Button3d')
  })
  it('every preset label passes AA against its own fill colour', () => {
    for (const d of all) {
      if (d.fill.kind === 'glass') continue // glass depends on what is behind it
      // icon-only buttons have no text: the icon is a graphic and needs 3:1
      const need = d.content.layout === 'icon' ? 3 : 4.5
      expect.soft(contrast(d.type.color, textGround(d.fill)), d.name).toBeGreaterThanOrEqual(need)
    }
  })
})
