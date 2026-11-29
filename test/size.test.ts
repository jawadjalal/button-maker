// Size budgets. What a shader button ships besides its own CSS: the runtime, gzipped.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { expect, it } from 'vitest'
import { PRESETS } from '../src/model/presets'
import { exportFiles } from '../src/export/files'

const gz = (s: string) => gzipSync(Buffer.from(s), { level: 9 }).length

it('keeps the shader runtime under 3.5 KB gzipped', () => {
  const src = readFileSync(join(__dirname, '..', 'src', 'shaders', 'runtime.js'), 'utf8')
  expect(gz(src)).toBeLessThan(3584)
})

it('keeps every exported component under 6 KB gzipped, runtime aside', () => {
  for (const p of PRESETS) {
    for (const target of ['react-tailwind', 'react-css'] as const) {
      const files = exportFiles(p.make(), target).filter((f) => !f.path.startsWith('button-shader'))
      const size = gz(files.map((f) => f.content).join('\n'))
      expect(size, `${p.id} ${target}`).toBeLessThan(6144)
    }
  }
})
