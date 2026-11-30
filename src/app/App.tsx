import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPE } from 'react'
import type { Store } from '../model/store'
import { useStore } from '../model/store'
import { decodeDoc, hashPayload } from '../model/share'
import { validateDoc } from '../model/validate'
import type { Context, Corners, Design, Ground, Part, StateName } from '../model/types'
import { PARTS, STATE_NAMES } from '../model/types'
import { MATERIALS, SIZES, material, type MaterialId, type SizeId } from '../model/presets'
import { classOf } from '../compile/css'
import { fontByName } from '../compile/fonts'
import { hexToRgb } from '../compile/color'
import { compiledFor, useCanvasCss, useFonts } from './compiled'
import { ButtonPreview } from './Preview'
import { ExportSheet } from './ExportPanel'
import { editShadows, fillIn, moveLight, setFill, shadowsIn } from './edit'
import { EdgePanel, FillPanel, IconPanel, MotionPanel, Panel, ShadowPanel, TextPanel, panelTitle, useAllFonts } from './panels'
import { GroundGlyph, StateStrip, SunGlyph } from './strip'

const SAVE_KEY = 'button-maker:v3'
type CornerId = keyof Corners
const CORNERS: CornerId[] = ['tl', 'tr', 'br', 'bl']
type EdgeId = 'l' | 'r' | 't' | 'b'
const EDGES: EdgeId[] = ['l', 'r', 't', 'b']
const PART_WORD: Record<Part, string> = { fill: 'Fill', edge: 'Edge', shadow: 'Shadow', label: 'Text', icon: 'Icon', motion: 'Motion' }

const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Where the corner's handle sits on its curve: the 45° point, inset from the corner by r times this. */
const inset = (d: Design) => (d.shape.corner === 'squircle' ? 1 - 2 ** -0.25 : 1 - Math.SQRT1_2)
const materialOf = (d: Design): MaterialId => MATERIALS.find((m) => m.id === d.id)?.id ?? 'paper'
const sizeOf = (d: Design): SizeId => {
  const h = d.shape.height
  return (Object.keys(SIZES) as SizeId[]).reduce((a, b) => (Math.abs(SIZES[b].height - h) < Math.abs(SIZES[a].height - h) ? b : a))
}

// ---- colour, for the fill gesture
function toHsl(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255) as [number, number, number]
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const dd = max - min
  const s = l > 0.5 ? dd / (2 - max - min) : dd / (max + min)
  const h = max === r ? (g - b) / dd + (g < b ? 6 : 0) : max === g ? (b - r) / dd + 2 : (r - g) / dd + 4
  return [h * 60, s, l]
}
function toHex(h: number, s: number, l: number): string {
  h = ((h % 360) + 360) % 360
  const k = (n: number) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))
  return '#' + [f(0), f(8), f(4)].map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('')
}

/** The design without what you shaped or typed: if it still matches its material, a ground change may remake it. */
const pristine = (d: Design, ground: Ground) => {
  const m = material(materialOf(d), ground)
  const pick = (x: Design) => JSON.stringify([x.fill, x.border, x.depth, x.type, x.icon, Object.values(x.states).map((s) => [s.look, s.patch])])
  return pick(m) === pick(d)
}

type Drag =
  | { kind: 'corner'; id: CornerId; one: boolean }
  | { kind: 'edge'; id: EdgeId; cx: number; cy: number; padX: number; height: number }
  | { kind: 'light' }
  | { kind: 'shadow'; i: number; x0: number; y0: number; cx: number; cy: number }
  | { kind: 'fill'; cx: number; cy: number; at: number; hsl: [number, number, number]; bias: number; stops: string[]; moved: boolean }
  | { kind: 'label'; cx: number; gap: number; moved: boolean }

type Rect = { x: number; y: number; w: number; h: number }

