import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPE, type ReactNode } from 'react'
import type { Store } from '../model/store'
import type { Design, Micro, Motion, ShadowLayer, StateName, TextCase, TextEffect } from '../model/types'
import { FEELS, SHADOW_PRESETS, ease, spring } from '../model/presets'
import { FONTS, fontHref } from '../compile/fonts'
import { ICONS, iconSvg, sanitizeSvg } from '../compile/icons'
import { bezierAt, motionCurve } from '../compile/spring'
import { rgba } from '../compile/color'
import { addLayer, applyShadowPreset, editShadows, fillIn, moveLayer, removeLayer, setFill, setText, shadowsIn, textIn } from './edit'
import { ColorField, Row, Scrub, Seg, Toggle } from './controls'

/**
 * One small floating panel per part, opened beside the button. Every value here also has
 * a gesture on the stage; the panel is for the exact number.
 */

export const STATE_WORD: Record<StateName, string> = {
  rest: 'Rest',
  hover: 'Hover',
  press: 'Press',
  focus: 'Focus',
  loading: 'Loading',
  success: 'Success',
  disabled: 'Disabled',
}

export function Panel({
  title,
  at,
  bounds,
  children,
  onClose,
  name,
}: {
  title: ReactNode
  /** Anchor in stage px: the point the panel sits beside, and which side of it. */
  at: { x: number; y: number; side: 'right' | 'left' | 'above' }
  bounds: { w: number; h: number }
  children: ReactNode
  onClose: () => void
  name: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 280, h: 300 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const next = { w: el.offsetWidth, h: el.offsetHeight }
    if (Math.abs(next.w - size.w) + Math.abs(next.h - size.h) > 1) setSize(next)
  })
  const pad = 12
  let left: number
  let top: number
  if (at.side === 'above') {
    left = at.x - size.w / 2
    top = at.y - size.h - 10
  } else {
    left = at.side === 'right' ? at.x : at.x - size.w
    top = at.y - size.h / 2
  }
  left = Math.max(pad, Math.min(bounds.w - size.w - pad, left))
  top = Math.max(pad, Math.min(bounds.h - size.h - pad, top))
  return (
    <section
      ref={ref}
      className="pn"
      data-panel={name}
      aria-label={typeof title === 'string' ? title : name}
      // never over the state strip: a tall panel scrolls inside the stage instead
      style={{ left, top, maxHeight: bounds.h - pad * 2 }}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          onClose()
        }
      }}
    >
      <header className="pn-head">
        <h2>{title}</h2>
        <button type="button" className="pn-x" aria-label="Close" onClick={onClose}>
          <svg viewBox="0 0 9 9" width="9" height="9" aria-hidden="true" shapeRendering="crispEdges">
            <path d="M0 0h1v1H0zM8 0h1v1H8zM1 1h1v1H1zM7 1h1v1H7zM2 2h1v1H2zM6 2h1v1H6zM3 3h1v1H3zM5 3h1v1H5zM4 4h1v1H4zM3 5h1v1H3zM5 5h1v1H5zM2 6h1v1H2zM6 6h1v1H6zM1 7h1v1H1zM7 7h1v1H7zM0 8h1v1H0zM8 8h1v1H8z" fill="currentColor" />
          </svg>
        </button>
      </header>
      <div className="pn-body">{children}</div>
    </section>
  )
}

const inState = (s: StateName, word: string) => (s === 'rest' ? word : `${word}, in ${STATE_WORD[s].toLowerCase()}`)

export const panelTitle = (part: string, s: StateName) => {
  const w = { fill: 'Fill', edge: 'Edge', shadow: 'Shadow', label: 'Text', icon: 'Icon', motion: 'Motion' }[part] ?? part
  if (part === 'motion') return s === 'rest' ? 'Motion, back to rest' : `Motion, into ${STATE_WORD[s].toLowerCase()}`
  if (part === 'icon') return w
  return inState(s, w)
}

// ---- shadow

