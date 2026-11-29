import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Store } from '../model/store'
import { useStore } from '../model/store'
import type { Backdrop, StateName } from '../model/types'
import { compiledFor } from './compiled'
import { ButtonPreview } from './Preview'
import { Icon } from '../ui/Icon'
import { Select } from '../ui/controls'

const BACKDROPS: { value: Backdrop; label: string }[] = [
  { value: 'type', label: 'Type' },
  { value: 'plain', label: 'Plain' },
  { value: 'grid', label: 'Grid' },
  { value: 'image', label: 'Your image' },
]

export const ZOOMS = [1, 1.5, 2, 2.5, 3, 4]

export function Canvas({ store, imageUrl, onPickImage }: { store: Store; imageUrl: string | null; onPickImage: () => void }) {
  const view = useStore(store, (s) => s.view)
  const design = useStore(store, (s) => s.doc.designs.find((d) => d.id === s.doc.selected) ?? s.doc.designs[0]!)
  const { compiled } = compiledFor(design)
  const btn = useRef<HTMLButtonElement | null>(null)
  const stage = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })

  // report the button's real size under the stage
  useEffect(() => {
    const el = btn.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: Math.round(el.offsetWidth), h: Math.round(el.offsetHeight) }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [compiled])

  const zoom = view.zoom
  const word = design.content.label.trim() || 'Button'
  const pinned = view.pinned

  return (
    <main className="bm-canvas" aria-label="Canvas">
      <div
        ref={stage}
        className="bm-stage"
        data-ground={view.ground}
        data-backdrop={view.backdrop}
        style={imageUrl && view.backdrop === 'image' ? ({ '--bm-image': `url(${imageUrl})` } as CSSProperties) : undefined}
      >
        <div className="bm-backdrop" aria-hidden="true">
          {view.backdrop === 'type' && (
            <div className="bm-backdrop-type">
              <span>{word}</span>
              <span>{word}</span>
            </div>
          )}
          {view.backdrop === 'image' && !imageUrl && (
            <button type="button" className="bm-drop" onClick={onPickImage} tabIndex={-1}>
              Drop an image here to see the button over it
            </button>
          )}
        </div>
        <p className="bm-stage-state" aria-live="polite">
          {pinned ? (
            <>
              <strong>{pinned}</strong> pinned
            </>
          ) : (
            <>
              <strong>live</strong> hover and press it
            </>
          )}
        </p>
        <div className="bm-stage-zoom" style={{ scale: String(zoom) }}>
          <ButtonPreview compiled={compiled} force={pinned} buttonRef={(el) => (btn.current = el)} />
        </div>
        <p className="bm-stage-size">
          {size.w} × {size.h}
        </p>
        <StageBar store={store} />
      </div>
      <div className="bm-context" role="region" aria-label="At real size" tabIndex={0}>
        <figure className="bm-tile" data-ground="light">
          <div className="bm-tile-body">
            <ButtonPreview compiled={compiled} force={pinned === 'disabled' || pinned === 'loading' ? pinned : null} tabbable={false} />
          </div>
          <figcaption>1× on light</figcaption>
        </figure>
        <figure className="bm-tile" data-ground="dark">
          <div className="bm-tile-body">
            <ButtonPreview compiled={compiled} force={pinned === 'disabled' || pinned === 'loading' ? pinned : null} tabbable={false} />
          </div>
          <figcaption>1× on dark</figcaption>
        </figure>
        <figure className="bm-tile is-dialog" data-ground={view.ground}>
          <div className="bm-tile-body">
            <div className="bm-dialog">
              <p className="bm-dialog-title">Publish this page?</p>
              <p className="bm-dialog-text">It goes live for everyone with the link.</p>
              <div className="bm-dialog-foot">
                <span className="bm-dialog-cancel">Cancel</span>
                <ButtonPreview compiled={compiled} force={pinned === 'disabled' || pinned === 'loading' ? pinned : null} tabbable={false} />
              </div>
            </div>
          </div>
          <figcaption>In a dialog</figcaption>
        </figure>
      </div>
    </main>
  )
}

function StageBar({ store }: { store: Store }) {
  const view = useStore(store, (s) => s.view)
  const [playing, setPlaying] = useState(false)
  const timers = useRef<number[]>([])
  const stop = () => {
    timers.current.forEach(clearTimeout)
    timers.current = []
    setPlaying(false)
  }
  useEffect(() => stop, [])
  const play = () => {
    if (playing) {
      stop()
      store.view({ pinned: null })
      return
    }
    setPlaying(true)
    const seq: [StateName | null, number][] = [
      ['rest', 0],
      ['hover', 500],
      ['press', 1300],
      ['hover', 1650],
      ['rest', 2600],
      ['focus', 3400],
      ['loading', 4300],
      ['rest', 5600],
      [null, 6300],
    ]
    for (const [s, at] of seq) timers.current.push(window.setTimeout(() => store.view({ pinned: s }), at))
    timers.current.push(window.setTimeout(() => setPlaying(false), 6300))
  }
  const i = ZOOMS.indexOf(view.zoom)
  return (
    <div className="bm-stagebar" role="toolbar" aria-label="Stage">
      <button
        type="button"
        className="bm-ibtn"
        aria-label={view.ground === 'light' ? 'Dark ground' : 'Light ground'}
        title="Ground  T"
        onClick={() => store.view({ ground: view.ground === 'light' ? 'dark' : 'light' })}
      >
        <Icon name={view.ground === 'light' ? 'moon' : 'sun'} />
      </button>
      <Select label="Backdrop" hideLabel value={view.backdrop} options={BACKDROPS} onChange={(v) => store.view({ backdrop: v })} />
      <span className="bm-stagebar-sep" aria-hidden="true" />
      <button
        type="button"
        className="bm-ibtn"
        aria-label="Zoom out"
        title="Zoom out  ⌘−"
        disabled={i <= 0}
        onClick={() => store.view({ zoom: ZOOMS[Math.max(0, i - 1)]! })}
      >
        <Icon name="minus" />
      </button>
      <button type="button" className="bm-zoom" title="Actual size  ⇧0" onClick={() => store.view({ zoom: view.zoom === 1 ? 2.5 : 1 })}>
        {Math.round(view.zoom * 100)}%
      </button>
      <button
        type="button"
        className="bm-ibtn"
        aria-label="Zoom in"
        title="Zoom in  ⌘+"
        disabled={i >= ZOOMS.length - 1}
        onClick={() => store.view({ zoom: ZOOMS[Math.min(ZOOMS.length - 1, i + 1)]! })}
      >
        <Icon name="plus" />
      </button>
      <span className="bm-stagebar-sep" aria-hidden="true" />
      <button type="button" className="bm-ibtn" aria-label={playing ? 'Stop the demo' : 'Play every state'} title="Play  P" onClick={play}>
        <Icon name={playing ? 'pause' : 'play'} />
      </button>
    </div>
  )
}
