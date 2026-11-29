import type { Design, Ground, Motion, ShadowLayer, StateLook, StateName, StatePatch, States } from './types'
import { STATE_NAMES } from './types'
import { defaultParams } from '../shaders/library'
import { sanitizeSvg } from '../compile/icons'

/**
 * Four materials, each a starting point. A design is one of them plus your edits: the
 * shape you dragged, the label you typed, the shadows you lit, the states you shaped.
 * Switching material keeps the label, the icon and, once you have shaped it, the shape.
 */

export type MaterialId = 'paper' | 'squircle' | 'glass' | 'dither'
export const MATERIALS: { id: MaterialId; name: string }[] = [
  { id: 'paper', name: 'Paper' },
  { id: 'squircle', name: 'Squircle' },
  { id: 'glass', name: 'Glass' },
  { id: 'dither', name: 'Dither' },
]

export type SizeId = 's' | 'm' | 'l'
export const SIZES: Record<SizeId, { height: number; padX: number; font: number }> = {
  s: { height: 32, padX: 12, font: 13 },
  m: { height: 40, padX: 15, font: 14 },
  l: { height: 48, padX: 20, font: 16 },
}

export const ease = (duration: number, curve: [number, number, number, number] = [0.2, 0, 0, 1]): Motion => ({ kind: 'ease', curve, duration })
export const spring = (stiffness: number, damping: number, mass = 1): Motion => ({ kind: 'spring', stiffness, damping, mass })

/** How a transition feels, in four words. Each sets every state's motion at once. */
export const FEELS: { id: string; name: string; motion: (s: StateName) => Motion }[] = [
  { id: 'snappy', name: 'Snappy', motion: (s) => ease(s === 'press' ? 110 : s === 'rest' ? 180 : 140, [0.2, 0, 0, 1]) },
  { id: 'soft', name: 'Soft', motion: (s) => ease(s === 'press' ? 200 : 260, [0.4, 0, 0.2, 1]) },
  { id: 'springy', name: 'Springy', motion: (s) => (s === 'press' ? spring(700, 30) : spring(420, 20)) },
  { id: 'heavy', name: 'Heavy', motion: (s) => (s === 'press' ? spring(500, 40, 1.6) : spring(240, 28, 1.5)) },
]

const look = (l: Partial<StateLook>): StateLook => ({
  scale: 1,
  y: 0,
  brightness: 1,
  light: 0,
  lift: 1,
  opacity: 1,
  shader: 0,
  ring: 0,
  ...l,
})

export const emptyPatch = (micro: StatePatch['micro'] = []): StatePatch => ({ shadows: null, fill: null, text: null, micro })

/**
 * Crisp UI motion: nothing over 300 ms. The press is scale 0.97 over 160 ms by default;
 * the release is a touch slower so it settles.
 */
export function feelStates(depth = 0.97, ms = 160, hoverBright = 1.06): States {
  const release = Math.min(300, Math.round(ms * 1.4))
  // the press keeps a little of the hover light on dark fills and dims light fills a touch more
  const pressBright = hoverBright >= 1 ? 1 + (hoverBright - 1) * 0.3 : hoverBright - 0.03
  return {
    rest: { look: look({}), motion: ease(release), patch: emptyPatch() },
    hover: { look: look({ brightness: hoverBright, light: 1, shader: 1 }), motion: ease(150), patch: emptyPatch() },
    press: { look: look({ scale: depth, brightness: +pressBright.toFixed(3), light: 0.7, shader: 1.3 }), motion: ease(ms, [0.3, 0, 0.2, 1]), patch: emptyPatch() },
    focus: { look: look({ brightness: hoverBright, light: 0.8, shader: 0.6 }), motion: ease(150), patch: emptyPatch() },
    loading: { look: look({ light: 0.2, shader: 0.4 }), motion: ease(200), patch: emptyPatch(['spinner']) },
    success: { look: look({}), motion: ease(220), patch: emptyPatch(['check']) },
    disabled: { look: look({ opacity: 0.4 }), motion: ease(150), patch: emptyPatch() },
  }
}

// ---- shadows

export const layer = (l: Partial<ShadowLayer>): ShadowLayer => ({ inset: false, x: 0, y: 0, blur: 0, spread: 0, color: '#000000', opacity: 0.2, ...l })

