import { describe, expect, it } from 'vitest'
import { alignShadows, compile } from '../src/compile/compile'
import { emitCss, emitHtml } from '../src/compile/css'
import { twClasses } from '../src/export/tailwind'
import { sanitizeSvg } from '../src/compile/icons'
import { createStore } from '../src/model/store'
import { PRESETS, SHADOW_PRESETS, layer, material } from '../src/model/presets'
import { validateDoc } from '../src/model/validate'
import { addLayer, applyShadowPreset, differs, editShadows, moveLight, removeLayer, setFill, shadowsIn } from '../src/app/edit'

const make = (id: string) => PRESETS.find((p) => p.id === id)!.make()
const fresh = (id = 'squircle') => {
  const d = material(id as 'squircle')
  return createStore({ designs: [d], selected: d.id })
}

describe('shadow stacks', () => {
  it('every state keeps the same layers, so box-shadow animates', () => {
    const d = make('depth')
    const base = d.depth.shadows
    for (const s of ['hover', 'press'] as const) expect(alignShadows(base, d.states[s].patch.shadows)).toHaveLength(base.length)
    // a state that leaves shadows alone shows rest's stack
    expect(alignShadows(base, null)).toEqual(base)
  })

  it('compiles drop and inner layers, plus the inner rim, into one box-shadow', () => {
    const css = emitCss(compile(make('depth'), 'x'))
    const rest = /\.x \{[^}]*box-shadow: ([^;]+);/.exec(css)![1]!
    expect(rest.match(/inset/g)!.length).toBe(2) // the inner layer and the inner rim
    expect(rest.split(/,(?![^(]*\))/).length).toBe(4)
  })

  it('adding a layer in a state shows it only there; removing it removes it everywhere', () => {
    const st = fresh()
    const n = st.selected().depth.shadows.length
    addLayer(st, 'press', true)
    const d = st.selected()
    expect(d.depth.shadows).toHaveLength(n + 1)
    expect(d.depth.shadows[n]!.opacity).toBe(0)
    expect(shadowsIn(d, 'press')[n]!.opacity).toBeGreaterThan(0)
    expect(shadowsIn(d, 'hover')[n]!.opacity).toBe(0)
    removeLayer(st, n)
    expect(st.selected().depth.shadows).toHaveLength(n)
    expect(shadowsIn(st.selected(), 'press')).toHaveLength(n)
  })

  it('a preset at rest re-derives hover and press; in a state it only changes that state', () => {
    const st = fresh('paper')
    const lifted = SHADOW_PRESETS.find((p) => p.id === 'lifted')!.layers()
    applyShadowPreset(st, 'rest', lifted)
    let d = st.selected()
    expect(d.depth.shadows).toHaveLength(3)
    expect(d.states.press.patch.shadows![1]!.y).toBeLessThan(d.depth.shadows[1]!.y)
    applyShadowPreset(st, 'press', SHADOW_PRESETS.find((p) => p.id === 'pressed')!.layers())
    d = st.selected()
    expect(shadowsIn(d, 'rest').filter((l) => l.opacity > 0)).toHaveLength(3)
    expect(shadowsIn(d, 'press').filter((l) => l.opacity > 0).every((l) => l.inset)).toBe(true)
  })

  it('moving the light turns and stretches every layer in every state', () => {
    const st = fresh()
    const before = st.selected()
    moveLight(st, { x: -120, y: 0 })
    const d = st.selected()
    expect(d.depth.light).toEqual({ x: -120, y: 0 })
    // the light went from above to the left: shadows that fell down now fall right, twice as far
    for (const [i, l] of d.depth.shadows.entries()) {
      const b = before.depth.shadows[i]!
      expect(l.x).toBeCloseTo(b.y * 2, 1)
      expect(Math.abs(l.y)).toBeLessThan(0.05)
    }
    expect(d.states.press.patch.shadows![1]!.x).toBeGreaterThan(0)
  })

  it('one drag is one undo step', () => {
    const st = fresh()
    for (let i = 0; i < 20; i++) editShadows(st, 'rest', (ls) => void (ls[0]!.y = i), 'sh:0:xy')
    expect(st.get().past).toHaveLength(1)
  })
})

