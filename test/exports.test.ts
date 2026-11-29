// @vitest-environment node
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { PRESETS } from '../src/model/presets'
import { TARGETS, exportFiles } from '../src/export/files'
import { slug } from '../src/compile/compile'

const designs = PRESETS.map((p) => p.make())
const OUT = resolve(__dirname, '../.export-check/tsc')

describe('exports', () => {
  it.each(TARGETS.map((t) => [t.id] as const))('%s: every preset produces files', (target) => {
    for (const d of designs) {
      const files = exportFiles(d, target)
      expect(files.length).toBeGreaterThan(0)
      for (const f of files) expect(f.content).not.toMatch(/\bNaN\b|\[object Object\]/)
    }
  })

  it('the React exports typecheck under strict, noUncheckedIndexedAccess, with React 19 types', () => {
    rmSync(OUT, { recursive: true, force: true })
    const roots: string[] = []
    for (const d of designs) {
      for (const target of ['react-css', 'react-tailwind'] as const) {
        const dir = join(OUT, `${slug(d.name)}-${target}`)
        mkdirSync(dir, { recursive: true })
        for (const f of exportFiles(d, target)) {
          writeFileSync(join(dir, f.path), f.content)
          if (f.path.endsWith('.tsx')) roots.push(join(dir, f.path))
        }
        // a consumer, as an app would write it
        const comp = exportFiles(d, target).find((f) => f.path.endsWith('.tsx'))!.path.replace('.tsx', '')
        writeFileSync(join(dir, 'use.tsx'), `import { ${comp} } from './${comp}'\nexport const A = () => <${comp} loading={false} onClick={() => {}}>Go</${comp}>\n`)
        roots.push(join(dir, 'use.tsx'))
      }
    }
    writeFileSync(join(OUT, 'css.d.ts'), "declare module '*.css'\n")
    roots.push(join(OUT, 'css.d.ts'))
    const program = ts.createProgram(roots, {
      strict: true,
      noUncheckedIndexedAccess: true,
      noUnusedLocals: true,
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      target: ts.ScriptTarget.ES2022,
      lib: ['lib.es2023.d.ts', 'lib.dom.d.ts'],
      types: [],
      skipLibCheck: true,
      noEmit: true,
    })
    const diags = ts.getPreEmitDiagnostics(program).map((x) => ts.flattenDiagnosticMessageText(x.messageText, '\n') + ` (${x.file?.fileName.replace(OUT, '')})`)
    expect(diags).toEqual([])
  }, 60_000)

  it('the shadcn item is a valid registry item', () => {
    for (const d of designs) {
      const item = JSON.parse(exportFiles(d, 'shadcn')[0]!.content)
      expect(item.$schema).toBe('https://ui.shadcn.com/schema/registry-item.json')
      expect(item.type).toBe('registry:ui')
      expect(item.files[0].target).toBe(`components/ui/${slug(d.name)}.tsx`)
      if (d.fill.kind === 'shader') expect(item.files.map((f: { target: string }) => f.target)).toContain('components/ui/button-shader.js')
    }
  })

  it('the prompt carries every number a rebuild needs', () => {
    const d = designs.find((x) => x.fill.kind === 'glass')!
    const p = exportFiles(d, 'prompt')[0]!.content
    expect(p).toContain(`Height ${d.shape.height}px`)
    expect(p).toContain('backdrop-filter')
    const dither = designs.find((x) => x.fill.kind === 'shader')!
    expect(exportFiles(dither, 'prompt')[0]!.content).toContain('void main()')
  })
})
