import { useSyncExternalStore } from 'react'
import type { Design, Doc, View } from './types'
import { glass, material } from './presets'

/**
 * One store, no library. The doc (what you design) has undo history; the view (zoom,
 * pinned state, panels) does not. Edits that share a `coalesce` key within 700 ms fold
 * into one undo step, so a slider drag is one step, not two hundred.
 */

export interface State {
  doc: Doc
  view: View
  past: Doc[]
  future: Doc[]
}

type Listener = () => void

/** One button. The doc keeps a list so old share links still open. */
export function initialDoc(): Doc {
  const d = material('paper')
  return { designs: [d], selected: d.id }
}

export const initialView = (): View => ({ ground: 'light', context: 'plain', photo: null, open: null, shaped: false, part: null, state: 'rest' })

export function createStore(doc: Doc = initialDoc(), view: View = initialView()) {
  let state: State = { doc, view, past: [], future: [] }
  const listeners = new Set<Listener>()
  let lastKey: string | null = null
  let lastAt = 0

  const emit = () => listeners.forEach((l) => l())
  const set = (next: State) => {
    state = next
    emit()
  }

  const commit = (nextDoc: Doc, coalesce?: string) => {
    const now = performance.now()
    const fold = !!coalesce && coalesce === lastKey && now - lastAt < 700
    lastKey = coalesce ?? null
    lastAt = now
    set({
      ...state,
      doc: nextDoc,
      past: fold ? state.past : [...state.past.slice(-199), state.doc],
      future: [],
    })
  }

  const api = {
    get: () => state,
    subscribe(l: Listener) {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    selected(): Design {
      const s = state.doc
      return s.designs.find((d) => d.id === s.selected) ?? s.designs[0]!
    },
    /** Edit the selected design. The recipe mutates a deep copy. */
    edit(recipe: (d: Design) => void, coalesce?: string) {
      const cur = api.selected()
      const copy = structuredClone(cur)
      recipe(copy)
      commit({ ...state.doc, designs: state.doc.designs.map((d) => (d.id === cur.id ? copy : d)) }, coalesce)
    },
    replace(design: Design) {
      commit({ ...state.doc, designs: state.doc.designs.map((d) => (d.id === design.id ? design : d)) })
    },
    loadDoc(doc: Doc) {
      commit(doc)
    },
    undo() {
      const prev = state.past[state.past.length - 1]
      if (!prev) return
      lastKey = null
      set({ ...state, doc: prev, past: state.past.slice(0, -1), future: [state.doc, ...state.future] })
    },
    redo() {
      const next = state.future[0]
      if (!next) return
      lastKey = null
      set({ ...state, doc: next, past: [...state.past, state.doc], future: state.future.slice(1) })
    },
    view(patch: Partial<View>) {
      set({ ...state, view: { ...state.view, ...patch } })
    },
  }
  return api
}

export type Store = ReturnType<typeof createStore>

export function useStore<T>(store: Store, pick: (s: State) => T): T {
  return useSyncExternalStore(store.subscribe, () => pick(store.get()), () => pick(store.get()))
}

export { glass }
