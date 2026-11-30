import type { Compiled, El, MarkupNode } from '../compile/compile'
import { classOf, globalsCss } from '../compile/css'
import type { Design } from '../model/types'
import { twClasses } from './tailwind'

export type ReactMode = 'css' | 'tailwind'

const ind = (s: string, n: number) =>
  s
    .split('\n')
    .map((l) => (l ? ' '.repeat(n) + l : l))
    .join('\n')

function cls(c: Compiled, el: El, mode: ReactMode): string {
  return mode === 'tailwind' ? twClasses(c, el) : classOf(c.name, el)
}

/** JSX for one node. The root and menu buttons are written by hand around it. */
function nodeJsx(c: Compiled, d: Design, n: MarkupNode, mode: ReactMode, menu: boolean): string {
  const cn = cls(c, n.el, mode)
  const hidden = n.attrs['aria-hidden'] ? ' aria-hidden="true"' : ''
  if (n.el === 'shader') return `<canvas ref={${menu ? 'menuCanvas' : 'canvas'}} className="${cn}" aria-hidden="true" />`
  if (n.el === 'label') return `<span className="${cn}">{children}</span>`
  if (n.svg) return `<span className="${cn}"${hidden} dangerouslySetInnerHTML={{ __html: ${JSON.stringify(n.svg)} }} />`
  if (n.children.length) {
    const kids = n.children.map((k) => (typeof k === 'string' ? `{${JSON.stringify(k)}}` : nodeJsx(c, d, k, mode, menu)))
    return `<span className="${cn}"${hidden}>\n${ind(kids.join('\n'), 2)}\n</span>`
  }
  return `<span className="${cn}"${hidden} />`
}

export interface ReactSource {
  component: string
  fileName: string
  componentName: string
}

export function reactComponent(d: Design, c: Compiled, componentName: string, mode: ReactMode, cssFile?: string): ReactSource {
  const split = c.tree.el === 'group'
  const main = split ? (c.tree.children[0] as MarkupNode) : c.tree
  const menu = split ? (c.tree.children[1] as MarkupNode) : null
  const hasShader = !!c.shader
  const iconOnly = d.content.layout === 'icon'
  const rootCls = cls(c, 'root', mode)
  const lines: string[] = []

  const reactImports = ['type ButtonHTMLAttributes', 'type PointerEvent']
  if (hasShader) reactImports.unshift('useEffect', 'useRef')
  lines.push(`import { ${reactImports.join(', ')} } from 'react'`)
  if (hasShader) lines.push(`import { mountShader } from './button-shader'`)
  if (mode === 'css' && cssFile) lines.push(`import './${cssFile}'`)
  lines.push('')
  if (hasShader) {
    lines.push(`const FRAG = ${JSON.stringify(c.shader!.frag)}`)
    lines.push(`const UNIFORMS: Record<string, number | string> = ${JSON.stringify(c.shader!.uniforms)}`)
    lines.push('')
  }
  if (mode === 'tailwind') {
    lines.push('// The state values are registered so they animate, and the small motions need their keyframes;')
    lines.push('// Tailwind classes cannot declare @property or @keyframes.')
    lines.push(`const PROPERTIES = ${JSON.stringify(globalsCss(c))}`)
    lines.push('')
  }
  lines.push(`export interface ${componentName}Props extends ButtonHTMLAttributes<HTMLButtonElement> {`)
  lines.push('  /** Shows the spinner, sets aria-busy and keeps the width. */')
  lines.push('  loading?: boolean')
  lines.push('  /** Shows the success state: the check and the done label. */')
  lines.push('  success?: boolean')
  if (split) lines.push('  /** Called by the menu half of the split button. */', '  onMenu?: () => void')
  lines.push('}')
  lines.push('')
  lines.push(`/** Pointer position for the light, as percentages of the button. */`)
  lines.push(`function track(e: PointerEvent<HTMLButtonElement>) {`)
  lines.push(`  const r = e.currentTarget.getBoundingClientRect()`)
  lines.push(`  e.currentTarget.style.setProperty('--bm-px', \`\${((e.clientX - r.left) / r.width) * 100}%\`)`)
  lines.push(`  e.currentTarget.style.setProperty('--bm-py', \`\${((e.clientY - r.top) / r.height) * 100}%\`)`)
  lines.push(`}`)
  lines.push('')
  const defaults = [`children = ${JSON.stringify(d.content.label)}`, 'loading = false', 'success = false', 'className', 'onPointerMove']
  if (split) defaults.push('onMenu')
  lines.push(`export function ${componentName}({ ${defaults.join(', ')}, ...props }: ${componentName}Props) {`)
  if (hasShader) {
    lines.push('  const canvas = useRef<HTMLCanvasElement>(null)')
    lines.push('  useEffect(() => {')
    lines.push('    const m = mountShader(canvas.current!, { frag: FRAG, uniforms: UNIFORMS })')
    lines.push('    return () => m.destroy()')
    lines.push('  }, [])')
    if (split) {
      lines.push('  const menuCanvas = useRef<HTMLCanvasElement>(null)')
      lines.push('  useEffect(() => {')
      lines.push('    const m = mountShader(menuCanvas.current!, { frag: FRAG, uniforms: UNIFORMS })')
      lines.push('    return () => m.destroy()')
      lines.push('  }, [])')
    }
  }
  const body: string[] = []
  const mainKids = main.children.map((k) => nodeJsx(c, d, k as MarkupNode, mode, false))
  const label = iconOnly ? `\n  aria-label={props['aria-label'] ?? (typeof children === 'string' ? children : undefined)}` : ''
  const mainOpen =
    `<button\n  type="button"\n  {...props}${label}\n  className={className ? \`${rootCls} \${className}\` : ${JSON.stringify(rootCls)}}\n` +
    `  data-loading={loading || undefined}\n  aria-busy={loading || undefined}\n  data-success={success || undefined}\n  onPointerMove={(e) => {\n    track(e)\n    onPointerMove?.(e)\n  }}\n>`
  // icon-only buttons have no label node: children become the accessible name instead
  const mainEl = `${mainOpen}\n${ind(mainKids.filter((k) => k).join('\n'), 2)}\n</button>`
  if (menu) {
    const menuKids = menu.children.map((k) => nodeJsx(c, d, k as MarkupNode, mode, true))
    const menuCls = cls(c, 'menu', mode)
    const menuEl =
      `<button type="button" className="${menuCls}" aria-label="More options" aria-haspopup="menu" disabled={props.disabled} onPointerMove={track} onClick={onMenu}>\n` +
      `${ind(menuKids.join('\n'), 2)}\n</button>`
    body.push(`<div className="${cls(c, 'group', mode)}" role="group">\n${ind(mainEl, 2)}\n${ind(menuEl, 2)}\n</div>`)
  } else body.push(mainEl)
  let jsx = body.join('\n')
  if (mode === 'tailwind') {
    jsx = `<>\n  <style href="bm-properties" precedence="default">\n    {PROPERTIES}\n  </style>\n${ind(jsx, 2)}\n</>`
  }
  lines.push('  return (')
  lines.push(ind(jsx, 4))
  lines.push('  )')
  lines.push('}')
  lines.push('')
  return { component: lines.join('\n'), fileName: `${componentName}.tsx`, componentName }
}
