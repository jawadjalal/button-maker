export interface FontDef {
  name: string
  stack: string
  /** Google Fonts family parameter; empty for system fonts. */
  google: string
}

export const FONTS: FontDef[] = [
  { name: 'Instrument Sans', stack: '"Instrument Sans", ui-sans-serif, system-ui, sans-serif', google: 'Instrument+Sans:wght@400..700' },
  { name: 'Inter', stack: '"Inter", ui-sans-serif, system-ui, sans-serif', google: 'Inter:opsz,wght@14..32,400..800' },
  { name: 'Geist', stack: '"Geist", ui-sans-serif, system-ui, sans-serif', google: 'Geist:wght@400..800' },
  { name: 'DM Sans', stack: '"DM Sans", ui-sans-serif, system-ui, sans-serif', google: 'DM+Sans:opsz,wght@9..40,400..800' },
  { name: 'Manrope', stack: '"Manrope", ui-sans-serif, system-ui, sans-serif', google: 'Manrope:wght@400..800' },
  { name: 'Space Grotesk', stack: '"Space Grotesk", ui-sans-serif, system-ui, sans-serif', google: 'Space+Grotesk:wght@400..700' },
  { name: 'Bricolage Grotesque', stack: '"Bricolage Grotesque", ui-sans-serif, system-ui, sans-serif', google: 'Bricolage+Grotesque:opsz,wght@12..96,400..800' },
  { name: 'Instrument Serif', stack: '"Instrument Serif", ui-serif, Georgia, serif', google: 'Instrument+Serif' },
  { name: 'Fraunces', stack: '"Fraunces", ui-serif, Georgia, serif', google: 'Fraunces:wght@400..800' },
  { name: 'Geist Mono', stack: '"Geist Mono", ui-monospace, Menlo, monospace', google: 'Geist+Mono:wght@400..800' },
  { name: 'JetBrains Mono', stack: '"JetBrains Mono", ui-monospace, Menlo, monospace', google: 'JetBrains+Mono:wght@400..800' },
  { name: 'Helvetica', stack: '"Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif', google: '' },
  { name: 'System', stack: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif', google: '' },
]

export const fontByName = (name: string): FontDef => FONTS.find((f) => f.name === name) ?? FONTS[0]!

export function fontHref(name: string): string | null {
  const f = fontByName(name)
  return f.google ? `https://fonts.googleapis.com/css2?family=${f.google}&display=swap` : null
}