export function App({ store }: { store: Store }) {
  const doc = useStore(store, (s) => s.doc)
  const view = useStore(store, (s) => s.view)
  const d = doc.designs.find((x) => x.id === doc.selected) ?? doc.designs[0]!
  const css = useCanvasCss([d])
  useFonts([d])
  useAllFonts(view.part === 'label')
  const { compiled } = compiledFor(d)
  const mat = materialOf(d)
  const s = view.state
  const part = view.part

  const mainRef = useRef<HTMLElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const btnRef = useRef<HTMLButtonElement | null>(null)
  const [stage, setStage] = useState({ w: 1200, h: 800 })
  const [drag, setDrag] = useState<Drag | null>(null)
  const dragRef = useRef<Drag | null>(null)
  dragRef.current = drag
  const [hover, setHover] = useState<Part | null>(null)
  const [readout, setReadout] = useState<null | { x: number; y: number; text: string }>(null)
  const [editing, setEditing] = useState(false)
  const [labelBox, setLabelBox] = useState<null | { left: number; top: number; width: number; height: number }>(null)
  const [width, setWidth] = useState(160)
  const [sel, setSel] = useState(0)
  const [slow, setSlow] = useState(false)
  const params = new URLSearchParams(location.search)
  const film = params.has('film')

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

  // ---- fit: the button fills about 40% of the stage height; an open panel takes the right side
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
  const wide = stage.w > 760
  const side = part && wide ? 330 : 0
  const ctxW = view.context === 'pair' ? width + 100 : width
  const frac = part === 'shadow' ? 0.27 : part ? 0.34 : 0.4
  const fit =
    view.context === 'dialog'
      ? clamp(Math.min(((stage.w - side) * 0.8) / 380, (stage.h * 0.62) / 200), 1, 3)
      : clamp(Math.min((stage.h * frac) / 48, ((stage.w - side) * 0.8) / Math.max(ctxW, 1)), 1, 12)
  // hold the zoom still while a drag is under way: refitting mid-drag would move the button under the pointer
  const held = useRef(fit)
  if (!drag) held.current = fit
  const zoom = Number(params.get('zoom')) || held.current
  const shiftY = 0

  // the handles live outside the zoomed layer, in stage px: at a high zoom a 14 px handle
  // inside it would be under 1 px in its own space, and browsers stop hit-testing it
  const [rect, setRect] = useState<Rect | null>(null)
  const measure = useCallback(() => {
    const f = btnRef.current
    const st = stageRef.current
    if (!f || !st) return
    const a = f.getBoundingClientRect()
    const b = st.getBoundingClientRect()
    const k = st.offsetWidth ? b.width / st.offsetWidth : 1
    const next = { x: (a.left - b.left) / k, y: (a.top - b.top) / k, w: a.width / k, h: a.height / k }
    setRect((p) => (p && Math.abs(p.x - next.x) + Math.abs(p.y - next.y) + Math.abs(p.w - next.w) + Math.abs(p.h - next.h) < 0.5 ? p : next))
  }, [])
  useLayoutEffect(measure)
  // the zoom eases when a panel opens: follow it for its length
  useEffect(() => {
    let raf = 0
    const end = performance.now() + 340
    const tick = () => {
      measure()
      if (performance.now() < end) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [zoom, side, shiftY, measure, d])

  // ---- the label is edited in place: an input laid over the label's own box
  const labelClass = classOf(compiled.name, 'label')
  const iconClass = classOf(compiled.name, 'icon')
  useLayoutEffect(() => {
    if (!editing) return setLabelBox(null)
    const b = btnRef.current
    const span = b?.querySelector<HTMLElement>(`.${labelClass}`)
    if (!b || !span) return
    setLabelBox({ left: b.offsetLeft + span.offsetLeft, top: b.offsetTop + span.offsetTop, width: span.offsetWidth, height: span.offsetHeight })
  }, [editing, d, labelClass])

  const replaceWith = useCallback((next: Design) => store.loadDoc({ designs: [next], selected: next.id }), [store])

  /** A material on the current ground, keeping your words, icon, feel and (once shaped) shape. */
  const remake = useCallback(
    (id: MaterialId, ground: Ground = view.ground, from: Design = d) => {
      const next = material(id, ground)
      next.content = structuredClone(from.content)
      if (view.shaped || id === materialOf(from)) next.shape = structuredClone(from.shape)
      for (const k of STATE_NAMES) next.states[k].motion = structuredClone(from.states[k].motion)
      return next
    },
    [d, view.ground, view.shaped],
  )
  const setMaterial = useCallback((id: MaterialId) => replaceWith(remake(id)), [remake, replaceWith])
  const setGround = useCallback(
    (g: Ground) => {
      if (g === view.ground) return
      if (pristine(d, view.ground)) replaceWith(remake(mat, g))
      store.view({ ground: g })
    },
    [store, remake, replaceWith, mat, d, view.ground],
  )
  const setContext = (c: Context) => store.view({ context: c, open: null })
  const setSize = useCallback(
    (z: SizeId) => {
      const t = SIZES[z]
      store.edit((x) => {
        const k = t.height / x.shape.height
        for (const c of CORNERS) x.shape.radii[c] = Math.round(x.shape.radii[c] * k)
        x.shape.height = t.height
        x.shape.padX = Math.round(x.shape.padX * k)
        x.type.size = Math.round(x.type.size * k)
        x.icon.size = Math.round(x.icon.size * k)
      })
    },
    [store],
  )

  const gripClick = useRef(0)
  const openPart = useCallback(
    (p: Part | null) => {
      window.clearTimeout(gripClick.current)
      if (p === 'shadow') {
        const ls = shadowsIn(d, s)
        let best = 0
        ls.forEach((l, i) => {
          if (!l.inset && l.blur > (ls[best]?.blur ?? -1)) best = i
        })
        if (sel >= ls.length || part !== 'shadow') setSel(best)
      }
      store.view({ part: p, open: null })
    },
    [store, d, s, sel, part],
  )
  const setState = useCallback((st: StateName) => store.view({ state: st }), [store])

  // ---- keys: 1-4 material, Shift 1-7 state, Tab parts, T ground, E export, Esc, undo and redo
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key.toLowerCase() === 'z') {
        if (isTyping(e.target)) return
        e.preventDefault()
        return e.shiftKey ? store.redo() : store.undo()
      }
      if (isTyping(e.target) || mod || e.altKey) return
      const inPanel = e.target instanceof HTMLElement && !!e.target.closest('.pn, .st-bar, .sp, .bm-export, .st-menu')
      if (e.key === 'Tab' && !inPanel) {
        e.preventDefault()
        const i = part ? PARTS.indexOf(part) : -1
        const n = PARTS.length
        openPart(PARTS[(i + (e.shiftKey ? -1 : 1) + n) % n]!)
        return
      }
      if (e.key === 'Escape') {
        if (view.open) return store.view({ open: null })
        if (part) return store.view({ part: null })
        if (s !== 'rest') return setState('rest')
        return
      }
      const digit = /^Digit([1-9])$/.exec(e.code)
      if (digit) {
        const n = Number(digit[1])
        if (e.shiftKey && n <= STATE_NAMES.length) return setState(STATE_NAMES[n - 1]!)
        if (!e.shiftKey && n <= MATERIALS.length) return setMaterial(MATERIALS[n - 1]!.id)
      }
      if (e.key === 't') setGround(view.ground === 'light' ? 'dark' : 'light')
      else if (e.key === 'e') store.view({ open: view.open === 'export' ? null : 'export' })
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [store, setMaterial, setGround, view.ground, view.open, part, s, openPart, setState])

  // ---- which part is under the pointer
  const hit = useCallback(
    (cx: number, cy: number): Part | null => {
      const b = btnRef.current
      if (!b) return null
      const r = b.getBoundingClientRect()
      const within = (el: Element | null, pad = 3) => {
        if (!el) return false
        const q = el.getBoundingClientRect()
        return q.width > 0 && cx >= q.left - pad && cx <= q.right + pad && cy >= q.top - pad && cy <= q.bottom + pad
      }
      const inside = cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom
      const band = clamp(r.height * 0.11, 6, 14)
      if (inside && Math.min(cx - r.left, r.right - cx, cy - r.top, r.bottom - cy) < band) return 'edge'
      if (within(b.querySelector(`:scope > .${iconClass}`))) return 'icon'
      if (within(b.querySelector(`.${labelClass}`))) return 'label'
      if (inside) return 'fill'
      const ext = Math.max(40, ...shadowsIn(d, s).filter((l) => !l.inset).map((l) => (Math.max(Math.abs(l.x), Math.abs(l.y)) + l.blur + Math.max(0, l.spread)) * zoom))
      const m = Math.min(ext, 160)
      return cx >= r.left - m && cx <= r.right + m && cy >= r.top - m && cy <= r.bottom + m ? 'shadow' : null
    },
    [d, s, zoom, iconClass, labelClass],
  )

  // ---- wheel: on a shadow it blurs, on the label it sizes, on the edge it thickens, on the fill it changes material
  const wheel = useRef<(e: WheelEvent) => void>(() => {})
  const acc = useRef({ v: 0, lock: 0 })
  wheel.current = (e: WheelEvent) => {
    const p = hit(e.clientX, e.clientY)
    if (!p) return
    e.preventDefault()
    const dy = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX
    if (p === 'shadow') {
      const ls = shadowsIn(d, s)
      const i = Math.min(sel, ls.length - 1)
      if (i < 0) return
      const blur = clamp(+(ls[i]!.blur - dy * 0.05).toFixed(1), 0, 120)
      editShadows(store, s, (x) => void (x[i]!.blur = blur), `sh:${i}:b`)
      setReadout({ x: e.clientX, y: e.clientY, text: `blur ${Math.round(blur)}` })
      return
    }
    const now = performance.now()
    if (now < acc.current.lock) return
    acc.current.v += dy
    if (Math.abs(acc.current.v) < 40) return
    const step = acc.current.v > 0 ? -1 : 1
    acc.current = { v: 0, lock: now + (p === 'fill' || p === 'icon' ? 320 : 60) }
    if (p === 'label') {
      store.edit((x) => void (x.type.size = clamp(x.type.size + step, 9, 40)), 'type:size')
      setReadout({ x: e.clientX, y: e.clientY, text: `text ${clamp(d.type.size + step, 9, 40)} px` })
    } else if (p === 'edge') {
      const w = clamp(d.border.width + step * 0.5, 0, 6)
      store.edit((x) => void (x.border.width = w), 'b:w')
      setReadout({ x: e.clientX, y: e.clientY, text: `border ${w}` })
    } else {
      const i = MATERIALS.findIndex((m) => m.id === mat)
      setMaterial(MATERIALS[(i - step + MATERIALS.length) % MATERIALS.length]!.id)
    }
  }
  useEffect(() => {
    const el = stageRef.current!
    const on = (e: WheelEvent) => wheel.current(e)
    el.addEventListener('wheel', on, { passive: false })
    return () => el.removeEventListener('wheel', on)
  }, [])

  // ---- slow motion: every transition and animation the button starts runs at a tenth
  useEffect(() => {
    const el = frameRef.current!
    if (!slow) return
    const on = (e: Event) => (e.target as Element).getAnimations().forEach((a) => (a.playbackRate = 0.1))
    el.addEventListener('transitionrun', on, true)
    el.addEventListener('animationstart', on, true)
    return () => {
      el.removeEventListener('transitionrun', on, true)
      el.removeEventListener('animationstart', on, true)
    }
  }, [slow])

  // ---- the strip's track: replay rest → state, paused under the finger
  const scrubbing = useRef<Animation[] | null>(null)
  const scrub = (t: number | null) => {
    const b = btnRef.current
    const root = mainRef.current
    if (!b || !root) return
    if (t === null) {
      scrubbing.current?.forEach((a) => a.finish?.())
      scrubbing.current = null
      return
    }
    if (!scrubbing.current) {
      const keep = ['data-force', 'data-loading', 'disabled', 'aria-busy'].map((k) => [k, b.getAttribute(k)] as const)
      root.dataset.still = ''
      keep.forEach(([k]) => b.removeAttribute(k))
      void b.offsetWidth
      delete root.dataset.still
      void b.offsetWidth
      keep.forEach(([k, v]) => v !== null && b.setAttribute(k, v))
      scrubbing.current = b.getAnimations({ subtree: true })
      scrubbing.current.forEach((a) => a.pause())
    }
    for (const a of scrubbing.current) {
      const tm = a.effect?.getTiming()
      const dur = typeof tm?.duration === 'number' ? tm.duration : 0
      a.currentTime = t * (dur + (tm?.delay ?? 0))
    }
  }

  // ---- pointer on the stage: hover outlines, then a gesture or a panel
  const toStage = (e: { clientX: number; clientY: number }) => {
    const st = stageRef.current!.getBoundingClientRect()
    const k = stageRef.current!.offsetWidth ? st.width / stageRef.current!.offsetWidth : 1
    return { x: (e.clientX - st.left) / k, y: (e.clientY - st.top) / k }
  }
  const centre = rect ? { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 } : { x: 0, y: 0 }
  const lightScale = rect ? (rect.h * 0.9) / 60 : 1
  const lightPos = (() => {
    const p = { x: centre.x + d.depth.light.x * lightScale, y: centre.y + d.depth.light.y * lightScale }
    return { x: clamp(p.x, 18, stage.w - 18), y: clamp(p.y, 18, stage.h - 18) }
  })()

  const onStageDown = (e: RPE<HTMLDivElement>) => {
    if (editing) return
    const p = hit(e.clientX, e.clientY)
    const target = e.target as HTMLElement
    if (target.closest('.st-handles span, .st-light')) return
    if (!p) {
      if (part && part !== 'motion') store.view({ part: null })
      return
    }
    if (p === 'shadow') {
      openPart('shadow')
      const ls = shadowsIn(d, s)
      const i = part === 'shadow' ? Math.min(sel, ls.length - 1) : ls.reduce((b, l, j) => (!l.inset && l.blur > (ls[b]?.blur ?? -1) ? j : b), 0)
      if (i >= 0 && ls[i]) {
        e.currentTarget.setPointerCapture(e.pointerId)
        setDrag({ kind: 'shadow', i, x0: ls[i]!.x, y0: ls[i]!.y, cx: e.clientX, cy: e.clientY })
      }
      return
    }
    if (p === 'fill') {
      const sp = d.fill.shader.params
      setDrag({ kind: 'fill', cx: e.clientX, cy: e.clientY, at: performance.now(), hsl: toHsl(fillIn(d, s)), bias: Number(sp.bias ?? 0.5), stops: d.fill.gradient.stops.map((x) => x.color), moved: false })
      return
    }
    if (p === 'label') {
      setDrag({ kind: 'label', cx: e.clientX, gap: d.shape.gap, moved: false })
      return
    }
    openPart(p)
  }
  const onStageMove = (e: RPE<HTMLDivElement>) => {
    const g = dragRef.current
    if (!g) {
      const p = hit(e.clientX, e.clientY)
      if (p !== hover) setHover(p)
      return
    }
    if (g.kind === 'shadow') {
      const x = +(g.x0 + (e.clientX - g.cx) / zoom).toFixed(1)
      const y = +(g.y0 + (e.clientY - g.cy) / zoom).toFixed(1)
      editShadows(store, s, (ls) => Object.assign(ls[g.i]!, { x, y }), `sh:${g.i}:xy`)
      setReadout({ x: e.clientX, y: e.clientY, text: `shadow ${Math.round(x)}, ${Math.round(y)}` })
    } else if (g.kind === 'fill') {
      const dx = e.clientX - g.cx
      const dy = e.clientY - g.cy
      if (!g.moved && Math.hypot(dx, dy) < 5) return
      if (!g.moved) {
        setDrag({ ...g, moved: true })
        e.currentTarget.setPointerCapture(e.pointerId)
      }
      if (d.fill.kind === 'shader') {
        const bias = clamp(+(g.bias - dy * 0.002).toFixed(3), 0, 1)
        store.edit((x) => void (x.fill.shader.params.bias = bias), 'd:bias')
        setReadout({ x: e.clientX, y: e.clientY, text: `light ${Math.round(bias * 100)}%` })
        return
      }
      const [h0, s0, l0] = g.hsl
      const h = h0 + dx * 0.5
      const sat = s0 < 0.2 ? clamp(s0 + Math.abs(dx) * 0.0015, 0, 1) : s0
      const l = clamp(l0 - dy * 0.0018, 0, 1)
      if (d.fill.kind === 'gradient') {
        store.edit((x) => {
          x.fill.gradient.stops.forEach((st, i) => {
            const [hh, ss, ll] = toHsl(g.stops[i] ?? st.color)
            st.color = toHex(hh + dx * 0.5, ss, clamp(ll - dy * 0.0018, 0, 1))
          })
        }, 'fill:drag')
      } else setFill(store, s, toHex(h, sat, l), 'fill:drag')
      setReadout({ x: e.clientX, y: e.clientY, text: `${toHex(h, sat, l)}` })
    } else if (g.kind === 'label') {
      const dx = e.clientX - g.cx
      if (!g.moved && Math.abs(dx) < 5) return
      if (d.content.layout !== 'icon-label') return
      if (!g.moved) {
        setDrag({ ...g, moved: true })
        e.currentTarget.setPointerCapture(e.pointerId)
      }
      const gap = Math.round(clamp(g.gap + (dx / zoom) * (d.content.iconSide === 'end' ? -1 : 1), 0, 40))
      store.edit((x) => void (x.shape.gap = gap), 'icon:gap')
      setReadout({ x: e.clientX, y: e.clientY, text: `gap ${gap}` })
    }
  }
  const onStageUp = () => {
    const g = dragRef.current
    // a quick click opens the fill; holding the button just presses it
    if (g?.kind === 'fill' && !g.moved && performance.now() - g.at < 320) openPart('fill')
    if (g?.kind === 'label' && !g.moved) {
      setEditing(true)
      openPart('label')
    }
    setDrag(null)
    setReadout(null)
  }

  // ---- the light: drag it round the button
  const startLight = (e: RPE<HTMLElement>) => {
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ kind: 'light' })
  }
  const moveLightHandle = (e: RPE<HTMLElement>) => {
    if (dragRef.current?.kind !== 'light') return
    const p = toStage(e)
    let x = (p.x - centre.x) / lightScale
    let y = (p.y - centre.y) / lightScale
    const r = Math.hypot(x, y)
    const want = clamp(r, 14, 140)
    if (r > 0) {
      x = (x / r) * want
      y = (y / r) * want
    } else y = -want
    moveLight(store, { x, y })
    const deg = Math.round(((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360)
    setReadout({ x: e.clientX, y: e.clientY, text: `light ${deg}°, ${Math.round(want)}` })
  }

  // ---- corners and edges
  const local = (e: { clientX: number; clientY: number }) => {
    const r = btnRef.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left) / zoom, y: (e.clientY - r.top) / zoom, w: r.width / zoom, h: r.height / zoom }
  }
  // a click on a grip without dragging it opens the edge panel
  const gripAt = useRef({ x: 0, y: 0 })
  const startCorner = (id: CornerId) => (e: RPE<HTMLElement>) => {
    gripAt.current = { x: e.clientX, y: e.clientY }
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ kind: 'corner', id, one: e.altKey })
    store.view({ shaped: true })
  }
  const startEdge = (id: EdgeId) => (e: RPE<HTMLElement>) => {
    gripAt.current = { x: e.clientX, y: e.clientY }
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ kind: 'edge', id, cx: e.clientX, cy: e.clientY, padX: d.shape.padX, height: d.shape.height })
    store.view({ shaped: true })
  }
  const moveHandle = (e: RPE<HTMLElement>) => {
    const g = dragRef.current
    if (!g || (g.kind !== 'corner' && g.kind !== 'edge')) return
    const p = local(e)
    if (g.kind === 'corner') {
      const cx = g.id === 'tl' || g.id === 'bl' ? 0 : p.w
      const cy = g.id === 'tl' || g.id === 'tr' ? 0 : p.h
      const off = (Math.max(0, Math.abs(p.x - cx)) + Math.max(0, Math.abs(p.y - cy))) / 2
      const max = Math.min(p.w, p.h) / 2
      let r = off / inset(d)
      if (r < 1.5) r = 0
      if (r > max - 2) r = max
      r = Math.round(clamp(r, 0, max))
      store.edit((x) => {
        x.shape.kind = 'custom'
        if (g.one) x.shape.radii[g.id] = r
        else x.shape.radii = { tl: r, tr: r, br: r, bl: r }
      }, `corner:${g.id}`)
      setReadout({ x: e.clientX, y: e.clientY, text: `${r === max ? 'pill' : `radius ${r}`}${d.shape.corner === 'squircle' && r > 0 && r < max ? ', squircle' : ''}` })
    } else {
      // measured from where the drag began, not from the box, which moves as it grows
      const moved = g.id === 'l' || g.id === 'r' ? e.clientX - g.cx : e.clientY - g.cy
      const delta = (moved / zoom) * (g.id === 'l' || g.id === 't' ? -1 : 1)
      if (g.id === 'l' || g.id === 'r') {
        const padX = Math.round(clamp(g.padX + delta, 6, 240))
        store.edit((x) => void (x.shape.padX = padX), 'edge:x')
        setReadout({ x: e.clientX, y: e.clientY, text: `padding ${padX}` })
      } else {
        const height = Math.round(clamp(g.height + delta * 2, 24, 96))
        store.edit((x) => {
          x.shape.height = height
          for (const c of CORNERS) x.shape.radii[c] = Math.min(x.shape.radii[c], height / 2)
        }, 'edge:y')
        setReadout({ x: e.clientX, y: e.clientY, text: `height ${height}` })
      }
    }
  }
  const endHandle = (e?: RPE<HTMLElement>) => {
    const g = dragRef.current
    // wait out a double-click (which turns the corners round) before opening the panel
    if (e && g && (g.kind === 'corner' || g.kind === 'edge') && Math.hypot(e.clientX - gripAt.current.x, e.clientY - gripAt.current.y) < 3) {
      window.clearTimeout(gripClick.current)
      gripClick.current = window.setTimeout(() => store.view({ part: 'edge', open: null }), 280)
    }
    setDrag(null)
    setReadout(null)
  }
  const toggleCorner = () => {
    window.clearTimeout(gripClick.current)
    store.edit((x) => void (x.shape.corner = x.shape.corner === 'squircle' ? 'round' : 'squircle'))
  }

  // ---- outlines for the part under the pointer (or the open one)
  const outline = (() => {
    const p = drag ? null : hover
    if (!p || !rect || film) return null
    const b = btnRef.current
    const st = stageRef.current
    if (!b || !st) return null
    const sr = st.getBoundingClientRect()
    const k = st.offsetWidth ? sr.width / st.offsetWidth : 1
    const box = (el: Element | null) => {
      if (!el) return null
      const q = el.getBoundingClientRect()
      return { x: (q.left - sr.left) / k - 3, y: (q.top - sr.top) / k - 3, w: q.width / k + 6, h: q.height / k + 6, r: 4 }
    }
    const rad = Math.min(d.shape.radii.tl * zoom, rect.h / 2)
    if (p === 'icon') return { p, ...box(b.querySelector(`:scope > .${iconClass}`))! }
    if (p === 'label') return { p, ...box(b.querySelector(`.${labelClass}`))! }
    if (p === 'shadow') {
      const m = Math.min(36, rect.h * 0.3)
      return { p, x: rect.x - m, y: rect.y - m, w: rect.w + m * 2, h: rect.h + m * 2, r: rad + m }
    }
    if (p === 'edge') return { p, x: rect.x - 3, y: rect.y - 3, w: rect.w + 6, h: rect.h + 6, r: rad + 3 }
    return { p, x: rect.x + 4, y: rect.y + 4, w: rect.w - 8, h: rect.h - 8, r: Math.max(0, rad - 4) }
  })()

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
  const showLight = part === 'shadow' || hover === 'shadow' || drag?.kind === 'light'
  const showShape = !part || hover === 'fill' || hover === 'edge' || drag?.kind === 'corner' || drag?.kind === 'edge'
  const photo = view.context === 'photo' || mat === 'glass'
  // choose the side from where the button is going, not where it is: while the zoom eases to make room,
  // the measured box is still the old, wider one, and a side read from it flips once the ease ends
  const settledRight = (stage.w - side) / 2 + (ctxW * zoom) / 2
  const panelAt = rect
    ? settledRight + 24 + 300 <= stage.w || !wide
      ? { x: rect.x + rect.w + 28, y: rect.y + rect.h / 2, side: 'right' as const }
      : { x: rect.x - 28, y: rect.y + rect.h / 2, side: 'left' as const }
    : { x: stage.w - 320, y: stage.h / 2, side: 'right' as const }
  const force = s === 'rest' ? null : s

  const frame = (
    <div className="st-frame" ref={frameRef}>
      <ButtonPreview compiled={compiled} force={force} buttonRef={(el) => (btnRef.current = el)} />
      {labelBox && (
        <input
          className="st-label-input"
          aria-label="Label"
          autoFocus
          value={s === 'success' ? d.content.doneLabel : d.content.label}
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
          onChange={(e) => {
            const v = e.target.value.slice(0, 48)
            store.edit((x) => void (s === 'success' ? (x.content.doneLabel = v) : (x.content.label = v)), 'label')
          }}
          onBlur={() => setEditing(false)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
          }}
        />
      )}
    </div>
  )
  const secondary = (
    <span className="st-secondary" style={{ fontFamily: fontByName(d.type.font).stack, fontSize: d.type.size, height: d.shape.height }}>
      {d.type.case === 'upper' ? 'CANCEL' : d.type.case === 'lower' ? 'cancel' : 'Cancel'}
    </span>
  )

  return (
    <main
      ref={mainRef}
      className="st"
      data-film={film ? '' : undefined}
      data-theme={view.ground}
      data-ground={view.ground}
      data-material={mat}
      data-context={view.context}
      data-photo={photo ? '' : undefined}
      data-part={part ?? undefined}
      data-dragging={drag ? drag.kind : undefined}
      data-zoomed={side || shiftY ? '' : undefined}
    >
      <style>{css}</style>
      {d.fill.kind === 'glass' && (
        <style>{`.st-frame .${classOf(compiled.name, 'root')}{-webkit-backdrop-filter:blur(${(d.fill.glass.blur / zoom).toFixed(3)}px) saturate(${d.fill.glass.saturate});backdrop-filter:blur(${(d.fill.glass.blur / zoom).toFixed(3)}px) saturate(${d.fill.glass.saturate})}`}</style>
      )}
      {editing && <style>{`.st-frame .${labelClass}{color:transparent}`}</style>}
      <h1 className="bm-sr">Button maker</h1>
      <div className="st-photo" aria-hidden="true" style={view.photo && view.context === 'photo' ? { backgroundImage: `url(${view.photo})`, backgroundPosition: 'center', backgroundSize: 'cover' } : undefined} />
      <div
        className="st-stage"
        ref={stageRef}
        data-hover={hover ?? undefined}
        onPointerDown={onStageDown}
        onPointerMove={onStageMove}
        onPointerUp={onStageUp}
        onPointerCancel={onStageUp}
        onPointerLeave={() => !drag && setHover(null)}
      >
        <div className="st-zoom" style={{ scale: String(zoom), translate: `${-side / 2}px ${shiftY}px`, ['--inv' as string]: String(1 / zoom) }}>
          {view.context === 'dialog' ? (
            <div className="st-dialog" style={{ fontFamily: fontByName(d.type.font).stack }}>
              <p className="st-dialog-title">Publish your changes?</p>
              <p className="st-dialog-body">Everyone on the team sees them straight away.</p>
              <div className="st-dialog-row">
                {secondary}
                {frame}
              </div>
            </div>
          ) : view.context === 'pair' ? (
            <div className="st-pair">
              {secondary}
              {frame}
            </div>
          ) : (
            frame
          )}
        </div>

        {outline && (
          <div className="st-outline" data-p={outline.p} aria-hidden="true" style={{ left: outline.x, top: outline.y, width: outline.w, height: outline.h, borderRadius: outline.r }}>
            <span className="st-outline-tag">{PART_WORD[outline.p]}</span>
          </div>
        )}

        {showLight && rect && (
          <>
            <svg className="st-light-line" aria-hidden="true" width={stage.w} height={stage.h}>
              <line x1={centre.x} y1={centre.y} x2={lightPos.x} y2={lightPos.y} />
            </svg>
            <span
              className="st-light"
              role="slider"
              aria-label="Light"
              aria-valuetext={`${Math.round(((Math.atan2(d.depth.light.x, -d.depth.light.y) * 180) / Math.PI + 360) % 360)} degrees`}
              aria-valuenow={Math.round(Math.hypot(d.depth.light.x, d.depth.light.y))}
              data-active={drag?.kind === 'light' ? '' : undefined}
              style={{ left: lightPos.x, top: lightPos.y }}
              onPointerDown={startLight}
              onPointerMove={moveLightHandle}
              onPointerUp={endHandle}
              onPointerCancel={() => endHandle()}
            >
              <SunGlyph />
            </span>
          </>
        )}

        <div className="st-handles" data-show={showShape ? '' : undefined} aria-hidden="true" style={rect ? { left: rect.x, top: rect.y, width: rect.w, height: rect.h } : { display: 'none' }}>
          {EDGES.map((id) => (
            <span key={id} className="st-edge" data-edge={id} onPointerDown={startEdge(id)} onPointerMove={moveHandle} onPointerUp={endHandle} onPointerCancel={() => endHandle()} />
          ))}
          {CORNERS.map((c) => (
            <span
              key={c}
              className="st-corner"
              data-corner={c}
              data-active={drag?.kind === 'corner' && drag.id === c ? '' : undefined}
              style={cornerPos(c)}
              onPointerDown={startCorner(c)}
              onPointerMove={moveHandle}
              onPointerUp={endHandle}
              onPointerCancel={() => endHandle()}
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

      {part && (
        <Panel name={part} title={panelTitle(part, s)} at={panelAt} bounds={stage} onClose={() => store.view({ part: null })}>
          {part === 'shadow' && <ShadowPanel d={d} store={store} s={s} sel={Math.min(sel, Math.max(0, shadowsIn(d, s).length - 1))} setSel={setSel} />}
          {part === 'label' && <TextPanel d={d} store={store} s={s} />}
          {part === 'icon' && <IconPanel d={d} store={store} />}
          {part === 'fill' && <FillPanel d={d} store={store} s={s} />}
          {part === 'edge' && <EdgePanel d={d} store={store} />}
          {part === 'motion' && <MotionPanel d={d} store={store} s={s} />}
        </Panel>
      )}

      <p className="st-scale" title="The stage shows the button larger than it is: every number in a panel is its real size">
        <span className="bm-sr">Shown at </span>×{zoom >= 3 ? Math.round(zoom) : +zoom.toFixed(1)}
        <span className="bm-sr"> its real size</span>
      </p>

      <StateStrip
        d={d}
        state={s}
        onState={setState}
        motionOpen={part === 'motion'}
        onMotion={() => openPart(part === 'motion' ? null : 'motion')}
        slow={slow}
        onSlow={setSlow}
        onScrub={scrub}
      />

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
          aria-label="Ground"
          aria-expanded={view.open === 'context'}
          title="Ground  T"
          onClick={() => store.view({ open: view.open === 'context' ? null : 'context' })}
        >
          <GroundGlyph />
        </button>
        <div className="st-sizes" role="radiogroup" aria-label="Size">
          {(Object.keys(SIZES) as SizeId[]).map((z) => (
            <button key={z} type="button" role="radio" aria-checked={sizeOf(d) === z} className="st-tool st-size" onClick={() => setSize(z)}>
              {z.toUpperCase()}
            </button>
          ))}
        </div>
        <button type="button" className="st-export-btn" aria-expanded={view.open === 'export'} onClick={() => store.view({ open: view.open === 'export' ? null : 'export' })}>
          Export
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (!f) return
            if (view.photo) URL.revokeObjectURL(view.photo)
            store.view({ photo: URL.createObjectURL(f) })
            setContext('photo')
          }}
        />
        {view.open === 'context' && (
          <div className="st-menu" role="menu" aria-label="Ground">
            <button type="button" role="menuitemradio" aria-checked={view.context === 'plain' && view.ground === 'light'} onClick={() => (setGround('light'), setContext('plain'))}>
              Light
            </button>
            <button type="button" role="menuitemradio" aria-checked={view.context === 'plain' && view.ground === 'dark'} onClick={() => (setGround('dark'), setContext('plain'))}>
              Dark
            </button>
            <button type="button" role="menuitemradio" aria-checked={view.context === 'photo' && !view.photo} onClick={() => (store.view({ photo: null }), setContext('photo'))}>
              Photo
            </button>
            <button type="button" role="menuitemradio" aria-checked={view.context === 'photo' && !!view.photo} onClick={() => fileRef.current?.click()}>
              Your photo
            </button>
            <button type="button" role="menuitemradio" aria-checked={view.context === 'dialog'} onClick={() => setContext('dialog')}>
              In a dialog
            </button>
            <button type="button" role="menuitemradio" aria-checked={view.context === 'pair'} onClick={() => setContext('pair')}>
              Beside a secondary
            </button>
          </div>
        )}
      </nav>
      {view.open === 'export' && <ExportSheet store={store} onClose={() => store.view({ open: null })} />}
    </main>
  )
}
