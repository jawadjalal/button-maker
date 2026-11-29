export interface FontDef {
  name: string
  stack: string
  /** Google Fonts family parameter; empty for system fonts. */
  google: string
}

export const FONTS: FontDef[] = [
  { name: 'Instrument Sans', stack: '"Instrument Sans", ui-sans-serif, system-ui, sans-serif', google: 'Instrument+Sans:wght@400..700' },
  { name: 'Inter', stack: '"Inter", ui-sans-serif, system-ui, sans-serif', google: 'Inter:wght@400..800' },
  { name: 'Geist', stack: '"Geist", ui-sans-serif, system-ui, sans-serif', google: 'Geist:wght@400..800' },
  { name: 'Space Grotesk', stack: '"Space Grotesk", ui-sans-serif, system-ui, sans-serif', google: 'Space+Grotesk:wght@400..700' },
  { name: 'Fraunces', stack: '"Fraunces", ui-serif, Georgia, serif', google: 'Fraunces:wght@400..800' },
  { name: 'JetBrains Mono', stack: '"JetBrains Mono", ui-monospace, Menlo, monospace', google: 'JetBrains+Mono:wght@400..800' },
  { name: 'IBM Plex Mono', stack: '"IBM Plex Mono", ui-monospace, Menlo, monospace', google: 'IBM+Plex+Mono:wght@400;500;600;700' },
  { name: 'System', stack: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif', google: '' },
]

export const fontByName = (name: string): FontDef => FONTS.find((f) => f.name === name) ?? FONTS[0]!

export function fontHref(name: string): string | null {
  const f = fontByName(name)
  return f.google ? `https://fonts.googleapis.com/css2?family=${f.google}&display=swap` : null
}
