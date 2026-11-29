import { useState, type KeyboardEvent } from 'react'
import type { Store } from '../model/store'
import { useStore } from '../model/store'
import { PRESETS, fromPreset } from '../model/presets'
import type { Design, StateName } from '../model/types'
import { STATE_NAMES } from '../model/types'
import { motionCss } from '../compile/spring'
import { compiledFor } from './compiled'
import { ButtonPreview } from './Preview'
import { Icon } from '../ui/Icon'

const PRESET_NAMES: Record<string, string> = {
  glass: 'Glass',
  paper: 'Paper',
  squircle: 'Jelly',
  dither: 'Dither',
  metal: 'Liquid metal',
  aurora: 'Aurora split',
  halftone: 'Halftone',
}

export function parts(d: Design): { id: string; label: string; icon: string; section: string }[] {
  const out: { id: string; label: string; icon: string; section: string }[] = []
  if (d.fill.kind === 'shader') out.push({ id: 'shader', label: 'Shader', icon: 'shader', section: 'fill' })
  else out.push({ id: 'fill', label: d.fill.kind === 'glass' ? 'Glass' : 'Fill', icon: d.fill.kind, section: 'fill' })
  if (d.fill.noise > 0) out.push({ id: 'grain', label: 'Grain', icon: 'grain', section: 'fill' })
  if (d.border.pointerLight > 0) out.push({ id: 'light', label: 'Pointer light', icon: 'light', section: 'light' })
  if (d.border.rim > 0) out.push({ id: 'rim', label: 'Rim', icon: 'rim', section: 'light' })
  if (d.border.sheen > 0) out.push({ id: 'sheen', label: 'Sheen', icon: 'sheen', section: 'light' })
  if (d.content.layout !== 'label') out.push({ id: 'icon', label: `Icon, ${d.content.icon}`, icon: 'icon', section: 'content' })
  if (d.content.layout !== 'icon') out.push({ id: 'label', label: d.content.label || 'Label', icon: 'label', section: 'type' })
  return out
}

export const STATE_KEYS: Record<StateName, string> = { rest: '1', hover: '2', press: '3', focus: '4', disabled: '5', loading: '6' }

export function Layers({ store, onJump }: { store: Store; onJump: (section: string) => void }) {
  const doc = useStore(store, (s) => s.doc)
  const view = useStore(store, (s) => s.view)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const sel = doc.designs.find((d) => d.id === doc.selected) ?? doc.designs[0]!

  const rowKey = (e: KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (!d) return
    e.preventDefault()
    const next = doc.designs[Math.max(0, Math.min(doc.designs.length - 1, i + d))]!
    store.select(next.id)
    ;(e.currentTarget.parentElement?.parentElement?.querySelector(`[data-id="${next.id}"]`) as HTMLElement | null)?.focus()
  }

  return (
    <nav className="bm-left" aria-label="Buttons and states">
      <section className="bm-left-group" aria-labelledby="h-buttons">
        <header className="bm-left-head">
          <h2 id="h-buttons">Buttons</h2>
          <button
            type="button"
            className="bm-ibtn"
            aria-label="Add a button from a preset"
            aria-expanded={adding}
            onClick={() => setAdding((a) => !a)}
          >
            <Icon name="plus" />
          </button>
        </header>
        {adding && (
          <ul className="bm-presets" aria-label="Presets">
            {PRESETS.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => {
                    store.add(fromPreset(p.id))
                    setAdding(false)
                  }}
                >
                  {PRESET_NAMES[p.id] ?? p.id}
                </button>
              </li>
            ))}
          </ul>
        )}
        <ul className="bm-layers" aria-label="Buttons">
          {doc.designs.map((d, i) => {
            const active = d.id === sel.id
            return (
              <li key={d.id} className={`bm-layer${active ? ' is-active' : ''}`}>
                <div
                  data-id={d.id}
                  role="button"
                  aria-current={active ? 'true' : undefined}
                  aria-label={`${d.name}${active ? ', selected' : ''}`}
                  tabIndex={active ? 0 : -1}
                  className="bm-layer-row"
                  onClick={() => store.select(d.id)}
                  onDoubleClick={() => setRenaming(d.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') setRenaming(d.id)
                    rowKey(e, i)
                  }}
                >
                  <span className="bm-thumb" aria-hidden="true">
                    <span className="bm-thumb-inner">
                      <ButtonPreview compiled={compiledFor(d).compiled} still inert />
                    </span>
                  </span>
                  {renaming === d.id ? (
                    <input
                      className="bm-rename"
                      autoFocus
                      defaultValue={d.name}
                      aria-label="Button name"
                      onClick={(e) => e.stopPropagation()}
                      onBlur={(e) => {
                        const v = e.currentTarget.value.trim()
                        if (v && v !== d.name) {
                          store.select(d.id)
                          store.edit((x) => {
                            x.name = v
                          })
                        }
                        setRenaming(null)
                      }}
                      onKeyDown={(e) => {
                        e.stopPropagation()
                        if (e.key === 'Enter') e.currentTarget.blur()
                        if (e.key === 'Escape') setRenaming(null)
                      }}
                    />
                  ) : (
                    <span className="bm-layer-name">{d.name}</span>
                  )}
                </div>
                {active && (
                  <ul className="bm-parts" aria-label={`${d.name} parts`}>
                    {parts(d).map((p) => (
                      <li key={p.id}>
                        <button type="button" onClick={() => onJump(p.section)}>
                          <Icon name={p.icon} size={14} />
                          <span>{p.label}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>
      </section>

      <section className="bm-left-group" aria-labelledby="h-states">
        <header className="bm-left-head">
          <h2 id="h-states">States</h2>
        </header>
        <div className="bm-states" role="radiogroup" aria-label="Preview state">
          <StateRow
            name="live"
            icon="live"
            hint="0"
            detail="hover and press it"
            checked={view.pinned === null}
            onPick={() => store.view({ pinned: null })}
          />
          {STATE_NAMES.map((s) => {
            const m = motionCss(sel.states[s].motion)
            const motion = sel.states[s].motion
            return (
              <StateRow
                key={s}
                name={s}
                icon={s}
                hint={STATE_KEYS[s]}
                detail={motion.kind === 'spring' ? `spring, ${m.duration} ms` : `ease, ${m.duration} ms`}
                checked={view.pinned === s}
                editing={view.editing === s}
                onPick={() => {
                  store.view({ pinned: s, editing: s })
                  onJump('states')
                }}
              />
            )
          })}
        </div>
      </section>
    </nav>
  )
}

function StateRow({
  name,
  icon,
  hint,
  detail,
  checked,
  editing,
  onPick,
}: {
  name: string
  icon: string
  hint: string
  detail: string
  checked: boolean
  editing?: boolean
  onPick: () => void
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      className={`bm-state${editing ? ' is-editing' : ''}`}
      onClick={onPick}
      title={`Press ${hint}`}
    >
      <Icon name={icon} size={15} />
      <span className="bm-state-name">{name}</span>
      <span className="bm-state-detail">{detail}</span>
      <kbd className="bm-kbd">{hint}</kbd>
    </button>
  )
}
