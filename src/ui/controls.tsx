import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode, type KeyboardEvent as RKE, type PointerEvent as ReactPointerEvent } from 'react'
import { Icon } from './Icon'
import { isHex } from '../compile/color'

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const roundTo = (v: number, step: number) => {
  const d = Math.max(0, -Math.floor(Math.log10(step)))
  return +(Math.round(v / step) * step).toFixed(d)
}

/**
 * A number field you scrub by dragging its label, like Figma. Arrow keys step,
 * Shift steps by ten. Typing commits on Enter or blur.
 */
export function Scrub({
  label,
  value,
  onChange,
  min = -Infinity,
  max = Infinity,
  step = 1,
  unit,
  icon,
  wide,
}: {
  label: string
  value: number
  onChange: (v: number, commitKey?: string) => void
  min?: number
  max?: number
  step?: number
  unit?: string
  icon?: string
  wide?: boolean
}) {
  const id = useId()
  const [text, setText] = useState(String(value))
  const [focus, setFocus] = useState(false)
  useEffect(() => {
    if (!focus) setText(String(value))
  }, [value, focus])
  const set = (v: number) => onChange(clamp(roundTo(v, step), min, max), `scrub:${label}`)
  const drag = (e: ReactPointerEvent) => {
    if (e.button !== 0) return
    e.preventDefault()
    const el = e.currentTarget as HTMLElement
    el.setPointerCapture(e.pointerId)
    const x0 = e.clientX
    const v0 = value
    const range = Number.isFinite(max - min) ? max - min : 200 * step
    // a full range takes ~240px of travel; fine steps stay reachable
    const per = Math.max(step, range / 240)
    const move = (ev: PointerEvent) => set(v0 + (ev.clientX - x0) * per * (ev.shiftKey ? 0.1 : 1))
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }
  const key = (e: RKE<HTMLInputElement>) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      set(value + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1))
    } else if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
    else if (e.key === 'Escape') {
      setText(String(value))
      ;(e.target as HTMLInputElement).blur()
    }
  }
  return (
    <div className={`bm-scrub${wide ? ' is-wide' : ''}`}>
      <label htmlFor={id} className="bm-scrub-label" onPointerDown={drag} title={`Drag to change ${label.toLowerCase()}`}>
        {icon ? <Icon name={icon} size={14} /> : <span>{label}</span>}
        {icon && <span className="bm-sr">{label}</span>}
      </label>
      <input
        id={id}
        className="bm-scrub-input"
        inputMode="decimal"
        value={text}
        onFocus={(e) => {
          setFocus(true)
          e.currentTarget.select()
        }}
        onBlur={() => {
          setFocus(false)
          const v = parseFloat(text)
          if (Number.isFinite(v)) set(v)
          else setText(String(value))
        }}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={key}
      />
      {unit && <span className="bm-scrub-unit" aria-hidden="true">{unit}</span>}
    </div>
  )
}

/** A range in an inset well with a raised thumb. Native input, so it is accessible by default. */
export function Slider({
  label,
  value,
  onChange,
  min = 0,
  max = 1,
  step = 0.01,
  format,
}: {
  label: string
  value: number
  onChange: (v: number, commitKey?: string) => void
  min?: number
  max?: number
  step?: number
  format?: (v: number) => string
}) {
  const id = useId()
  const pct = ((value - min) / (max - min || 1)) * 100
  const shown = format ? format(value) : step >= 1 ? String(Math.round(value)) : value.toFixed(step < 0.1 ? 2 : 1)
  return (
    <div className="bm-slider">
      <label htmlFor={id} className="bm-slider-label">
        {label}
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ '--pct': `${clamp(pct, 0, 100)}%` } as CSSProperties}
        onChange={(e) => onChange(parseFloat(e.target.value), `slide:${label}`)}
      />
      <output htmlFor={id} className="bm-slider-value">
        {shown}
      </output>
    </div>
  )
}

export function ColorField({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (v: string, commitKey?: string) => void
}) {
  const id = useId()
  const [text, setText] = useState(value)
  useEffect(() => setText(value), [value])
  const commit = () => {
    const v = text.startsWith('#') ? text : `#${text}`
    if (isHex(v)) onChange(v.toLowerCase())
    else setText(value)
  }
  return (
    <div className="bm-color">
      <label className="bm-color-swatch" style={{ background: value }} title={`Pick ${label.toLowerCase()}`}>
        <input
          type="color"
          value={isHex(value) && value.length === 7 ? value : '#000000'}
          onChange={(e) => onChange(e.target.value, `color:${label}`)}
          aria-label={`${label}, colour picker`}
        />
      </label>
      <label htmlFor={id} className="bm-color-label">
        {label}
      </label>
      <input
        id={id}
        className="bm-color-hex"
        value={text.replace('#', '')}
        spellCheck={false}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
    </div>
  )
}

export interface SegOption<T extends string> {
  value: T
  label: string
  icon?: string
}

