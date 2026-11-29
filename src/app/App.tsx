import { useCallback, useEffect, useRef, useState, type PointerEvent as RPE, type ReactNode } from 'react'
import type { Store } from '../model/store'
import { useStore } from '../model/store'
import { decodeDoc, hashPayload, shareUrl } from '../model/share'
import { validateDoc } from '../model/validate'
import { STATE_NAMES } from '../model/types'
import { exportFiles } from '../export/files'
import { useCanvasCss, useFonts } from './compiled'
import { Canvas, ZOOMS } from './Canvas'
import { Layers } from './Layers'
import { Inspector } from './Inspector'
import { ExportPanel } from './ExportPanel'
import { stage } from './MotionEditor'
import { Icon, Mark } from '../ui/Icon'
import { Segmented } from '../ui/controls'

const SAVE_KEY = 'button-maker:doc'

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) && (t as HTMLInputElement).type !== 'range'

function useMedia(q: string) {
  const [m, setM] = useState(() => window.matchMedia(q).matches)
  useEffect(() => {
    const mq = window.matchMedia(q)
    const on = () => setM(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [q])
  return m
}

const SHORTCUTS: [string, string][] = [
  ['⌘ Z', 'Undo'],
  ['⇧ ⌘ Z', 'Redo'],
  ['⌘ D', 'Duplicate the button'],
  ['⌫', 'Delete the button'],
  ['[  ]', 'Previous, next button'],
  ['0', 'Live: hover and press it'],
  ['1 to 6', 'Pin rest, hover, press, focus, disabled, loading'],
  ['⌘ +  ⌘ −', 'Zoom in, out'],
  ['⇧ 0', 'Actual size'],
  ['⇧ 1', 'Fit'],
  ['T', 'Light or dark ground'],
  ['P', 'Play every state'],
  ['⌘ E', 'Design or export'],
  ['⇧ ⌘ C', 'Copy as prompt'],
  ['⌘ L', 'Copy share link'],
  ['⌘ \\', 'Hide the panels'],
  ['?', 'These shortcuts'],
]

export function App({ store }: { store: Store }) {
  const doc = useStore(store, (s) => s.doc)
  const view = useStore(store, (s) => s.view)
  const canUndo = useStore(store, (s) => s.past.length > 0)
  const canRedo = useStore(store, (s) => s.future.length > 0)
  const css = useCanvasCss(doc.designs)
  useFonts(doc.designs)
  const phone = useMedia('(max-width: 760px)')
  const [bare, setBare] = useState(false)
  const [help, setHelp] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [image, setImage] = useState<string | null>(null)
  const [sheet, setSheet] = useState<'peek' | 'half' | 'full'>('half')
  const [sheetTab, setSheetTab] = useState<'design' | 'buttons' | 'export'>('design')
  const fileInput = useRef<HTMLInputElement>(null)
  const right = useRef<HTMLDivElement>(null)

  const say = useCallback((t: string) => {
    setToast(t)
    window.setTimeout(() => setToast((x) => (x === t ? null : x)), 1800)
  }, [])

  // restore: a shared link wins, then the last session, then the presets
  useEffect(() => {
    // the film starts from the presets, every time
    if (new URLSearchParams(location.search).has('film')) return
    const payload = hashPayload()
    if (payload) {
      void decodeDoc(payload).then((d) => {
        if (d) {
          store.loadDoc(d)
          say('Opened the shared design')
        } else say('That link could not be read')
      })
      return
    }
    try {
      const saved = localStorage.getItem(SAVE_KEY)
      const d = saved ? validateDoc(JSON.parse(saved)) : null
      if (d) store.loadDoc(d)
    } catch {
      /* storage blocked: start from the presets */
    }
  }, [store, say])

  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(doc))
      } catch {
        /* storage full or blocked */
      }
    }, 400)
    return () => window.clearTimeout(t)
  }, [doc])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', view.theme === 'dark')
  }, [view.theme])

  const share = useCallback(async () => {
    const url = await shareUrl(store.get().doc)
    history.replaceState(null, '', url)
    try {
      await navigator.clipboard.writeText(url)
      say('Link copied')
    } catch {
      say('Link is in the address bar')
    }
  }, [store, say])

  const copyPrompt = useCallback(async () => {
    const p = exportFiles(store.selected(), 'prompt')[0]!.content
    try {
      await navigator.clipboard.writeText(p)
      say('Prompt copied')
    } catch {
      say('The browser blocked the clipboard')
    }
  }, [store, say])

  const jump = useCallback(
    (section: string) => {
      if (store.get().view.panel !== 'design') store.view({ panel: 'design' })
      if (phone) {
        setSheetTab('design')
        setSheet('full')
      }
      requestAnimationFrame(() => {
        const el = document.getElementById(`sec-${section}`)
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
    },
    [store, phone],
  )

  // shortcuts, Figma's where Figma has one
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey
      const k = e.key.toLowerCase()
      if (mod && k === 'z' && !isTyping(e.target)) {
        e.preventDefault()
        if (e.shiftKey) store.redo()
        else store.undo()
        return
      }
      if (mod && k === 'y' && !isTyping(e.target)) {
        e.preventDefault()
        store.redo()
        return
      }
      if (mod && k === 'd') {
        e.preventDefault()
        store.duplicate()
        return
      }
      if (mod && k === 'e') {
        e.preventDefault()
        store.view({ panel: store.get().view.panel === 'design' ? 'export' : 'design' })
        if (phone) setSheetTab(store.get().view.panel === 'export' ? 'export' : 'design')
        return
      }
      if (mod && e.shiftKey && k === 'c') {
        e.preventDefault()
        void copyPrompt()
        return
      }
      if (mod && k === 'l') {
        e.preventDefault()
        void share()
        return
      }
      if (mod && e.key === '\\') {
        e.preventDefault()
        setBare((b) => !b)
        return
      }
      if (mod && (e.key === '=' || e.key === '+' || e.key === '-')) {
        e.preventDefault()
        const z = store.get().view.zoom
        const i = ZOOMS.findIndex((x) => x >= z)
        const n = e.key === '-' ? ZOOMS[Math.max(0, i - 1)] : ZOOMS[Math.min(ZOOMS.length - 1, (ZOOMS[i] === z ? i : i - 1) + 1)]
        store.view({ zoom: n ?? z })
        return
      }
      if (mod || e.altKey || isTyping(e.target)) return
      if (e.shiftKey && e.code === 'Digit0') return store.view({ zoom: 1 })
      if (e.shiftKey && e.code === 'Digit1') return store.view({ zoom: 2.5 })
      if (e.key === '?') return setHelp((h) => !h)
      if (e.key === 'Escape') return setHelp(false)
      if (k === 't') return store.view({ ground: store.get().view.ground === 'light' ? 'dark' : 'light' })
      if (k === 'p') return (document.querySelector('.bm-stagebar [aria-label^="Play"], .bm-stagebar [aria-label^="Stop"]') as HTMLButtonElement | null)?.click()
      if (e.key === '0') return store.view({ pinned: null })
      const n = parseInt(e.key, 10)
      if (n >= 1 && n <= 6) {
        const s = STATE_NAMES[n - 1]!
        return store.view({ pinned: s, editing: s })
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        const a = document.activeElement as HTMLElement | null
        if (!a || a === document.body || a.closest('.bm-layer-row')) store.remove()
        return
      }
      if (e.key === '[' || e.key === ']') {
        const s = store.get().doc
        const i = s.designs.findIndex((d) => d.id === s.selected)
        const next = s.designs[(i + (e.key === ']' ? 1 : -1) + s.designs.length) % s.designs.length]!
        store.select(next.id)
      }
    }
    window.addEventListener('keydown', on)
    document.documentElement.dataset.ready = ''
    return () => window.removeEventListener('keydown', on)
  }, [store, share, copyPrompt, phone])

  // drop an image anywhere to see the button over it
  const takeImage = (f: File | undefined) => {
    if (!f || !f.type.startsWith('image/')) return
    setImage((old) => {
      if (old) URL.revokeObjectURL(old)
      return URL.createObjectURL(f)
    })
    store.view({ backdrop: 'image' })
  }

  const panel = view.panel
  const rightPanel = (
    <>
      <div className="bm-right-head">
        <Segmented
          label="Panel"
          value={panel}
          options={[
            { value: 'design', label: 'Design' },
            { value: 'export', label: 'Export' },
          ]}
          onChange={(v) => store.view({ panel: v })}
        />
      </div>
      {panel === 'design' ? <Inspector store={store} /> : <ExportPanel store={store} />}
    </>
  )

  return (
    <div
      className={`bm-app${bare ? ' is-bare' : ''}${phone ? ' is-phone' : ''}`}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        takeImage(e.dataTransfer.files[0])
      }}
    >
      <style>{css}</style>
      <header className="bm-top">
        <div className="bm-brand">
          <Mark />
          <h1>Button maker</h1>
        </div>
        <div className="bm-top-actions">
          <button type="button" className="bm-ibtn" aria-label="Undo" title="Undo  ⌘Z" disabled={!canUndo} onClick={store.undo}>
            <Icon name="undo" />
          </button>
          <button type="button" className="bm-ibtn" aria-label="Redo" title="Redo  ⇧⌘Z" disabled={!canRedo} onClick={store.redo}>
            <Icon name="redo" />
          </button>
          <button type="button" className="bm-ibtn" aria-label="Copy share link" title="Copy share link  ⌘L" onClick={share}>
            <Icon name="link" />
          </button>
          <button
            type="button"
            className="bm-ibtn"
            aria-label={view.theme === 'light' ? 'Dark workspace' : 'Light workspace'}
            onClick={() => store.view({ theme: view.theme === 'light' ? 'dark' : 'light' })}
          >
            <Icon name={view.theme === 'light' ? 'moon' : 'sun'} />
          </button>
          <button type="button" className="bm-ibtn" aria-label="Keyboard shortcuts" title="Shortcuts  ?" onClick={() => setHelp(true)}>
            <Icon name="keyboard" />
          </button>
          <button
            type="button"
            className="bm-btn-ink"
            onClick={() => {
              store.view({ panel: 'export' })
              if (phone) {
                setSheetTab('export')
                setSheet('full')
              }
            }}
          >
            export
          </button>
        </div>
      </header>

      {!phone && <Layers store={store} onJump={jump} />}

      <Canvas
        store={store}
        imageUrl={image}
        onPickImage={() => fileInput.current?.click()}
      />

      {!phone && (
        <aside className="bm-right" ref={right} aria-label={panel === 'design' ? 'Inspector' : 'Export'}>
          {rightPanel}
        </aside>
      )}

      {phone && (
        <Sheet
          snap={sheet}
          onSnap={setSheet}
          tab={sheetTab}
          onTab={(t) => {
            setSheetTab(t)
            if (t !== 'buttons') store.view({ panel: t })
            if (sheet === 'peek') setSheet('half')
          }}
        >
          {sheetTab === 'buttons' ? <Layers store={store} onJump={jump} /> : sheetTab === 'export' ? <ExportPanel store={store} /> : <Inspector store={store} />}
        </Sheet>
      )}

      <input ref={fileInput} type="file" accept="image/*" hidden onChange={(e) => takeImage(e.target.files?.[0])} />

      {help && <Shortcuts onClose={() => setHelp(false)} />}
      <div className="bm-toast" role="status" aria-live="polite" data-on={toast ? '' : undefined}>
        {toast}
      </div>
      <StageRefBridge />
    </div>
  )
}

