import type { Design, Fill, ShadowLayer, StateName } from '../model/types'
import { luminance, mix, rgba } from './color'
import { fontByName, fontHref } from './fonts'
import { iconByName, iconPath, iconSvg } from './icons'
import { motionCss } from './spring'
import { defaultParams, fallbackColor, fragmentSource } from '../shaders/library'

/**
 * One compiler, every output. A design compiles to blocks of declarations keyed by
 * element, pseudo-element and state, plus a markup tree. The stage renders exactly this;
 * the CSS, Tailwind, HTML and shadcn exporters only print it in different syntax.
 *
 * A block on the root with a state is that state's selector (`:hover`, `[data-loading]`).
 * A block on a child with a state applies while the root is in that state: the CSS
 * printer writes `.root:hover .child`, the Tailwind printer `group-hover/bm:`.
 */

export type El =
  | 'group'
  | 'root'
  | 'menu'
  | 'shader'
  | 'grain'
  | 'light'
  | 'shine'
  | 'ripple'
  | 'progress'
  | 'spinner'
  | 'dots'
  | 'dot1'
  | 'dot2'
  | 'dot3'
  | 'done'
  | 'check'
  | 'icon'
  | 'label'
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
  /** The class name; exporters use a friendly one, the stage a unique one. */
  name: string
  blocks: Block[]
  tree: MarkupNode
  shader: null | { id: string; frag: string; uniforms: Record<string, number | string> }
  font: { family: string; href: string | null }
  /** The @keyframes this button uses, beyond the spinner's. */
  keyframes: string[]
}

export const CASCADE: Exclude<StateName, 'rest'>[] = ['hover', 'focus', 'press', 'disabled', 'loading', 'success']

/** Registered so they interpolate: states change these, and every part reads them. */
export const STATE_VARS = [
  ['--bm-scale', 1],
  ['--bm-y', 0],
  ['--bm-bright', 1],
  ['--bm-light', 0],
  ['--bm-opacity', 1],
  ['--bm-shader', 0],
  ['--bm-ring', 0],
  ['--bm-busy', 0],
  ['--bm-hide', 0],
  ['--bm-done', 0],
] as const

export const PROPERTY_CSS = STATE_VARS.map(
  ([name, init]) => `@property ${name} { syntax: "<number>"; inherits: true; initial-value: ${init}; }`,
).join('\n')

export const SPIN_KEYFRAMES = '@keyframes bm-spin { to { transform: rotate(360deg); } }'

/** Keyframes for the small motions, by name. Exporters print the ones a button uses. */
export const KEYFRAMES: Record<string, string> = {
  'bm-dot': '@keyframes bm-dot { 0%, 80%, 100% { opacity: 0.25; transform: translateY(0); } 40% { opacity: 1; transform: translateY(-25%); } }',
  'bm-progress': '@keyframes bm-progress { from { transform: translateX(-100%); } to { transform: translateX(100%); } }',
  'bm-shine': '@keyframes bm-shine { from { background-position: 130% 0; } to { background-position: -30% 0; } }',
  'bm-ripple':
    '@keyframes bm-ripple { from { opacity: 1; clip-path: circle(0% at var(--bm-px, 50%) var(--bm-py, 50%)); } to { opacity: 0; clip-path: circle(140% at var(--bm-px, 50%) var(--bm-py, 50%)); } }',
}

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

/** The single colour that stands for a fill: used for fallbacks and the prompt. */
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
      const stops = [...f.gradient.stops].sort((a, b) => a.at - b.at).map((s) => `${s.color} ${num(s.at * 100)}%`).join(', ')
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

/** A state's layers lined up with the rest layers, so every state has the same stack and it animates. */
export function alignShadows(base: ShadowLayer[], patch: ShadowLayer[] | null): ShadowLayer[] {
  if (!patch) return base
  return base.map((b, i) => {
    const p = patch[i]
    return p ? { ...p, inset: b.inset } : b
  })
}

