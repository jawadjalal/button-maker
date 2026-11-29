import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { PRESETS } from '../model/presets'
import type { Design, StateName } from '../model/types'
import { exportFiles } from '../export/files'
import { promptFor } from '../export/prompt'
import { compiledFor, useCanvasCss, useFonts } from './compiled'
import { ButtonPreview } from './Preview'

/**
 * `?reel`: the 16:9 film, drawn by the canvas renderer itself at 1920 × 1080.
 * Every button is the real compiled preset, scaled to fill the frame before its shader
 * mounts, so shaders draw at full resolution. demo/film-rec.mjs steps the clock and records.
 */

const W = 1920
const H = 1080
const INSTALL = 'npx shadcn add https://captain-buttons.vercel.app/r/glass.json'

type Shot =
  | { kind: 'one'; d: Design; ground: 'light' | 'dark'; word?: string }
  | { kind: 'pair'; a: Design; b: Design; word: string }
  | { kind: 'code'; title: string; lines: string[] }
  | { kind: 'end' }

const make = (id: string) => PRESETS.find((p) => p.id === id)!.make()

function buildShots() {
  const glass = make('glass')
  const metal = make('metal')
  const lit: Design = { ...glass, id: 'reel-metal', name: 'Continue metal', fill: { ...glass.fill, kind: 'shader', shader: metal.fill.shader } }
  const corners: Design = {
    ...glass,
    id: 'reel-corners',
    name: 'Continue corners',
    shape: { ...glass.shape, kind: 'custom', radii: { tl: 26, tr: 5, br: 26, bl: 5 } },
  }
  const code = exportFiles(glass, 'react-css')[0]!.content.split('\n')
  const start = code.findIndex((l) => l.startsWith('export function'))
  const prompt = promptFor(glass).split('\n').filter((l) => l.trim())
  const shots: Shot[] = [
    { kind: 'one', d: glass, ground: 'light', word: 'Continue' },
    { kind: 'one', d: make('squircle'), ground: 'light' },
    { kind: 'one', d: make('paper'), ground: 'light' },
    { kind: 'one', d: make('dither'), ground: 'light' },
    { kind: 'one', d: metal, ground: 'light', word: 'Get started' },
    { kind: 'one', d: make('aurora'), ground: 'dark' },
    { kind: 'one', d: make('halftone'), ground: 'light' },
    { kind: 'one', d: corners, ground: 'dark', word: 'Continue' },
    { kind: 'pair', a: glass, b: lit, word: 'Continue' },
    { kind: 'code', title: 'Glass.tsx', lines: code.slice(start, start + 15) },
    { kind: 'code', title: 'glass-prompt.md', lines: prompt.slice(0, 15) },
    { kind: 'end' },
  ]
  const designs = [...new Set(shots.flatMap((s) => (s.kind === 'one' ? [s.d] : s.kind === 'pair' ? [s.a, s.b] : [])))]
  return { shots, designs }
}

/** One button, scaled to fit a box, measured before the visible copy (and its shader) mounts. */
function Big({ d, force, fit, onButton }: { d: Design; force: StateName | null; fit: { w: number; h: number }; onButton: (el: HTMLButtonElement | null) => void }) {
  const { compiled } = compiledFor(d)
  const probe = useRef<HTMLDivElement>(null)
  const [s, setS] = useState(0)
  useLayoutEffect(() => {
    const el = probe.current?.firstElementChild as HTMLElement | null
    if (el) setS(Math.min(fit.w / el.offsetWidth, fit.h / el.offsetHeight))
  }, [compiled, fit.w, fit.h])
  return (
    <>
      <div ref={probe} style={{ position: 'absolute', visibility: 'hidden', left: 0, top: 0 }} aria-hidden="true">
        <ButtonPreview compiled={compiled} still tabbable={false} />
      </div>
      {s > 0 && (
        <div style={{ scale: String(s), display: 'grid', placeItems: 'center' }}>
          <ButtonPreview compiled={compiled} force={force} buttonRef={onButton} tabbable={false} />
        </div>
      )}
    </>
  )
}

const ink = '#111214'
const ground = { light: '#e9ebee', dark: '#0f1012' }

