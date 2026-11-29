import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPE } from 'react'
import type { Store } from '../model/store'
import { useStore } from '../model/store'
import { decodeDoc, hashPayload } from '../model/share'
import { validateDoc } from '../model/validate'
import type { Corners, Design } from '../model/types'
import { MATERIALS, SIZES, material, pressOf, withPress, type MaterialId, type SizeId } from '../model/presets'
import { classOf } from '../compile/css'
import { fontByName } from '../compile/fonts'
import { compiledFor, useCanvasCss, useFonts } from './compiled'
import { ButtonPreview } from './Preview'
import { ExportSheet } from './ExportPanel'
import { Feel } from './Feel'

const SAVE_KEY = 'button-maker:v2'
type CornerId = keyof Corners
const CORNERS: CornerId[] = ['tl', 'tr', 'br', 'bl']
type EdgeId = 'l' | 'r' | 't' | 'b'
const EDGES: EdgeId[] = ['l', 'r', 't', 'b']

const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Where the corner's handle sits on its curve: the 45° point, inset from the corner by r times this. */
const inset = (d: Design) => (d.shape.corner === 'squircle' ? 1 - 2 ** -0.25 : 1 - Math.SQRT1_2)

const materialOf = (d: Design): MaterialId => (MATERIALS.find((m) => m.id === d.id)?.id ?? 'paper')

const sizeOf = (d: Design): SizeId => {
  const h = d.shape.height
  return (Object.keys(SIZES) as SizeId[]).reduce((a, b) => (Math.abs(SIZES[b].height - h) < Math.abs(SIZES[a].height - h) ? b : a))
}

type Drag =
  | { kind: 'corner'; id: CornerId; one: boolean }
  | { kind: 'edge'; id: EdgeId; start: number; padX: number; height: number }