/** Chips are small: draw their shadows at half size, a little stronger, so the shadow is the difference you see. */
const layerCss = (l: ShadowLayer, k = 0.6, boost = 1.5) =>
  `${l.inset ? 'inset ' : ''}${+(l.x * k).toFixed(1)}px ${+(l.y * k).toFixed(1)}px ${+(l.blur * k).toFixed(1)}px ${+(l.spread * k).toFixed(1)}px ${rgba(l.color, Math.min(1, l.opacity * boost))}`
// a preset chip is tiny next to the button, so its shadow is drawn over three times as strong
const stackCss = (ls: ShadowLayer[]) => (ls.length ? ls.map((l) => layerCss(l, 0.7, 3.4)).join(', ') : 'none')

function lightWords(light: { x: number; y: number }): string {
  const deg = (Math.atan2(light.x, -light.y) * 180) / Math.PI
  const dir =
    Math.abs(deg) < 22.5 ? 'above' : Math.abs(deg) > 157.5 ? 'below' : deg > 0 ? (deg < 67.5 ? 'above right' : deg < 112.5 ? 'the right' : 'below right') : deg > -67.5 ? 'above left' : deg > -112.5 ? 'the left' : 'below left'
  return `Light from ${dir}, ${Math.round(Math.hypot(light.x, light.y))} away`
}

export function ShadowPanel({ d, store, s, sel, setSel }: { d: Design; store: Store; s: StateName; sel: number; setSel: (i: number) => void }) {
  const layers = shadowsIn(d, s)
  const l = layers[sel]
  const drag = useRef<{ from: number; y: number } | null>(null)
  const set = (patch: Partial<ShadowLayer>, key: string) => editShadows(store, s, (ls) => void Object.assign(ls[sel]!, patch), `sh:${sel}:${key}`)
  return (
    <>
      <div className="pn-presets" role="group" aria-label="Shadow presets">
        {SHADOW_PRESETS.map((p) => (
          <button key={p.id} type="button" className="pn-preset" onClick={() => applyShadowPreset(store, s, p.layers())}>
            <span className="pn-preset-well" aria-hidden="true">
              <span className="pn-preset-chip" style={{ boxShadow: stackCss(p.layers()) }} />
            </span>
            {p.name}
          </button>
        ))}
      </div>
      <p className="pn-note">{lightWords(d.depth.light)}. Drag the light to turn every layer; drag a shadow to move it, scroll on it to blur.</p>
      <ol className="pn-layers" aria-label="Layers">
        {layers.map((x, i) => (
          <li
            key={i}
            className="pn-layer"
            aria-selected={i === sel}
            data-hidden={x.opacity === 0 ? '' : undefined}
            onClick={() => setSel(i)}
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest('button')) return
              drag.current = { from: i, y: e.clientY }
              e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onPointerMove={(e) => {
              const g = drag.current
              if (!g) return
              const step = Math.round((e.clientY - g.y) / 30)
              const to = Math.max(0, Math.min(layers.length - 1, g.from + step))
              if (to !== g.from) {
                moveLayer(store, g.from, to)
                setSel(to)
                drag.current = { from: to, y: g.y + (to - g.from) * 30 }
              }
            }}
            onPointerUp={() => (drag.current = null)}
          >
            <span className="pn-grip" aria-hidden="true" />
            <span className="pn-layer-chip" style={{ boxShadow: `inset 0 0 0 1px rgb(0 0 0 / 0.07), ${layerCss({ ...x, opacity: Math.max(x.opacity, 0.12) }, 0.35, 2.6)}` }} />
            <span className="pn-layer-name">{x.inset ? 'Inner' : 'Drop'}</span>
            <span className="pn-layer-sum">
              {Math.round(x.x)} {Math.round(x.y)} {Math.round(x.blur)}
            </span>
            <button type="button" className="pn-icon-btn" aria-label={`Remove layer ${i + 1}`} onClick={() => removeLayer(store, i)}>
              <svg viewBox="0 0 9 9" width="9" height="9" aria-hidden="true" shapeRendering="crispEdges">
                <path d="M0 4h9v1H0z" fill="currentColor" />
              </svg>
            </button>
          </li>
        ))}
      </ol>
      <Row>
        <button type="button" className="pn-text-btn" onClick={() => (addLayer(store, s, false), setSel(layers.length))}>
          Add drop shadow
        </button>
        <button type="button" className="pn-text-btn" onClick={() => (addLayer(store, s, true), setSel(layers.length))}>
          Add inner shadow
        </button>
      </Row>
      {l && (
        <div className="pn-grid">
          <Scrub label="X" unit=" px" value={l.x} min={-80} max={80} k="x" onChange={(v) => set({ x: v }, 'x')} />
          <Scrub label="Y" unit=" px" value={l.y} min={-80} max={80} k="y" onChange={(v) => set({ y: v }, 'y')} />
          <Scrub label="Blur" unit=" px" value={l.blur} step={0.5} min={0} max={120} k="b" onChange={(v) => set({ blur: v }, 'b')} />
          <Scrub label="Spread" unit=" px" value={l.spread} min={-60} max={40} k="s" onChange={(v) => set({ spread: v }, 's')} />
          <Scrub label="Opacity" pct value={l.opacity} step={0.01} min={0} max={1} k="o" onChange={(v) => set({ opacity: v }, 'o')} />
          <Toggle label="Inner" on={l.inset} onChange={(v) => set({ inset: v }, 'i')} />
          <ColorField label="Colour" value={l.color} k="c" onChange={(v) => set({ color: v }, 'c')} />
        </div>
      )}
    </>
  )
}

