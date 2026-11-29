import { compile, fillColor, radii, textGround, textShadow } from '../compile/compile'
import { contrast } from '../compile/color'
import { iconSvg } from '../compile/icons'
import { motionCss } from '../compile/spring'
import { shaderById } from '../shaders/library'
import type { Design, Motion, StateName } from '../model/types'
import { STATE_NAMES } from '../model/types'

function motionText(m: Motion): string {
  if (m.kind === 'ease') return `cubic-bezier(${m.curve.join(', ')}) over ${m.duration} ms`
  const css = motionCss(m)
  return `a spring (stiffness ${m.stiffness}, damping ${m.damping}, mass ${m.mass}) that settles in ${css.duration} ms; in CSS, \`${css.duration}ms ${css.easing}\``
}

const STATE_TRIGGER: Record<StateName, string> = {
  rest: 'at rest (and the transition back to rest)',
  hover: 'on hover (pointer devices only)',
  press: 'while pressed (:active)',
  focus: 'on keyboard focus (:focus-visible)',
  disabled: 'when disabled',
  loading: 'while loading (data-loading, aria-busy="true")',
  success: 'after the action worked (data-success)',
}

/** A spec precise enough that a coding agent rebuilds the same button without seeing it. */
export function promptFor(d: Design): string {
  const c = compile(d, 'x')
  const r = radii(d)
  const L: string[] = []
  const layout = {
    label: 'a text label only',
    'icon-label': `an icon ${d.content.iconSide === 'start' ? 'before' : 'after'} the label`,
    icon: `an icon only (square, with aria-label "${d.content.label}")`,
    split: `a split button: a main half with the label and icon, then a narrow menu half with a ${d.content.splitIcon} icon (aria-label "More options", aria-haspopup="menu"), 2px apart`,
  }[d.content.layout]

  L.push(`Build a React button component called ${d.name.replace(/\s+/g, '')}. Match every value below exactly; do not add anything that is not described.`)
  L.push('')
  L.push('## Shape')
  L.push(`- Height ${d.shape.height}px${d.content.layout === 'icon' ? `, width ${d.shape.height}px` : `, horizontal padding ${d.shape.padX}px${d.shape.width ? `, fixed width ${d.shape.width}px` : ', width hugs the content'}`}; ${d.shape.gap}px between icon and label.`)
  L.push(`- Corner radii (top-left, top-right, bottom-right, bottom-left): ${r.tl}px ${r.tr}px ${r.br}px ${r.bl}px${d.shape.kind === 'squircle' ? ', with `corner-shape: squircle` (falls back to round corners where unsupported)' : ''}.`)
  L.push(`- Content: ${layout}.`)
  L.push('')
  L.push('## Fill')
  const f = d.fill
  if (f.kind === 'solid') L.push(`- Solid ${f.color}.`)
  if (f.kind === 'gradient') L.push(`- Linear gradient at ${f.gradient.angle}deg: ${f.gradient.stops.map((s) => `${s.color} at ${Math.round(s.at * 100)}%`).join(', ')}.`)
  if (f.kind === 'glass') {
    L.push(`- Frosted glass: background ${f.glass.tint} at ${Math.round(f.glass.opacity * 100)}% opacity, \`backdrop-filter: blur(${f.glass.blur}px) saturate(${f.glass.saturate})\` (with the -webkit- prefix).`)
    L.push('- It needs something behind it to frost: place it over an image, text or a colourful surface.')
  }
  if (f.kind === 'shader') {
    const def = shaderById(f.shader.id)
    const params = def.params.map((p) => `${p.label.toLowerCase()} ${f.shader.params[p.id] ?? p.value}`).join(', ')
    L.push(`- A WebGL "${def.name}" shader drawn in a <canvas> that fills the button behind the content (${params}).`)
    L.push(`- Before WebGL starts, or without it, the background is ${fillColor(f)}.`)
    L.push('- The shader reads a hover value from the button\'s animated `--bm-shader` custom property each frame, so it follows the same springs as the button; it stops when off screen and stops time under prefers-reduced-motion.')
    L.push('- The fragment shader source, verbatim:')
    L.push('```glsl')
    L.push(c.shader!.frag)
    L.push('```')
    L.push(`- Uniforms: u_res (canvas px), u_time (s), u_hover, u_pointer (0..1, y down), u_radius (px), plus ${def.params.map((p) => `u_${p.id}`).join(', ')} (colours as vec3).`)
  }
  if (f.noise > 0) L.push(`- Film grain: an SVG fractal-noise tile (160px, greyscale) over the fill at ${Math.round(f.noise * 100)}% opacity, blended with mix-blend-mode: overlay.`)
  L.push('')
  L.push('## Light and edge')
  const b = d.border
  if (b.width > 0) L.push(`- Border ${b.width}px solid ${b.color}.`)
  if (b.rim > 0) L.push(`- A lit rim: a 1px ring drawn with a ::before (mask-composite: exclude) whose gradient runs top to bottom ${b.lightColor} at ${Math.round(95 * b.rim)}%, ${Math.round(10 * b.rim)}% at 42%, ${Math.round(6 * b.rim)}% at 70%, ${Math.round(40 * b.rim)}% at the bottom.`)
  if (b.sheen > 0) L.push(`- A glossy sheen (::after): white at ${Math.round(50 * b.sheen)}% at the top, ${Math.round(16 * b.sheen)}% at 44%, clear from 52% to 80%, ${Math.round(14 * b.sheen)}% at the bottom edge.`)
  if (b.pointerLight > 0) L.push(`- A light that follows the pointer: a radial gradient (${Math.round(d.shape.height * 1.5)}px circle, ${b.lightColor} at 55% fading to clear) centred on --bm-px / --bm-py, which a pointermove handler sets as percentages. Its opacity is ${b.pointerLight} × the state's light value.`)
  L.push('')
  if (b.innerRim.opacity > 0) L.push(`- An inner rim: inset 0 0 0 1px ${b.innerRim.color} at ${Math.round(b.innerRim.opacity * 100)}%, as the last box-shadow layer.`)
  L.push('')
  L.push('## Shadows')
  const sh = d.depth.shadows
  if (!sh.length) L.push('- None at rest.')
  for (const l of sh) L.push(`- ${l.inset ? 'Inner' : 'Drop'}: ${l.inset ? 'inset ' : ''}${l.x}px ${l.y}px ${l.blur}px ${l.spread}px ${l.color} at ${Math.round(l.opacity * 100)}%.`)
  L.push('- States that change the shadows list the same layers in the same order, so box-shadow animates between them.')
  L.push('')
  L.push('## Type')
  const t = d.type
  const ratio = contrast(t.color, textGround(f))
  L.push(`- ${t.font}, weight ${t.weight}, ${t.size}px, letter-spacing ${t.tracking}em, line-height 1, ${t.case === 'none' ? 'case as typed' : `text-transform ${t.case === 'title' ? 'capitalize' : t.case + 'case'}`}, colour ${t.color} (${ratio.toFixed(1)}:1 against ${textGround(f)}).`)
  L.push(`- Label: "${d.content.label}".`)
  if (t.effect !== 'none') L.push(`- Text effect "${t.effect}": text-shadow ${textShadow(d)}.`)
  if (d.content.layout !== 'label') {
    const svg = iconSvg(d.content.icon, d.icon.stroke, d.content.iconSvg)
    L.push(`- Icon ${d.content.icon === 'custom' ? '(your own)' : `"${d.content.icon}", a pixel glyph on a 9×9 grid (shape-rendering: crispEdges)`}, ${d.icon.size}px, currentColor, ${d.content.iconSide === 'start' ? 'before' : 'after'} the label, ${d.shape.gap}px gap. SVG: \`${svg}\``)
  }
  L.push('')
  L.push('## States')
  L.push('Each state sets target values; the button animates to them with that state\'s own motion. Register these as `@property` <number> custom properties so they interpolate: --bm-scale, --bm-y, --bm-bright, --bm-light, --bm-opacity, --bm-shader, --bm-ring, --bm-busy, --bm-hide, --bm-done. The button uses `scale: var(--bm-scale)`, `translate: 0 calc(var(--bm-y) * 1px)`, `filter: brightness(var(--bm-bright))`, `opacity: var(--bm-opacity)`.')
  for (const s of STATE_NAMES) {
    const { look, motion, patch } = d.states[s]
    const parts = [`scale ${look.scale}`, `y ${look.y}px`, `brightness ${look.brightness}`, `light ${look.light}`, `opacity ${look.opacity}`, `shader ${look.shader}`]
    if (patch.fill) parts.push(`fill ${patch.fill}`)
    if (patch.text) parts.push(`label colour ${patch.text}`)
    if (patch.shadows) parts.push(`box-shadow ${patch.shadows.map((l) => `${l.inset ? 'inset ' : ''}${l.x}px ${l.y}px ${l.blur}px ${l.spread}px ${l.color} ${Math.round(l.opacity * 100)}%`).join(', ')}`)
    if (patch.micro.length) parts.push(`adds ${patch.micro.join(', ')}`)
    if (look.ring > 0) parts.push(`a 2px focus ring in the label colour at 3px offset (strength ${look.ring})`)
    L.push(`- **${s}**, ${STATE_TRIGGER[s]}: ${parts.join(', ')}. Motion: ${motionText(motion)}.`)
  }
  L.push('- Small motions: spinner (a 2px ring turning once a second), dots (three dots rising in turn), progress (a soft band sweeping across), check (the success state shows a check and the done label), shine (a light band sweeps once on hover), nudge (the icon moves 3px on hover).')
  L.push(`- Success: the label is replaced by ${d.states.success.patch.micro.includes('check') ? 'a check and ' : ''}"${d.content.doneLabel}", set with a data-success attribute.`)
  L.push('- Selector order (later wins): rest, hover inside @media (hover: hover), :focus-visible, :active, :disabled, [data-loading], [data-success].')
  L.push('- Under prefers-reduced-motion: every transition is instant and the small motions stop.')
  L.push('')
  L.push('## Accessibility')
  L.push('- A real <button type="button">. Keyboard focus must stay visible (the focus state above). Disabled uses the disabled attribute; loading sets aria-busy="true".')
  return L.join('\n') + '\n'
}
