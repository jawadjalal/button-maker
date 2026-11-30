import type { Store } from '../model/store'
import type { Design, ShadowLayer, StateName } from '../model/types'
import { STATE_NAMES } from '../model/types'
import { alignShadows } from '../compile/compile'
import { layer, setBaseShadows } from '../model/presets'

/**
 * Edits that know which state you are in. At rest they change the design; in any other
 * state they change that state's patch. Shadow stacks keep the same layers in every
 * state (a layer missing in a state is there with no opacity), so they always animate.
 */

/** The shadow stack a state shows. */
export const shadowsIn = (d: Design, s: StateName): ShadowLayer[] =>
  s === 'rest' ? d.depth.shadows : alignShadows(d.depth.shadows, d.states[s].patch.shadows)

export function editShadows(store: Store, s: StateName, fn: (layers: ShadowLayer[]) => void, key?: string) {
  store.edit((d) => {
    if (s === 'rest') fn(d.depth.shadows)
    else {
      const list = structuredClone(shadowsIn(d, s))
      fn(list)
      d.states[s].patch.shadows = list
    }
  }, key)
}

/** Add a layer: it shows in the state you add it in, and sits invisible in the others. */
export function addLayer(store: Store, s: StateName, inset: boolean) {
  const l = inset ? layer({ inset: true, y: 2, blur: 4, opacity: 0.25 }) : layer({ y: 6, blur: 14, spread: -4, opacity: 0.2 })
  store.edit((d) => {
    d.depth.shadows.push(s === 'rest' ? l : { ...l, opacity: 0 })
    for (const st of STATE_NAMES) {
      if (st === 'rest') continue
      const p = d.states[st].patch
      if (st === s) p.shadows = [...alignShadows(d.depth.shadows.slice(0, -1), p.shadows), l]
      else if (p.shadows) p.shadows = [...alignShadows(d.depth.shadows.slice(0, -1), p.shadows), s === 'rest' ? l : { ...l, opacity: 0 }]
    }
  })
}

export function removeLayer(store: Store, i: number) {
  store.edit((d) => {
    d.depth.shadows.splice(i, 1)
    for (const st of STATE_NAMES) {
      const p = d.states[st].patch
      if (p.shadows) p.shadows.splice(i, 1)
    }
  })
}

export function moveLayer(store: Store, from: number, to: number) {
  store.edit((d) => {
    const mv = <T>(a: T[]) => {
      if (from < 0 || from >= a.length || to < 0 || to >= a.length) return
      const [x] = a.splice(from, 1)
      a.splice(to, 0, x!)
    }
    mv(d.depth.shadows)
    for (const st of STATE_NAMES) {
      const p = d.states[st].patch
      if (p.shadows) {
        p.shadows = alignShadows(d.depth.shadows, p.shadows)
        mv(p.shadows)
      }
    }
  })
}

/** A preset: at rest it replaces the stack (hover and press follow); in a state it fades the old layers out. */
export function applyShadowPreset(store: Store, s: StateName, layers: ShadowLayer[]) {
  store.edit((d) => {
    if (s === 'rest') return setBaseShadows(d, layers)
    const old = d.depth.shadows
    const hidden = (ls: ShadowLayer[]) => ls.map((l) => ({ ...l, opacity: 0 }))
    d.depth.shadows = [...old, ...hidden(layers)]
    for (const st of STATE_NAMES) {
      if (st === 'rest') continue
      const p = d.states[st].patch
      const mine = alignShadows(old, p.shadows)
      if (st === s) p.shadows = [...hidden(mine), ...layers]
      else if (p.shadows) p.shadows = [...mine, ...hidden(layers)]
    }
    prune(d)
  })
}

/** Drop layers that no state shows. */
function prune(d: Design) {
  const lists = [d.depth.shadows, ...STATE_NAMES.filter((s) => s !== 'rest').map((s) => d.states[s].patch.shadows)]
  const keep = d.depth.shadows.map((_, i) => lists.some((l) => l && (l[i]?.opacity ?? 0) > 0))
  const f = (a: ShadowLayer[]) => a.filter((_, i) => keep[i])
  const before = d.depth.shadows
  d.depth.shadows = f(before)
  for (const s of STATE_NAMES) {
    const p = d.states[s].patch
    if (p.shadows) p.shadows = f(alignShadows(before, p.shadows))
  }
}

/** Move the light: every layer in every state turns and stretches with it. */
export function moveLight(store: Store, to: { x: number; y: number }) {
  store.edit((d) => {
    const from = d.depth.light
    const a0 = Math.atan2(from.y, from.x)
    const a1 = Math.atan2(to.y, to.x)
    const k = Math.hypot(to.x, to.y) / Math.max(1, Math.hypot(from.x, from.y))
    const da = a1 - a0
    const c = Math.cos(da)
    const sn = Math.sin(da)
    const turn = (l: ShadowLayer) => {
      const x = (l.x * c - l.y * sn) * k
      const y = (l.x * sn + l.y * c) * k
      l.x = +x.toFixed(2)
      l.y = +y.toFixed(2)
      if (!l.inset) l.blur = +(l.blur * Math.sqrt(k)).toFixed(2)
    }
    d.depth.shadows.forEach(turn)
    for (const s of STATE_NAMES) d.states[s].patch.shadows?.forEach(turn)
    d.depth.light = { x: +to.x.toFixed(1), y: +to.y.toFixed(1) }
  }, 'light')
}

/** The fill colour a state shows, and setting it. */
export const fillIn = (d: Design, s: StateName): string => (s === 'rest' ? (d.fill.kind === 'glass' ? d.fill.glass.tint : d.fill.color) : (d.states[s].patch.fill ?? (d.fill.kind === 'glass' ? d.fill.glass.tint : d.fill.color)))

export function setFill(store: Store, s: StateName, color: string, key = 'fill') {
  store.edit((d) => {
    if (s !== 'rest') d.states[s].patch.fill = color
    else if (d.fill.kind === 'glass') d.fill.glass.tint = color
    else d.fill.color = color
  }, key)
}

export const textIn = (d: Design, s: StateName): string => (s === 'rest' ? d.type.color : (d.states[s].patch.text ?? d.type.color))

export function setText(store: Store, s: StateName, color: string, key = 'text') {
  store.edit((d) => {
    if (s === 'rest') d.type.color = color
    else d.states[s].patch.text = color
  }, key)
}

/** How a state differs from rest, for the dots on the state strip. */
export function differs(d: Design, s: StateName): boolean {
  if (s === 'rest') return false
  const a = d.states.rest.look
  const b = d.states[s].look
  const p = d.states[s].patch
  return (
    a.scale !== b.scale || a.y !== b.y || a.brightness !== b.brightness || a.opacity !== b.opacity || !!p.fill || !!p.text || !!p.shadows || p.micro.length > 0
  )
}
