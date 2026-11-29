import type { Design, SizePreset, StateLook, States, Motion } from './types'
import { defaultParams } from '../shaders/library'

export const SIZES: Record<SizePreset, { height: number; padX: number; font: number; icon: number; gap: number }> = {
  xs: { height: 28, padX: 10, font: 12, icon: 14, gap: 5 },
  sm: { height: 34, padX: 13, font: 13, icon: 16, gap: 6 },
  md: { height: 42, padX: 17, font: 14, icon: 18, gap: 7 },
  lg: { height: 50, padX: 22, font: 15, icon: 19, gap: 8 },
  xl: { height: 60, padX: 28, font: 17, icon: 21, gap: 10 },
}

const spring = (stiffness: number, damping: number, mass = 1): Motion => ({ kind: 'spring', stiffness, damping, mass })

const look = (l: Partial<StateLook>): StateLook => ({
  scale: 1,
  y: 0,
  brightness: 1,
  light: 0.35,
  lift: 1,
  opacity: 1,
  shader: 0,
  ring: 0,
  ...l,
})

/** Crafted defaults: a springy press that gives and returns, a lift and light on hover. */
export function baseStates(): States {
  return {
    rest: { look: look({}), motion: spring(260, 20) },
    hover: { look: look({ scale: 1.02, y: -1, brightness: 1.03, light: 1, lift: 1.4, shader: 1 }), motion: spring(380, 22) },
    press: { look: look({ scale: 0.955, y: 0.5, brightness: 0.97, light: 0.75, lift: 0.4, shader: 1.35 }), motion: spring(720, 36) },
    focus: { look: look({ y: -0.5, light: 0.8, lift: 1.25, shader: 0.6 }), motion: spring(300, 24) },
    disabled: { look: look({ light: 0, lift: 0.3, opacity: 0.42, brightness: 0.96 }), motion: { kind: 'ease', curve: [0.2, 0.7, 0.2, 1], duration: 180 } },
    loading: { look: look({ light: 0.25, lift: 0.8, shader: 0.4 }), motion: spring(240, 26) },
  }
}

let n = 0
export const newId = (): string => `b${Date.now().toString(36)}${(n++).toString(36)}`

export function glass(): Design {
  return {
    id: 'glass',
    name: 'Glass',
    shape: { kind: 'pill', radii: { tl: 24, tr: 24, br: 24, bl: 24 }, size: 'lg', height: 50, padX: 24, gap: 9, width: 0 },
    content: { layout: 'icon-label', label: 'Continue', icon: 'arrow-right', iconSide: 'end', splitIcon: 'chevron-down' },
    fill: {
      kind: 'glass',
      color: '#ffffff',
      gradient: { angle: 180, stops: [{ color: '#ffffff', at: 0 }, { color: '#e9ebf0', at: 1 }] },
      glass: { tint: '#ffffff', opacity: 0.26, blur: 14, saturate: 2 },
      shader: { id: 'lens', params: defaultParams('lens') },
      noise: 0.05,
    },
    border: { width: 0, color: '#ffffff', rim: 1, sheen: 0.5, pointerLight: 0.9, lightColor: '#ffffff' },
    depth: { shadow: 0.5, shadowColor: '#0b1020', bloom: 0, inset: 0.25 },
    type: { font: 'Instrument Sans', weight: 500, size: 15, tracking: -0.005, case: 'none', color: '#111214' },
    icon: { size: 19, stroke: 2 },
    states: baseStates(),
  }
}

export function paper(): Design {
  const d = glass()
  const states = baseStates()
  states.hover.look = { ...states.hover.look, scale: 1, y: 0, brightness: 1, light: 1, lift: 1 }
  states.press.look = { ...states.press.look, scale: 0.97, y: 0, light: 0.6, lift: 1 }
  states.press.motion = spring(800, 40)
  return {
    ...d,
    id: 'paper',
    name: 'Paper',
    shape: { kind: 'custom', radii: { tl: 4, tr: 4, br: 4, bl: 4 }, size: 'md', height: 40, padX: 14, gap: 8, width: 0 },
    content: { layout: 'label', label: 'download paper', icon: 'download', iconSide: 'start', splitIcon: 'chevron-down' },
    fill: { ...d.fill, kind: 'solid', color: '#111214', noise: 0 },
    border: { width: 0, color: '#111214', rim: 0, sheen: 0, pointerLight: 0.45, lightColor: '#ffffff' },
    depth: { shadow: 0, shadowColor: '#000000', bloom: 0, inset: 0 },
    type: { font: 'Instrument Sans', weight: 500, size: 14, tracking: 0, case: 'lower', color: '#f6f4ef' },
    icon: { size: 17, stroke: 2 },
    states,
  }
}

export function squircle(): Design {
  const d = glass()
  const states = baseStates()
  states.hover.look = { ...states.hover.look, scale: 1.05, y: -2 }
  states.press.look = { ...states.press.look, scale: 0.9, y: 1 }
  states.press.motion = spring(520, 18)
  states.hover.motion = spring(320, 14)
  return {
    ...d,
    id: 'squircle',
    name: 'Jelly',
    shape: { kind: 'squircle', radii: { tl: 20, tr: 20, br: 20, bl: 20 }, size: 'xl', height: 60, padX: 0, gap: 8, width: 0 },
    content: { layout: 'icon', label: 'Quick action', icon: 'bolt', iconSide: 'start', splitIcon: 'chevron-down' },
    fill: {
      ...d.fill,
      kind: 'gradient',
      color: '#3d7bff',
      gradient: { angle: 165, stops: [{ color: '#7fdcff', at: 0 }, { color: '#2f62f5', at: 0.5 }, { color: '#1f2fc4', at: 1 }] },
      noise: 0.05,
    },
    border: { width: 0, color: '#ffffff', rim: 0.75, sheen: 0.6, pointerLight: 0.8, lightColor: '#ffffff' },
    depth: { shadow: 0.35, shadowColor: '#10163a', bloom: 0.55, inset: 0.55 },
    type: { ...d.type, color: '#ffffff' },
    icon: { size: 26, stroke: 2 },
    states,
  }
}