function shadowValue(d: Design, layers: ShadowLayer[]): string {
  const parts = layers.map((l) => `${l.inset ? 'inset ' : ''}${px(l.x)} ${px(l.y)} ${px(l.blur)} ${px(l.spread)} ${rgba(l.color, l.opacity)}`)
  const ir = d.border.innerRim
  if (ir.opacity > 0) parts.push(`inset 0 0 0 1px ${rgba(ir.color, ir.opacity)}`)
  return parts.length ? parts.join(', ') : 'none'
}

export function textShadow(d: Design): string | null {
  switch (d.type.effect) {
    case 'shadow':
      return '0 1px 2px rgb(0 0 0 / 0.35)'
    case 'engraved':
      // Cut into the surface, lit from above: the top lip of the cut falls into shade and the
      // bottom lip catches light. Light text sits on a dark surface, so the shade leads there;
      // on a light surface the light lip leads. Each lip is one device pixel on a 2x screen.
      return luminance(d.type.color) > 0.5
        ? '0 -0.5px 0 rgb(0 0 0 / 0.5), 0 0.5px 0 rgb(255 255 255 / 0.05)'
        : '0 0.5px 0 rgb(255 255 255 / 0.6), 0 -0.5px 0 rgb(0 0 0 / 0.06)'
    case 'embossed':
      return '0 -1px 0 rgb(255 255 255 / 0.25), 0 1px 1px rgb(0 0 0 / 0.4)'
    default:
      return null
  }
}

const has = (d: Design, s: StateName, m: Design['states']['rest']['patch']['micro'][number]) => d.states[s].patch.micro.includes(m)

/** Which loading motion is on, if any: one of spinner, dots, progress. */
export function loadingMicro(d: Design): 'spinner' | 'dots' | 'progress' | null {
  const m = d.states.loading.patch.micro
  return m.includes('dots') ? 'dots' : m.includes('progress') ? 'progress' : m.includes('spinner') ? 'spinner' : null
}

function stateDecls(d: Design, s: StateName): Decl[] {
  const { look, motion, patch } = d.states[s]
  const m = motionCss(motion)
  const lm = loadingMicro(d)
  const decls: Decl[] = [
    ['--bm-scale', num(look.scale)],
    ['--bm-y', num(look.y)],
    ['--bm-bright', num(look.brightness)],
    ['--bm-light', num(look.light)],
    ['--bm-opacity', num(look.opacity)],
    ['--bm-shader', num(look.shader)],
    ['--bm-ring', num(look.ring)],
    ['--bm-busy', s === 'loading' ? '1' : '0'],
    ['--bm-hide', (s === 'loading' && (lm === 'spinner' || lm === 'dots')) || s === 'success' ? '1' : '0'],
    ['--bm-done', s === 'success' ? '1' : '0'],
    ['transition-duration', `${m.duration}ms`],
    ['transition-timing-function', m.easing],
  ]
  if (s !== 'rest') {
    if (patch.shadows) decls.push(['box-shadow', shadowValue(d, alignShadows(d.depth.shadows, patch.shadows))])
    if (patch.fill && d.fill.kind === 'solid') decls.push(['background-color', patch.fill])
    if (patch.fill && d.fill.kind === 'glass') decls.push(['background-color', rgba(patch.fill, d.fill.glass.opacity)])
    if (patch.text) decls.push(['color', patch.text])
  }
  return decls
}