// ---- text

const CASES: [TextCase, string][] = [
  ['lower', 'lowercase'],
  ['none', 'Sentence'],
  ['upper', 'UPPER'],
]
const EFFECTS: [TextEffect, string][] = [
  ['none', 'Flat'],
  ['shadow', 'Shadow'],
  ['engraved', 'Engraved'],
  ['embossed', 'Embossed'],
]

export function TextPanel({ d, store, s }: { d: Design; store: Store; s: StateName }) {
  const t = d.type
  const set = (fn: (x: Design) => void, key?: string) => store.edit(fn, key)
  return (
    <>
      <div className="pn-fonts" role="listbox" aria-label="Font">
        {FONTS.map((f) => (
          <button
            key={f.name}
            type="button"
            role="option"
            aria-selected={f.name === t.font}
            style={{ fontFamily: f.stack }}
            onClick={() => set((x) => void (x.type.font = f.name))}
            onPointerEnter={() => preloadFont(f.name)}
          >
            {f.name}
          </button>
        ))}
      </div>
      <div className="pn-grid">
        <Scrub label="Size" value={t.size} min={9} max={40} k="ts" unit=" px" onChange={(v) => set((x) => void (x.type.size = v), 'type:size')} />
        <Scrub label="Weight" value={t.weight} min={300} max={800} step={10} k="tw" onChange={(v) => set((x) => void (x.type.weight = v), 'type:weight')} />
        <Scrub label="Tracking" value={t.tracking} min={-0.08} max={0.3} step={0.005} k="tt" onChange={(v) => set((x) => void (x.type.tracking = v), 'type:track')} />
        <ColorField label="Colour" value={textIn(d, s)} k="tc" onChange={(v, k) => setText(store, s, v, k)} />
      </div>
      <Seg
        label="Case"
        value={t.case === 'title' ? 'none' : t.case}
        options={CASES}
        onChange={(v) =>
          set((x) => {
            x.type.case = v
            // Sentence: a capital first letter; the rest stays as you typed it (names keep theirs)
            if (v === 'none') x.content.label = x.content.label.charAt(0).toUpperCase() + x.content.label.slice(1)
          })
        }
      />
      <Seg label="Look" value={t.effect} options={EFFECTS} onChange={(v) => set((x) => void (x.type.effect = v))} />
      {s === 'success' && (
        <label className="pn-field">
          <span className="pn-scrub-label">Says</span>
          <input value={d.content.doneLabel} maxLength={32} onKeyDown={(e) => e.stopPropagation()} onChange={(e) => set((x) => void (x.content.doneLabel = e.target.value), 'done')} />
        </label>
      )}
      <p className="pn-note">Click the label to type. Scroll on it to size it.</p>
    </>
  )
}