/** Shadow starting points, drawn for a light straight above the button. */
export const SHADOW_PRESETS: { id: string; name: string; layers: () => ShadowLayer[] }[] = [
  { id: 'none', name: 'None', layers: () => [] },
  { id: 'contact', name: 'Contact', layers: () => [layer({ y: 1, blur: 1, opacity: 0.24 }), layer({ y: 2, blur: 4, spread: -1, opacity: 0.12 })] },
  { id: 'soft', name: 'Soft', layers: () => [layer({ y: 2, blur: 4, spread: -1, opacity: 0.08 }), layer({ y: 8, blur: 20, spread: -6, opacity: 0.18 })] },
  {
    id: 'lifted',
    name: 'Lifted',
    layers: () => [layer({ y: 1, blur: 2, opacity: 0.14 }), layer({ y: 8, blur: 16, spread: -4, opacity: 0.2 }), layer({ y: 24, blur: 40, spread: -12, opacity: 0.22 })],
  },
  { id: 'long', name: 'Long', layers: () => [layer({ y: 3, blur: 5, spread: -2, opacity: 0.16 }), layer({ y: 26, blur: 30, spread: -12, opacity: 0.26 }), layer({ y: 52, blur: 60, spread: -22, opacity: 0.2 })] },
  {
    id: 'pressed',
    name: 'Pressed in',
    layers: () => [layer({ inset: true, y: 2, blur: 5, opacity: 0.35 }), layer({ inset: true, y: -1, color: '#ffffff', opacity: 0.12 })],
  },
  {
    id: 'rim',
    name: 'Rim light',
    layers: () => [layer({ inset: true, y: 1, color: '#ffffff', opacity: 0.32 }), layer({ inset: true, y: -1, opacity: 0.28 }), layer({ y: 1, blur: 2, opacity: 0.2 })],
  },
]

/** Hover lifts a drop shadow a little; press brings it down close to the surface. */
export function deriveShadows(base: ShadowLayer[], to: 'hover' | 'press'): ShadowLayer[] {
  return base.map((l) => {
    if (l.inset) return { ...l }
    const k = to === 'hover' ? 1.3 : 0.35
    return { ...l, x: +(l.x * k).toFixed(2), y: +(l.y * k).toFixed(2), blur: +(l.blur * (to === 'hover' ? 1.25 : 0.5)).toFixed(2) }
  })
}

/** Set the rest shadows and re-derive hover and press from them, as a designer would. */
export function setBaseShadows(d: Design, layers: ShadowLayer[]) {
  d.depth.shadows = layers
  for (const s of STATE_NAMES) if (s !== 'rest') d.states[s].patch.shadows = null
  if (layers.some((l) => !l.inset)) {
    d.states.hover.patch.shadows = deriveShadows(layers, 'hover')
    d.states.press.patch.shadows = deriveShadows(layers, 'press')
  }
}

// ---- materials

let n = 0
export const newId = (): string => `b${Date.now().toString(36)}${(n++).toString(36)}`

const base = (): Design => ({
  id: 'paper',
  name: 'Paper',
  shape: { kind: 'custom', corner: 'squircle', radii: { tl: 4, tr: 4, br: 4, bl: 4 }, size: 'md', height: 40, padX: 15, gap: 8, width: 0 },
  content: { layout: 'label', label: 'get started', icon: 'arrow-right', iconSvg: '', iconSide: 'end', splitIcon: 'chevron-down', doneLabel: 'done' },
  fill: {
    kind: 'solid',
    color: '#111214',
    gradient: { angle: 180, stops: [{ color: '#2a2c31', at: 0 }, { color: '#111214', at: 1 }] },
    glass: { tint: '#ffffff', opacity: 0.16, blur: 18, saturate: 1.8 },
    shader: { id: 'dither', params: defaultParams('dither') },
    noise: 0,
  },
  border: { width: 0, color: '#111214', rim: 0, sheen: 0, pointerLight: 0, lightColor: '#ffffff', innerRim: { color: '#ffffff', opacity: 0 } },
  depth: { shadows: [], light: { x: 0, y: -60 } },
  type: { font: 'Instrument Sans', weight: 500, size: 14, tracking: 0, case: 'lower', color: '#f7f8fa', effect: 'none' },
  icon: { size: 18, stroke: 2 },
  states: feelStates(),
})

const radius = (d: Design, r: number) => {
  d.shape.radii = { tl: r, tr: r, br: r, bl: r }
}

