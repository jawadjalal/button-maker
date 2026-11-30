import type { Block, Compiled, Decl, El } from '../compile/compile'

/**
 * Prints compiled blocks as Tailwind v4 classes. Common declarations become the usual
 * utilities; everything else becomes an arbitrary property, so no declaration is lost
 * and the Tailwind button renders the same pixels as the CSS one.
 */

const IDIOM: Record<string, string> = {
  'appearance:none': 'appearance-none',
  'margin:0': 'm-0',
  'margin:auto': 'm-auto',
  'padding:0': 'p-0',
  'display:inline-flex': 'inline-flex',
  'display:block': 'block',
  'position:relative': 'relative',
  'position:absolute': 'absolute',
  'isolation:isolate': 'isolate',
  'align-items:center': 'items-center',
  'align-items:stretch': 'items-stretch',
  'justify-content:center': 'justify-center',
  'box-sizing:border-box': 'box-border',
  'border:0': 'border-0',
  'border-radius:inherit': 'rounded-[inherit]',
  'border-radius:50%': 'rounded-full',
  'line-height:1': 'leading-none',
  'white-space:nowrap': 'whitespace-nowrap',
  'text-transform:uppercase': 'uppercase',
  'text-transform:lowercase': 'lowercase',
  'text-transform:capitalize': 'capitalize',
  'cursor:pointer': 'cursor-pointer',
  'cursor:not-allowed': 'cursor-not-allowed',
  'cursor:progress': 'cursor-progress',
  'user-select:none': 'select-none',
  'touch-action:manipulation': 'touch-manipulation',
  'pointer-events:none': 'pointer-events-none',
  'inset:0': 'inset-0',
  'flex:none': 'flex-none',
  'mix-blend-mode:overlay': 'mix-blend-overlay',
  'animation:@spin': 'animate-spin',
  'animation:none': 'animate-none',
}

const STATE_VARIANT = {
  hover: 'hover:',
  focus: 'focus-visible:',
  press: 'active:',
  disabled: 'disabled:',
  loading: 'data-[loading]:',
  success: 'data-[success]:',
} as const

/** A child in a state reads the root's state through a named group, so an outer `group` never triggers it. */
const GROUP_VARIANT = {
  hover: 'group-hover/bm:',
  focus: 'group-focus-visible/bm:',
  press: 'group-active/bm:',
  disabled: 'group-disabled/bm:',
  loading: 'group-data-[loading]/bm:',
  success: 'group-data-[success]/bm:',
} as const

/** Tailwind reads `_` as a space inside arbitrary values. */
export const twEscape = (v: string): string =>
  v
    .replace(/"/g, "'")
    .replace(/_/g, '\\_')
    .replace(/\s+/g, '_')

export function twToken([prop, value]: Decl, prefix = '', important = false): string | null {
  // v4's before:/after: variants already set `content: var(--tw-content)` (empty by default)
  if (prop === 'content') return null
  const idiom = IDIOM[`${prop}:${value}`]
  const core = idiom ?? `[${prop}:${twEscape(value)}]`
  return `${prefix}${core}${important ? '!' : ''}`
}

function blockPrefix(b: Block): string {
  let p = ''
  if (b.reduce) p += 'motion-reduce:'
  const child = b.el !== 'root' && b.el !== 'menu' && b.el !== 'group'
  if (b.state && b.state !== 'rest') p += child ? GROUP_VARIANT[b.state] : STATE_VARIANT[b.state]
  if (b.pseudo) p += `${b.pseudo}:`
  return p
}

/** Root decls with the menu's overrides applied by property, so no two classes fight. */
function mergedDecls(base: Decl[], over: Decl[]): Decl[] {
  const o = new Map(over)
  const out: Decl[] = base.map(([p, v]) => [p, o.has(p) ? o.get(p)! : v])
  for (const [p, v] of over) if (!base.some(([bp]) => bp === p)) out.push([p, v])
  return out
}

export function twClasses(c: Compiled, el: El): string {
  const tokens: string[] = []
  const blocks = c.blocks
  const forEl = (target: El) => blocks.filter((b) => b.el === target)
  let list: Block[]
  if (el === 'menu') {
    const menu = forEl('menu')[0]
    list = forEl('root').map((b) =>
      !b.state && !b.pseudo && !b.reduce && menu ? { ...b, decls: mergedDecls(b.decls, menu.decls) } : b,
    )
  } else list = forEl(el)
  for (const b of list) {
    const pre = blockPrefix(b)
    for (const d of b.decls) {
      const t = twToken(d, pre, !!b.reduce)
      if (t) tokens.push(t)
    }
  }
  // the root names its group so its children can follow its state
  if (el === 'root' && blocks.some((b) => b.state && b.el !== 'root' && b.el !== 'menu' && b.el !== 'group')) tokens.unshift('group/bm')
  return tokens.join(' ')
}