const preloadFont = (name: string) => {
  const href = fontHref(name)
  if (!href || document.querySelector(`link[data-bm-font="${name}"]`)) return
  const l = document.createElement('link')
  l.rel = 'stylesheet'
  l.href = href
  l.dataset.bmFont = name
  document.head.appendChild(l)
}

/** Load every panel font once, so the list shows each face. */
export function useAllFonts(on: boolean) {
  useEffect(() => {
    if (on) FONTS.forEach((f) => preloadFont(f.name))
  }, [on])
}

// ---- icon

type Place = 'none' | 'start' | 'end' | 'alone'
const PLACES: [Place, string][] = [
  ['none', 'None'],
  ['start', 'Before'],
  ['end', 'After'],
  ['alone', 'Alone'],
]

export function IconPanel({ d, store }: { d: Design; store: Store }) {
  const c = d.content
  const place: Place = c.layout === 'label' ? 'none' : c.layout === 'icon' ? 'alone' : c.iconSide
  const [paste, setPaste] = useState('')
  return (
    <>
      <Seg
        label="Place"
        value={place}
        options={PLACES}
        onChange={(v) =>
          store.edit((x) => {
            if (v === 'none') x.content.layout = 'label'
            else if (v === 'alone') x.content.layout = 'icon'
            else {
              x.content.layout = 'icon-label'
              x.content.iconSide = v
            }
          })
        }
      />
      <div className="pn-icons" role="listbox" aria-label="Icon">
        {ICONS.map((i) => (
          <button
            key={i.name}
            type="button"
            role="option"
            aria-selected={c.icon === i.name}
            aria-label={i.name.replace(/-/g, ' ')}
            title={i.name.replace(/-/g, ' ')}
            onClick={() =>
              store.edit((x) => {
                x.content.icon = i.name
                if (x.content.layout === 'label') x.content.layout = 'icon-label'
              })
            }
            dangerouslySetInnerHTML={{ __html: iconSvg(i.name) }}
          />
        ))}
        {c.iconSvg && (
          <button
            type="button"
            role="option"
            aria-selected={c.icon === 'custom'}
            aria-label="Your icon"
            onClick={() => store.edit((x) => void (x.content.icon = 'custom'))}
            dangerouslySetInnerHTML={{ __html: iconSvg('custom', 2, c.iconSvg) }}
          />
        )}
      </div>
      <label className="pn-field">
        <span className="pn-scrub-label">Your SVG</span>
        <input
          placeholder="Paste an svg here"
          value={paste}
          spellCheck={false}
          onKeyDown={(e) => e.stopPropagation()}
          onChange={(e) => {
            setPaste(e.target.value)
            const svg = sanitizeSvg(e.target.value)
            if (svg && svg.length < 8000) {
              store.edit((x) => {
                x.content.iconSvg = svg
                x.content.icon = 'custom'
                if (x.content.layout === 'label') x.content.layout = 'icon-label'
              })
              setPaste('')
            }
          }}
        />
      </label>
      <div className="pn-grid">
        <Scrub label="Size" value={d.icon.size} min={8} max={40} unit=" px" k="is" onChange={(v) => store.edit((x) => void (x.icon.size = v), 'icon:size')} />
        <Scrub label="Gap" value={d.shape.gap} min={0} max={32} unit=" px" k="ig" onChange={(v) => store.edit((x) => void (x.shape.gap = v), 'icon:gap')} />
      </div>
      <p className="pn-note">Drag the label sideways to set the gap.</p>
    </>
  )
}

// ---- fill

type FillMode = 'solid' | 'gradient' | 'glass' | 'dither'
const FILL_MODES: [FillMode, string][] = [
  ['solid', 'Solid'],
  ['gradient', 'Gradient'],
  ['glass', 'Glass'],
  ['dither', 'Dither'],
]
const modeOf = (d: Design): FillMode => (d.fill.kind === 'shader' ? 'dither' : d.fill.kind)