export function dither(): Design {
  const d = glass()
  return {
    ...d,
    id: 'dither',
    name: 'Dither',
    shape: { kind: 'square', radii: { tl: 3, tr: 3, br: 3, bl: 3 }, size: 'md', height: 44, padX: 18, gap: 10, width: 0 },
    content: { layout: 'icon-label', label: 'Generate', icon: 'arrow-right', iconSide: 'end', splitIcon: 'chevron-down' },
    fill: {
      ...d.fill,
      kind: 'shader',
      shader: { id: 'dither', params: { ...defaultParams('dither'), c0: '#0f1012', c1: '#555a66', bias: 0.42, pixel: 2 } },
      noise: 0,
    },
    border: { width: 0, color: '#000000', rim: 0.3, sheen: 0, pointerLight: 0, lightColor: '#ffffff' },
    depth: { shadow: 0.45, shadowColor: '#000000', bloom: 0, inset: 0.2 },
    type: { font: 'JetBrains Mono', weight: 500, size: 13, tracking: 0.06, case: 'upper', color: '#f4f1ea' },
    icon: { size: 16, stroke: 2.25 },
    states: baseStates(),
  }
}

export function metal(): Design {
  const d = glass()
  return {
    ...d,
    id: 'metal',
    name: 'Liquid metal',
    shape: { kind: 'pill', radii: { tl: 25, tr: 25, br: 25, bl: 25 }, size: 'lg', height: 50, padX: 26, gap: 8, width: 0 },
    content: { layout: 'label', label: 'Get started', icon: 'arrow-right', iconSide: 'end', splitIcon: 'chevron-down' },
    fill: {
      ...d.fill,
      kind: 'shader',
      shader: { id: 'metal', params: { ...defaultParams('metal'), c0: '#80858f', c1: '#fdfdfe', c2: '#c9d3e6', bands: 2.2, chroma: 0.4 } },
      noise: 0,
    },
    border: { width: 0, color: '#000000', rim: 0.85, sheen: 0.3, pointerLight: 0, lightColor: '#ffffff' },
    depth: { shadow: 0.6, shadowColor: '#14161c', bloom: 0, inset: 0.35 },
    type: { font: 'Inter', weight: 600, size: 15, tracking: -0.01, case: 'none', color: '#0d0e11' },
    states: baseStates(),
  }
}

export function aurora(): Design {
  const d = glass()
  return {
    ...d,
    id: 'aurora',
    name: 'Deploy',
    shape: { kind: 'rounded', radii: { tl: 9, tr: 9, br: 9, bl: 9 }, size: 'md', height: 44, padX: 18, gap: 8, width: 0 },
    content: { layout: 'split', label: 'Deploy', icon: 'arrow-up-right', iconSide: 'end', splitIcon: 'chevron-down' },
    fill: { ...d.fill, kind: 'shader', shader: { id: 'aurora', params: { ...defaultParams('aurora'), glow: 0.6, height: 0.4 } }, noise: 0.06 },
    border: { width: 0, color: '#000000', rim: 0.5, sheen: 0.15, pointerLight: 0.5, lightColor: '#d9fff0' },
    depth: { shadow: 0.5, shadowColor: '#000000', bloom: 0, inset: 0.2 },
    type: { font: 'Geist', weight: 500, size: 14, tracking: 0, case: 'none', color: '#ffffff' },
    icon: { size: 17, stroke: 2 },
    states: baseStates(),
  }
}

export function halftone(): Design {
  const d = glass()
  return {
    ...d,
    id: 'halftone',
    name: 'Print',
    shape: { kind: 'custom', radii: { tl: 14, tr: 3, br: 14, bl: 3 }, size: 'lg', height: 48, padX: 22, gap: 9, width: 0 },
    content: { layout: 'icon-label', label: 'Subscribe', icon: 'mail', iconSide: 'start', splitIcon: 'chevron-down' },
    fill: {
      ...d.fill,
      kind: 'shader',
      shader: { id: 'halftone', params: { ...defaultParams('halftone'), c0: '#5a74ff', c1: '#1530c4', cells: 6 } },
      noise: 0,
    },
    border: { width: 0, color: '#000000', rim: 0.4, sheen: 0.2, pointerLight: 0, lightColor: '#ffffff' },
    depth: { shadow: 0.5, shadowColor: '#0a1660', bloom: 0.3, inset: 0.2 },
    type: { font: 'Space Grotesk', weight: 600, size: 15, tracking: 0, case: 'none', color: '#ffffff' },
    states: baseStates(),
  }
}

export const PRESETS: { id: string; make: () => Design }[] = [
  { id: 'glass', make: glass },
  { id: 'paper', make: paper },
  { id: 'squircle', make: squircle },
  { id: 'dither', make: dither },
  { id: 'metal', make: metal },
  { id: 'aurora', make: aurora },
  { id: 'halftone', make: halftone },
]

export function fromPreset(id: string): Design {
  const p = PRESETS.find((x) => x.id === id) ?? PRESETS[0]!
  return { ...p.make(), id: newId() }
}
