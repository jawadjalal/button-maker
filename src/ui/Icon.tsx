/**
 * The workspace's own icons: a 16 grid, one 1.5 stroke, round ends, drawn for this app.
 * Solid shapes are marked `fill` so they keep weight at small sizes.
 */
const P: Record<string, { d: string; fill?: boolean }> = {
  undo: { d: 'M5.5 3.75 2.75 6.5 5.5 9.25M3 6.5h6.75a3.5 3.5 0 0 1 0 7H7.5' },
  redo: { d: 'M10.5 3.75 13.25 6.5 10.5 9.25M13 6.5H6.25a3.5 3.5 0 0 0 0 7H8.5' },
  link: { d: 'M7 9a2.75 2.75 0 0 0 3.9.1l2-2A2.76 2.76 0 0 0 9 3.2l-.9.9M9 7a2.75 2.75 0 0 0-3.9-.1l-2 2A2.76 2.76 0 0 0 7 12.8l.9-.9' },
  sun: { d: 'M8 5.25a2.75 2.75 0 1 0 0 5.5 2.75 2.75 0 0 0 0-5.5ZM8 1.75v1M8 13.25v1M14.25 8h-1M2.75 8h-1M12.4 3.6l-.7.7M4.3 11.7l-.7.7M12.4 12.4l-.7-.7M4.3 4.3l-.7-.7' },
  moon: { d: 'M13.25 9.6A5.5 5.5 0 0 1 6.4 2.75a5.5 5.5 0 1 0 6.85 6.85Z' },
  play: { d: 'M5 3.4v9.2c0 .45.5.72.87.47l6.9-4.6a.56.56 0 0 0 0-.94l-6.9-4.6A.56.56 0 0 0 5 3.4Z', fill: true },
  pause: { d: 'M5 3.25h1.75v9.5H5ZM9.25 3.25H11v9.5H9.25Z', fill: true },
  plus: { d: 'M8 3v10M3 8h10' },
  minus: { d: 'M3 8h10' },
  trash: { d: 'M2.75 4.25h10.5M6.25 4.25V2.75h3.5v1.5M4.25 4.25l.6 9h6.3l.6-9' },
  duplicate: { d: 'M5.25 5.25h8v8h-8ZM10.75 5.25v-2.5h-8v8h2.5' },
  chevron: { d: 'm4.25 6.25 3.75 3.75 3.75-3.75' },
  check: { d: 'm3.25 8.5 3 3 6.5-7' },
  close: { d: 'm4 4 8 8M12 4l-8 8' },
  copy: { d: 'M5.25 5.25h8v8h-8ZM10.75 5.25v-2.5h-8v8h2.5' },
  download: { d: 'M8 2.5v8M4.75 7.5 8 10.75l3.25-3.25M3 13.5h10' },
  export: { d: 'M9.25 2.75h4v4M13.25 2.75 7.5 8.5M11.75 9.5v3.75h-9v-9H6.5' },
  keyboard: { d: 'M1.75 4.25h12.5v7.5H1.75ZM4.25 6.5h.01M6.75 6.5h.01M9.25 6.5h.01M11.75 6.5h.01M5 9.25h6' },
  grip: { d: 'M6 4h.01M10 4h.01M6 8h.01M10 8h.01M6 12h.01M10 12h.01' },
  // states
  rest: { d: 'M8 3.25a4.75 4.75 0 1 0 0 9.5 4.75 4.75 0 0 0 0-9.5Z' },
  hover: { d: 'M4 2.75 12 7.6l-3.6.9-1.7 3.4Z' },
  press: { d: 'M8 3.25a4.75 4.75 0 1 0 0 9.5 4.75 4.75 0 0 0 0-9.5ZM8 6.25a1.75 1.75 0 1 0 0 3.5 1.75 1.75 0 0 0 0-3.5Z' },
  focus: { d: 'M2.75 5.5V2.75H5.5M10.5 2.75h2.75V5.5M13.25 10.5v2.75H10.5M5.5 13.25H2.75V10.5' },
  disabled: { d: 'M8 3a5 5 0 1 0 0 10A5 5 0 0 0 8 3ZM4.5 11.5l7-7' },
  loading: { d: 'M8 2.75A5.25 5.25 0 1 1 2.75 8' },
  live: { d: 'M3.25 2.75 12.75 8l-4.1 1.05L6.6 12.9Z', fill: true },
  // shapes
  pill: { d: 'M5 4.5h6a3.5 3.5 0 0 1 0 7H5a3.5 3.5 0 0 1 0-7Z' },
  squircle: { d: 'M8 3c4.25 0 5 .75 5 5s-.75 5-5 5-5-.75-5-5 .75-5 5-5Z' },
  rounded: { d: 'M5.25 3h5.5A2.25 2.25 0 0 1 13 5.25v5.5A2.25 2.25 0 0 1 10.75 13h-5.5A2.25 2.25 0 0 1 3 10.75v-5.5A2.25 2.25 0 0 1 5.25 3Z' },
  square: { d: 'M3 3h10v10H3Z' },
  'corner-tl': { d: 'M3.5 12.5V7a3.5 3.5 0 0 1 3.5-3.5h5.5' },
  'corner-tr': { d: 'M3.5 3.5H9A3.5 3.5 0 0 1 12.5 7v5.5' },
  'corner-bl': { d: 'M3.5 3.5V9A3.5 3.5 0 0 0 7 12.5h5.5' },
  'corner-br': { d: 'M12.5 3.5V9A3.5 3.5 0 0 1 9 12.5H3.5' },
  corners: { d:'M3 8V5.5A2.5 2.5 0 0 1 5.5 3H8M13 8v5h-5' },
  // layouts
  'l-label': { d: 'M3.5 8h9' },
  'l-icon-label': { d: 'M2.75 6.25h3.5v3.5h-3.5ZM8.5 8h5' },
  'l-icon': { d: 'M5.5 5.5h5v5h-5Z' },
  'l-split': { d: 'M2.25 5h7.5v6h-7.5ZM11.5 5h2.25v6H11.5Z' },
  // fills
  solid: { d: 'M3.5 3.5h9v9h-9Z', fill: true },
  gradient: { d: 'M3 3h10v10H3ZM3 13 13 3M3 8.5 8.5 3M7.5 13 13 7.5' },
  glass: { d: 'M3 3h10v10H3ZM5.5 10.5l5-5M5.25 7.25l2-2' },
  shader: { d: 'M2 9.5c1.5-3 3-3 4.5 0s3 3 4.5 0 2.25-2.5 3-1.5M2 5.5c1.5-2 3-2 4.5 0' },
  // parts
  grain: { d: 'M4 4h.01M8 4.5h.01M12 4h.01M5.5 8h.01M10.5 8h.01M4 12h.01M8 11.5h.01M12 12h.01' },
  light: { d: 'M8 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM8 1.75v1M8 13.25v1M14.25 8h-1M2.75 8h-1' },
  rim: { d: 'M5 3.5h6a3 3 0 0 1 3 3M2 6.5a3 3 0 0 1 3-3' },
  sheen: { d: 'M3 7.5h10M5 4.75h6' },
  icon: { d: 'M3.5 8h8M8.5 4.75 11.75 8 8.5 11.25' },
  label: { d: 'M3.5 4h9M8 4v8.5' },
  spinner: { d: 'M8 3a5 5 0 1 1-5 5' },
  shadow: { d: 'M3 3h8v8H3ZM13 5.5V13H5.5' },
  type: { d: 'M3.5 4h9M8 4v8.5M6 12.5h4' },
  eye: { d: 'M1.75 8S4 3.75 8 3.75 14.25 8 14.25 8 12 12.25 8 12.25 1.75 8 1.75 8ZM8 6.25a1.75 1.75 0 1 0 0 3.5 1.75 1.75 0 0 0 0-3.5Z' },
  image: { d: 'M2.5 3.25h11v9.5h-11ZM2.75 11 6 7.75l2.5 2.5 1.75-1.75 3 3M10.25 5.5h.01' },
  menu: { d: 'M3 5h10M3 8h10M3 11h10' },
  sliders: { d: 'M3 4.5h10M3 11.5h10M6 3v3M10 10v3' },
}

export type IconName = keyof typeof P

export function Icon({ name, size = 16, className }: { name: string; size?: number; className?: string }) {
  const p = P[name]
  if (!p) return null
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill={p.fill ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={p.fill ? 1 : 1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={p.d} />
    </svg>
  )
}

/** The app mark: a button seen from the side, pressed into its well. */
export function Mark({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <rect x="1.5" y="6" width="17" height="10.5" rx="5.25" fill="currentColor" opacity=".22" />
      <rect x="1.5" y="3.5" width="17" height="10.5" rx="5.25" fill="currentColor" />
      <rect x="4.5" y="5.25" width="11" height="2.25" rx="1.1" fill="var(--captain-surface)" opacity=".55" />
    </svg>
  )
}
