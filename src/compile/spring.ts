import type { Motion, Spring } from '../model/types'

/**
 * Springs export as CSS: we integrate a damped spring from 0 to 1, find where it settles,
 * and sample it into a `linear()` easing over that duration. No JavaScript runs in the
 * exported button, and the curve is the same one the editor draws.
 */

export interface Curve {
  /** Duration in ms. */
  duration: number
  /** Points [t 0..1, value] with value 0 at t 0 and 1 at t 1. */
  points: [number, number][]
}

const STEP = 1 / 1000 // seconds
const MAX_T = 4 // seconds

export function simulate(s: Spring): { t: number; x: number }[] {
  const k = Math.max(1, s.stiffness)
  const c = Math.max(0, s.damping)
  const m = Math.max(0.1, s.mass)
  let x = 0
  let v = 0
  const out: { t: number; x: number }[] = [{ t: 0, x: 0 }]
  let settledFor = 0
  for (let t = STEP; t <= MAX_T; t += STEP) {
    // semi-implicit Euler is stable at this step for the ranges the UI allows
    const a = (-k * (x - 1) - c * v) / m
    v += a * STEP
    x += v * STEP
    out.push({ t, x })
    if (Math.abs(x - 1) < 0.004 && Math.abs(v) < 0.05) {
      settledFor += STEP
      if (settledFor > 0.03) break
    } else settledFor = 0
  }
  return out
}

/** Ramer-Douglas-Peucker on the sampled curve so linear() stays short but exact to `tol`. */
function simplify(pts: [number, number][], tol: number): [number, number][] {
  if (pts.length < 3) return pts
  const keep = new Uint8Array(pts.length)
  keep[0] = 1
  keep[pts.length - 1] = 1
  const stack: [number, number][] = [[0, pts.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()!
    const [ax, ay] = pts[a]!
    const [bx, by] = pts[b]!
    let worst = -1
    let idx = -1
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i]!
      // vertical distance to the chord: linear() interpolates in value over time
      const yOnChord = ay + ((px - ax) / (bx - ax || 1)) * (by - ay)
      const d = Math.abs(py - yOnChord)
      if (d > worst) {
        worst = d
        idx = i
      }
    }
    if (worst > tol && idx > 0) {
      keep[idx] = 1
      stack.push([a, idx], [idx, b])
    }
  }
  return pts.filter((_, i) => keep[i])
}

export function springCurve(s: Spring, tol = 0.004): Curve {
  const sim = simulate(s)
  const end = sim[sim.length - 1]!.t
  const pts: [number, number][] = sim.map((p) => [p.t / end, p.x])
  pts[pts.length - 1] = [1, 1]
  return { duration: Math.round(end * 1000), points: simplify(pts, tol) }
}

export function bezierAt(curve: [number, number, number, number], x: number): number {
  const [x1, y1, x2, y2] = curve
  // solve x(t) = x by Newton, then return y(t)
  const bx = (t: number) => 3 * (1 - t) * (1 - t) * t * x1 + 3 * (1 - t) * t * t * x2 + t * t * t
  const by = (t: number) => 3 * (1 - t) * (1 - t) * t * y1 + 3 * (1 - t) * t * t * y2 + t * t * t
  let t = x
  for (let i = 0; i < 8; i++) {
    const dx = (bx(t + 1e-4) - bx(t - 1e-4)) / 2e-4
    if (Math.abs(dx) < 1e-6) break
    t -= (bx(t) - x) / dx
    t = Math.min(1, Math.max(0, t))
  }
  return by(t)
}

export function motionCurve(m: Motion): Curve {
  if (m.kind === 'spring') return springCurve(m)
  const pts: [number, number][] = []
  for (let i = 0; i <= 60; i++) pts.push([i / 60, bezierAt(m.curve, i / 60)])
  return { duration: m.duration, points: pts }
}

const r = (n: number, d = 3) => +n.toFixed(d)

/** The CSS timing function and duration for a motion. */
export function motionCss(m: Motion): { duration: number; easing: string } {
  if (m.kind === 'ease') {
    return { duration: m.duration, easing: `cubic-bezier(${m.curve.map((n) => r(n)).join(', ')})` }
  }
  const c = springCurve(m)
  const body = c.points
    .map(([t, v], i, all) => (i === 0 || i === all.length - 1 ? `${r(v)}` : `${r(v)} ${r(t * 100, 1)}%`))
    .join(', ')
  return { duration: c.duration, easing: `linear(${body})` }
}

export const SPRINGS: Record<string, Spring> = {
  snappy: { kind: 'spring', stiffness: 520, damping: 30, mass: 1 },
  springy: { kind: 'spring', stiffness: 420, damping: 18, mass: 1 },
  gentle: { kind: 'spring', stiffness: 170, damping: 24, mass: 1 },
  bouncy: { kind: 'spring', stiffness: 300, damping: 11, mass: 1 },
}
