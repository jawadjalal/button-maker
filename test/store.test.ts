import { describe, expect, it } from 'vitest'
import { createStore } from '../src/model/store'

describe('store', () => {
  it('undo and redo an edit', () => {
    const s = createStore()
    const before = s.selected().content.label
    s.edit((d) => void (d.content.label = 'Ship it'))
    expect(s.selected().content.label).toBe('Ship it')
    s.undo()
    expect(s.selected().content.label).toBe(before)
    s.redo()
    expect(s.selected().content.label).toBe('Ship it')
  })
  it('folds a drag into one undo step', () => {
    const s = createStore()
    const h0 = s.selected().shape.height
    for (let i = 1; i <= 50; i++) s.edit((d) => void (d.shape.height = h0 + i), 'scrub:H')
    expect(s.get().past.length).toBe(1)
    s.undo()
    expect(s.selected().shape.height).toBe(h0)
  })
  it('edits replace only the edited design', () => {
    const s = createStore()
    const others = s.get().doc.designs.slice(1)
    s.edit((d) => void (d.type.size = 20))
    expect(s.get().doc.designs.slice(1)).toEqual(others)
    expect(s.get().doc.designs.slice(1).every((d, i) => d === others[i])).toBe(true)
  })
  it('duplicate, remove, keep at least one', () => {
    const s = createStore()
    const n = s.get().doc.designs.length
    s.duplicate()
    expect(s.get().doc.designs.length).toBe(n + 1)
    expect(s.selected().name).toMatch(/copy$/)
    for (let i = 0; i < 20; i++) s.remove()
    expect(s.get().doc.designs.length).toBe(1)
  })
})