/** A radio group drawn as a segmented control: the track is a well, the choice is raised. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  iconsOnly,
  small,
}: {
  label: string
  value: T
  options: SegOption<T>[]
  onChange: (v: T) => void
  iconsOnly?: boolean
  small?: boolean
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const i = Math.max(0, options.findIndex((o) => o.value === value))
  const key = (e: RKE) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!d) return
    e.preventDefault()
    const n = (i + d + options.length) % options.length
    onChange(options[n]!.value)
    refs.current[n]?.focus()
  }
  return (
    <div
      className={`bm-seg${small ? ' is-small' : ''}`}
      role="radiogroup"
      aria-label={label}
      onKeyDown={key}
      style={{ '--n': options.length, '--i': i } as CSSProperties}
    >
      <span className="bm-seg-thumb" aria-hidden="true" />
      {options.map((o, k) => (
        <button
          key={o.value}
          ref={(el) => {
            refs.current[k] = el
          }}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          tabIndex={o.value === value ? 0 : -1}
          className="bm-seg-item"
          title={iconsOnly ? o.label : undefined}
          aria-label={iconsOnly ? o.label : undefined}
          onClick={() => onChange(o.value)}
        >
          {o.icon && <Icon name={o.icon} size={15} />}
          {!iconsOnly && <span>{o.label}</span>}
        </button>
      ))}
    </div>
  )
}

/** A real dropdown: a button and a listbox, with the keyboard behaviour of a select. */
export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  render,
  hideLabel,
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  render?: (o: { value: T; label: string }) => ReactNode
  hideLabel?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const btn = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const id = useId()
  const cur = options.find((o) => o.value === value) ?? options[0]!
  useEffect(() => {
    if (!open) return
    setActive(Math.max(0, options.findIndex((o) => o.value === value)))
    list.current?.focus()
    const close = (e: PointerEvent) => {
      if (!list.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [open, options, value])
  useEffect(() => {
    list.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active])
  const pick = (v: T) => {
    onChange(v)
    setOpen(false)
    btn.current?.focus()
  }
  const key = (e: RKE) => {
    if (e.key === 'ArrowDown') setActive((a) => Math.min(options.length - 1, a + 1))
    else if (e.key === 'ArrowUp') setActive((a) => Math.max(0, a - 1))
    else if (e.key === 'Home') setActive(0)
    else if (e.key === 'End') setActive(options.length - 1)
    else if (e.key === 'Enter' || e.key === ' ') pick(options[active]!.value)
    else if (e.key === 'Escape' || e.key === 'Tab') {
      setOpen(false)
      btn.current?.focus()
    } else return
    e.preventDefault()
  }
  return (
    <div className="bm-select">
      {!hideLabel && (
        <span className="bm-select-label" id={`${id}-l`}>
          {label}
        </span>
      )}
      <button
        ref={btn}
        type="button"
        className="bm-select-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={hideLabel ? undefined : `${id}-l ${id}-b`}
        aria-label={hideLabel ? `${label}: ${cur.label}` : undefined}
        id={`${id}-b`}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            setOpen(true)
          }
        }}
      >
        <span className="bm-select-value">{render ? render(cur) : cur.label}</span>
        <Icon name="chevron" size={14} />
      </button>
      {open && (
        <ul
          ref={list}
          className="bm-menu"
          role="listbox"
          tabIndex={-1}
          aria-label={label}
          aria-activedescendant={`${id}-o${active}`}
          onKeyDown={key}
        >
          {options.map((o, k) => (
            <li
              key={o.value}
              id={`${id}-o${k}`}
              data-i={k}
              role="option"
              aria-selected={o.value === value}
              className={`bm-menu-item${k === active ? ' is-active' : ''}`}
              onPointerEnter={() => setActive(k)}
              onClick={() => pick(o.value)}
            >
              <span className="bm-menu-check">{o.value === value && <Icon name="check" size={14} />}</span>
              {render ? render(o) : o.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function TextField({ label, value, onChange }: { label: string; value: string; onChange: (v: string, k?: string) => void }) {
  const id = useId()
  return (
    <div className="bm-text">
      <label htmlFor={id} className="bm-text-label">
        {label}
      </label>
      <input id={id} className="bm-text-input" value={value} maxLength={60} onChange={(e) => onChange(e.target.value, `text:${label}`)} />
    </div>
  )
}

export function Section({ title, id, children, action }: { title: string; id: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="bm-section" id={`sec-${id}`} aria-labelledby={`sec-${id}-h`}>
      <header className="bm-section-head">
        <h2 id={`sec-${id}-h`}>{title}</h2>
        {action}
      </header>
      <div className="bm-section-body">{children}</div>
    </section>
  )
}

export function IconButton({
  icon,
  label,
  onClick,
  kbd,
  disabled,
  pressed,
}: {
  icon: string
  label: string
  onClick: () => void
  kbd?: string
  disabled?: boolean
  pressed?: boolean
}) {
  return (
    <button
      type="button"
      className="bm-ibtn"
      aria-label={label}
      title={kbd ? `${label}  ${kbd}` : label}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
    >
      <Icon name={icon} size={16} />
    </button>
  )
}