export function FillPanel({ d, store, s }: { d: Design; store: Store; s: StateName }) {
  const f = d.fill
  const mode = modeOf(d)
  const [stop, setStop] = useState(0)
  const bar = useRef<HTMLDivElement>(null)
  const stops = f.gradient.stops
  const at = (e: { clientX: number }) => {
    const r = bar.current!.getBoundingClientRect()
    return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))
  }
  const sp = f.shader.params
  return (
    <>
      <Seg
        label="Fill"
        value={mode}
        options={FILL_MODES}
        onChange={(v) =>
          store.edit((x) => {
            if (v === 'dither') {
              x.fill.kind = 'shader'
              x.fill.shader.id = 'dither'
            } else x.fill.kind = v
            if (v === 'gradient' && x.fill.gradient.stops.length < 2) x.fill.gradient.stops = [{ color: x.fill.color, at: 0 }, { color: x.fill.color, at: 1 }]
          })
        }
      />
      {mode === 'solid' && <ColorField label="Colour" value={fillIn(d, s)} k="fc" onChange={(v, k) => setFill(store, s, v, k)} />}
      {mode === 'gradient' && (
        <>
          <div
            ref={bar}
            className="pn-gradient"
            style={{ background: `linear-gradient(90deg, ${[...stops].sort((a, b) => a.at - b.at).map((x) => `${x.color} ${x.at * 100}%`).join(', ')})` }}
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).dataset.stop) return
              if (stops.length >= 5) return
              const p = at(e)
              store.edit((x) => void x.fill.gradient.stops.push({ color: x.fill.gradient.stops[stop]?.color ?? x.fill.color, at: +p.toFixed(3) }))
              setStop(stops.length)
            }}
          >
            {stops.map((x, i) => (
              <span
                key={i}
                data-stop=""
                className="pn-stop"
                aria-selected={i === stop}
                style={{ left: `${x.at * 100}%`, background: x.color }}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  setStop(i)
                }}
                onPointerMove={(e) => {
                  if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
                  const p = at(e)
                  store.edit((y) => void (y.fill.gradient.stops[i]!.at = +p.toFixed(3)), `stop:${i}`)
                }}
              />
            ))}
          </div>
          <div className="pn-grid">
            {stops[stop] && (
              <ColorField label="Stop" value={stops[stop]!.color} k={`sc${stop}`} onChange={(v, k) => store.edit((x) => void (x.fill.gradient.stops[stop]!.color = v), k)} />
            )}
            <Scrub label="Angle" value={f.gradient.angle} min={0} max={360} unit="°" k="ga" onChange={(v) => store.edit((x) => void (x.fill.gradient.angle = v), 'grad:angle')} />
            {stops.length > 2 && (
              <button
                type="button"
                className="pn-text-btn"
                onClick={() => {
                  store.edit((x) => void x.fill.gradient.stops.splice(stop, 1))
                  setStop(0)
                }}
              >
                Remove stop
              </button>
            )}
          </div>
          <p className="pn-note">Click the bar to add a stop; drag a stop to move it.</p>
        </>
      )}
      {mode === 'glass' && (
        <div className="pn-grid">
          <ColorField label="Tint" value={fillIn(d, s)} k="gt" onChange={(v, k) => setFill(store, s, v, k)} />
          <Scrub label="Tint amount" pct value={f.glass.opacity} min={0} max={0.7} step={0.01} k="go" onChange={(v) => store.edit((x) => void (x.fill.glass.opacity = v), 'glass:o')} />
          <Scrub label="Blur" value={f.glass.blur} min={0} max={48} unit=" px" k="gb" onChange={(v) => store.edit((x) => void (x.fill.glass.blur = v), 'glass:b')} />
          <Scrub label="Saturate" pct value={f.glass.saturate} min={1} max={2.5} step={0.05} k="gs" onChange={(v) => store.edit((x) => void (x.fill.glass.saturate = v), 'glass:s')} />
        </div>
      )}
      {mode === 'dither' && (
        <div className="pn-grid">
          <ColorField label="Ink" value={String(sp.c0 ?? '#111214')} k="d0" onChange={(v, k) => store.edit((x) => void (x.fill.shader.params.c0 = v), k)} />
          <ColorField label="Light" value={String(sp.c1 ?? '#e8e4da')} k="d1" onChange={(v, k) => store.edit((x) => void (x.fill.shader.params.c1 = v), k)} />
          <Scrub label="Light amount" pct value={Number(sp.bias ?? 0.5)} min={0} max={1} step={0.01} k="db" onChange={(v) => store.edit((x) => void (x.fill.shader.params.bias = v), 'd:bias')} />
          <Scrub label="Pixel" value={Number(sp.pixel ?? 1)} min={1} max={6} k="dp" onChange={(v) => store.edit((x) => void (x.fill.shader.params.pixel = v), 'd:px')} />
          <Scrub label="Scale" value={Number(sp.scale ?? 1.6)} min={0.3} max={4} step={0.05} k="ds" onChange={(v) => store.edit((x) => void (x.fill.shader.params.scale = v), 'd:scale')} />
          <Scrub label="Drift" value={Number(sp.speed ?? 0.4)} min={0} max={2} step={0.05} k="dv" onChange={(v) => store.edit((x) => void (x.fill.shader.params.speed = v), 'd:speed')} />
        </div>
      )}
      <div className="pn-grid">
        <Scrub label="Grain" pct value={f.noise} min={0} max={0.6} step={0.01} k="fn" onChange={(v) => store.edit((x) => void (x.fill.noise = v), 'noise')} />
      </div>
      <p className="pn-note">{mode === 'dither' ? 'Drag the button up or down for more light.' : 'Drag the button: up and down for lightness, sideways for hue.'}</p>
    </>
  )
}

