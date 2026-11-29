// Writes the hosted shadcn registry into public/r before every build, from the same exporter
// the app uses, so `npx shadcn add https://captain-buttons.vercel.app/r/glass.json` installs
// exactly what the canvas shows. Run by `npm run registry` (part of `npm run build`).
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { PRESETS } from '../../src/model/presets'
import { shadcnItem } from '../../src/export/files'
import { slug } from '../../src/compile/compile'

const OUT = join(__dirname, '..', '..', 'public', 'r')
const HOME = 'https://captain-buttons.vercel.app'

it('writes the registry', () => {
  rmSync(OUT, { recursive: true, force: true })
  mkdirSync(OUT, { recursive: true })
  const items = []
  for (const p of PRESETS) {
    const d = p.make()
    const json = shadcnItem(d)
    const item = JSON.parse(json)
    expect(item.name).toBe(slug(d.name))
    expect(item.files.length).toBeGreaterThan(0)
    writeFileSync(join(OUT, `${item.name}.json`), json)
    const { files, ...meta } = item
    items.push({ ...meta, files: files.map(({ path, type, target }: { path: string; type: string; target: string }) => ({ path, type, target })) })
  }
  const registry = {
    $schema: 'https://ui.shadcn.com/schema/registry.json',
    name: 'button-maker',
    homepage: HOME,
    items,
  }
  writeFileSync(join(OUT, 'registry.json'), JSON.stringify(registry, null, 2) + '\n')
  expect(items.map((i) => i.name)).toEqual(PRESETS.map((p) => slug(p.make().name)))
})
