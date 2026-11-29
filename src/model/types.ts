/** A design is plain JSON: it is what the share URL carries and what every exporter reads. */

export type ShapeKind = 'pill' | 'squircle' | 'rounded' | 'square' | 'custom'
export type Layout = 'label' | 'icon-label' | 'icon' | 'split'
export type SizePreset = 'xs' | 'sm' | 'md' | 'lg' | 'xl'
export type FillKind = 'solid' | 'gradient' | 'glass' | 'shader'
export type TextCase = 'none' | 'lower' | 'upper' | 'title'
export type StateName = 'rest' | 'hover' | 'press' | 'focus' | 'disabled' | 'loading'
export type ShaderId = 'mesh' | 'dither' | 'halftone' | 'grain' | 'metal' | 'aurora' | 'lens'

export interface Corners {
  tl: number
  tr: number
  br: number
  bl: number
}

export interface Shape {
  kind: ShapeKind
  /** Squircle corners are a superellipse (CSS corner-shape); round where a browser lacks it. */
  corner: 'round' | 'squircle'
  /** Used by custom; the other kinds derive radii from height. */
  radii: Corners
  size: SizePreset
  height: number
  /** Horizontal padding in px. Icon-only buttons are square and ignore it. */
  padX: number
  gap: number
  /** 0 hugs the content; otherwise a fixed width in px. */
  width: number
}

export interface Content {
  layout: Layout
  label: string
  icon: string
  iconSide: 'start' | 'end'
  /** The icon on the menu half of a split button. */
  splitIcon: string
}

export interface GradientStop {
  color: string
  at: number
}

export interface ShaderFill {
  id: ShaderId
  /** Values keyed by the shader's parameter ids; colours are hex strings. */
  params: Record<string, number | string>
}

export interface Fill {
  kind: FillKind
  color: string
  gradient: { angle: number; stops: GradientStop[] }
  glass: { tint: string; opacity: number; blur: number; saturate: number }
  shader: ShaderFill
  /** Film grain over any fill, 0..1. */
  noise: number
}

export interface Border {
  width: number
  color: string
  /** The lit rim: light on the top edge fading down, 0..1. */
  rim: number
  /** The glossy band across the top half, 0..1. */
  sheen: number
  /** A soft light that follows the pointer, 0..1 at rest (states scale it). */
  pointerLight: number
  lightColor: string
}

export interface Depth {
  /** Height of the drop shadow, 0..1. */
  shadow: number
  shadowColor: string
  /** A coloured bloom under the button in its own fill colour, 0..1. */
  bloom: number
  /** A pressed-in inner shadow at the bottom edge, 0..1. */
  inset: number
}

export interface Type {
  font: string
  weight: number
  size: number
  tracking: number
  case: TextCase
  color: string
}

export interface IconStyle {
  size: number
  stroke: number
}

export interface Spring {
  kind: 'spring'
  stiffness: number
  damping: number
  mass: number
}

export interface Ease {
  kind: 'ease'
  /** cubic-bezier control points. */
  curve: [number, number, number, number]
  duration: number
}

export type Motion = Spring | Ease

/** What a state changes. Every field is a target the button animates to. */
export interface StateLook {
  scale: number
  y: number
  brightness: number
  /** Multiplies the pointer light. */
  light: number
  /** Multiplies the drop shadow. */
  lift: number
  opacity: number
  /** Drives the shader's hover uniform, 0..1. */
  shader: number
  /** A ring in the label colour at this offset; 0 is none. Off by default (focus shows as light). */
  ring: number
}

export interface StateSpec {
  look: StateLook
  motion: Motion
}

export type States = Record<StateName, StateSpec>

export interface Design {
  id: string
  name: string
  shape: Shape
  content: Content
  fill: Fill
  border: Border
  depth: Depth
  type: Type
  icon: IconStyle
  states: States
}

export type Ground = 'light' | 'dark'

export interface Doc {
  designs: Design[]
  selected: string
}

export interface View {
  ground: Ground
  /** Which popover is open over the bar. */
  open: null | 'feel' | 'export'
  /** True once you have dragged the shape: switching material then keeps it. */
  shaped: boolean
}

export const STATE_NAMES: StateName[] = ['rest', 'hover', 'press', 'focus', 'disabled', 'loading']
