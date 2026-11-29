import type { Design, Ground, Motion, StateLook, States } from './types'
import { defaultParams } from '../shaders/library'

/**
 * Four materials, each made for one job. A design is one of them plus your edits: the
 * shape you dragged, the label you typed, the press you tuned. Switching material keeps
 * the label and, once you have shaped it, the shape.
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

const ease = (duration: number, curve: [number, number, number, number] = [0.2, 0, 0, 1]): Motion => ({ kind: 'ease', curve, duration })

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

/**
 * Crisp UI motion: nothing over 300 ms. Press is one value pair, depth and time
 * (scale 0.97 over 160 ms by default); release is a touch slower so it settles.
 */
export function feelStates(depth = 0.97, ms = 160, hoverBright = 1.06): States {
  const release = Math.min(300, Math.round(ms * 1.4))
  // the press keeps a little of the hover light on dark fills and dims light fills a touch more
  const pressBright = hoverBright >= 1 ? 1 + (hoverBright - 1) * 0.3 : hoverBright - 0.03
  return {
    rest: { look: look({}), motion: ease(release) },
    hover: { look: look({ brightness: hoverBright, light: 1, shader: 1 }), motion: ease(150) },
    press: { look: look({ scale: depth, brightness: +pressBright.toFixed(3), light: 0.7, lift: 0.5, shader: 1.3 }), motion: ease(ms, [0.3, 0, 0.2, 1]) },
    focus: { look: look({ brightness: hoverBright, light: 0.8, shader: 0.6 }), motion: ease(150) },
    disabled: { look: look({ opacity: 0.4, lift: 0.3 }), motion: ease(150) },
    loading: { look: look({ light: 0.2, shader: 0.4 }), motion: ease(200) },
  }
}

/** The press as the two numbers the feel handle edits. */
export function pressOf(d: Design): { depth: number; ms: number } {
  const p = d.states.press
  return { depth: p.look.scale, ms: p.motion.kind === 'ease' ? p.motion.duration : 160 }
}

export function withPress(d: Design, depth: number, ms: number): Design {
  const hoverBright = d.states.hover.look.brightness
  const states = feelStates(depth, ms, hoverBright)
  // keep any look the material set beyond the defaults (shader push, light)
  return { ...d, states }
}

let n = 0
export const newId = (): string => `b${Date.now().toString(36)}${(n++).toString(36)}`

const base = (): Design => ({
  id: 'paper',
  name: 'Paper',
  shape: { kind: 'custom', corner: 'squircle', radii: { tl: 4, tr: 4, br: 4, bl: 4 }, size: 'md', height: 40, padX: 15, gap: 8, width: 0 },
  content: { layout: 'label', label: 'get started', icon: 'arrow-right', iconSide: 'end', splitIcon: 'chevron-down' },
  fill: {
    kind: 'solid',
    color: '#111214',
    gradient: { angle: 180, stops: [{ color: '#ffffff', at: 0 }, { color: '#e9ebf0', at: 1 }] },
    glass: { tint: '#ffffff', opacity: 0.16, blur: 18, saturate: 1.8 },
    shader: { id: 'dither', params: defaultParams('dither') },
    noise: 0,
  },
  border: { width: 0, color: '#111214', rim: 0, sheen: 0, pointerLight: 0, lightColor: '#ffffff' },
  depth: { shadow: 0, shadowColor: '#000000', bloom: 0, inset: 0 },
  type: { font: 'Instrument Sans', weight: 500, size: 14, tracking: 0, case: 'lower', color: '#f7f8fa' },
  icon: { size: 17, stroke: 2 },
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
      d.border = { ...d.border, rim: 0, pointerLight: dark ? 0.25 : 0.4, lightColor: '#ffffff' }
      d.depth = { shadow: dark ? 0.2 : 0.45, shadowColor: '#0b0c10', bloom: 0, inset: dark ? 0.25 : 0.15 }
      d.states = feelStates(0.96, 170, dark ? 0.96 : 1.25)
      break
    case 'glass':
      // frosted over a photo: the ground is real content, never grey on grey
      Object.assign(d.shape, { height: 48, padX: 24 })
      radius(d, 24)
      d.fill.kind = 'glass'
      // neutral white, a little blur, a hairline of light and a soft top band: the photo stays legible through it
      d.fill.glass = { tint: '#ffffff', opacity: dark ? 0.08 : 0.12, blur: 14, saturate: 1.15 }
      d.fill.noise = 0
      d.type = { ...d.type, size: 16, weight: 550, color: '#ffffff' }
      d.border = { ...d.border, rim: 0.55, sheen: 0.2, pointerLight: 0.25, lightColor: '#ffffff' }
      d.depth = { shadow: 0.22, shadowColor: '#020814', bloom: 0, inset: 0 }
      d.states = feelStates(0.97, 160, 1.08)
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
      d.type = { ...d.type, font: 'JetBrains Mono', size: 14, weight: 500, case: 'lower', color: dark ? '#111214' : '#f7f8fa' }
      d.depth = { shadow: 0, shadowColor: '#000000', bloom: 0, inset: 0 }
      d.states = feelStates(0.97, 150, 1)
      break
  }
  return d
}

/** Kept for the share-link validator: every field a design can carry, with its type. */
export const glass = (): Design => material('glass')

export const PRESETS: { id: string; make: () => Design }[] = MATERIALS.map((m) => ({ id: m.id, make: () => material(m.id) }))

export function fromPreset(id: string): Design {
  const p = PRESETS.find((x) => x.id === id) ?? PRESETS[0]!
  return p.make()
}