// ---- edge

export function EdgePanel({ d, store }: { d: Design; store: Store }) {
  const b = d.border
  const set = (fn: (x: Design) => void, key: string) => store.edit(fn, key)
  return (
    <>
      <div className="pn-grid">
        <Scrub label="Border" value={b.width} min={0} max={6} step={0.5} unit=" px" k="bw" onChange={(v) => set((x) => void (x.border.width = v), 'b:w')} />
        <ColorField label="Border colour" value={b.color} k="bc" onChange={(v, k) => set((x) => void (x.border.color = v), k)} />
        <Scrub label="Top light" pct value={b.rim} min={0} max={1} step={0.01} k="br" onChange={(v) => set((x) => void (x.border.rim = v), 'b:rim')} />
        <Scrub label="Gloss" pct value={b.sheen} min={0} max={1} step={0.01} k="bs" onChange={(v) => set((x) => void (x.border.sheen = v), 'b:sheen')} />
        <Scrub label="Inner rim" pct value={b.innerRim.opacity} min={0} max={1} step={0.01} k="bo" onChange={(v) => set((x) => void (x.border.innerRim.opacity = v), 'b:io')} />
        <ColorField label="Rim colour" value={b.innerRim.color} k="bic" onChange={(v, k) => set((x) => void (x.border.innerRim.color = v), k)} />
        <Scrub label="Pointer light" pct value={b.pointerLight} min={0} max={1} step={0.01} k="bp" onChange={(v) => set((x) => void (x.border.pointerLight = v), 'b:pl')} />
      </div>
      <p className="pn-note">Scroll on the edge for a thicker border. Drag the corners to round them.</p>
    </>
  )
}

// ---- motion

const MICRO_FOR: Partial<Record<StateName, { pick?: [Micro, string][]; toggles: [Micro, string][] }>> = {
  hover: { toggles: [['shine', 'Shine sweep'], ['nudge', 'Nudge the icon']] },
  press: { toggles: [['ripple', 'Ripple']] },
  loading: {
    pick: [
      ['spinner', 'Spinner'],
      ['dots', 'Dots'],
      ['progress', 'Progress'],
    ],
    toggles: [],
  },
  success: { toggles: [['check', 'Check']] },
}

