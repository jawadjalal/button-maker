import type { Design, Fill, StateName } from '../model/types'
import { mix, rgba } from './color'
import { fontByName, fontHref } from './fonts'
import { iconSvg } from './icons'
import { motionCss } from './spring'
import { defaultParams, fallbackColor, fragmentSource } from '../shaders/library'

/**
 * One compiler, every output. A design compiles to blocks of declarations keyed by
 * element, pseudo-element and state, plus a markup tree. The canvas renders exactly this;
 * the CSS, Tailwind, HTML and shadcn exporters only print it in different syntax.
 */

export type El = 'group' | 'root' | 'menu' | 'shader' | 'grain' | 'light' | 'spinner' | 'icon' | 'label'
export type Decl = [prop: string, value: string]

export interface Block {
  el: El
  pseudo?: 'before' | 'after'
  state?: StateName
  reduce?: boolean
  decls: Decl[]
}

export interface MarkupNode {
  tag: string
  el: El
  attrs: Record<string, string>
  children: (MarkupNode | string)[]
  /** Raw SVG for icons. */
  svg?: string
}

export interface Compiled {
  /** The class name; exporters use a friendly one, the canvas a unique one. */
  name: string
  blocks: Block[]
  tree: MarkupNode
  shader: null | { id: string; frag: string; uniforms: Record<string, number | string> }
  font: { family: string; href: string | null }
}

export const CASCADE: Exclude<StateName, 'rest'>[] = ['hover', 'focus', 'press', 'disabled', 'loading']

/** Registered so they interpolate: states only change these, and every part reads them. */
export const STATE_VARS = [
  ['--bm-scale', 1],
  ['--bm-y', 0],
  ['--bm-bright', 1],
  ['--bm-light', 0],
  ['--bm-lift', 1],
  ['--bm-opacity', 1],
  ['--bm-shader', 0],
  ['--bm-ring', 0],
  ['--bm-busy', 0],
] as const

export const PROPERTY_CSS = STATE_VARS.map(
  ([name, init]) => `@property ${name} { syntax: "<number>"; inherits: true; initial-value: ${init}; }`,
).join('\n')

export const SPIN_KEYFRAMES = '@keyframes bm-spin { to { transform: rotate(360deg); } }'

const px = (n: number) => `${+n.toFixed(2)}px`
const num = (n: number) => `${+n.toFixed(3)}`

export function radii(d: Design): { tl: number; tr: number; br: number; bl: number } {
  const h = d.shape.height
  switch (d.shape.kind) {
    case 'pill':
      return { tl: h / 2, tr: h / 2, br: h / 2, bl: h / 2 }
    case 'squircle': {
      const r = Math.round(h * 0.36)
      return { tl: r, tr: r, br: r, bl: r }
    }
    case 'rounded': {
      const r = Math.round(h * 0.2)
      return { tl: r, tr: r, br: r, bl: r }
    }
    case 'square':
      return { tl: 3, tr: 3, br: 3, bl: 3 }
    default:
      return d.shape.radii
  }
}

/** The colour text sits on: the middle of a gradient, the fill otherwise. */
export function textGround(f: Fill): string {
  if (f.kind !== 'gradient' || f.gradient.stops.length < 2) return fillColor(f)
  const stops = [...f.gradient.stops].sort((a, b) => a.at - b.at)
  const hi = stops.find((s) => s.at >= 0.5) ?? stops[stops.length - 1]!
  const lo = [...stops].reverse().find((s) => s.at <= 0.5) ?? stops[0]!
  const t = hi.at === lo.at ? 0 : (0.5 - lo.at) / (hi.at - lo.at)
  return mix(lo.color, hi.color, t)
}

/** The single colour that stands for a fill: used for bloom, fallbacks and the prompt. */
export function fillColor(f: Fill): string {
  switch (f.kind) {
    case 'solid':
      return f.color
    case 'gradient':
      return f.gradient.stops[0]?.color ?? f.color
    case 'glass':
      return f.glass.tint
    case 'shader':
      return fallbackColor(f.shader.id, f.shader.params)
  }
}

export function noiseUrl(): string {
  const svg =
    "<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/><feComponentTransfer><feFuncA type='table' tableValues='1 1'/></feComponentTransfer></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>"
  const b64 = typeof btoa === 'function' ? btoa(svg) : Buffer.from(svg).toString('base64')
  return `url(data:image/svg+xml;base64,${b64})`
}