/** Keeps the timeline's handle on the stage button current. */
function StageRefBridge() {
  useEffect(() => {
    const find = () => (stage.el = document.querySelector('.bm-stage-zoom button') as HTMLButtonElement | null)
    find()
    const mo = new MutationObserver(find)
    const host = document.querySelector('.bm-stage-zoom')
    if (host) mo.observe(host, { childList: true, subtree: true })
    return () => mo.disconnect()
  }, [])
  return null
}

function Shortcuts({ onClose }: { onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    box.current?.focus()
    return () => prev?.focus()
  }, [])
  return (
    <div className="bm-scrim" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={box}
        className="bm-dialog-box"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sc-h"
        tabIndex={-1}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <header>
          <h2 id="sc-h">Shortcuts</h2>
          <button type="button" className="bm-ibtn" aria-label="Close" onClick={onClose}>
            <Icon name="close" />
          </button>
        </header>
        <dl className="bm-keys">
          {SHORTCUTS.map(([k, v]) => (
            <div key={k}>
              <dt>
                <kbd>{k}</kbd>
              </dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}

/** The phone inspector: a sheet with three snap points, dragged by its handle. */
function Sheet({
  snap,
  onSnap,
  tab,
  onTab,
  children,
}: {
  snap: 'peek' | 'half' | 'full'
  onSnap: (s: 'peek' | 'half' | 'full') => void
  tab: 'design' | 'buttons' | 'export'
  onTab: (t: 'design' | 'buttons' | 'export') => void
  children: ReactNode
}) {
  const el = useRef<HTMLDivElement>(null)
  const drag = useRef<{ y: number; h: number; t: number; last: number; v: number } | null>(null)
  const heights = () => {
    const vh = window.innerHeight
    return { peek: 92, half: Math.round(vh * 0.5), full: Math.round(vh * 0.88) }
  }
  const down = (e: RPE) => {
    const h = el.current!.getBoundingClientRect().height
    drag.current = { y: e.clientY, h, t: performance.now(), last: e.clientY, v: 0 }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    el.current!.style.transition = 'none'
  }
  const move = (e: RPE) => {
    const d = drag.current
    if (!d) return
    const now = performance.now()
    d.v = (e.clientY - d.last) / Math.max(1, now - d.t)
    d.t = now
    d.last = e.clientY
    const H = heights()
    let h = d.h - (e.clientY - d.y)
    // rubber-band past the ends
    if (h > H.full) h = H.full + (h - H.full) * 0.25
    if (h < H.peek) h = H.peek - (H.peek - h) * 0.25
    el.current!.style.height = `${h}px`
  }
  const up = () => {
    const d = drag.current
    if (!d) return
    drag.current = null
    const H = heights()
    const h = el.current!.getBoundingClientRect().height - d.v * 180
    const pick = (['peek', 'half', 'full'] as const).reduce((a, b) => (Math.abs(H[b] - h) < Math.abs(H[a] - h) ? b : a))
    el.current!.style.transition = ''
    el.current!.style.height = ''
    onSnap(pick)
  }
  return (
    <section ref={el} className="bm-sheet" data-snap={snap} aria-label="Inspector">
      <div className="bm-sheet-handle" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <button
          type="button"
          className="bm-sheet-grip"
          aria-label={snap === 'full' ? 'Lower the panel' : 'Raise the panel'}
          onClick={() => onSnap(snap === 'full' ? 'half' : 'full')}
        />
      </div>
      <div className="bm-sheet-tabs">
        <Segmented
          label="Panel"
          value={tab}
          options={[
            { value: 'design', label: 'Design' },
            { value: 'buttons', label: 'Buttons' },
            { value: 'export', label: 'Export' },
          ]}
          onChange={onTab}
        />
      </div>
      <div className="bm-sheet-body">{children}</div>
    </section>
  )
}
