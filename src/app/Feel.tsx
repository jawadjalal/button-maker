import { useRef, type KeyboardEvent, type PointerEvent } from 'react'

/**
 * The press as one handle. Across is time (0 to 300 ms), down is depth (scale 1 to 0.85).
 * The curve is the press easing, drawn from rest to the handle, then held.
 */
const W = 240
const H = 132
const PAD = 14
const T_MAX = 300
const D_MIN = 0.85

const tx = (ms: number) => PAD + (ms / T_MAX) * (W - PAD * 2)
const ty = (depth: number) => PAD + ((1 - depth) / (1 - D_MIN)) * (H - PAD * 2)

export function Feel({ depth, ms, onChange }: { depth: number; ms: number; onChange: (depth: number, ms: number) => void }) {
  const svg = useRef<SVGSVGElement>(null)
  const x = tx(ms)
  const y = ty(depth)
  // cubic-bezier(.3, 0, .2, 1) from (PAD, top) to the handle
  const x0 = PAD
  const y0 = ty(1)
  const path = `M${x0} ${y0} C${x0 + (x - x0) * 0.3} ${y0} ${x0 + (x - x0) * 0.2} ${y} ${x} ${y} L${W - PAD} ${y}`

  const set = (e: PointerEvent<SVGElement>) => {
    const r = svg.current!.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * W
    const py = ((e.clientY - r.top) / r.height) * H
    const t = Math.round(Math.min(T_MAX, Math.max(60, ((px - PAD) / (W - PAD * 2)) * T_MAX)) / 10) * 10
    const dp = Math.round(Math.min(1, Math.max(D_MIN, 1 - ((py - PAD) / (H - PAD * 2)) * (1 - D_MIN))) * 200) / 200
    onChange(dp, t)
  }
  const key = (e: KeyboardEvent) => {
    const step = { ArrowLeft: [0, -10], ArrowRight: [0, 10], ArrowUp: [0.005, 0], ArrowDown: [-0.005, 0] }[e.key]
    if (!step) return
    e.preventDefault()
    onChange(Math.min(1, Math.max(D_MIN, +(depth + step[0]!).toFixed(3))), Math.min(T_MAX, Math.max(60, ms + step[1]!)))
  }

  return (
    <div className="st-feel" role="group" aria-label="Press feel">
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        width={W}
        height={H}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          set(e)
        }}
        onPointerMove={(e) => e.buttons && set(e)}
      >
        <path className="st-feel-axis" d={`M${PAD} ${ty(1)}H${W - PAD}M${tx(160)} ${PAD}V${H - PAD}`} />
        <path className="st-feel-curve" d={path} />
        <circle
          className="st-feel-handle"
          cx={x}
          cy={y}
          r={7}
          tabIndex={0}
          role="slider"
          aria-label="Press depth and time"
          aria-valuetext={`${ms} milliseconds, scale ${depth.toFixed(3)}`}
          aria-valuenow={ms}
          aria-valuemin={60}
          aria-valuemax={T_MAX}
          onKeyDown={key}
        />
      </svg>
      <p className="st-feel-read">
        <span>{ms} ms</span>
        <span>scale {depth.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')}</span>
      </p>
    </div>
  )
}
