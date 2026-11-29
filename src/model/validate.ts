import type { Design, Doc } from './types'
import { glass, newId } from './presets'

/**
 * A shared link is untrusted input. Every field is taken only when it has the type the
 * default has; anything else falls back to the default, so a bad link can't break the app.
 */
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
      else if (typeof src[k] === 'string' && (src[k] as string).length < 64) out[k] = src[k]
    }
    return out as T
  }
  if (typeof base === 'number') return (typeof input === 'number' && Number.isFinite(input) ? input : base) as T
  if (typeof base === 'string') return (typeof input === 'string' && input.length < 400 ? input : base) as T
  if (typeof base === 'boolean') return (typeof input === 'boolean' ? input : base) as T
  return base
}

export function validateDesign(input: unknown): Design {
  const d = merge(glass(), input)
  if (!d.id || typeof d.id !== 'string') d.id = newId()
  // motion is a union; merge took glass's spring shape, so re-read the kind
  const src = (input ?? {}) as { states?: Record<string, { motion?: { kind?: string; curve?: unknown; duration?: unknown } }> }
  for (const [name, spec] of Object.entries(d.states)) {
    const m = src.states?.[name]?.motion
    if (m?.kind === 'ease' && Array.isArray(m.curve) && m.curve.length === 4 && m.curve.every((n) => typeof n === 'number')) {
      spec.motion = { kind: 'ease', curve: m.curve as [number, number, number, number], duration: typeof m.duration === 'number' ? m.duration : 200 }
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