function background(d: Design): Decl[] {
  const f = d.fill
  switch (f.kind) {
    case 'solid':
      return [['background-color', f.color]]
    case 'gradient': {
      const stops = f.gradient.stops.map((s) => `${s.color} ${num(s.at * 100)}%`).join(', ')
      return [
        ['background-color', f.gradient.stops[0]?.color ?? f.color],
        ['background-image', `linear-gradient(${num(f.gradient.angle)}deg, ${stops})`],
      ]
    }
    case 'glass': {
      const g = f.glass
      const filter = `blur(${px(g.blur)}) saturate(${num(g.saturate)})`
      return [
        ['background-color', rgba(g.tint, g.opacity)],
        ['backdrop-filter', filter],
        ['-webkit-backdrop-filter', filter],
      ]
    }
    case 'shader':
      return [['background-color', fillColor(f)]]
  }
}

function shadow(d: Design): string {
  const s = d.depth.shadow
  const sc = d.depth.shadowColor
  const L = 'var(--bm-lift)'
  const layers: string[] = []
  if (s > 0) {
    layers.push(`0 calc(1px * ${L}) calc(2px * ${L}) ${rgba(sc, 0.12 * s)}`)
    layers.push(`0 calc(4px * ${L}) calc(10px * ${L}) calc(-2px * ${L}) ${rgba(sc, 0.16 * s)}`)
    layers.push(`0 calc(12px * ${L}) calc(28px * ${L}) calc(-8px * ${L}) ${rgba(sc, 0.24 * s)}`)
  }
  if (d.depth.bloom > 0) layers.push(`0 calc(8px * ${L}) calc(26px * ${L}) -4px ${rgba(fillColor(d.fill), 0.6 * d.depth.bloom)}`)
  if (d.depth.inset > 0) {
    const i = d.depth.inset
    layers.push(`inset 0 ${px(-1 - 2 * i)} ${px(2 + 3 * i)} ${rgba('#000000', 0.2 * i)}`)
    layers.push(`inset 0 1px 0 ${rgba('#ffffff', 0.4 * i)}`)
  }
  return layers.length ? layers.join(', ') : 'none'
}

function stateDecls(d: Design, s: StateName): Decl[] {
  const { look, motion } = d.states[s]
  const m = motionCss(motion)
  return [
    ['--bm-scale', num(look.scale)],
    ['--bm-y', num(look.y)],
    ['--bm-bright', num(look.brightness)],
    ['--bm-light', num(look.light)],
    ['--bm-lift', num(look.lift)],
    ['--bm-opacity', num(look.opacity)],
    ['--bm-shader', num(look.shader)],
    ['--bm-ring', num(look.ring)],
    ['--bm-busy', s === 'loading' ? '1' : '0'],
    ['transition-duration', `${m.duration}ms`],
    ['transition-timing-function', m.easing],
  ]
}

