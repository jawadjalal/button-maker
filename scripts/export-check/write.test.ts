// Writes every preset's exports into the clean harness projects, plus a page that shows
// them in the same 320 × 160 cells as the app's ?render=all page. Run by export-check.sh.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { it } from 'vitest'
import { PRESETS } from '../../src/model/presets'
import { exportFiles, htmlPage } from '../../src/export/files'
import { pascal, slug } from '../../src/compile/compile'

const ROOT = join(__dirname)
const designs = PRESETS.map((p) => ({ id: p.id, d: p.make() }))

const page = (imports: string[], uses: string[]) => `import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
${imports.join('\n')}

const cell = { width: 320, height: 160, display: 'grid', placeItems: 'center' } as const

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <div style={{ display: 'flex', flexWrap: 'wrap', alignContent: 'flex-start' }}>
${uses.map((u) => `      ${u}`).join('\n')}
    </div>
  </StrictMode>,
)
`

it('writes the harness sources', () => {
  for (const target of ['react-tailwind', 'react-css'] as const) {
    const comp = join(ROOT, target, 'src', 'components')
    rmSync(comp, { recursive: true, force: true })
    const imports: string[] = []
    const uses: string[] = []
    for (const { id, d } of designs) {
      const dir = join(comp, slug(d.name))
      mkdirSync(dir, { recursive: true })
      for (const f of exportFiles(d, target)) writeFileSync(join(dir, f.path), f.content)
      imports.push(`import { ${pascal(d.name)} } from './components/${slug(d.name)}/${pascal(d.name)}'`)
      uses.push(`<div style={cell} data-preset="${id}"><${pascal(d.name)} /></div>`)
    }
    writeFileSync(join(ROOT, target, 'src', 'main.tsx'), page(imports, uses))
  }
  // shadcn: items to `shadcn add`, and the page that imports what the CLI writes
  const items = join(ROOT, 'shadcn', 'items')
  rmSync(items, { recursive: true, force: true })
  mkdirSync(items, { recursive: true })
  const imports: string[] = []
  const uses: string[] = []
  for (const { id, d } of designs) {
    writeFileSync(join(items, `${slug(d.name)}.json`), exportFiles(d, 'shadcn')[0]!.content)
    imports.push(`import { ${pascal(d.name)} } from '@/components/ui/${slug(d.name)}'`)
    uses.push(`<div style={cell} data-preset="${id}"><${pascal(d.name)} /></div>`)
  }
  writeFileSync(join(ROOT, 'shadcn', 'src', 'main.tsx'), page(imports, uses))
  // html: one file per preset, as exported
  const html = join(ROOT, 'html')
  rmSync(html, { recursive: true, force: true })
  mkdirSync(html, { recursive: true })
  for (const { id, d } of designs) writeFileSync(join(html, `${id}.html`), htmlPage(d))
})
