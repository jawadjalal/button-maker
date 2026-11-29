/**
 * The button icon set: drawn for this project on a 24 grid, round ends, one stroke.
 * Solid shapes (play, bolt) are filled so they hold weight next to stroked ones.
 */
export interface IconDef {
  name: string
  d: string
  solid?: boolean
}

export const ICONS: IconDef[] = [
  { name: 'arrow-right', d: 'M4.5 12h14.5M13 5.75 19.25 12 13 18.25' },
  { name: 'arrow-up-right', d: 'M6.75 17.25 17 7M8.5 6.75h8.75v8.75' },
  { name: 'plus', d: 'M12 4.75v14.5M4.75 12h14.5' },
  { name: 'check', d: 'm4.75 12.75 4.5 4.5L19.25 6.75' },
  { name: 'download', d: 'M12 3.75V15M6.75 10l5.25 5.25L17.25 10M4.75 20.25h14.5' },
  { name: 'upload', d: 'M12 15.25V4M6.75 9 12 3.75 17.25 9M4.75 20.25h14.5' },
  { name: 'send', d: 'M20.25 3.75 3.5 10.25l7.25 3 3 7.25 6.5-16.75ZM10.75 13.25l9.5-9.5' },
  { name: 'play', d: 'M7.5 5.2v13.6c0 .6.65.95 1.15.63l10.4-6.8a.75.75 0 0 0 0-1.26L8.65 4.57A.75.75 0 0 0 7.5 5.2Z', solid: true },
  { name: 'bolt', d: 'M13.2 2.75 4.9 13.4h6.6L10.8 21.25l8.3-10.65h-6.6l.7-7.85Z', solid: true },
  { name: 'lock', d: 'M6.25 10.75h11.5c.83 0 1.5.67 1.5 1.5v6.5c0 .83-.67 1.5-1.5 1.5H6.25c-.83 0-1.5-.67-1.5-1.5v-6.5c0-.83.67-1.5 1.5-1.5ZM8.25 10.75v-3a3.75 3.75 0 0 1 7.5 0v3' },
  { name: 'search', d: 'M10.5 3.75a6.75 6.75 0 1 0 0 13.5 6.75 6.75 0 0 0 0-13.5ZM15.5 15.5l4.75 4.75' },
  { name: 'copy', d: 'M8.75 8.75h10.5v11.5H8.75ZM15.25 8.75v-5H4.75v11.5h4' },
  { name: 'heart', d: 'M12 19.75s-7.75-4.6-7.75-10.2A4.05 4.05 0 0 1 12 7.4a4.05 4.05 0 0 1 7.75 2.15c0 5.6-7.75 10.2-7.75 10.2Z' },
  { name: 'mail', d: 'M3.75 5.75h16.5v12.5H3.75ZM4.25 6.25 12 12.5l7.75-6.25' },
  { name: 'page', d: 'M5.75 3.25h8.5l4 4v13.5H5.75ZM13.75 3.25v4.5h4.5' },
  { name: 'cart', d: 'M3.25 4.25h2.5l2.4 10.5h10.1l1.95-7.5H6.9M9.5 19.75h.01M17 19.75h.01' },
  { name: 'moon', d: 'M19.25 14.75A7.75 7.75 0 0 1 9.25 4.75a7.75 7.75 0 1 0 10 10Z' },
  { name: 'chevron-down', d: 'm6.25 9.5 5.75 5.75 5.75-5.75' },
]

export const iconByName = (name: string): IconDef | undefined => ICONS.find((i) => i.name === name)

/** SVG markup for an icon, sized by its container and coloured by currentColor. */
export function iconSvg(name: string, stroke: number): string {
  const icon = iconByName(name)
  if (!icon) return ''
  const paint = icon.solid
    ? `fill="currentColor" stroke="currentColor" stroke-width="${Math.min(stroke, 1.5)}" stroke-linejoin="round"`
    : `fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round"`
  return `<svg viewBox="0 0 24 24" width="100%" height="100%" style="display:block" ${paint} aria-hidden="true" focusable="false"><path d="${icon.d}"/></svg>`
}
