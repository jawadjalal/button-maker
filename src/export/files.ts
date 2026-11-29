import runtimeSource from '../shaders/runtime.js?raw'
import { compile, fillColor, pascal, slug } from '../compile/compile'
import { emitCss, emitHtml } from '../compile/css'
import type { Design } from '../model/types'
import { reactComponent } from './react'
import { promptFor } from './prompt'

export type Target = 'react-tailwind' | 'react-css' | 'html' | 'shadcn' | 'prompt'

export interface ExportFile {
  path: string
  content: string
  lang: 'tsx' | 'ts' | 'css' | 'html' | 'json' | 'js' | 'md'
}

export const TARGETS: { id: Target; label: string }[] = [
  { id: 'react-tailwind', label: 'React + Tailwind' },
  { id: 'react-css', label: 'React + CSS' },
  { id: 'html', label: 'HTML' },
  { id: 'shadcn', label: 'shadcn' },
  { id: 'prompt', label: 'Prompt' },
]

export const RUNTIME_JS = runtimeSource
export const RUNTIME_DTS = `export interface ShaderMount {
  update(next: { frag?: string; uniforms?: Record<string, number | string> }): void
  resize(): void
  destroy(): void
}
export function mountShader(
  canvas: HTMLCanvasElement,
  options: { frag: string; uniforms?: Record<string, number | string>; seed?: number },
): ShaderMount
export function mountAll(
  root: ParentNode,
  sources: Record<string, { frag: string; uniforms?: Record<string, number | string> }>,
): () => void
`

const HEADER = (d: Design) => `Made with Button maker (github.com/jawadjalal/button-maker), MIT. Design: ${d.name}.`

function fontNote(href: string | null, family: string): string {
  return href ? `Font: ${family}. Load it once in your app: ${href}` : `Font: the system sans.`
}

export function exportFiles(d: Design, target: Target): ExportFile[] {
  const name = slug(d.name)
  const Comp = pascal(d.name)
  const c = compile(d, name)
  const shaderFiles: ExportFile[] = c.shader
    ? [
        { path: 'button-shader.js', content: RUNTIME_JS, lang: 'js' },
        { path: 'button-shader.d.ts', content: RUNTIME_DTS, lang: 'ts' },
      ]
    : []
  const note = `// ${HEADER(d)}\n// ${fontNote(c.font.href, c.font.family)}\n`

  switch (target) {
    case 'react-css': {
      const cssFile = `${name}.css`
      const r = reactComponent(d, c, Comp, 'css', cssFile)
      return [
        { path: r.fileName, content: note + r.component, lang: 'tsx' },
        { path: cssFile, content: `/* ${HEADER(d)} */\n\n${emitCss(c)}`, lang: 'css' },
        ...shaderFiles,
      ]
    }
    case 'react-tailwind': {
      const r = reactComponent(d, c, Comp, 'tailwind')
      return [{ path: r.fileName, content: note + r.component, lang: 'tsx' }, ...shaderFiles]
    }
    case 'html':
      return [{ path: `${name}.html`, content: htmlPage(d), lang: 'html' }]
    case 'shadcn':
      return [{ path: `${name}.json`, content: shadcnItem(d), lang: 'json' }]
    case 'prompt':
      return [{ path: `${name}-prompt.md`, content: promptFor(d), lang: 'md' }]
  }
}

export function htmlPage(d: Design, opts: { ground?: string } = {}): string {
  const name = slug(d.name)
  const c = compile(d, name)
  const ground = opts.ground ?? '#eef0f3'
  const font = c.font.href ? `\n<link rel="stylesheet" href="${c.font.href}">` : ''
  const shader = c.shader
    ? `\n${RUNTIME_JS.replace(/^\/\/.*\n/gm, '').trim()}\n\nmountAll(document, { ${JSON.stringify(name)}: { frag: ${JSON.stringify(c.shader.frag)}, uniforms: ${JSON.stringify(c.shader.uniforms)} } })\n`
    : ''
  return `<!doctype html>
<!-- ${HEADER(d)} -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${d.name}</title>${font}
<style>
body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: ${ground}; }

${emitCss(c)}</style>
</head>
<body>
${emitHtml(c)}
<script type="module">${shader}
for (const b of document.querySelectorAll(${JSON.stringify(`.${name}`)})) {
  b.addEventListener('pointermove', (e) => {
    const r = b.getBoundingClientRect()
    b.style.setProperty('--bm-px', ((e.clientX - r.left) / r.width) * 100 + '%')
    b.style.setProperty('--bm-py', ((e.clientY - r.top) / r.height) * 100 + '%')
  })
}
</script>
</body>
</html>
`
}

/** A shadcn registry item: `npx shadcn@latest add <url>` drops it into components/ui. */
export function shadcnItem(d: Design): string {
  const name = slug(d.name)
  const Comp = pascal(d.name)
  const c = compile(d, name)
  const r = reactComponent(d, c, Comp, 'tailwind')
  const files = [
    {
      path: `registry/ui/${name}.tsx`,
      type: 'registry:ui',
      target: `components/ui/${name}.tsx`,
      content: `// ${HEADER(d)}\n` + r.component,
    },
  ]
  if (c.shader) {
    files.push(
      { path: 'registry/ui/button-shader.js', type: 'registry:ui', target: 'components/ui/button-shader.js', content: RUNTIME_JS },
      { path: 'registry/ui/button-shader.d.ts', type: 'registry:ui', target: 'components/ui/button-shader.d.ts', content: RUNTIME_DTS },
    )
  }
  const item = {
    $schema: 'https://ui.shadcn.com/schema/registry-item.json',
    name,
    type: 'registry:ui',
    title: d.name,
    description: `${d.name}: a ${d.fill.kind} button made with Button maker. ${fontNote(c.font.href, c.font.family)}`,
    dependencies: [],
    files,
    meta: { fill: fillColor(d.fill), font: c.font.family },
  }
  return JSON.stringify(item, null, 2) + '\n'
}
