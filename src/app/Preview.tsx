import { createElement, memo, useEffect, useRef, type ReactNode, type PointerEvent } from 'react'
import type { Compiled, MarkupNode } from '../compile/compile'
import { classOf } from '../compile/css'
import { mountShader, type ShaderMount } from '../shaders/runtime.js'
import type { StateName } from '../model/types'

function track(e: PointerEvent<HTMLElement>) {
  const el = e.currentTarget
  const r = el.getBoundingClientRect()
  el.style.setProperty('--bm-px', `${((e.clientX - r.left) / r.width) * 100}%`)
  el.style.setProperty('--bm-py', `${((e.clientY - r.top) / r.height) * 100}%`)
}

function ShaderCanvas({ compiled, className, seed }: { compiled: Compiled; className: string; seed: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const m = useRef<ShaderMount | null>(null)
  const sh = compiled.shader!
  useEffect(() => {
    m.current = mountShader(ref.current!, { frag: sh.frag, uniforms: sh.uniforms, seed })
    return () => {
      m.current?.destroy()
      m.current = null
    }
    // mount once; later changes go through update()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    m.current?.update({ frag: sh.frag, uniforms: sh.uniforms })
  }, [sh.frag, sh.uniforms])
  return <canvas ref={ref} className={className} aria-hidden="true" />
}

export interface PreviewProps {
  compiled: Compiled
  /** Pin the button to a state; null leaves it live. */
  force?: StateName | null
  /** Thumbnails skip the shader and show its fallback colour. */
  still?: boolean
  label?: string
  tabbable?: boolean
  buttonRef?: (el: HTMLButtonElement | null) => void
  /** Draw with spans, for thumbnails inside other controls (no nested buttons). */
  inert?: boolean
}

/** Renders the compiled markup tree: the same tree the HTML and JSX exporters print. */
export const ButtonPreview = memo(function ButtonPreview({ compiled, force = null, still, tabbable = true, buttonRef, inert }: PreviewProps) {
  const c = compiled
  const render = (n: MarkupNode, _index: number, seed: number): ReactNode => {
    const className = classOf(c.name, n.el)
    // key by what the node is, never by position: a shader canvas or grain span coming and going must
    // not hand the spinner's DOM node (and its running animation) to the label
    const key = n.el
    if (n.el === 'shader') {
      return still ? null : <ShaderCanvas key={key} compiled={c} className={className} seed={seed} />
    }
    const props: Record<string, unknown> = { key, className, ...n.attrs }
    if (inert && n.tag === 'button') {
      const kids = n.children.map((k, i) => (typeof k === 'string' ? k : render(k, i, seed)))
      return createElement('span', { key, className, 'aria-hidden': 'true', style: { display: 'inline-flex' } }, ...kids)
    }
    if (n.svg) props.dangerouslySetInnerHTML = { __html: n.svg }
    if (n.tag === 'button') {
      props.onPointerMove = track
      if (!tabbable) props.tabIndex = -1
      if (force && force !== 'rest') props['data-force'] = force
      if (force) props.style = { pointerEvents: 'none' }
      if (force === 'disabled') props.disabled = true
      if (force === 'loading') {
        props['data-loading'] = ''
        props['aria-busy'] = 'true'
      }
      if (n.el === 'root' && buttonRef) props.ref = buttonRef
    }
    const kids = n.svg ? undefined : n.children.map((k, i) => (typeof k === 'string' ? k : render(k, i, seed)))
    return createElement(n.tag, props, ...(kids ?? []))
  }
  return <>{render(c.tree, 0, 0)}</>
})
