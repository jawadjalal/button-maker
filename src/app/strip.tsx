import { useRef } from 'react'
import type { Design, StateName } from '../model/types'
import { STATE_NAMES } from '../model/types'
import { differs } from './edit'
import { STATE_WORD } from './panels'

/**
 * The states, in a row under the button. Pick one and the button holds it; every edit
 * then goes to that state. A dot means the state differs from rest. The track replays
 * the move from rest into the state under your finger.
 */
export function StateStrip({
  d,
  state,
  onState,
  motionOpen,
  onMotion,
  slow,
  onSlow,
  onScrub,
}: {
  d: Design
  state: StateName
  onState: (s: StateName) => void
  motionOpen: boolean
  onMotion: () => void
  slow: boolean
  onSlow: (v: boolean) => void
  onScrub: (t: number | null) => void
}) {
  const track = useRef<HTMLDivElement>(null)
  const at = (x: number) => {
    const r = track.current!.getBoundingClientRect()
    return Math.max(0, Math.min(1, (x - r.left) / r.width))
  }
  return (
    <div className="sp" role="toolbar" aria-label="States">
      <div className="sp-states" role="radiogroup" aria-label="State">
        {STATE_NAMES.map((s, i) => (
          <button key={s} type="button" role="radio" aria-checked={s === state} title={`${STATE_WORD[s]}  Shift ${i + 1}`} className="sp-state" onClick={() => onState(s)}>
            {STATE_WORD[s]}
            {differs(d, s) && <span className="sp-dot" aria-label="changed" />}
          </button>
        ))}
      </div>
      <button type="button" className="sp-tool" aria-label="Motion" aria-expanded={motionOpen} title="Motion" onClick={onMotion}>
        <CurveGlyph />
      </button>
      <div
        ref={track}
        className="sp-track"
        role="slider"
        aria-label="Replay the move into this state"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={0}
        tabIndex={state === 'rest' ? -1 : 0}
        data-off={state === 'rest' ? '' : undefined}
        onPointerDown={(e) => {
          if (state === 'rest') return
          e.currentTarget.setPointerCapture(e.pointerId)
          const t = at(e.clientX)
          e.currentTarget.style.setProperty('--t', String(t))
          onScrub(t)
        }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
          const t = at(e.clientX)
          e.currentTarget.style.setProperty('--t', String(t))
          onScrub(t)
        }}
        onPointerUp={(e) => {
          e.currentTarget.style.setProperty('--t', '0')
          onScrub(null)
        }}
      >
        <span className="sp-track-fill" />
      </div>
      <button type="button" className="sp-tool sp-slow" aria-pressed={slow} title="Play at a tenth of the speed" onClick={() => onSlow(!slow)}>
        Slow-mo
      </button>
    </div>
  )
}

/** An ease-out arc in pixels: flat start, quick rise, soft settle. */
const px = (cells: [number, number][], k = 2) => cells.map(([x, y]) => `M${x * k} ${y * k}h${k}v${k}h-${k}z`).join('')
const ARC: [number, number][] = (() => {
  // cubic-bezier(0.4, 0, 0.2, 1) sampled per column, joined by vertical runs so the line never breaks
  const rows = [9, 9, 8, 7, 5, 3, 2, 1, 0, 0]
  const out: [number, number][] = []
  rows.forEach((y, x) => {
    const prev = x ? rows[x - 1]! : y
    for (let r = y; r <= Math.max(y, prev - 1); r++) out.push([x, r])
  })
  return out
})()
export function CurveGlyph() {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" shapeRendering="crispEdges">
      <path d={px(ARC)} fill="currentColor" />
    </svg>
  )
}

const DISC: [number, number][] = []
for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) if ((x - 4.5) ** 2 + (y - 4.5) ** 2 < 4.6 ** 2) DISC.push([x, y])
export function GroundGlyph() {
  const lit = DISC.filter(([x]) => x >= 5)
  const dim = DISC.filter(([x, y]) => x < 5 && (x + y) % 2 === 0)
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" shapeRendering="crispEdges">
      <path d={px(lit)} fill="currentColor" />
      <path d={px(dim)} fill="currentColor" opacity="0.7" />
    </svg>
  )
}

/** The light: a pixel sun. */
export function SunGlyph() {
  const core: [number, number][] = []
  for (let y = 3; y < 7; y++) for (let x = 3; x < 7; x++) if (!((x === 3 || x === 6) && (y === 3 || y === 6))) core.push([x, y])
  const rays: [number, number][] = [[4, 0], [5, 0], [4, 9], [5, 9], [0, 4], [0, 5], [9, 4], [9, 5], [1, 1], [8, 1], [1, 8], [8, 8]]
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" shapeRendering="crispEdges">
      <path d={px([...core, ...rays])} fill="currentColor" />
    </svg>
  )
}
