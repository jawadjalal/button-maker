import { describe, expect, it } from 'vitest'
import { SPRINGS, bezierAt, motionCss, springCurve } from '../src/compile/spring'

describe('springs', () => {
  it('settle at 1 and start at 0', () => {
    for (const s of Object.values(SPRINGS)) {
      const c = springCurve(s)
      expect(c.points[0]).toEqual([0, 0])
      expect(c.points.at(-1)).toEqual([1, 1])
      expect(c.duration).toBeGreaterThan(80)
      expect(c.duration).toBeLessThan(4000)
    }
  })
  it('a bouncy spring overshoots and a critically damped one does not', () => {
    const bouncy = springCurve(SPRINGS.bouncy!)
    expect(Math.max(...bouncy.points.map((p) => p[1]))).toBeGreaterThan(1.1)
    const flat = springCurve({ kind: 'spring', stiffness: 400, damping: 2 * Math.sqrt(400) * 1.05, mass: 1 })
    expect(Math.max(...flat.points.map((p) => p[1]))).toBeLessThanOrEqual(1.002)
  })
  it('prints a valid linear() with increasing stops', () => {
    const { easing, duration } = motionCss(SPRINGS.springy!)
    expect(easing).toMatch(/^linear\(0, .*, 1\)$/)
    expect(duration).toBeGreaterThan(0)
    const pcts = [...easing.matchAll(/ ([\d.]+)%/g)].map((m) => +m[1]!)
    for (let i = 1; i < pcts.length; i++) expect(pcts[i]!).toBeGreaterThanOrEqual(pcts[i - 1]!)
    // short enough to read in an export, exact to 0.004
    expect(easing.split(',').length).toBeLessThan(40)
  })
  it('cubic-bezier matches known points', () => {
    expect(bezierAt([0, 0, 1, 1], 0.5)).toBeCloseTo(0.5, 3)
    expect(bezierAt([0.2, 0.7, 0.2, 1], 1)).toBeCloseTo(1, 5)
    expect(motionCss({ kind: 'ease', curve: [0.2, 0.7, 0.2, 1], duration: 180 })).toEqual({ duration: 180, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' })
  })
})
