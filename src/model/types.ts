/** A design is plain JSON: it is what the share URL carries and what every exporter reads. */

export type ShapeKind = 'pill' | 'squircle' | 'rounded' | 'square' | 'custom'
export type Layout = 'label' | 'icon-label' | 'icon' | 'split'
export type SizePreset = 'xs' | 'sm' | 'md' | 'lg' | 'xl'
export type FillKind = 'solid' | 'gradient' | 'glass' | 'shader'
export type TextCase = 'none' | 'lower' | 'upper' | 'title'
export type TextEffect = 'none' | 'shadow' | 'engraved' | 'embossed'
export type StateName = 'rest' | 'hover' | 'press' | 'focus' | 'loading' | 'success' | 'disabled'
export type ShaderId = 'mesh' | 'dither' | 'halftone' | 'grain' | 'metal' | 'aurora' | 'lens'

/** Small motions a state can add. Loading shows one of spinner, dots or progress. */
export type Micro = 'spinner' | 'dots' | 'progress' | 'check' | 'shine' | 'nudge' | 'ripple'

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
  /** Space between the icon and the label. */
  gap: number
  /** 0 hugs the content; otherwise a fixed width in px. */
  width: number
}

export interface Content {
  layout: Layout
  label: string
  icon: string
  /** Your own icon: sanitised SVG markup. Used when `icon` is 'custom'. */
  iconSvg: string
  iconSide: 'start' | 'end'
  /** The icon on the menu half of a split button. */
  splitIcon: string
  /** What the label says once the action has worked (the success state). */
  doneLabel: string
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

/** The edge: the border, the lit highlight along the top, an inner rim and the glossy band. */
export interface Border {
  width: number
  color: string
  /** The inner highlight: light on the top edge fading down, 0..1. */
  rim: number
  /** The glossy band across the top half, 0..1. */
  sheen: number
  /** A soft light that follows the pointer, 0..1 at rest (states scale it). */
  pointerLight: number
  lightColor: string
  /** A 1px ring just inside the edge. */
  innerRim: { color: string; opacity: number }
}

/** One box-shadow layer. Drop shadows fall away from the light; inner shadows sit inside. */
export interface ShadowLayer {
  inset: boolean
  x: number
  y: number
  blur: number
  spread: number
  color: string
  opacity: number
}

export interface Depth {
  /** Bottom to top: the first layer paints on top, as in CSS. */
  shadows: ShadowLayer[]
  /** Where the light sits, in px from the button's centre. Every layer's offset follows it. */
  light: { x: number; y: number }
}

export interface Type {
  font: string
  weight: number
  size: number
  tracking: number
  case: TextCase
  color: string
  effect: TextEffect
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
  /** Kept for old links; shadows are now set per state with `patch.shadows`. */
  lift: number
  opacity: number
  /** Drives the shader's hover uniform, 0..1. */
  shader: number
  /** A ring in the label colour at this offset; 0 is none. Off by default (focus shows as light). */
  ring: number
}

/** What a state overrides beyond the look: any of these, or none. */
export interface StatePatch {
  /** The whole shadow stack for this state; the same layers as rest, so they animate. */
  shadows: ShadowLayer[] | null
  /** The fill colour (solid), the tint (glass). */
  fill: string | null
  /** The label colour. */
  text: string | null
  micro: Micro[]
}

export interface StateSpec {
  look: StateLook
  motion: Motion
  patch: StatePatch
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
/** What the button is previewed against. */
export type Context = 'plain' | 'photo' | 'dialog' | 'pair'

export interface Doc {
  designs: Design[]
  selected: string
}

export type Part = 'fill' | 'edge' | 'shadow' | 'label' | 'icon' | 'motion'

export interface View {
  ground: Ground
  context: Context
  /** Your own photo for the photo context, as an object URL. */
  photo: string | null
  /** Which popover is open over the bar. */
  open: null | 'export' | 'context'
  /** True once you have dragged the shape: switching material then keeps it. */
  shaped: boolean
  /** The part whose panel is open. */
  part: Part | null
  /** The state being edited; the stage shows the button pinned in it. */
  state: StateName
}

export const STATE_NAMES: StateName[] = ['rest', 'hover', 'press', 'focus', 'loading', 'success', 'disabled']
export const PARTS: Part[] = ['fill', 'edge', 'shadow', 'label', 'icon', 'motion']
