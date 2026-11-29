import type { Design, Doc } from './types'
import { glass, newId } from './presets'
import { sanitizeSvg } from '../compile/icons'

/**
 * A shared link is untrusted input. Every field is taken only when it has the type the
 * default has; anything else falls back to the default, so a bad link can't break the app.
 */
const HEX = /^#[0-9a-f]{6}$/i

function merge<T>(base: T, input: unknown): T {
  if (Array.isArray(base)) {
    if (!Array.isArray(input)) return base
    const tmpl = base[0]
    return input.slice(0, 16).map((v) => (tmpl === undefined ? v : merge(tmpl, v))) as T
  }
  if (base && typeof base === 'object') {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return base
    const out: Record<string, unknown> = {}
    const src = input as Record<string, unknown>
    const b = base as Record<string, unknown>
    // records with free keys (shader params): keep scalar values
    const free = Object.keys(b).length === 0 || 'c0' in b
    const keys = free ? Object.keys(src) : Object.keys(b)
    for (const k of keys) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue
      if (!free && k in b) out[k] = merge(b[k], src[k])
      else if (typeof src[k] === 'number' && Number.isFinite(src[k])) out[k] = src[k]
      else if (typeof src[k] === 'string' && HEX.test(src[k] as string)) out[k] = src[k]
    }
    return out as T
  }
  if (typeof base === 'number') return (typeof input === 'number' && Number.isFinite(input) ? input : base) as T
  if (typeof base === 'string') {
    if (typeof input !== 'string' || input.length >= 400) return base
    // a colour stays a colour: it lands in CSS, so nothing else gets through
    if (HEX.test(base)) return (HEX.test(input) ? input.toLowerCase() : base) as T
    return input as T
  }
  if (base === null) return null as T
  if (typeof base === 'boolean') return (typeof input === 'boolean' ? input : base) as T
  return base
}

const LAYER = { inset: false, x: 0, y: 0, blur: 0, spread: 0, color: '#000000', opacity: 0 }
const layers = (v: unknown) => (Array.isArray(v) ? v.slice(0, 12).map((l) => merge(LAYER, l)) : null)

export function validateDesign(input: unknown): Design {
  const d = merge(glass(), input)
  const raw = (input ?? {}) as { content?: { iconSvg?: unknown }; depth?: { shadows?: unknown }; states?: Record<string, { patch?: Record<string, unknown> }> }
  // shadows are a list whose template may be empty; custom icons are longer than other strings
  d.depth.shadows = layers(raw.depth?.shadows) ?? d.depth.shadows
  const svg = raw.content?.iconSvg
  d.content.iconSvg = typeof svg === 'string' && svg.length < 8000 ? sanitizeSvg(svg) : ''
  const MICRO = ['spinner', 'dots', 'progress', 'check', 'shine', 'nudge', 'ripple']
  for (const [name, spec] of Object.entries(d.states)) {
    const p = raw.states?.[name]?.patch
    if (!p) continue
    spec.patch.shadows = layers(p.shadows)
    spec.patch.fill = typeof p.fill === 'string' && /^#[0-9a-f]{6}$/i.test(p.fill) ? p.fill : null
    spec.patch.text = typeof p.text === 'string' && /^#[0-9a-f]{6}$/i.test(p.text) ? p.text : null
    spec.patch.micro = Array.isArray(p.micro) ? (p.micro.filter((m) => MICRO.includes(m as string)) as typeof spec.patch.micro) : spec.patch.micro
  }
  if (!d.id || typeof d.id !== 'string') d.id = newId()
  // motion is a union; merge took the template's shape, so re-read the kind
  type M = { kind?: string; curve?: unknown; duration?: unknown; stiffness?: unknown; damping?: unknown; mass?: unknown }
  const src = (input ?? {}) as { states?: Record<string, { motion?: M }> }
  const n = (v: unknown, lo: number, hi: number, dflt: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : dflt)
  for (const [name, spec] of Object.entries(d.states)) {
    const m = src.states?.[name]?.motion
    if (m?.kind === 'ease' && Array.isArray(m.curve) && m.curve.length === 4 && m.curve.every((x) => typeof x === 'number')) {
      spec.motion = { kind: 'ease', curve: m.curve as [number, number, number, number], duration: n(m.duration, 0, 2000, 200) }
    } else if (m?.kind === 'spring') {
      spec.motion = { kind: 'spring', stiffness: n(m.stiffness, 10, 2000, 400), damping: n(m.damping, 1, 200, 25), mass: n(m.mass, 0.1, 10, 1) }
    }
  }
  return d
}

export function validateDoc(input: unknown): Doc | null {
  if (!input || typeof input !== 'object') return null
  const raw = input as { designs?: unknown; selected?: unknown }
  if (!Array.isArray(raw.designs) || !raw.designs.length) return null
  const designs = raw.designs.slice(0, 64).map(validateDesign)
  const ids = new Set<string>()
  for (const d of designs) {
    if (ids.has(d.id)) d.id = newId()
    ids.add(d.id)
  }
  const selected = typeof raw.selected === 'string' && ids.has(raw.selected) ? raw.selected : designs[0]!.id
  return { designs, selected }
}