export function compile(d: Design, name: string): Compiled {
  const r = radii(d)
  const h = d.shape.height
  const iconOnly = d.content.layout === 'icon'
  const hasIcon = d.content.layout !== 'label' && !!d.content.icon
  const hasLabel = d.content.layout !== 'icon'
  const font = fontByName(d.type.font)
  const squircle = d.shape.kind === 'squircle' || d.shape.corner === 'squircle'
  const shaderOn = d.fill.kind === 'shader'
  const bw = d.border.width
  const blocks: Block[] = []

  const root: Decl[] = [
    ['appearance', 'none'],
    ['margin', '0'],
    ['position', 'relative'],
    ['isolation', 'isolate'],
    ['display', 'inline-flex'],
    ['align-items', 'center'],
    ['justify-content', 'center'],
    ['gap', px(d.shape.gap)],
    ['box-sizing', 'border-box'],
    ['height', px(h)],
  ]
  if (iconOnly) root.push(['width', px(h)], ['padding', '0'])
  else {
    root.push(['padding', `0 ${px(d.shape.padX)}`])
    if (d.shape.width > 0) root.push(['width', px(d.shape.width)])
  }
  root.push(
    ['border', bw > 0 ? `${px(bw)} solid ${d.border.color}` : '0'],
    ['border-radius', `${px(r.tl)} ${px(r.tr)} ${px(r.br)} ${px(r.bl)}`],
  )
  if (squircle) root.push(['corner-shape', 'squircle'])
  root.push(
    ...background(d),
    ['color', d.type.color],
    ['font-family', font.stack],
    ['font-size', px(d.type.size)],
    ['font-weight', String(d.type.weight)],
    ['letter-spacing', `${num(d.type.tracking)}em`],
    ['line-height', '1'],
    ['white-space', 'nowrap'],
  )
  if (d.type.case !== 'none') {
    root.push(['text-transform', { lower: 'lowercase', upper: 'uppercase', title: 'capitalize' }[d.type.case]])
  }
  root.push(
    ['cursor', 'pointer'],
    ['user-select', 'none'],
    ['-webkit-tap-highlight-color', 'transparent'],
    ['touch-action', 'manipulation'],
    ['outline', `2px solid color-mix(in srgb, ${d.type.color} calc(var(--bm-ring) * 100%), transparent)`],
    ['outline-offset', '3px'],
    ['scale', 'var(--bm-scale)'],
    ['translate', '0 calc(var(--bm-y) * 1px)'],
    ['filter', 'brightness(var(--bm-bright))'],
    ['opacity', 'var(--bm-opacity)'],
    ['box-shadow', shadow(d)],
    ['transition-property', STATE_VARS.map(([n]) => n).join(', ')],
    ...stateDecls(d, 'rest'),
  )
  blocks.push({ el: 'root', decls: root })

  if (d.border.rim > 0) {
    const lc = d.border.lightColor
    const k = d.border.rim
    blocks.push({
      el: 'root',
      pseudo: 'before',
      decls: [
        ['content', '""'],
        ['position', 'absolute'],
        ['inset', bw > 0 ? px(-bw) : '0'],
        ['border-radius', 'inherit'],
        ...(squircle ? ([['corner-shape', 'squircle']] as Decl[]) : []),
        ['padding', px(Math.max(1, bw))],
        ['background', `linear-gradient(180deg, ${rgba(lc, 0.95 * k)}, ${rgba(lc, 0.1 * k)} 42%, ${rgba(lc, 0.06 * k)} 70%, ${rgba(lc, 0.4 * k)})`],
        // longhands only: in Tailwind each is its own class, and a `mask` shorthand
        // sorted after `mask-composite` would reset it
        ['mask-image', 'linear-gradient(#000 0 0), linear-gradient(#000 0 0)'],
        ['mask-clip', 'content-box, border-box'],
        ['mask-composite', 'exclude'],
        ['pointer-events', 'none'],
        ['z-index', '2'],
      ],
    })
  }
  if (d.border.sheen > 0) {
    const k = d.border.sheen
    const w = '#ffffff'
    blocks.push({
      el: 'root',
      pseudo: 'after',
      decls: [
        ['content', '""'],
        ['position', 'absolute'],
        ['inset', '0'],
        ['border-radius', 'inherit'],
        ...(squircle ? ([['corner-shape', 'squircle']] as Decl[]) : []),
        [
          'background-image',
          `linear-gradient(180deg, ${rgba(w, 0.5 * k)} 0%, ${rgba(w, 0.16 * k)} 44%, ${rgba(w, 0)} 52%, ${rgba(w, 0)} 80%, ${rgba(w, 0.14 * k)} 100%)`,
        ],
        ['pointer-events', 'none'],
        ['z-index', '1'],
      ],
    })
  }

  const layer = (el: El, extra: Decl[]): Block => ({
    el,
    decls: [
      ['position', 'absolute'],
      ['inset', '0'],
      ['border-radius', 'inherit'],
      ...(squircle ? ([['corner-shape', 'squircle']] as Decl[]) : []),
      ['pointer-events', 'none'],
      ...extra,
    ],
  })

  if (shaderOn) blocks.push(layer('shader', [['width', '100%'], ['height', '100%'], ['z-index', '0']]))
  if (d.fill.noise > 0) {
    blocks.push(
      layer('grain', [
        ['background-image', noiseUrl()],
        ['background-size', '160px 160px'],
        ['mix-blend-mode', 'overlay'],
        ['opacity', num(d.fill.noise)],
        ['z-index', '1'],
      ]),
    )
  }
  if (d.border.pointerLight > 0) {
    const lc = d.border.lightColor
    blocks.push(
      layer('light', [
        ['background', `radial-gradient(circle ${px(h * 1.5)} at var(--bm-px, 50%) var(--bm-py, 0%), ${rgba(lc, 0.55)}, ${rgba(lc, 0)})`],
        ['opacity', `calc(var(--bm-light) * ${num(d.border.pointerLight)})`],
        ['z-index', '1'],
      ]),
    )
  }
  const spin = Math.round(d.type.size * 1.15)
  blocks.push({
    el: 'spinner',
    decls: [
      ['position', 'absolute'],
      ['inset', '0'],
      ['margin', 'auto'],
      ['width', px(spin)],
      ['height', px(spin)],
      ['border-radius', '50%'],
      ['background', 'conic-gradient(from 90deg, transparent 12%, currentColor)'],
      ['mask-image', `radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1.5px))`],
      ['opacity', 'var(--bm-busy)'],
      ['animation', '@spin'],
      ['pointer-events', 'none'],
      ['z-index', '3'],
    ],
  })
  const content: Decl[] = [
    ['position', 'relative'],
    ['z-index', '3'],
    ['opacity', 'calc(1 - var(--bm-busy))'],
  ]
  if (hasIcon) {
    blocks.push({
      el: 'icon',
      decls: [['display', 'block'], ['flex', 'none'], ['width', px(d.icon.size)], ['height', px(d.icon.size)], ...content],
    })
  }
  if (hasLabel) blocks.push({ el: 'label', decls: content })

  if (d.content.layout === 'split') {
    const inner = Math.min(3, r.tr)
    blocks.push({
      el: 'group',
      decls: [['display', 'inline-flex'], ['align-items', 'stretch'], ['gap', '2px']],
    })
    // the main half keeps the outer corners; the menu half is square-ish and narrow
    const rootBlock = blocks[0]!
    rootBlock.decls = rootBlock.decls.map(([p, v]) =>
      p === 'border-radius' ? [p, `${px(r.tl)} ${px(inner)} ${px(inner)} ${px(r.bl)}`] : [p, v],
    )
    blocks.push({
      el: 'menu',
      decls: [
        ['width', px(Math.round(h * 0.92))],
        ['padding', '0'],
        ['border-radius', `${px(inner)} ${px(r.tr)} ${px(r.br)} ${px(inner)}`],
      ],
    })
  }

  // cascade order, later wins: the same order Tailwind v4 sorts its variants in
  for (const s of CASCADE) {
    const decls = stateDecls(d, s)
    if (s === 'disabled') decls.push(['cursor', 'not-allowed'])
    if (s === 'loading') decls.push(['cursor', 'progress'])
    blocks.push({ el: 'root', state: s, decls })
  }
  blocks.push({
    el: 'root',
    reduce: true,
    decls: [['transition-duration', '0s']],
  })
  blocks.push({ el: 'spinner', reduce: true, decls: [['animation', 'none']] })

  // markup
  const kids = (main: boolean): (MarkupNode | string)[] => {
    const out: (MarkupNode | string)[] = []
    if (shaderOn) out.push({ tag: 'canvas', el: 'shader', attrs: { 'aria-hidden': 'true' }, children: [] })
    if (d.fill.noise > 0) out.push({ tag: 'span', el: 'grain', attrs: { 'aria-hidden': 'true' }, children: [] })
    if (d.border.pointerLight > 0) out.push({ tag: 'span', el: 'light', attrs: { 'aria-hidden': 'true' }, children: [] })
    if (!main) {
      out.push({ tag: 'span', el: 'icon', attrs: { 'aria-hidden': 'true' }, children: [], svg: iconSvg(d.content.splitIcon, d.icon.stroke) })
      return out
    }
    out.push({ tag: 'span', el: 'spinner', attrs: { 'aria-hidden': 'true' }, children: [] })
    const icon: MarkupNode | null = hasIcon
      ? { tag: 'span', el: 'icon', attrs: { 'aria-hidden': 'true' }, children: [], svg: iconSvg(d.content.icon, d.icon.stroke) }
      : null
    if (icon && d.content.iconSide === 'start') out.push(icon)
    if (hasLabel) out.push({ tag: 'span', el: 'label', attrs: {}, children: [d.content.label] })
    if (icon && d.content.iconSide === 'end') out.push(icon)
    return out
  }
  const mainAttrs: Record<string, string> = { type: 'button' }
  if (iconOnly) mainAttrs['aria-label'] = d.content.label
  const main: MarkupNode = { tag: 'button', el: 'root', attrs: mainAttrs, children: kids(true) }
  let tree = main
  if (d.content.layout === 'split') {
    const menu: MarkupNode = {
      tag: 'button',
      el: 'menu',
      attrs: { type: 'button', 'aria-label': 'More options', 'aria-haspopup': 'menu' },
      children: kids(false),
    }
    tree = { tag: 'div', el: 'group', attrs: { role: 'group' }, children: [main, menu] }
  }

  const shader = shaderOn
    ? {
        id: d.fill.shader.id,
        frag: fragmentSource(d.fill.shader.id),
        uniforms: { ...defaultParams(d.fill.shader.id), ...d.fill.shader.params },
      }
    : null

  return { name, blocks, tree, shader, font: { family: font.name, href: fontHref(font.name) } }
}

/** Kebab-case component class name from a design name. */
export function slug(name: string): string {
  const s = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return /^[a-z]/.test(s) ? s : `button-${s || 'x'}`
}

/** PascalCase component name. */
export function pascal(name: string): string {
  const p = slug(name)
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('')
  return /^[A-Z]/.test(p) ? p : `Button${p}`
}
