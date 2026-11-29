import type { Store } from '../model/store'
import { useStore } from '../model/store'
import { SIZES } from '../model/presets'
import type { Design, FillKind, Layout, ShaderId, ShapeKind, SizePreset, StateName, TextCase } from '../model/types'
import { STATE_NAMES } from '../model/types'
import { radii, textGround } from '../compile/compile'
import { contrast } from '../compile/color'
import { FONTS } from '../compile/fonts'
import { ICONS, iconSvg } from '../compile/icons'
import { SHADERS, defaultParams, shaderById } from '../shaders/library'
import { ColorField, Scrub, Section, Segmented, Select, Slider, TextField } from '../ui/controls'
import { Icon } from '../ui/Icon'
import { MotionEditor } from './MotionEditor'

const SHAPES: { value: ShapeKind; label: string; icon: string }[] = [
  { value: 'pill', label: 'Pill', icon: 'pill' },
  { value: 'squircle', label: 'Squircle', icon: 'squircle' },
  { value: 'rounded', label: 'Rounded', icon: 'rounded' },
  { value: 'square', label: 'Square', icon: 'square' },
  { value: 'custom', label: 'Custom corners', icon: 'corners' },
]
const LAYOUTS: { value: Layout; label: string; icon: string }[] = [
  { value: 'label', label: 'Label', icon: 'l-label' },
  { value: 'icon-label', label: 'Icon and label', icon: 'l-icon-label' },
  { value: 'icon', label: 'Icon only', icon: 'l-icon' },
  { value: 'split', label: 'Split', icon: 'l-split' },
]
const FILLS: { value: FillKind; label: string; icon: string }[] = [
  { value: 'solid', label: 'Solid', icon: 'solid' },
  { value: 'gradient', label: 'Gradient', icon: 'gradient' },
  { value: 'glass', label: 'Glass', icon: 'glass' },
  { value: 'shader', label: 'Shader', icon: 'shader' },
]
const CASES: { value: TextCase; label: string }[] = [
  { value: 'none', label: 'Aa' },
  { value: 'lower', label: 'aa' },
  { value: 'upper', label: 'AA' },
  { value: 'title', label: 'Ab Cd' },
]
const STATE_LABEL: Record<StateName, string> = {
  rest: 'Rest',
  hover: 'Hover',
  press: 'Press',
  focus: 'Focus',
  disabled: 'Disabled',
  loading: 'Loading',
}

