import { useEffect, useMemo } from 'react'
import { compile, type Compiled } from '../compile/compile'
import { emitCss } from '../compile/css'
import { PROPERTY_CSS, SPIN_KEYFRAMES } from '../compile/compile'
import { fontHref } from '../compile/fonts'
import type { Design } from '../model/types'

/**
 * Designs are immutable: an edit replaces one design object. So caching by object
 * identity means an inspector change recompiles exactly one design.
 */
const cache = new WeakMap<Design, { compiled: Compiled; css: string }>()

export const canvasClass = (d: Design) => `bm-${d.id}`

export function compiledFor(d: Design): { compiled: Compiled; css: string } {
  let hit = cache.get(d)
  if (!hit) {
    const compiled = compile(d, canvasClass(d))
    hit = { compiled, css: emitCss(compiled, { preview: true, globals: false }) }
    cache.set(d, hit)
  }
  return hit
}

export function useCanvasCss(designs: Design[]): string {
  return useMemo(() => [PROPERTY_CSS, SPIN_KEYFRAMES, ...designs.map((d) => compiledFor(d).css)].join('\n'), [designs])
}

/** Load each font a design uses, once. */
export function useFonts(designs: Design[]) {
  const key = [...new Set(designs.map((d) => d.type.font))].sort().join('|')
  useEffect(() => {
    for (const name of key.split('|')) {
      const href = fontHref(name)
      if (!href || document.querySelector(`link[data-bm-font="${name}"]`)) continue
      const l = document.createElement('link')
      l.rel = 'stylesheet'
      l.href = href
      l.dataset.bmFont = name
      document.head.appendChild(l)
    }
  }, [key])
}
