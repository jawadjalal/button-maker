import type { StateName } from '../model/types'
import type { Block, Compiled, El, MarkupNode } from './compile'
import { PROPERTY_CSS, SPIN_KEYFRAMES } from './compile'

export const SPIN_VALUE = 'bm-spin 1s linear infinite'

export function selector(name: string, el: El): string {
  if (el === 'root') return `.${name}`
  if (el === 'menu') return `.${name}--menu`
  if (el === 'group') return `.${name}-group`
  return `.${name}__${el}`
}

export function classOf(name: string, el: El): string {
  if (el === 'root') return name
  if (el === 'menu') return `${name} ${name}--menu`
  if (el === 'group') return `${name}-group`
  return `${name}__${el}`
}

const STATE_SEL: Record<Exclude<StateName, 'rest'>, string> = {
  hover: ':hover',
  focus: ':focus-visible',
  press: ':active',
  disabled: ':disabled',
  loading: '[data-loading]',
}

export function declValue(prop: string, value: string): string {
  return prop === 'animation' && value === '@spin' ? SPIN_VALUE : value
}

function body(b: Block, important = false): string {
  return b.decls.map(([p, v]) => `  ${p}: ${declValue(p, v)}${important ? ' !important' : ''};`).join('\n')
}

export interface CssOptions {
  /** Adds [data-force="state"] selectors so the editor can pin a state, and drops the hover media query. */
  preview?: boolean
  /** Include @property and @keyframes (set false when a page already has them). */
  globals?: boolean
}

export function emitCss(c: Compiled, opts: CssOptions = {}): string {
  const out: string[] = []
  if (opts.globals !== false) out.push(PROPERTY_CSS, SPIN_KEYFRAMES)
  for (const b of c.blocks) {
    let sel = selector(c.name, b.el)
    const pseudo = b.pseudo ? `::${b.pseudo}` : ''
    if (b.reduce) {
      out.push(`@media (prefers-reduced-motion: reduce) {\n${sel}${pseudo} {\n${body(b, true)}\n}\n}`)
      continue
    }
    if (!b.state || b.state === 'rest') {
      out.push(`${sel}${pseudo} {\n${body(b)}\n}`)
      continue
    }
    const s = b.state
    const real = `${sel}${STATE_SEL[s]}${pseudo}`
    if (opts.preview) {
      sel = `${real}, ${sel}[data-force="${s}"]${pseudo}`
      out.push(`${sel} {\n${body(b)}\n}`)
    } else if (s === 'hover') {
      out.push(`@media (hover: hover) {\n${real} {\n${body(b)}\n}\n}`)
    } else {
      out.push(`${real} {\n${body(b)}\n}`)
    }
  }
  return out.join('\n\n') + '\n'
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const escAttr = (s: string) => esc(s).replace(/"/g, '&quot;')

export interface HtmlState {
  disabled?: boolean
  loading?: boolean
}

/** Serialise the markup tree as HTML, indented. */
export function emitHtml(c: Compiled, node: MarkupNode = c.tree, depth = 0, st: HtmlState = {}): string {
  const pad = '  '.repeat(depth)
  const attrs: Record<string, string> = { class: classOf(c.name, node.el), ...node.attrs }
  if (node.el === 'shader') attrs['data-bm-shader'] = c.name
  if (node.el === 'root' && st.loading) {
    attrs['data-loading'] = ''
    attrs['aria-busy'] = 'true'
  }
  const a = Object.entries(attrs)
    .map(([k, v]) => (v === '' ? ` ${k}` : ` ${k}="${escAttr(v)}"`))
    .join('')
  const dis = node.tag === 'button' && st.disabled ? ' disabled' : ''
  if (node.svg) return `${pad}<${node.tag}${a}>${node.svg}</${node.tag}>`
  if (!node.children.length) return `${pad}<${node.tag}${a}${dis}></${node.tag}>`
  const inline = node.children.every((k) => typeof k === 'string')
  if (inline) return `${pad}<${node.tag}${a}${dis}>${node.children.map((k) => esc(k as string)).join('')}</${node.tag}>`
  const inner = node.children
    .map((k) => (typeof k === 'string' ? `${pad}  ${esc(k)}` : emitHtml(c, k, depth + 1, st)))
    .join('\n')
  return `${pad}<${node.tag}${a}${dis}>\n${inner}\n${pad}</${node.tag}>`
}
