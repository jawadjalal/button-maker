import { PRESETS } from '../model/presets'
import { useCanvasCss, useFonts, compiledFor } from './compiled'
import { ButtonPreview } from './Preview'
import { useMemo } from 'react'

/**
 * `?render=<preset>`: one button at real size on a plain ground, drawn by the canvas.
 * The export parity check screenshots this next to each exported build.
 */
export function RenderOne({ id }: { id: string }) {
  const designs = useMemo(() => PRESETS.filter((p) => id === 'all' || p.id === id).map((p) => p.make()), [id])
  const css = useCanvasCss(designs)
  useFonts(designs)
  return (
    <div className="bm-render">
      <style>{css}</style>
      {designs.map((d, i) => (
        <div key={i} className="bm-render-cell" data-preset={PRESETS.find((p) => p.make().name === d.name)?.id}>
          <ButtonPreview compiled={compiledFor(d).compiled} />
        </div>
      ))}
    </div>
  )
}