describe('states', () => {
  it('a fill set in press changes press only, and the strip shows the diff', () => {
    const st = fresh('paper')
    setFill(st, 'press', '#2244aa')
    const d = st.selected()
    expect(d.states.press.patch.fill).toBe('#2244aa')
    expect(d.fill.color).toBe('#111214')
    expect(differs(d, 'press')).toBe(true)
    expect(differs(d, 'rest')).toBe(false)
    const css = emitCss(compile(d, 'x'))
    expect(css).toMatch(/\.x:active \{[^}]*background-color: #2244aa/)
  })

  it('success swaps the label for a check and the done words; React and Tailwind follow', () => {
    const d = material('paper')
    const c = compile(d, 'x')
    const html = emitHtml(c)
    expect(html).toContain('x__done')
    expect(html).toContain(d.content.doneLabel)
    expect(emitCss(c)).toContain('.x[data-success]')
    // children that change with a state hang off a named Tailwind group
    expect(twClasses(compile(make('depth'), 'x'), 'root').split(' ')).toContain('group/bm')
  })

  it('small motions compile with their keyframes and stop under reduced motion', () => {
    const d = make('depth')
    d.states.press.patch.micro = ['ripple']
    const c = compile(d, 'x')
    expect(c.keyframes).toEqual(expect.arrayContaining(['bm-shine', 'bm-ripple']))
    const css = emitCss(c)
    expect(css).toContain('@keyframes bm-ripple')
    expect(css).toMatch(/\.x:active \.x__ripple \{[^}]*animation: bm-ripple/)
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{\n\.x__ripple/)
    expect(css).toMatch(/\.x:hover \.x__icon \{[^}]*translate/)
  })

  it('loading shows exactly one of spinner, dots or progress', () => {
    for (const m of ['spinner', 'dots', 'progress'] as const) {
      const d = material('paper')
      d.states.loading.patch.micro = [m]
      const html = emitHtml(compile(d, 'x'))
      for (const o of ['spinner', 'dots', 'progress']) expect(html.includes(`x__${o}`)).toBe(o === m)
    }
  })
})

describe('text and icons', () => {
  it('engraved and embossed text get a text-shadow; flat has none', () => {
    const d = material('paper')
    for (const [e, has] of [['none', false], ['shadow', true], ['engraved', true], ['embossed', true]] as const) {
      d.type.effect = e
      expect(/__label \{[^}]*text-shadow/.test(emitCss(compile(d, 'x')))).toBe(has)
    }
  })

  it('pasted SVG keeps the drawing and loses scripts, handlers, links and styles', () => {
    const out = sanitizeSvg(
      '<svg viewBox="0 0 24 24" onload="x()"><script>alert(1)</script><a href="javascript:x()"><path d="M1 1h4" onclick="y()" fill="red" style="fill:url(#a)"/></a><foreignObject><div>hi</div></foreignObject><circle cx="5" cy="5" r="2" fill="url(#g)"/></svg>',
    )
    expect(out).toContain('viewBox="0 0 24 24"')
    expect(out).toContain('<path d="M1 1h4" fill="currentColor"/>')
    expect(out).toContain('<circle cx="5" cy="5" r="2"/>')
    expect(out).not.toMatch(/script|onload|onclick|href|style|foreignObject|<div|url\(/)
  })

  it('a share link with a hostile icon or bad patch is cleaned on the way in', () => {
    const d = material('paper')
    const raw = JSON.parse(JSON.stringify({ designs: [d], selected: d.id }))
    raw.designs[0].content.iconSvg = '<svg><script>x</script><path d="M0 0" onclick="y()"/></svg>'
    raw.designs[0].states.press.patch = { fill: 'red;}body{display:none', text: null, shadows: [{ x: 'a' }], micro: ['ripple', 'evil'] }
    raw.designs[0].depth.shadows = [{ ...layer({ y: 2 }), color: 'url(x)' }]
    const doc = validateDoc(raw)!
    const v = doc.designs[0]!
    expect(v.content.iconSvg).not.toMatch(/script|onclick/)
    expect(v.states.press.patch.fill).toBe(null)
    expect(v.states.press.patch.micro).toEqual(['ripple'])
    expect(v.depth.shadows[0]!.color).toMatch(/^#[0-9a-f]{6}$/)
  })
})
