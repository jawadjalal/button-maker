import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { Store } from '../model/store'
import type { Motion, StateName } from '../model/types'
import { SPRINGS, motionCss, motionCurve } from '../compile/spring'
import { Scrub, Segmented, Select } from '../ui/controls'
import { Icon } from '../ui/Icon'

/** The stage's live button, so the timeline can seek its transitions. */
export const stage: { el: HTMLButtonElement | null } = { el: null }

const FROM: Record<StateName, StateName> = {
  rest: 'hover',
  hover: 'rest',
  press: 'hover',
  focus: 'rest',
  disabled: 'rest',
  loading: 'rest',
}

const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))

/**
 * Seek the stage button through the transition into `to`. CSS transitions are real
 * Animation objects, so we start one, pause it and set its time: what you see at 120 ms
 * is exactly what the exported button shows at 120 ms.
 */
function useSeek(store: Store, to: StateName) {
  const anims = useRef<Animation[]>([])
  const busy = useRef(false)
  const start = async () => {
    if (busy.current) return
    busy.current = true
    store.view({ pinned: FROM[to] })
    await frame()
    await frame()
    stage.el?.getAnimations().forEach((a) => a.finish())
    store.view({ pinned: to })
    await frame()
    anims.current = stage.el?.getAnimations() ?? []
    anims.current.forEach((a) => a.pause())
    busy.current = false
  }
  const seek = (ms: number) => anims.current.forEach((a) => (a.currentTime = ms))
  const release = () => {
    anims.current.forEach((a) => a.play())
    anims.current = []
  }
  return { start, seek, release }
}

function Graph({ motion, at }: { motion: Motion; at: number | null }) {
  const curve = useMemo(() => motionCurve(motion), [motion])
  const W = 248
  const H = 96
  const max = Math.max(1.08, ...curve.points.map(([, v]) => v))
  const min = Math.min(0, ...curve.points.map(([, v]) => v))
  const x = (t: number) => 8 + t * (W - 16)
  const y = (v: number) => H - 10 - ((v - min) / (max - min)) * (H - 22)
  const d = curve.points.map(([t, v], i) => `${i ? 'L' : 'M'}${x(t).toFixed(1)} ${y(v).toFixed(1)}`).join(' ')
  const p = at === null ? null : curve.points.reduce((best, pt) => (Math.abs(pt[0] - at) < Math.abs(best[0] - at) ? pt : best))
  return (
    <svg className="bm-graph" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Motion curve, settles in ${curve.duration} ms`}>
      <line x1={8} x2={W - 8} y1={y(1)} y2={y(1)} className="bm-graph-target" />
      <line x1={8} x2={W - 8} y1={y(0)} y2={y(0)} className="bm-graph-base" />
      <path d={d} className="bm-graph-curve" />
      {p && (
        <>
          <line x1={x(p[0])} x2={x(p[0])} y1={6} y2={H - 6} className="bm-graph-head" />
          <circle cx={x(p[0])} cy={y(p[1])} r={3.5} className="bm-graph-dot" />
        </>
      )}
    </svg>
  )
}

export function MotionEditor({ store, state, motion }: { store: Store; state: StateName; motion: Motion }) {
  const css = motionCss(motion)
  const [t, setT] = useState<number | null>(null)
  const seek = useSeek(store, state)
  useEffect(() => setT(null), [state])
  const set = (m: Motion, key?: string) =>
    store.edit((d) => {
      d.states[state].motion = m
    }, key)
  const presetName = motion.kind === 'spring' ? Object.entries(SPRINGS).find(([, s]) => s.stiffness === motion.stiffness && s.damping === motion.damping && s.mass === motion.mass)?.[0] ?? 'custom' : 'custom'

  const replay = async () => {
    await seek.start()
    seek.release()
  }

  return (
    <div className="bm-motion">
      <div className="bm-row">
        <Segmented
          label="Motion"
          small
          value={motion.kind}
          options={[
            { value: 'spring', label: 'Spring' },
            { value: 'ease', label: 'Ease' },
          ]}
          onChange={(k) =>
            set(k === 'spring' ? { kind: 'spring', stiffness: 380, damping: 22, mass: 1 } : { kind: 'ease', curve: [0.2, 0.7, 0.2, 1], duration: css.duration || 200 })
          }
        />
        {motion.kind === 'spring' && (
          <Select
            label="Spring preset"
            hideLabel
            value={presetName}
            options={[...Object.keys(SPRINGS).map((k) => ({ value: k, label: k })), { value: 'custom', label: 'custom' }]}
            onChange={(k) => SPRINGS[k] && set({ ...SPRINGS[k]! })}
          />
        )}
      </div>
      <div className="bm-graph-well">
        <Graph motion={motion} at={t === null ? null : t / Math.max(1, css.duration)} />
        <span className="bm-graph-meta">{motion.kind === 'spring' ? `settles in ${css.duration} ms` : `${css.duration} ms`}</span>
      </div>
      <div className="bm-timeline">
        <button type="button" className="bm-ibtn" aria-label={`Replay the move into ${state}`} title="Replay" onClick={replay}>
          <Icon name="play" />
        </button>
        <label className="bm-sr" htmlFor={`tl-${state}`}>
          Scrub the move into {state}
        </label>
        <input
          id={`tl-${state}`}
          type="range"
          min={0}
          max={css.duration}
          step={1}
          value={t ?? css.duration}
          style={{ '--pct': `${((t ?? css.duration) / Math.max(1, css.duration)) * 100}%` } as CSSProperties}
          onPointerDown={() => void seek.start()}
          onFocus={() => void seek.start()}
          onChange={(e) => {
            const v = +e.target.value
            setT(v)
            seek.seek(v)
          }}
          onPointerUp={() => {
            seek.release()
            setT(null)
          }}
          onBlur={() => {
            seek.release()
            setT(null)
          }}
        />
        <output className="bm-timeline-t">{t === null ? `${css.duration}` : t} ms</output>
      </div>
      {motion.kind === 'spring' ? (
        <div className="bm-grid3">
          <Scrub label="Stiffness" value={motion.stiffness} min={20} max={1200} step={10} onChange={(v, k) => set({ ...motion, stiffness: v }, k)} />
          <Scrub label="Damping" value={motion.damping} min={1} max={80} step={1} onChange={(v, k) => set({ ...motion, damping: v }, k)} />
          <Scrub label="Mass" value={motion.mass} min={0.2} max={4} step={0.1} onChange={(v, k) => set({ ...motion, mass: v }, k)} />
        </div>
      ) : (
        <>
          <div className="bm-grid4">
            {(['x1', 'y1', 'x2', 'y2'] as const).map((n, i) => (
              <Scrub
                key={n}
                label={n}
                value={motion.curve[i]!}
                min={i % 2 ? -1 : 0}
                max={i % 2 ? 2 : 1}
                step={0.01}
                onChange={(v, k) => {
                  const curve = [...motion.curve] as [number, number, number, number]
                  curve[i] = v
                  set({ ...motion, curve }, k)
                }}
              />
            ))}
          </div>
          <Scrub label="Duration" value={motion.duration} min={0} max={2000} step={10} unit="ms" wide onChange={(v, k) => set({ ...motion, duration: v }, k)} />
        </>
      )}
    </div>
  )
}
