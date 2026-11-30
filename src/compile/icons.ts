/**
 * The icon set: pixel glyphs on a 9 × 9 grid, drawn for this project in the dither
 * style. At 18 px each cell is 2 px, so they stay crisp. Each one is a single filled
 * path in currentColor, so it takes the label's colour in every state.
 */
export interface IconDef {
  name: string
  /** Nine rows of nine cells; '#' is ink. */
  rows: string[]
}

const G = (name: string, s: string): IconDef => ({ name, rows: s.trim().split(/\s+/) })

export const ICONS: IconDef[] = [
  G('arrow-right', '......... .....#... ......#.. .......#. ######### .......#. ......#.. .....#... .........'),
  G('arrow-left', '......... ...#..... ..#...... .#....... ######### .#....... ..#...... ...#..... .........'),
  G('arrow-up-right', '...###### .......## ......#.# .....#..# ....#...# ...#....# ..#...... .#....... #........'),
  G('check', '......... ........# .......#. ......#.. #....#... .#..#.... ..##..... ......... .........'),
  G('plus', '....#.... ....#.... ....#.... ....#.... ######### ....#.... ....#.... ....#.... ....#....'),
  G('close', '#.......# .#.....#. ..#...#.. ...#.#... ....#.... ...#.#... ..#...#.. .#.....#. #.......#'),
  G('download', '....#.... ....#.... ....#.... .#..#..#. ..#.#.#.. ...###... ....#.... ......... #########'),
  G('upload', '....#.... ...###... ..#.#.#.. .#..#..#. ....#.... ....#.... ....#.... ......... #########'),
  G('play', '.#....... .###..... .#####... .#######. .######## .#######. .#####... .###..... .#.......'),
  G('pause', '......... .##...##. .##...##. .##...##. .##...##. .##...##. .##...##. .##...##. .........'),
  G('heart', '......... .##...##. ####.#### ######### ######### .#######. ..#####.. ...###... ....#....'),
  G('star', '....#.... ....#.... ...###... ######### .#######. ..#####.. ..##.##.. .##...##. .#.....#.'),
  G('bolt', '.....###. ....###.. ...###... ..######. .######.. ....###.. ...###... ..##..... .#.......'),
  G('search', '..###.... .#...#... #.....#.. #.....#.. #.....#.. .#...#... ..###.#.. .......#. ........#'),
  G('send', '#........ ###...... #..##.... #....##.. #######.# #....##.. #..##.... ###...... #........'),
  G('cart', '##....... .#....... .######## .#......# .#.....#. .#######. .#....... ..#...#.. .##...##.'),
  G('lock', '...###... ..#...#.. ..#...#.. .#######. .###.###. .###.###. .#######. .#######. .........'),
  G('mail', '......... ######### ##.....## #.#...#.# #..#.#..# #...#...# #.......# ######### .........'),
  G('trash', '...###... ######### .#.....#. .#.#.#.#. .#.#.#.#. .#.#.#.#. .#.....#. .#######. .........'),
  G('copy', '#####.... #...#.... #..###### #..#....# #..#....# ####....# ...#....# ...###### .........'),
  G('bell', '....#.... ..#####.. .#.....#. .#.....#. .#.....#. #.......# ######### ......... ...###...'),
  G('user', '...###... ..#####.. ..#####.. ...###... ......... .#######. ######### ######### .........'),
  G('chevron-right', '......... ..#...... ...#..... ....#.... .....#... ....#.... ...#..... ..#...... .........'),
  G('chevron-down', '......... ......... .#.....#. ..#...#.. ...#.#... ....#.... ......... ......... .........'),
  G('calendar', '.#.....#. ######### #.......# ######### #.#.#.#.# #.......# #.#.#.#.# ######### .........'),
  G('folder', '......... ####..... #...####. ######### #.......# #.......# #.......# ######### .........'),
  G('enter', '........# ........# ..#.....# .##.....# ######### .##...... ..#...... ......... .........'),
]

export const iconByName = (name: string): IconDef | undefined => ICONS.find((i) => i.name === name)

/** The glyph as one path: each run of ink cells in a row becomes a rectangle. */
export function iconPath(icon: IconDef): string {
  let d = ''
  icon.rows.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      if (row[x] !== '#') {
        x++
        continue
      }
      let w = 0
      while (row[x + w] === '#') w++
      d += `M${x} ${y}h${w}v1h-${w}z`
      x += w
    }
  })
  return d
}

/**
 * Keep only drawing elements and their geometry and paint attributes from pasted SVG.
 * Scripts, event handlers, links and foreign content are dropped; `fill` and `stroke`
 * become currentColor unless they say none.
 */
export function sanitizeSvg(raw: string): string {
  const allowedTags = new Set(['svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon'])
  const allowedAttrs = new Set([
    'viewBox', 'd', 'x', 'y', 'width', 'height', 'rx', 'ry', 'cx', 'cy', 'r', 'x1', 'y1', 'x2', 'y2', 'points',
    'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'fill-rule', 'clip-rule', 'transform', 'opacity',
  ])
  const out: string[] = []
  let viewBox = '0 0 24 24'
  const tagRe = /<\s*(\/?)\s*([a-zA-Z]+)([^>]*?)(\/?)\s*>/g
  for (const m of raw.slice(0, 20000).matchAll(tagRe)) {
    const [, close, tag, attrs, self] = m
    const t = tag!.toLowerCase()
    if (!allowedTags.has(t)) continue
    if (t === 'svg') {
      const vb = /viewBox\s*=\s*"([-\d.\s,]+)"/i.exec(attrs!)
      if (vb && !close) viewBox = vb[1]!.trim()
      continue
    }
    if (close) {
      if (t === 'g') out.push('</g>')
      continue
    }
    const kept: string[] = []
    for (const a of attrs!.matchAll(/([a-zA-Z-:]+)\s*=\s*"([^"]*)"/g)) {
      const name = a[1]!
      let val = a[2]!
      if (!allowedAttrs.has(name) || /url\s*\(|javascript:/i.test(val)) continue
      if ((name === 'fill' || name === 'stroke') && val !== 'none') val = 'currentColor'
      kept.push(`${name}="${val.replace(/[<>&]/g, '')}"`)
    }
    out.push(`<${t}${kept.length ? ' ' + kept.join(' ') : ''}${self || t !== 'g' ? '/' : ''}>`)
  }
  const body = out.join('')
  return body ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox.replace(/[^-\d.\s]/g, ' ')}" fill="currentColor">${body}</svg>` : ''
}

/** The inner markup and viewBox of a custom icon, for exporters that build their own <svg>. */
export function customParts(svg: string): { viewBox: string; inner: string } {
  const vb = /viewBox="([^"]*)"/.exec(svg)?.[1] ?? '0 0 24 24'
  const inner = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')
  return { viewBox: vb, inner }
}

/** SVG markup for an icon, sized by its container and coloured by currentColor. */
export function iconSvg(name: string, _stroke = 2, custom = ''): string {
  if (name === 'custom') {
    if (!custom) return ''
    const { viewBox, inner } = customParts(custom)
    return `<svg viewBox="${viewBox}" width="100%" height="100%" style="display:block" fill="currentColor" aria-hidden="true" focusable="false">${inner}</svg>`
  }
  const icon = iconByName(name)
  if (!icon) return ''
  return `<svg viewBox="0 0 9 9" width="100%" height="100%" style="display:block" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true" focusable="false"><path d="${iconPath(icon)}"/></svg>`
}
