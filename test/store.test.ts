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
})