function Word({ word, dark }: { word: string; dark: boolean }) {
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'grid', alignContent: 'center', overflow: 'hidden', pointerEvents: 'none' }} aria-hidden="true">
      {[0, 1].map((i) => (
        <div
          key={i}
          style={{
            font: '600 470px/0.86 "Instrument Sans", sans-serif',
            letterSpacing: '-0.05em',
            whiteSpace: 'nowrap',
            color: dark ? '#e9ebee' : ink,
            opacity: i ? 0.9 : 1,
            translate: i ? '160px 0' : '-120px 0',
          }}
        >
          {word}
        </div>
      ))}
    </div>
  )
}

/**
 * The frost, drawn for the recorder. The render box composites on the CPU, where Chromium
 * ignores backdrop-filter blur, so a glass button would read as clear. This is what
 * backdrop-filter draws in a browser: the backdrop, blurred, clipped to the button, the tint over
 * it. This hidden template is cloned into the button by the draw loop.
 */
function Frost({ d, word, dark, shot, slot }: { d: Design; word: string; dark: boolean; shot: number; slot: number }) {
  if (d.fill.kind !== 'glass') return null
  return (
    <div data-frost={`${shot}:${slot}`} data-blur={d.fill.glass.blur} style={{ display: 'none' }} aria-hidden="true">
      <div data-frost-inner="" style={{ position: 'absolute', width: W, height: H, background: dark ? ground.dark : ground.light }}>
        <Word word={word} dark={dark} />
      </div>
    </div>
  )
}

