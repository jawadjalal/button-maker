// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { decodeDoc, encodeDoc, hashPayload } from '../src/model/share'
import { validateDoc } from '../src/model/validate'
import { initialDoc } from '../src/model/store'

describe('share links', () => {
  it('round-trip the whole doc', async () => {
    const doc = initialDoc()
    const s = await encodeDoc(doc)
    expect(s).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(await decodeDoc(s)).toEqual(doc)
    // seven crafted presets fit in a link people can paste
    expect(s.length).toBeLessThan(4000)
  })
  it('reads the payload from the hash', () => {
    expect(hashPayload('#d=abc_-1')).toBe('abc_-1')
    expect(hashPayload('#x=1')).toBeNull()
  })
  it('a broken link decodes to null, never throws', async () => {
    expect(await decodeDoc('not-a-doc')).toBeNull()
  })
})

describe('validate', () => {
  it('fills holes from defaults and drops junk', () => {
    const d = validateDoc({ designs: [{ name: 7, shape: { height: 'tall', kind: 'pill' }, junk: 1 }] })!
    expect(d.designs[0]!.name).toBe('Glass')
    expect(d.designs[0]!.shape.height).toBe(50)
    expect((d.designs[0] as unknown as Record<string, unknown>).junk).toBeUndefined()
  })
  it('ignores prototype keys', () => {
    const evil = JSON.parse('{"designs":[{"__proto__":{"polluted":1},"fill":{"shader":{"params":{"__proto__":{"x":1}}}}}]}')
    validateDoc(evil)
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })
  it('rejects empty docs', () => {
    expect(validateDoc({ designs: [] })).toBeNull()
    expect(validateDoc(null)).toBeNull()
  })
})
