import { useSyncExternalStore } from 'react'
import type { Design, Doc, View } from './types'
import { PRESETS, glass, newId } from './presets'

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

export function initialDoc(): Doc {
  const designs = PRESETS.map((p) => p.make())
  return { designs, selected: designs[0]!.id }
}

export const initialView = (): View => ({
  pinned: null,
  editing: 'hover',
  ground: 'light',
  backdrop: 'type',
  zoom: 2.5,
  panel: 'design',
  theme: 'light',
})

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
    select(id: string) {
      if (state.doc.selected === id) return
      // selection is part of the doc so undo returns you to what you were editing
      set({ ...state, doc: { ...state.doc, selected: id } })
    },
    add(design: Design) {
      commit({ designs: [...state.doc.designs, design], selected: design.id })
    },
    duplicate() {
      const cur = api.selected()
      const copy = { ...structuredClone(cur), id: newId(), name: `${cur.name} copy` }
      const i = state.doc.designs.findIndex((d) => d.id === cur.id)
      const designs = [...state.doc.designs]
      designs.splice(i + 1, 0, copy)
      commit({ designs, selected: copy.id })
    },
    remove(id = state.doc.selected) {
      if (state.doc.designs.length <= 1) return
      const i = state.doc.designs.findIndex((d) => d.id === id)
      const designs = state.doc.designs.filter((d) => d.id !== id)
      commit({ designs, selected: designs[Math.max(0, i - 1)]!.id })
    },
    move(id: string, to: number) {
      const designs = [...state.doc.designs]
      const from = designs.findIndex((d) => d.id === id)
      if (from < 0) return
      const [d] = designs.splice(from, 1)
      designs.splice(Math.max(0, Math.min(designs.length, to)), 0, d!)
      commit({ ...state.doc, designs })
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