export function compile(d: Design, name: string): Compiled {
  const r = radii(d)
  const h = d.shape.height
  const iconOnly = d.content.layout === 'icon'
  const hasIcon = d.content.layout !== 'label' && !!d.content.icon && (d.content.icon !== 'custom' || !!d.content.iconSvg)
  const hasLabel = d.content.layout !== 'icon'
  const font = fontByName(d.type.font)
  const squircle = d.shape.kind === 'squircle' || d.shape.corner === 'squircle'
  const shaderOn = d.fill.kind === 'shader'
  const bw = d.border.width
  const blocks: Block[] = []
  const keyframes: string[] = []
  const lm = loadingMicro(d)
  const shine = has(d, 'hover', 'shine')
  const ripple = has(d, 'press', 'ripple')
  const nudge = has(d, 'hover', 'nudge') && hasIcon
  const done = has(d, 'success', 'check') || !!d.content.doneLabel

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
    ['box-shadow', shadowValue(d, d.depth.shadows)],
    ['transition-property', [...STATE_VARS.map(([n]) => n), 'box-shadow', 'background-color', 'color'].join(', ')],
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
  if (shine) {
    keyframes.push('bm-shine')
    blocks.push(
      layer('shine', [
        ['background-image', 'linear-gradient(105deg, rgb(255 255 255 / 0) 38%, rgb(255 255 255 / 0.32) 50%, rgb(255 255 255 / 0) 62%)'],
        ['background-size', '250% 100%'],
        ['background-position', '130% 0'],
        ['background-repeat', 'no-repeat'],
        ['z-index', '2'],
      ]),
    )
    blocks.push({ el: 'shine', state: 'hover', decls: [['animation', 'bm-shine 750ms cubic-bezier(0.2, 0, 0, 1) both']] })
    blocks.push({ el: 'shine', reduce: true, decls: [['animation', 'none']] })
  }
  if (ripple) {
    keyframes.push('bm-ripple')
    blocks.push(layer('ripple', [['background', 'color-mix(in srgb, currentColor 24%, transparent)'], ['opacity', '0'], ['z-index', '2']]))
    blocks.push({ el: 'ripple', state: 'press', decls: [['animation', 'bm-ripple 520ms cubic-bezier(0.2, 0, 0, 1) both']] })
    blocks.push({ el: 'ripple', reduce: true, decls: [['animation', 'none']] })
  }
  if (lm === 'progress') {
    keyframes.push('bm-progress')
    blocks.push(
      layer('progress', [
        ['overflow', 'hidden'],
        ['background-image', 'linear-gradient(90deg, transparent, color-mix(in srgb, currentColor 22%, transparent), transparent)'],
        ['opacity', 'var(--bm-busy)'],
        ['animation', 'bm-progress 1.1s cubic-bezier(0.4, 0, 0.2, 1) infinite'],
        ['z-index', '2'],
      ]),
    )
    blocks.push({ el: 'progress', reduce: true, decls: [['animation', 'none']] })
  }
  const spin = Math.round(d.type.size * 1.15)
  if (lm === 'spinner') {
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
    blocks.push({ el: 'spinner', reduce: true, decls: [['animation', 'none']] })
  }
  if (lm === 'dots') {
    keyframes.push('bm-dot')
    const dot = Math.max(4, Math.round(d.type.size * 0.32))
    blocks.push({
      el: 'dots',
      decls: [
        ['position', 'absolute'],
        ['inset', '0'],
        ['display', 'flex'],
        ['align-items', 'center'],
        ['justify-content', 'center'],
        ['gap', px(dot * 0.8)],
        ['opacity', 'var(--bm-busy)'],
        ['pointer-events', 'none'],
        ['z-index', '3'],
      ],
    })
    for (const [i, el] of (['dot1', 'dot2', 'dot3'] as const).entries()) {
      blocks.push({
        el,
        decls: [
          ['width', px(dot)],
          ['height', px(dot)],
          ['border-radius', '50%'],
          ['background-color', 'currentColor'],
          ['animation', `bm-dot 1s ease-in-out ${i * 150}ms infinite`],
        ],
      })
      blocks.push({ el, reduce: true, decls: [['animation', 'none']] })
    }
  }
  if (done) {
    blocks.push({
      el: 'done',
      decls: [
        ['position', 'absolute'],
        ['inset', '0'],
        ['display', 'flex'],
        ['align-items', 'center'],
        ['justify-content', 'center'],
        ['gap', px(Math.max(4, d.shape.gap))],
        ['opacity', 'var(--bm-done)'],
        ['scale', 'calc(0.85 + 0.15 * var(--bm-done))'],
        ['pointer-events', 'none'],
        ['z-index', '3'],
      ],
    })
    if (has(d, 'success', 'check')) {
      blocks.push({ el: 'check', decls: [['display', 'block'], ['flex', 'none'], ['width', px(d.icon.size)], ['height', px(d.icon.size)]] })
    }
  }
  const content: Decl[] = [
    ['position', 'relative'],
    ['z-index', '3'],
    ['opacity', 'calc(1 - var(--bm-hide))'],
  ]
  if (hasIcon) {
    const iconDecls: Decl[] = [['display', 'block'], ['flex', 'none'], ['width', px(d.icon.size)], ['height', px(d.icon.size)], ...content]
    if (nudge) iconDecls.push(['transition', 'translate 180ms cubic-bezier(0.2, 0, 0, 1)'])
    blocks.push({ el: 'icon', decls: iconDecls })
    if (nudge) {
      const dx = d.content.iconSide === 'start' ? -3 : 3
      blocks.push({ el: 'icon', state: 'hover', decls: [['translate', `${dx}px 0`]] })
      blocks.push({ el: 'icon', reduce: true, decls: [['transition', 'none']] })
    }
  }
  if (hasLabel) {
    const ts = textShadow(d)
    blocks.push({ el: 'label', decls: ts ? [...content, ['text-shadow', ts]] : content })
  }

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

  // markup
  const aria = { 'aria-hidden': 'true' }
  const kids = (main: boolean): (MarkupNode | string)[] => {
    const out: (MarkupNode | string)[] = []
    if (shaderOn) out.push({ tag: 'canvas', el: 'shader', attrs: { ...aria }, children: [] })
    if (d.fill.noise > 0) out.push({ tag: 'span', el: 'grain', attrs: { ...aria }, children: [] })
    if (d.border.pointerLight > 0) out.push({ tag: 'span', el: 'light', attrs: { ...aria }, children: [] })
    if (!main) {
      out.push({ tag: 'span', el: 'icon', attrs: { ...aria }, children: [], svg: iconSvg(d.content.splitIcon, d.icon.stroke) })
      return out
    }
    if (shine) out.push({ tag: 'span', el: 'shine', attrs: { ...aria }, children: [] })
    if (ripple) out.push({ tag: 'span', el: 'ripple', attrs: { ...aria }, children: [] })
    if (lm === 'progress') out.push({ tag: 'span', el: 'progress', attrs: { ...aria }, children: [] })
    if (lm === 'spinner') out.push({ tag: 'span', el: 'spinner', attrs: { ...aria }, children: [] })
    if (lm === 'dots') {
      out.push({
        tag: 'span',
        el: 'dots',
        attrs: { ...aria },
        children: (['dot1', 'dot2', 'dot3'] as const).map((el) => ({ tag: 'span', el, attrs: {}, children: [] })),
      })
    }
    if (done) {
      const doneKids: (MarkupNode | string)[] = []
      if (has(d, 'success', 'check')) doneKids.push({ tag: 'span', el: 'check', attrs: {}, children: [], svg: iconSvg('check') })
      if (d.content.doneLabel && !iconOnly) doneKids.push(d.content.doneLabel)
      out.push({ tag: 'span', el: 'done', attrs: { ...aria }, children: doneKids })
    }
    const icon: MarkupNode | null = hasIcon
      ? { tag: 'span', el: 'icon', attrs: { ...aria }, children: [], svg: iconSvg(d.content.icon, d.icon.stroke, d.content.iconSvg) }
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

  return { name, blocks, tree, shader, font: { family: font.name, href: fontHref(font.name) }, keyframes }
}

/** The pixel path of a named icon, for printers that write their own <svg>. */
export function namedIconPath(name: string): string | null {
  const i = iconByName(name)
  return i ? iconPath(i) : null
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
