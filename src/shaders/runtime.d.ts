export interface ShaderMount {
  update(next: { frag?: string; uniforms?: Record<string, number | string> }): void
  resize(): void
  destroy(): void
}
export function mountShader(
  canvas: HTMLCanvasElement,
  options: { frag: string; uniforms?: Record<string, number | string>; seed?: number },
): ShaderMount
export function mountAll(
  root: ParentNode,
  sources: Record<string, { frag: string; uniforms?: Record<string, number | string> }>,
): () => void
