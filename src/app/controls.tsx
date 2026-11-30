import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'

/**
 * Panel controls. A number is a row you drag sideways to scrub, click to type, or nudge
 * with the arrow keys (Shift for ten steps). Colours are a swatch and a hex field.
 */

const round = (v: number, step: number) => +(Math.round(v / step) * step).toFixed(4)

export function Scrub({
  label,
  value,
  onChange,
  min = -Infinity,
  max = Infinity,
  step = 1,
  unit = '',
  pct = false,
  k,
}: {
  label: string
  value: number
  onChange: (v: number, key: string) => void
  min?: number
  max?: number
  step?: number
  unit?: string
  /** Show a 0..1 value as a whole percent (and type it as one). */
  pct?: boolean
  /** Coalescing key, so a scrub is one undo step. */
  k: string
}) {
  const [typing, setTyping] = useState(false)
  const start = useRef<{ x: number; v: number; moved: boolean } | null>(null)
  const clamp = (v: number) => Math.min(max, Math.max(min, v))
  const set = (v: number) => onChange(round(clamp(v), step), k)

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (typing) return
    e.currentTarget.setPointerCapture(e.pointerId)
    start.current = { x: e.clientX, v: value, moved: false }
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const s = start.current
    if (!s) return
    const dx = e.clientX - s.x
    if (Math.abs(dx) > 2) s.moved = true
    if (s.moved) set(s.v + dx * step * (e.shiftKey ? 10 : 1) * (step < 1 ? 0.5 : 0.5))
  }
  const up = () => {
    const s = start.current
    start.current = null
    if (s && !s.moved) setTyping(true)
  }
  const key = (e: KeyboardEvent) => {
    const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]
    if (d) {
      e.preventDefault()
      set(value + d * step * (e.shiftKey ? 10 : 1))
    } else if (e.key === 'Enter') setTyping(true)
  }
  // Values can be precise inside (the light handle turns layers by fractions); show what a person reads.
  const shown = pct ? `${Math.round(value * 100)}%` : `${+round(value, step).toFixed(step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3)}${unit}`
  return (
    <div
      className="pn-scrub"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={Number.isFinite(min) ? min : undefined}
      aria-valuemax={Number.isFinite(max) ? max : undefined}
      aria-valuetext={shown}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onKeyDown={key}
    >
      <span className="pn-scrub-label">{label}</span>
      {typing ? (
        <input
          className="pn-scrub-input"
          autoFocus
          aria-label={label}
          defaultValue={pct ? String(Math.round(value * 100)) : String(+value.toFixed(3))}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={(e) => {
            const v = parseFloat(e.currentTarget.value)
            if (Number.isFinite(v)) set(pct ? v / 100 : v)
            setTyping(false)
          }}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') setTyping(false)
          }}
        />
      ) : (
        <span className="pn-scrub-value">{shown}</span>
      )}
    </div>
  )
}

export function ColorField({ label, value, onChange, k }: { label: string; value: string; onChange: (v: string, key: string) => void; k: string }) {
  const [text, setText] = useState<string | null>(null)
  return (
    <div className="pn-color">
      <span className="pn-scrub-label">{label}</span>
      <label className="pn-swatch" style={{ background: value }}>
        <input type="color" aria-label={`${label} colour`} value={value} onChange={(e) => onChange(e.target.value, k)} />
      </label>
      <input
        className="pn-hex"
        aria-label={`${label} hex`}
        value={text ?? value}
        spellCheck={false}
        onChange={(e) => {
          setText(e.target.value)
          const v = e.target.value.trim()
          if (/^#[0-9a-f]{6}$/i.test(v)) onChange(v.toLowerCase(), k)
        }}
        onBlur={() => setText(null)}
        onKeyDown={(e) => e.stopPropagation()}
      />
    </div>
  )
}

export function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="pn-seg" role="radiogroup" aria-label={label}>
      {options.map(([v, name]) => (
        <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => onChange(v)}>
          {name}
        </button>
      ))}
    </div>
  )
}

export function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" className="pn-toggle" aria-pressed={on} onClick={() => onChange(!on)}>
      <span className="pn-check" aria-hidden="true" />
      {label}
    </button>
  )
}

export function Row({ children }: { children: ReactNode }) {
  return <div className="pn-row">{children}</div>
}