export function App({ store }: { store: Store }) {
  const doc = useStore(store, (s) => s.doc)
  const view = useStore(store, (s) => s.view)
  const d = doc.designs.find((x) => x.id === doc.selected) ?? doc.designs[0]!
  const css = useCanvasCss([d])
  useFonts([d])
  const { compiled } = compiledFor(d)
  const mat = materialOf(d)

  const stageRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const btnRef = useRef<HTMLButtonElement | null>(null)
  const [stage, setStage] = useState({ w: 1200, h: 800 })
  const [drag, setDrag] = useState<Drag | null>(null)
  const [readout, setReadout] = useState<null | { x: number; y: number; text: string }>(null)
  const [editing, setEditing] = useState(false)
  const [labelBox, setLabelBox] = useState<null | { left: number; top: number; width: number; height: number }>(null)
  const [width, setWidth] = useState(160)

  // ---- doc in, doc out: a share link wins, then the last session
  useEffect(() => {
    const payload = hashPayload()
    const take = (x: ReturnType<typeof validateDoc>) => {
      if (!x) return
      const one = x.designs.find((y) => y.id === x.selected) ?? x.designs[0]!
      store.loadDoc({ designs: [one], selected: one.id })
    }
    if (payload) void decodeDoc(payload).then(take)
    else {
      try {
        const raw = localStorage.getItem(SAVE_KEY)
        if (raw) take(validateDoc(JSON.parse(raw)))
      } catch {
        /* private window: start fresh */
      }
    }
    document.documentElement.dataset.ready = ''
  }, [store])
  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(doc))
      } catch {
        /* storage blocked */
      }
    }, 300)
    return () => window.clearTimeout(t)
  }, [doc])

  // ---- fit: a 48px button fills about 40% of the stage height; wide labels shrink to fit
  useLayoutEffect(() => {
    const el = stageRef.current!
    const ro = new ResizeObserver(() => setStage({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useLayoutEffect(() => {
    const b = btnRef.current
    if (b) setWidth(b.offsetWidth)
  })
  const params = new URLSearchParams(location.search)
  const forced = Number(params.get('zoom')) || 0
  // the handles live outside the zoomed layer, in stage px: at a high zoom a 14 px handle
  // inside it would be under 1 px in its own space, and browsers stop hit-testing it
  const [rect, setRect] = useState<null | { x: number; y: number; w: number; h: number }>(null)
  useLayoutEffect(() => {
    const f = frameRef.current
    const st = stageRef.current
    if (!f || !st) return
    const a = f.getBoundingClientRect()
    const b = st.getBoundingClientRect()
    const k = st.offsetWidth ? b.width / st.offsetWidth : 1
    const next = { x: (a.left - b.left) / k, y: (a.top - b.top) / k, w: a.width / k, h: a.height / k }
    setRect((p) => (p && Math.abs(p.x - next.x) + Math.abs(p.y - next.y) + Math.abs(p.w - next.w) + Math.abs(p.h - next.h) < 0.5 ? p : next))
  })
  const zoom = forced || clamp(Math.min((stage.h * 0.4) / 48, (stage.w * 0.82) / Math.max(width, 1)), 1, 12)

  // ---- the label is edited in place: an input laid over the label's own box
  useLayoutEffect(() => {
    if (!editing) return setLabelBox(null)
    const b = btnRef.current
    const span = b?.querySelector<HTMLElement>(`.${classOf(compiled.name, 'label')}`)
    if (!b || !span) return
    setLabelBox({ left: b.offsetLeft + span.offsetLeft, top: b.offsetTop + span.offsetTop, width: span.offsetWidth, height: span.offsetHeight })
  }, [editing, d, compiled.name])

  const replaceWith = useCallback(
    (next: Design) => {
      store.loadDoc({ designs: [next], selected: next.id })
    },
    [store],
  )

  /** A material on the current ground, keeping your label, feel and (once shaped) shape. */
  const remake = useCallback(
    (id: MaterialId, ground = view.ground, from = d) => {
      let next = material(id, ground)
      next.content = { ...next.content, label: from.content.label }
      if (view.shaped || id === materialOf(from)) next.shape = structuredClone(from.shape)
      const { depth, ms } = pressOf(from)
      next = withPress(next, depth, ms)
      return next
    },
    [d, view.ground, view.shaped],
  )

  const setMaterial = useCallback((id: MaterialId) => replaceWith(remake(id)), [remake, replaceWith])
  const setGround = useCallback(
    (g: 'light' | 'dark') => {
      store.view({ ground: g })
      replaceWith(remake(mat, g))
    },
    [store, remake, replaceWith, mat],
  )
  const setSize = useCallback(
    (s: SizeId) => {
      const z = SIZES[s]
      store.edit((x) => {
        const k = z.height / x.shape.height
        for (const c of CORNERS) x.shape.radii[c] = Math.round(x.shape.radii[c] * k)
        x.shape.height = z.height
        x.shape.padX = Math.round(x.shape.padX * k)
        x.type.size = Math.round(x.type.size * k)
      })
    },
    [store],
  )

  // ---- keys: 1 to 4 material, T ground, E export, undo and redo
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        return e.shiftKey ? store.redo() : store.undo()
      }
      if (isTyping(e.target) || mod || e.altKey) return
      const n = Number(e.key)
      if (n >= 1 && n <= MATERIALS.length) setMaterial(MATERIALS[n - 1]!.id)
      else if (e.key === 't') setGround(view.ground === 'light' ? 'dark' : 'light')
      else if (e.key === 'e') store.view({ open: view.open === 'export' ? null : 'export' })
      else if (e.key === 'Escape') store.view({ open: null })
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [store, setMaterial, setGround, view.ground, view.open])

  // ---- scroll on the button changes material, one step per flick
  useEffect(() => {
    const el = frameRef.current!
    let acc = 0
    let lock = 0
    const on = (e: WheelEvent) => {
      e.preventDefault()
      const now = performance.now()
      if (now < lock) return
      acc += Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX
      if (Math.abs(acc) < 40) return
      const i = MATERIALS.findIndex((m) => m.id === mat)
      const step = acc > 0 ? 1 : -1
      acc = 0
      lock = now + 320
      setMaterial(MATERIALS[(i + step + MATERIALS.length) % MATERIALS.length]!.id)
    }
    el.addEventListener('wheel', on, { passive: false })
    return () => el.removeEventListener('wheel', on)
  }, [mat, setMaterial])

  // ---- direct manipulation
  const local = (e: { clientX: number; clientY: number }) => {
    const r = frameRef.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left) / zoom, y: (e.clientY - r.top) / zoom, w: r.width / zoom, h: r.height / zoom }
  }

  const startCorner = (id: CornerId) => (e: RPE<HTMLElement>) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ kind: 'corner', id, one: e.altKey })
    store.view({ shaped: true })
  }
  const startEdge = (id: EdgeId) => (e: RPE<HTMLElement>) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = local(e)
    setDrag({ kind: 'edge', id, start: id === 'l' || id === 'r' ? p.x : p.y, padX: d.shape.padX, height: d.shape.height })
    store.view({ shaped: true })
  }
  const move = (e: RPE<HTMLElement>) => {
    if (!drag) return
    const p = local(e)
    if (drag.kind === 'corner') {
      const cx = drag.id === 'tl' || drag.id === 'bl' ? 0 : p.w
      const cy = drag.id === 'tl' || drag.id === 'tr' ? 0 : p.h
      const off = (Math.max(0, Math.abs(p.x - cx)) + Math.max(0, Math.abs(p.y - cy))) / 2
      const max = Math.min(p.w, p.h) / 2
      let r = off / inset(d)
      if (r < 1.5) r = 0
      if (r > max - 2) r = max
      r = Math.round(clamp(r, 0, max))
      store.edit((x) => {
        x.shape.kind = 'custom'
        if (drag.one) x.shape.radii[drag.id] = r
        else x.shape.radii = { tl: r, tr: r, br: r, bl: r }
      }, `corner:${drag.id}`)
      setReadout({ x: e.clientX, y: e.clientY, text: `${r === max ? 'pill' : `radius ${r}`}${d.shape.corner === 'squircle' && r > 0 && r < max ? ', squircle' : ''}` })
    } else {
      const now = drag.id === 'l' || drag.id === 'r' ? p.x : p.y
      const delta = (now - drag.start) * (drag.id === 'l' || drag.id === 't' ? -1 : 1)
      if (drag.id === 'l' || drag.id === 'r') {
        const padX = Math.round(clamp(drag.padX + delta, 6, 160))
        store.edit((x) => void (x.shape.padX = padX), `edge:x`)
        setReadout({ x: e.clientX, y: e.clientY, text: `padding ${padX}` })
      } else {
        const height = Math.round(clamp(drag.height + delta * 2, 24, 96))
        store.edit((x) => {
          x.shape.height = height
          const max = height / 2
          for (const c of CORNERS) x.shape.radii[c] = Math.min(x.shape.radii[c], max)
        }, `edge:y`)
        setReadout({ x: e.clientX, y: e.clientY, text: `height ${height}` })
      }
    }
  }
  const end = () => {
    setDrag(null)
    setReadout(null)
  }
  const toggleCorner = () => store.edit((x) => void (x.shape.corner = x.shape.corner === 'squircle' ? 'round' : 'squircle'))

  // a quick click on the label types into it; holding the button just presses it
  const down = useRef({ x: 0, y: 0, t: 0 })
  const onBtnDown = (e: RPE<HTMLElement>) => {
    down.current = { x: e.clientX, y: e.clientY, t: performance.now() }
  }
  const onBtnUp = (e: RPE<HTMLElement>) => {
    const q = down.current
    const quick = performance.now() - q.t < 320 && Math.hypot(e.clientX - q.x, e.clientY - q.y) < 4
    const onLabel = (e.target as HTMLElement).closest(`.${classOf(compiled.name, 'label')}`)
    if (quick && onLabel) setEditing(true)
  }

  const r = d.shape.radii
  const k = inset(d)
  const cornerPos = (c: CornerId) => {
    const off = r[c] * k * zoom
    return {
      left: c === 'tl' || c === 'bl' ? off : undefined,
      right: c === 'tr' || c === 'br' ? off : undefined,
      top: c === 'tl' || c === 'tr' ? off : undefined,
      bottom: c === 'bl' || c === 'br' ? off : undefined,
    }
  }
  const labelClass = classOf(compiled.name, 'label')
  const { depth, ms } = pressOf(d)

  return (
    <main className="st" data-film={params.has('film') ? '' : undefined} data-theme={view.ground} data-ground={view.ground} data-material={mat} data-dragging={drag ? drag.kind : undefined}>
      <style>{css}</style>
      {d.fill.kind === 'glass' && (
        <style>{`.st-frame .${classOf(compiled.name, 'root')}{-webkit-backdrop-filter:blur(${(d.fill.glass.blur / zoom).toFixed(3)}px) saturate(${d.fill.glass.saturate});backdrop-filter:blur(${(d.fill.glass.blur / zoom).toFixed(3)}px) saturate(${d.fill.glass.saturate})}`}</style>
      )}
      {editing && <style>{`.st-frame .${labelClass}{color:transparent}`}</style>}
      <h1 className="bm-sr">Button maker</h1>
      <div className="st-photo" aria-hidden="true" />
      <div className="st-stage" ref={stageRef}>
        <div className="st-zoom" style={{ scale: String(zoom), ['--inv' as string]: String(1 / zoom) }}>
          <div className="st-frame" ref={frameRef} onPointerDown={onBtnDown} onPointerUp={onBtnUp}>
            <ButtonPreview compiled={compiled} buttonRef={(el) => (btnRef.current = el)} />
            {labelBox && (
              <input
                className="st-label-input"
                aria-label="Label"
                autoFocus
                value={d.content.label}
                spellCheck={false}
                style={{
                  ...labelBox,
                  width: labelBox.width + 2,
                  fontFamily: fontByName(d.type.font).stack,
                  fontSize: d.type.size,
                  fontWeight: d.type.weight,
                  letterSpacing: `${d.type.tracking}em`,
                  color: d.type.color,
                  caretColor: d.type.color,
                  textTransform: d.type.case === 'lower' ? 'lowercase' : d.type.case === 'upper' ? 'uppercase' : 'none',
                }}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => store.edit((x) => void (x.content.label = e.target.value.slice(0, 48)), 'label')}
                onBlur={() => setEditing(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
                }}
              />
            )}
          </div>
        </div>
        <div className="st-handles" aria-hidden="true" style={rect ? { left: rect.x, top: rect.y, width: rect.w, height: rect.h } : { display: 'none' }}>
          {EDGES.map((id) => (
            <span key={id} className="st-edge" data-edge={id} onPointerDown={startEdge(id)} onPointerMove={move} onPointerUp={end} onPointerCancel={end} />
          ))}
          {CORNERS.map((c) => (
            <span
              key={c}
              className="st-corner"
              data-corner={c}
              data-active={drag?.kind === 'corner' && drag.id === c ? '' : undefined}
              style={cornerPos(c)}
              onPointerDown={startCorner(c)}
              onPointerMove={move}
              onPointerUp={end}
              onPointerCancel={end}
              onDoubleClick={toggleCorner}
            />
          ))}
        </div>
        {readout && (
          <output className="st-readout" style={{ left: readout.x + 18, top: readout.y + 18 }}>
            {readout.text}
          </output>
        )}
      </div>

      <nav className="st-bar" aria-label="Button">
        <div className="st-mats" role="radiogroup" aria-label="Material">
          {MATERIALS.map((m, i) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={m.id === mat}
              aria-label={m.name}
              title={`${m.name}  ${i + 1}`}
              className="st-mat"
              data-m={m.id}
              onClick={() => setMaterial(m.id)}
            >
              <span />
            </button>
          ))}
        </div>
        <button
          type="button"
          className="st-tool st-ground"
          aria-label={view.ground === 'light' ? 'Dark ground' : 'Light ground'}
          title="Ground  T"
          onClick={() => setGround(view.ground === 'light' ? 'dark' : 'light')}
        >
          <GroundGlyph />
        </button>
        <div className="st-sizes" role="radiogroup" aria-label="Size">
          {(Object.keys(SIZES) as SizeId[]).map((s) => (
            <button key={s} type="button" role="radio" aria-checked={sizeOf(d) === s} className="st-tool st-size" onClick={() => setSize(s)}>
              {s.toUpperCase()}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="st-tool st-feel-btn"
          aria-label="Press feel"
          aria-expanded={view.open === 'feel'}
          title="Press feel"
          onClick={() => store.view({ open: view.open === 'feel' ? null : 'feel' })}
        >
          <CurveGlyph />
        </button>
        <button type="button" className="st-export-btn" aria-expanded={view.open === 'export'} onClick={() => store.view({ open: view.open === 'export' ? null : 'export' })}>
          Export
        </button>
        {view.open === 'feel' && (
          <Feel
            depth={depth}
            ms={ms}
            onChange={(dp, t) => {
              const next = withPress(d, dp, t)
              store.edit((x) => void (x.states = next.states), 'feel')
            }}
          />
        )}
      </nav>
      {view.open === 'export' && <ExportSheet store={store} onClose={() => store.view({ open: null })} />}
    </main>
  )
}

/** Pixel glyphs, drawn on a 10x10 grid: a press curve, and a half-lit disc for the ground. */
const px = (cells: [number, number][], k = 2) => cells.map(([x, y]) => `M${x * k} ${y * k}h${k}v${k}h-${k}z`).join('')

// an ease-out: falls fast, settles, ends on the handle
const CURVE: [number, number][] = [
  [0, 1], [1, 1], [2, 2], [3, 3], [3, 4], [4, 5], [4, 6], [5, 7], [6, 7], [7, 8], [8, 8], [9, 8],
]
function CurveGlyph() {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" shapeRendering="crispEdges">
      <path d={px(CURVE)} fill="currentColor" opacity="0.55" />
      <path d={px([[6, 7], [7, 7], [6, 8], [7, 8]])} fill="currentColor" />
    </svg>
  )
}

const DISC: [number, number][] = []
for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) if ((x - 4.5) ** 2 + (y - 4.5) ** 2 < 4.6 ** 2) DISC.push([x, y])
function GroundGlyph() {
  const lit = DISC.filter(([x]) => x >= 5)
  // the dark half is dithered: every other cell
  const dim = DISC.filter(([x, y]) => x < 5 && (x + y) % 2 === 0)
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" shapeRendering="crispEdges">
      <path d={px(lit)} fill="currentColor" />
      <path d={px(dim)} fill="currentColor" opacity="0.7" />
    </svg>
  )
}