export function Reel() {
  const { shots, designs } = useMemo(buildShots, [])
  const css = useCanvasCss(designs)
  useFonts(designs)
  const [i, setI] = useState(0)
  // the next shot mounts underneath the current one, so a shader has drawn before the cut shows it
  const [under, setUnder] = useState<number | null>(null)
  const [force, setForce] = useState<(StateName | null)[]>([null, null])
  const btns = useRef<Record<number, (HTMLButtonElement | null)[]>>({})
  const cur = useRef(0)
  const cursor = useRef<SVGSVGElement>(null)

  useEffect(() => {
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = 'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400..600&family=Instrument+Sans:wght@400..700&display=block'
    document.head.appendChild(link)

    const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
    const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
    const mouse = { x: 1500, y: 860, down: 0 }
    type Tw = { obj: Record<string, number>; from: Record<string, number>; to: Record<string, number>; ms: number; t0: number; done: () => void }
    const tweens: Tw[] = []
    const tween = (obj: Record<string, number>, to: Record<string, number>, ms: number) =>
      new Promise<void>((done) => {
        const from: Record<string, number> = {}
        for (const k in to) from[k] = obj[k]!
        tweens.push({ obj, from, to, ms, t0: performance.now(), done })
      })
    let alive = true
    const draw = (now: number) => {
      if (!alive) return
      for (let k = tweens.length - 1; k >= 0; k--) {
        const tw = tweens[k]!
        const t = Math.min(1, (now - tw.t0) / tw.ms)
        for (const key in tw.to) tw.obj[key] = tw.from[key]! + (tw.to[key]! - tw.from[key]!) * ease(t)
        if (t >= 1) {
          tweens.splice(k, 1)
          tw.done()
        }
      }
      if (cursor.current) cursor.current.style.transform = `translate(${mouse.x - 5}px, ${mouse.y - 3}px) scale(${1 - 0.14 * mouse.down})`
      for (const f of document.querySelectorAll<HTMLElement>('[data-frost]')) {
        const [shot, slot] = f.dataset.frost!.split(':').map(Number)
        const b = btns.current[shot!]?.[slot!] as (HTMLButtonElement & { __frost?: HTMLElement }) | null | undefined
        if (!b || !b.offsetWidth) continue
        // the frost lives inside the button, under its rim and label (z-index -1 in the button's
        // stacking context), so it takes every press and lift transform with no lag
        if (!b.__frost) {
          const fr = document.createElement('span')
          fr.setAttribute('aria-hidden', 'true')
          Object.assign(fr.style, { position: 'absolute', inset: '0', overflow: 'hidden', borderRadius: 'inherit', zIndex: '-1', pointerEvents: 'none' })
          const inner = (f.firstElementChild as HTMLElement).cloneNode(true) as HTMLElement
          Object.assign(inner.style, { position: 'absolute', transformOrigin: '0 0' })
          const tint = document.createElement('span')
          Object.assign(tint.style, { position: 'absolute', inset: '0', background: getComputedStyle(b).backgroundColor })
          fr.append(inner, tint)
          b.prepend(fr)
          b.__frost = fr
        }
        const r = b.getBoundingClientRect()
        const m = r.width / b.offsetWidth
        const inner = b.__frost.firstElementChild as HTMLElement
        inner.style.left = `${-r.left / m - b.clientLeft}px`
        inner.style.top = `${-r.top / m - b.clientTop}px`
        inner.style.scale = String(1 / m)
        inner.style.filter = `blur(${+f.dataset.blur! * m}px)`
      }
      for (const b of btns.current[cur.current] ?? []) {
        if (!b) continue
        const r = b.getBoundingClientRect()
        if (mouse.x < r.left - 40 || mouse.x > r.right + 40 || mouse.y < r.top - 40 || mouse.y > r.bottom + 40) continue
        b.style.setProperty('--bm-px', ((mouse.x - r.left) / r.width) * 100 + '%')
        b.style.setProperty('--bm-py', ((mouse.y - r.top) / r.height) * 100 + '%')
        b.dispatchEvent(new PointerEvent('pointermove', { clientX: mouse.x, clientY: mouse.y, bubbles: true }))
      }
      requestAnimationFrame(draw)
    }
    requestAnimationFrame(draw)

    const moveTo = (x: number, y: number, ms: number) => tween(mouse, { x, y }, ms)
    const rect = (slot: number) => btns.current[cur.current]?.[slot]?.getBoundingClientRect()
    const setSlot = (slot: number, s: StateName | null) => setForce((f) => (slot ? [f[0]!, s] : [s, f[1]!]))
    const press = async (slot: number, hold = 150) => {
      setSlot(slot, 'press')
      await tween(mouse, { down: 1 }, 70)
      await sleep(hold)
      await tween(mouse, { down: 0 }, 90)
      setSlot(slot, 'hover')
    }
    // a beat: arrive on the button, hover across it, press, all inside `ms`
    const beat = async (slot: number, ms: number, from: number, to: number) => {
      const r = rect(slot)
      if (!r) return sleep(ms)
      const y = r.top + r.height * 0.55
      const t0 = performance.now()
      await moveTo(r.left + r.width * from, y, 380)
      setSlot(slot, 'hover')
      await moveTo(r.left + r.width * to, y - r.height * 0.06, Math.max(200, ms * 0.32))
      await press(slot, 140)
      await sleep(Math.max(0, ms - (performance.now() - t0)))
    }
    const go = async (n: number) => {
      setUnder(n)
      await sleep(167)
      cur.current = n
      setForce([null, null])
      setI(n)
      setUnder(null)
      await sleep(34)
    }

    ;(window as unknown as { __film: () => Promise<void> }).__film = async () => {
      // 1. payoff first: the glass button, moving from frame 0, pressed by 1 s
      ;(window as unknown as { __rolling: boolean }).__rolling = true
      const r = rect(0)!
      const y = r.top + r.height * 0.55
      mouse.x = r.right + 60
      mouse.y = y + 140
      await moveTo(r.right - r.width * 0.18, y, 420)
      setSlot(0, 'hover')
      await moveTo(r.left + r.width * 0.55, y - 10, 380)
      await press(0, 200)
      await moveTo(r.left + r.width * 0.22, y + 8, 900)
      await moveTo(r.left + r.width * 0.5, y, 520)
      await press(0, 160)
      await sleep(500)
      // 2. a beat cut through shapes and shaders, 1.6 s each
      for (let n = 1; n <= 7; n++) {
        await go(n)
        await beat(0, 1566, n % 2 ? 0.2 : 0.8, n % 2 ? 0.62 : 0.4)
      }
      // 3. before and after, one frame: the default against the shader version
      await go(8)
      const a = rect(0)!
      const b = rect(1)!
      await moveTo(a.left + a.width * 0.3, a.top + a.height * 0.55, 450)
      setSlot(0, 'hover')
      await moveTo(a.left + a.width * 0.7, a.top + a.height * 0.5, 600)
      await press(0, 140)
      setSlot(0, null)
      await moveTo(b.left + b.width * 0.3, b.top + b.height * 0.55, 700)
      setSlot(1, 'hover')
      await moveTo(b.left + b.width * 0.75, b.top + b.height * 0.5, 900)
      await press(1, 160)
      await sleep(700)
      // 4. the export: the code, the prompt, then the one command that installs it
      await go(9)
      await moveTo(W + 60, H * 0.7, 400)
      await sleep(2000)
      await go(10)
      await sleep(1900)
      await go(11)
      await sleep(2600)
      ;(window as unknown as { __done: boolean }).__done = true
    }
    // ready once the first shot has its button and the fonts are in
    const ready = () => {
      if (btns.current[0]?.[0] && document.fonts.status === 'loaded') (window as unknown as { __ready: boolean }).__ready = true
      else setTimeout(ready, 50)
    }
    ready()
    return () => {
      alive = false
    }
  }, [])

  const set = (idx: number, slot: number) => (el: HTMLButtonElement | null) => {
    ;(btns.current[idx] ??= [null, null])[slot] = el
  }
  const layers = under !== null && under !== i ? [under, i] : [i]

  return (
    <div style={{ position: 'fixed', inset: 0, width: W, height: H, overflow: 'hidden', background: ground.light }}>
      <style>{css}</style>
      {/* keeps the mono font warm before the code shots */}
      <span style={{ position: 'absolute', opacity: 0, font: '400 10px "JetBrains Mono"' }} aria-hidden="true">
        mono
      </span>
      {layers.map((idx) => (
        <Layer key={idx} idx={idx} shot={shots[idx]!} force={idx === i ? force : [null, null]} set={(slot) => set(idx, slot)} />
      ))}
      <svg ref={cursor} viewBox="0 0 30 30" width="44" height="44" aria-hidden="true" style={{ position: 'absolute', left: 0, top: 0, transformOrigin: '5px 3px', filter: 'drop-shadow(0 2px 3px rgba(0,0,0,.25))', zIndex: 5 }}>
        <path d="M3 2 L3 24 L9 18.5 L13.2 27.5 L17 25.8 L12.8 17 L21 17 Z" fill={ink} stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
      </svg>
    </div>
  )
}