export function Inspector({ store }: { store: Store }) {
  const d = useStore(store, (s) => s.doc.designs.find((x) => x.id === s.doc.selected) ?? s.doc.designs[0]!)
  const editing = useStore(store, (s) => s.view.editing)
  const ed = (recipe: (d: Design) => void, key?: string) => store.edit(recipe, key)
  const r = radii(d)
  const ratio = contrast(d.type.color, textGround(d.fill))
  const look = d.states[editing].look

  return (
    <div className="bm-inspector">
      <Section title="Shape" id="shape">
        <Segmented
          label="Shape"
          iconsOnly
          value={d.shape.kind}
          options={SHAPES}
          onChange={(v) =>
            ed((x) => {
              if (v === 'custom') x.shape.radii = radii(x)
              x.shape.kind = v
            })
          }
        />
        {d.shape.kind === 'custom' && (
          <div className="bm-corners">
            {(['tl', 'tr', 'bl', 'br'] as const).map((k) => (
              <Scrub
                key={k}
                label={{ tl: 'Top left', tr: 'Top right', bl: 'Bottom left', br: 'Bottom right' }[k]}
                icon={`corner-${k}`}
                value={d.shape.radii[k]}
                min={0}
                max={Math.ceil(d.shape.height / 2)}
                onChange={(v, key) =>
                  ed((x) => {
                    x.shape.radii[k] = v
                  }, key)
                }
              />
            ))}
          </div>
        )}
        <Segmented
          label="Size"
          small
          value={d.shape.size}
          options={(Object.keys(SIZES) as SizePreset[]).map((s) => ({ value: s, label: s.toUpperCase() }))}
          onChange={(v) =>
            ed((x) => {
              const s = SIZES[v]
              x.shape.size = v
              x.shape.height = s.height
              x.shape.padX = s.padX
              x.shape.gap = s.gap
              x.type.size = s.font
              x.icon.size = s.icon
            })
          }
        />
        <div className="bm-grid2">
          <Scrub label="H" value={d.shape.height} min={20} max={96} onChange={(v, k) => ed((x) => void (x.shape.height = v), k)} />
          <Scrub label="W" value={d.shape.width} min={0} max={480} onChange={(v, k) => ed((x) => void (x.shape.width = v), k)} />
          <Scrub label="Pad" value={d.shape.padX} min={0} max={64} onChange={(v, k) => ed((x) => void (x.shape.padX = v), k)} />
          <Scrub label="Gap" value={d.shape.gap} min={0} max={32} onChange={(v, k) => ed((x) => void (x.shape.gap = v), k)} />
        </div>
        <p className="bm-note">
          Corners {r.tl} {r.tr} {r.br} {r.bl}
          {d.shape.width === 0 ? ', width hugs the label' : ''}
        </p>
      </Section>

      <Section title="Content" id="content">
        <Segmented label="Layout" iconsOnly value={d.content.layout} options={LAYOUTS} onChange={(v) => ed((x) => void (x.content.layout = v))} />
        <TextField label={d.content.layout === 'icon' ? 'Accessible name' : 'Label'} value={d.content.label} onChange={(v, k) => ed((x) => void (x.content.label = v), k)} />
        {d.content.layout !== 'label' && (
          <>
            <div className="bm-icons" role="radiogroup" aria-label="Icon">
              {ICONS.filter((i) => i.name !== 'chevron-down').map((i) => (
                <button
                  key={i.name}
                  type="button"
                  role="radio"
                  aria-checked={d.content.icon === i.name}
                  aria-label={i.name.replace(/-/g, ' ')}
                  title={i.name}
                  className="bm-icon-pick"
                  onClick={() => ed((x) => void (x.content.icon = i.name))}
                  dangerouslySetInnerHTML={{ __html: iconSvg(i.name, 2) }}
                />
              ))}
            </div>
            {d.content.layout !== 'icon' && (
              <Segmented
                label="Icon side"
                small
                value={d.content.iconSide}
                options={[
                  { value: 'start', label: 'Before' },
                  { value: 'end', label: 'After' },
                ]}
                onChange={(v) => ed((x) => void (x.content.iconSide = v))}
              />
            )}
            <div className="bm-grid2">
              <Scrub label="Icon" value={d.icon.size} min={10} max={40} onChange={(v, k) => ed((x) => void (x.icon.size = v), k)} />
              <Scrub label="Stroke" value={d.icon.stroke} min={1} max={3} step={0.25} onChange={(v, k) => ed((x) => void (x.icon.stroke = v), k)} />
            </div>
          </>
        )}
      </Section>

      <Section title="Fill" id="fill">
        <Segmented
          label="Fill"
          iconsOnly
          value={d.fill.kind}
          options={FILLS}
          onChange={(v) =>
            ed((x) => {
              x.fill.kind = v
            })
          }
        />
        {d.fill.kind === 'solid' && <ColorField label="Colour" value={d.fill.color} onChange={(v, k) => ed((x) => void (x.fill.color = v), k)} />}
        {d.fill.kind === 'gradient' && (
          <>
            {d.fill.gradient.stops.map((s, i) => (
              <ColorField
                key={i}
                label={`Stop ${i + 1}`}
                value={s.color}
                onChange={(v, k) => ed((x) => void (x.fill.gradient.stops[i]!.color = v), k)}
              />
            ))}
            <Slider label="Angle" value={d.fill.gradient.angle} min={0} max={360} step={1} format={(v) => `${v}°`} onChange={(v, k) => ed((x) => void (x.fill.gradient.angle = v), k)} />
          </>
        )}
        {d.fill.kind === 'glass' && (
          <>
            <ColorField label="Tint" value={d.fill.glass.tint} onChange={(v, k) => ed((x) => void (x.fill.glass.tint = v), k)} />
            <Slider label="Opacity" value={d.fill.glass.opacity} onChange={(v, k) => ed((x) => void (x.fill.glass.opacity = v), k)} />
            <Slider label="Blur" value={d.fill.glass.blur} min={0} max={40} step={1} format={(v) => `${v}px`} onChange={(v, k) => ed((x) => void (x.fill.glass.blur = v), k)} />
            <Slider label="Saturate" value={d.fill.glass.saturate} min={0.5} max={3} step={0.05} onChange={(v, k) => ed((x) => void (x.fill.glass.saturate = v), k)} />
          </>
        )}
        {d.fill.kind === 'shader' && <ShaderControls d={d} ed={ed} />}
        <Slider label="Grain" value={d.fill.noise} max={0.4} onChange={(v, k) => ed((x) => void (x.fill.noise = v), k)} />
      </Section>

      <Section title="Light" id="light">
        <Slider label="Pointer light" value={d.border.pointerLight} onChange={(v, k) => ed((x) => void (x.border.pointerLight = v), k)} />
        <Slider label="Rim" value={d.border.rim} onChange={(v, k) => ed((x) => void (x.border.rim = v), k)} />
        <Slider label="Sheen" value={d.border.sheen} onChange={(v, k) => ed((x) => void (x.border.sheen = v), k)} />
        <ColorField label="Light" value={d.border.lightColor} onChange={(v, k) => ed((x) => void (x.border.lightColor = v), k)} />
        <div className="bm-grid2">
          <Scrub label="Border" value={d.border.width} min={0} max={6} step={0.5} unit="px" onChange={(v, k) => ed((x) => void (x.border.width = v), k)} />
        </div>
        {d.border.width > 0 && <ColorField label="Border" value={d.border.color} onChange={(v, k) => ed((x) => void (x.border.color = v), k)} />}
      </Section>

      <Section title="Depth" id="depth">
        <Slider label="Shadow" value={d.depth.shadow} onChange={(v, k) => ed((x) => void (x.depth.shadow = v), k)} />
        <ColorField label="Shadow" value={d.depth.shadowColor} onChange={(v, k) => ed((x) => void (x.depth.shadowColor = v), k)} />
        <Slider label="Bloom" value={d.depth.bloom} onChange={(v, k) => ed((x) => void (x.depth.bloom = v), k)} />
        <Slider label="Inset" value={d.depth.inset} onChange={(v, k) => ed((x) => void (x.depth.inset = v), k)} />
      </Section>

      <Section title="Type" id="type">
        <Select
          label="Font"
          value={d.type.font}
          options={FONTS.map((f) => ({ value: f.name, label: f.name }))}
          render={(o) => <span style={{ fontFamily: FONTS.find((f) => f.name === o.value)?.stack }}>{o.label}</span>}
          onChange={(v) => ed((x) => void (x.type.font = v))}
        />
        <div className="bm-grid2">
          <Scrub label="Size" value={d.type.size} min={9} max={32} unit="px" onChange={(v, k) => ed((x) => void (x.type.size = v), k)} />
          <Scrub label="Weight" value={d.type.weight} min={300} max={800} step={100} onChange={(v, k) => ed((x) => void (x.type.weight = v), k)} />
          <Scrub label="Track" value={d.type.tracking} min={-0.08} max={0.2} step={0.005} unit="em" onChange={(v, k) => ed((x) => void (x.type.tracking = v), k)} />
        </div>
        <Segmented label="Case" small value={d.type.case} options={CASES} onChange={(v) => ed((x) => void (x.type.case = v))} />
        <ColorField label="Text colour" value={d.type.color} onChange={(v, k) => ed((x) => void (x.type.color = v), k)} />
        <p className={`bm-note${ratio < 4.5 ? ' is-warn' : ''}`}>
          Contrast {ratio.toFixed(1)}:1 on {textGround(d.fill)}, {ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : ratio >= 3 ? 'AA for large text only' : 'too low'}
        </p>
      </Section>

      <Section title="States" id="states">
        <Segmented
          label="State to edit"
          iconsOnly
          value={editing}
          options={STATE_NAMES.map((s) => ({ value: s, label: STATE_LABEL[s], icon: s }))}
          onChange={(v) => store.view({ editing: v, pinned: v })}
        />
        <p className="bm-note">
          <strong>{STATE_LABEL[editing]}</strong>
          {editing === 'rest' ? ' and the move back to rest' : editing === 'press' ? ', and the release back to hover uses hover’s motion' : ''}
        </p>
        <div className="bm-grid2">
          <Scrub label="Scale" value={look.scale} min={0.8} max={1.2} step={0.005} onChange={(v, k) => ed((x) => void (x.states[editing].look.scale = v), k)} />
          <Scrub label="Y" value={look.y} min={-8} max={8} step={0.5} unit="px" onChange={(v, k) => ed((x) => void (x.states[editing].look.y = v), k)} />
          <Scrub label="Bright" value={look.brightness} min={0.6} max={1.5} step={0.01} onChange={(v, k) => ed((x) => void (x.states[editing].look.brightness = v), k)} />
          <Scrub label="Light" value={look.light} min={0} max={1.5} step={0.05} onChange={(v, k) => ed((x) => void (x.states[editing].look.light = v), k)} />
          <Scrub label="Lift" value={look.lift} min={0} max={3} step={0.05} onChange={(v, k) => ed((x) => void (x.states[editing].look.lift = v), k)} />
          <Scrub label="Opacity" value={look.opacity} min={0.2} max={1} step={0.01} onChange={(v, k) => ed((x) => void (x.states[editing].look.opacity = v), k)} />
          <Scrub label="Shader" value={look.shader} min={0} max={2} step={0.05} onChange={(v, k) => ed((x) => void (x.states[editing].look.shader = v), k)} />
          <Scrub label="Ring" value={look.ring} min={0} max={1} step={0.05} onChange={(v, k) => ed((x) => void (x.states[editing].look.ring = v), k)} />
        </div>
        <MotionEditor store={store} state={editing} motion={d.states[editing].motion} />
      </Section>
    </div>
  )
}

function ShaderControls({ d, ed }: { d: Design; ed: (r: (d: Design) => void, k?: string) => void }) {
  const def = shaderById(d.fill.shader.id)
  const params = { ...defaultParams(def.id), ...d.fill.shader.params }
  return (
    <>
      <Select
        label="Shader"
        value={def.id}
        options={SHADERS.map((s) => ({ value: s.id, label: s.name }))}
        onChange={(v: ShaderId) =>
          ed((x) => {
            x.fill.shader = { id: v, params: defaultParams(v) }
          })
        }
      />
      {def.params.map((p) =>
        p.kind === 'color' ? (
          <ColorField
            key={p.id}
            label={p.label}
            value={String(params[p.id])}
            onChange={(v, k) => ed((x) => void (x.fill.shader.params[p.id] = v), k)}
          />
        ) : (
          <Slider
            key={p.id}
            label={p.label}
            value={Number(params[p.id])}
            min={p.min}
            max={p.max}
            step={p.step}
            onChange={(v, k) => ed((x) => void (x.fill.shader.params[p.id] = v), k)}
          />
        ),
      )}
      <p className="bm-note">
        <Icon name="shader" size={13} /> Animates on hover; still under reduced motion.
      </p>
    </>
  )
}