/** Draws the curve; drag its two handles. A ghost runs along it at the real speed. */
function CurveEditor({ motion, onCurve }: { motion: Motion; onCurve: (c: [number, number, number, number]) => void }) {
  const W = 236
  const H = 150
  const X = (x: number) => 14 + x * (W - 28)
  const Y = (y: number) => H - 28 - y * (H - 56)
  const curve = motionCurve(motion)
  const path = curve.points.map(([t, v], i) => `${i ? 'L' : 'M'}${X(t).toFixed(1)} ${Y(v).toFixed(1)}`).join('')
  const svg = useRef<SVGSVGElement>(null)
  const ghost = useRef<SVGCircleElement>(null)
  const bar = useRef<SVGCircleElement>(null)
  const [grab, setGrab] = useState<0 | 1 | null>(null)

  useEffect(() => {
    let raf = 0
    const t0 = performance.now()
    const cycle = curve.duration + 600
    const frame = (now: number) => {
      const p = Math.min(1, ((now - t0) % cycle) / Math.max(1, curve.duration))
      let v: number
      if (motion.kind === 'ease') v = bezierAt(motion.curve, p)
      else {
        const pts = curve.points
        let j = 1
        while (j < pts.length - 1 && pts[j]![0] < p) j++
        const [ta, va] = pts[j - 1]!
        const [tb, vb] = pts[j]!
        v = va + ((vb - va) * (p - ta)) / Math.max(1e-6, tb - ta)
      }
      ghost.current?.setAttribute('cx', X(p).toFixed(1))
      ghost.current?.setAttribute('cy', Y(v).toFixed(1))
      bar.current?.setAttribute('cy', Y(v).toFixed(1))
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [curve.duration, motion])

  const point = (e: RPE<SVGElement>) => {
    const r = svg.current!.getBoundingClientRect()
    const k = W / r.width
    const x = ((e.clientX - r.left) * k - 14) / (W - 28)
    const y = (H - 28 - (e.clientY - r.top) * k) / (H - 56)
    return [Math.max(0, Math.min(1, x)), Math.max(-0.6, Math.min(1.6, y))] as const
  }
  const c = motion.kind === 'ease' ? motion.curve : null
  return (
    <svg
      ref={svg}
      className="pn-curve"
      viewBox={`0 0 ${W} ${H}`}
      width={W}
      height={H}
      role="img"
      aria-label="Easing curve"
      onPointerMove={(e) => {
        if (grab === null || !c) return
        const [x, y] = point(e)
        const next: [number, number, number, number] = [...c]
        next[grab * 2] = +x.toFixed(3)
        next[grab * 2 + 1] = +y.toFixed(3)
        onCurve(next)
      }}
      onPointerUp={() => setGrab(null)}
      onPointerCancel={() => setGrab(null)}
    >
      <path className="pn-curve-axis" d={`M${X(0)} ${Y(0)}H${X(1)}M${X(0)} ${Y(1)}H${X(1)}`} />
      {c && <path className="pn-curve-arm" d={`M${X(0)} ${Y(0)}L${X(c[0])} ${Y(c[1])}M${X(1)} ${Y(1)}L${X(c[2])} ${Y(c[3])}`} />}
      <path className="pn-curve-line" d={path} />
      <circle ref={ghost} className="pn-curve-ghost" r="4" cx={X(0)} cy={Y(0)} />
      <circle ref={bar} className="pn-curve-ghost" r="4" cx={W - 5} cy={Y(0)} opacity="0.5" />
      {c &&
        ([0, 1] as const).map((i) => (
          <circle
            key={i}
            className="pn-curve-handle"
            data-grab={grab === i ? '' : undefined}
            r="6"
            cx={X(c[i * 2]!)}
            cy={Y(c[i * 2 + 1]!)}
            onPointerDown={(e) => {
              e.currentTarget.ownerSVGElement!.setPointerCapture(e.pointerId)
              setGrab(i)
            }}
          />
        ))}
    </svg>
  )
}

export function MotionPanel({ d, store, s }: { d: Design; store: Store; s: StateName }) {
  const spec = d.states[s]
  const m = spec.motion
  const look = spec.look
  const ms = m.kind === 'ease' ? m.duration : motionCurve(m).duration
  const slow = (s === 'hover' || s === 'press') && ms >= 300
  const setMotion = (next: Motion, key = 'motion') => store.edit((x) => void (x.states[s].motion = next), `${key}:${s}`)
  const setLook = (k: keyof typeof look, v: number) => store.edit((x) => void (x.states[s].look[k] = v), `look:${s}:${k}`)
  const micro = MICRO_FOR[s]
  const toggleMicro = (mm: Micro, on: boolean) =>
    store.edit((x) => {
      const list = x.states[s].patch.micro.filter((y) => y !== mm)
      x.states[s].patch.micro = on ? [...list, mm] : list
    })
  return (
    <>
      <Seg
        label="Feel"
        value={FEELS.find((f) => JSON.stringify(f.motion(s)) === JSON.stringify(m))?.id ?? ''}
        options={FEELS.map((f) => [f.id, f.name])}
        onChange={(id) => {
          const f = FEELS.find((x) => x.id === id)!
          store.edit((x) => {
            for (const k of Object.keys(x.states) as StateName[]) x.states[k].motion = f.motion(k)
          })
        }}
      />
      <Seg
        label="Curve or spring"
        value={m.kind}
        options={[
          ['ease', 'Curve'],
          ['spring', 'Spring'],
        ]}
        onChange={(k) => setMotion(k === 'ease' ? ease(s === 'press' ? 160 : Math.min(ms, 240), [0.23, 1, 0.32, 1]) : spring(520, 30))}
      />
      <CurveEditor motion={m} onCurve={(c) => m.kind === 'ease' && setMotion({ ...m, curve: c }, 'curve')} />
      <div className="pn-grid">
        {m.kind === 'ease' ? (
          <Scrub label="Duration" value={m.duration} min={0} max={1200} step={10} unit=" ms" k="md" onChange={(v) => setMotion({ ...m, duration: v }, 'dur')} />
        ) : (
          <>
            <Scrub label="Stiffness" value={m.stiffness} min={40} max={1500} step={10} k="mk" onChange={(v) => setMotion({ ...m, stiffness: v }, 'k')} />
            <Scrub label="Damping" value={m.damping} min={4} max={90} k="mc" onChange={(v) => setMotion({ ...m, damping: v }, 'c')} />
            <Scrub label="Mass" value={m.mass} min={0.3} max={4} step={0.05} k="mm" onChange={(v) => setMotion({ ...m, mass: v }, 'm')} />
          </>
        )}
      </div>
      <p className="pn-note" data-warn={slow ? '' : undefined}>
        {slow ? `At ${ms} ms a ${s} reads as lag. Keep it under 300.` : `Settles in ${ms} ms.`}
      </p>
      {s !== 'rest' && (
        <div className="pn-grid">
          <Scrub label="Scale" pct value={look.scale} min={0.8} max={1.15} step={0.005} k="ls" onChange={(v) => setLook('scale', v)} />
          <Scrub label="Lift" value={-look.y} min={-8} max={8} unit=" px" k="ly" onChange={(v) => setLook('y', -v)} />
          <Scrub label="Brightness" pct value={look.brightness} min={0.4} max={2} step={0.01} k="lb" onChange={(v) => setLook('brightness', v)} />
          <Scrub label="Opacity" pct value={look.opacity} min={0} max={1} step={0.01} k="lo" onChange={(v) => setLook('opacity', v)} />
        </div>
      )}
      {micro && (
        <div className="pn-micro">
          {micro.pick && (
            <Seg
              label="Loading shows"
              value={(spec.patch.micro.find((x) => micro.pick!.some(([p]) => p === x)) ?? 'spinner') as Micro}
              options={micro.pick}
              onChange={(v) => store.edit((x) => void (x.states[s].patch.micro = [...x.states[s].patch.micro.filter((y) => !micro.pick!.some(([p]) => p === y)), v]))}
            />
          )}
          {micro.toggles.map(([mm, word]) => (
            <Toggle key={mm} label={word} on={spec.patch.micro.includes(mm)} onChange={(v) => toggleMicro(mm, v)} />
          ))}
          {s === 'press' && <PressIn d={d} store={store} />}
        </div>
      )}
    </>
  )
}

/** Press in: an inner shadow that shows only while pressed. */
function PressIn({ d, store }: { d: Design; store: Store }) {
  const press = shadowsIn(d, 'press')
  const idx = press.findIndex((l, i) => l.inset && l.opacity > 0 && (d.depth.shadows[i]?.opacity ?? 0) === 0)
  return (
    <Toggle
      label="Press in"
      on={idx >= 0}
      onChange={(on) => {
        if (on) addLayer(store, 'press', true)
        else removeLayer(store, idx)
      }}
    />
  )
}