/** A material on a ground, at its own default shape. */
export function material(id: MaterialId, ground: Ground = 'light'): Design {
  const dark = ground === 'dark'
  const d = base()
  d.id = id
  d.name = MATERIALS.find((m) => m.id === id)!.name
  switch (id) {
    case 'paper':
      // the house button: a solid ink block, 4px corners, a lowercase label; ivory on dark
      d.fill.color = dark ? '#ecebe6' : '#111214'
      d.type.color = dark ? '#111214' : '#f7f8fa'
      d.states = feelStates(0.97, 160, dark ? 0.94 : 1.6)
      break
    case 'squircle':
      Object.assign(d.shape, { height: 48, padX: 22 })
      radius(d, 17)
      d.fill.color = dark ? '#e6e7eb' : '#1c1d21'
      d.type = { ...d.type, size: 16, weight: 550, color: dark ? '#111214' : '#f7f8fa' }
      d.border = { ...d.border, pointerLight: dark ? 0.25 : 0.4, innerRim: { color: '#ffffff', opacity: dark ? 0.5 : 0.08 } }
      d.states = feelStates(0.96, 170, dark ? 0.96 : 1.25)
      setBaseShadows(d, [layer({ y: 1, blur: 1, opacity: dark ? 0.3 : 0.22 }), layer({ y: 6, blur: 14, spread: -4, color: '#0b0c10', opacity: dark ? 0.4 : 0.24 })])
      break
    case 'glass':
      // neutral white, a little blur, a hairline of light and a soft top band: the photo stays legible through it
      Object.assign(d.shape, { height: 48, padX: 24 })
      radius(d, 24)
      d.fill.kind = 'glass'
      d.fill.glass = { tint: '#ffffff', opacity: dark ? 0.08 : 0.12, blur: 14, saturate: 1.15 }
      d.type = { ...d.type, size: 16, weight: 550, color: '#ffffff' }
      d.border = { ...d.border, rim: 0.55, sheen: 0.2, pointerLight: 0.25, lightColor: '#ffffff' }
      d.states = feelStates(0.97, 160, 1.08)
      setBaseShadows(d, [layer({ y: 1, blur: 2, color: '#020814', opacity: 0.12 }), layer({ y: 8, blur: 24, spread: -6, color: '#020814', opacity: 0.22 })])
      break
    case 'dither':
      // an ordered-dither field in ink; the light gathers under the pointer
      Object.assign(d.shape, { height: 44, padX: 20 })
      radius(d, 6)
      d.fill.kind = 'shader'
      d.fill.shader = {
        id: 'dither',
        params: dark
          ? { ...defaultParams('dither'), c0: '#d9d8d2', c1: '#8d909a', bias: 0.62, pixel: 1, speed: 0.3 }
          : { ...defaultParams('dither'), c0: '#111214', c1: '#5c616e', bias: 0.4, pixel: 1, speed: 0.3 },
      }
      d.type = { ...d.type, font: 'JetBrains Mono', size: 14, weight: 500, color: dark ? '#111214' : '#f7f8fa' }
      d.states = feelStates(0.97, 150, 1)
      break
  }
  return d
}

/** Every field a design can carry, with its type: the share-link validator's template. */
export const glass = (): Design => material('glass')

/** Every depth property at once: the parity check draws it in the canvas and in every export. */
function depthPreset(): Design {
  const d = material('squircle')
  d.id = 'depth'
  d.name = 'Depth'
  d.fill.kind = 'gradient'
  d.fill.gradient = { angle: 180, stops: [{ color: '#3a3d45', at: 0 }, { color: '#17181c', at: 1 }] }
  d.fill.noise = 0
  d.border = { ...d.border, width: 1, color: '#0b0c10', innerRim: { color: '#ffffff', opacity: 0.18 } }
  d.type = { ...d.type, font: 'Geist', weight: 600, case: 'none', tracking: 0.01, effect: 'engraved' }
  d.content = {
    ...d.content,
    label: 'Deploy',
    layout: 'icon-label',
    iconSide: 'start',
    icon: 'custom',
    iconSvg: sanitizeSvg('<svg viewBox="0 0 24 24"><path d="M12 3l9.5 17h-19z"/></svg>'),
  }
  d.icon.size = 14
  setBaseShadows(d, [layer({ y: 1, blur: 2, opacity: 0.16 }), layer({ y: 8, blur: 16, spread: -4, opacity: 0.22 }), layer({ inset: true, y: 1, color: '#ffffff', opacity: 0.12 })])
  d.states.hover.patch.micro = ['shine', 'nudge']
  d.states.press.patch.micro = ['ripple']
  d.states.press.patch.fill = '#101114'
  return d
}

/** A light pill on a dark ground, the shape of linear.app's sign-up button, rebuilt on the stage. */
function pillPreset(): Design {
  const d = material('paper', 'dark')
  d.id = 'pill'
  d.name = 'Pill'
  Object.assign(d.shape, { height: 32, padX: 12, corner: 'round', radii: { tl: 16, tr: 16, br: 16, bl: 16 } })
  d.content.label = 'Sign up'
  d.fill.color = '#e5e5e6'
  d.border = { ...d.border, width: 1, color: '#e5e5e6' }
  d.type = { ...d.type, font: 'Inter', size: 13, weight: 510, case: 'none', color: '#08090a' }
  return d
}

export const PRESETS: { id: string; make: () => Design }[] = [
  ...MATERIALS.map((m) => ({ id: m.id, make: () => material(m.id) })),
  { id: 'depth', make: depthPreset },
  { id: 'pill', make: pillPreset },
]

export function fromPreset(id: string): Design {
  const p = PRESETS.find((x) => x.id === id) ?? PRESETS[0]!
  return p.make()
}