function Layer({ idx, shot, force, set }: { idx: number; shot: Shot; force: (StateName | null)[]; set: (slot: number) => (el: HTMLButtonElement | null) => void }) {
  const dark = shot.kind === 'one' ? shot.ground === 'dark' : shot.kind === 'end'
  const frame: CSSProperties = {
    position: 'absolute',
    inset: 0,
    overflow: 'hidden',
    background: dark ? ground.dark : ground.light,
    display: 'grid',
    placeItems: 'center',
  }
  return (
    <div style={frame}>
      {shot.kind === 'one' && (
        <>
          {shot.word && <Word word={shot.word} dark={dark} />}
          {shot.word && <Frost d={shot.d} word={shot.word} dark={dark} shot={idx} slot={0} />}
          <Big d={shot.d} force={force[0] ?? null} fit={{ w: W * 0.8, h: H * 0.62 }} onButton={set(0)} />
        </>
      )}
      {shot.kind === 'pair' && (
        <>
          <Word word={shot.word} dark={false} />
          <Frost d={shot.a} word={shot.word} dark={false} shot={idx} slot={0} />
          <Frost d={shot.b} word={shot.word} dark={false} shot={idx} slot={1} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', width: W, alignItems: 'center', justifyItems: 'center' }}>
            <Big d={shot.a} force={force[0] ?? null} fit={{ w: W * 0.43, h: H * 0.5 }} onButton={set(0)} />
            <Big d={shot.b} force={force[1] ?? null} fit={{ w: W * 0.43, h: H * 0.5 }} onButton={set(1)} />
          </div>
        </>
      )}
      {shot.kind === 'code' && (
        <pre
          style={{
            margin: 0,
            width: W,
            height: H,
            boxSizing: 'border-box',
            padding: '96px 120px',
            font: '400 38px/1.42 "JetBrains Mono", monospace',
            color: ink,
            whiteSpace: 'pre',
            overflow: 'hidden',
          }}
        >
          <span style={{ color: '#696e77' }}>{shot.title}</span>
          {'\n\n'}
          {shot.lines.join('\n')}
        </pre>
      )}
      {shot.kind === 'end' && (
        <p style={{ margin: 0, font: '500 60px/1.3 "JetBrains Mono", monospace', color: '#e9ebee', letterSpacing: '-0.03em', whiteSpace: 'pre' }}>
          <span style={{ color: '#8a8f98' }}>{INSTALL.split(' https')[0]}</span>
          {'\nhttps' + INSTALL.split(' https')[1]}
        </p>
      )}
    </div>
  )
}
