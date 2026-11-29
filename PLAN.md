# Button maker: plan

## The argument

Every button generator on the web hands you a gradient and a `box-shadow` string. The crafted part of a great button is how it moves and how it catches light: the press that gives under your finger and springs back, the light that follows the pointer, the rim that refracts. That part never survives the copy. Button maker is a small Figma-style workspace where the crafted part is what you design, and what you take home is exactly what you saw.

The one rule that makes this true: **the canvas renders the export.** A single compiler turns a design into CSS, markup and (for shaders) a GLSL program. The canvas injects that output. The exporters wrap the same output for React + Tailwind, React + CSS, HTML and shadcn. There is no second renderer that can drift.

## References, and what each one gives

- **Figma's inspector:** sections that appear only when they have content ("+" to add a fill, a stroke, an effect), numeric fields you scrub by dragging their label, a 4-corner radius field that splits on click. Layers on the left, one selection drives the right.
- **Subframe** (Mobbin, mobbin.com/screens/e6f9d7cf-8cb4-4451-9062-d96cca220434): a Design / Code toggle at the top centre; inspector rows as label + compact control; "+" and "–" per section. We take the Design / Code toggle for the export panel.
- **Rive:** states as first-class objects with their own transitions, and a timeline you scrub. Here each state (rest, hover, press, focus, disabled, loading) has its own target values and its own spring.
- **Spline:** material layers stacked on one object (base, light, noise, fresnel). Our fill is a stack: base, shader, grain, inner light.
- **Paper (paper.design, paper-design/shaders):** shader fills as plain parameters, and the ink-block button as Jawad's default taste. We hand-write the shaders instead of depending on `@paper-design/shaders`, so a shader button exports as one self-contained file with zero dependencies.
- **uiverse.io:** proof that people want buttons as copyable code, and the warning: most of it is uniform-radius gradient slop with no motion design. We aim at the opposite.
- **shadcn:** the export target people actually install. A shadcn registry item with `cva` variants is how a button lands in a T3 or Next app.
- **Rico** (`~/Documents/posthog-work/sidebar-ref/`, read only): two greys, colour only from content, big crops on a flat ground. The workspace chrome is neutral so the only colour on screen is the button being made. The film is framed his way.

## Architecture

### State model (`src/model`)
- `Design` is plain JSON: `shape` (kind, per-corner radii, size preset, width/height mode, padding), `content` (label, icon, icon position, split), `fill` (a stack: base solid / gradient / glass, plus optional shader layer and grain), `border` (width, colour, inner light), `depth` (shadow layers, lift), `type` (font, weight, size, tracking, case), and `states`: rest, hover, press, focus, disabled, loading, each a partial override (scale, y, brightness, light, shadow, shader speed) plus a `motion` (spring stiffness / damping / mass, or a cubic-bezier and duration).
- A `Doc` holds several designs (the layers list), the selection, the preview state and the canvas ground.
- One store (`useSyncExternalStore`), no library. Undo and redo keep immutable snapshots; a scrub coalesces into one entry.
- The share URL is the design, deflated with `CompressionStream` and base64url-encoded into the hash.

### Renderer (`src/compile`, `src/canvas`)
- `compile(design) → { css, html, vars, shader }`. CSS custom properties carry every value; state selectors (`:hover`, `:active`, `:focus-visible`, `[disabled]`, `[data-loading]`) override the properties; transitions use a CSS `linear()` easing sampled from a real damped spring, so the springs export with no JavaScript.
- Pointer light: a 6-line pointer handler writes `--bm-x` and `--bm-y`; a radial gradient layer reads them. Exported with the button.
- Inspector edits write CSS variables on the live element, so a change costs one style recalc, not a React render of the canvas.

### Shaders (`src/shaders`)
- Hand-written WebGL fragment shaders: mesh gradient, dither, halftone, grain, liquid metal, aurora, lens (glass refraction with chromatic dispersion). Each declares its parameters with ranges, so the inspector builds its controls from the declaration.
- A tiny runtime (`mountShader`) draws into a canvas behind the label, reads hover and press from the button, eases a `u_hover` uniform, pauses off-screen, and draws one still frame under `prefers-reduced-motion`. The exporter inlines the runtime and the one shader used.

### Exporters (`src/export`)
- React + Tailwind (v4 classes and arbitrary values), React + CSS (a component and a CSS file), HTML/CSS (one file), shadcn registry item (JSON with the file contents inline), and Copy as prompt (a precise spec an agent can rebuild from).
- Proof: CI generates every export for every preset, builds each in a clean Vite project (React + Tailwind v4, React + CSS, static HTML), installs the shadcn item into a clean Next app, and screenshots export against canvas at rest, hover and press.

## Targets (measured, or the real ceiling reported)
- 60 fps while editing with a shader running.
- Every inspector change reflected in under 16 ms (input to painted frame).
- Every export of every preset builds with zero manual edits.
- Export matches canvas: pixel diff under 1% at rest, hover and press.
- Zero axe violations in light and dark, desktop and phone.

## Build order
1. Model, store, undo/redo, URL share. Unit tests.
2. Compiler and spring-to-`linear()`. Unit tests.
3. Workspace shell: layers and states on the left, canvas in the middle (large, real size, light and dark grounds), inspector on the right, toolbar. Phone: the inspector as a bottom sheet.
4. Inspector sections: shape, fill, border and light, depth, type, icon, padding, states with timelines.
5. Shaders and their runtime.
6. Presets: glass (default), paper ink block, squircle, dither, liquid metal.
7. Exporters and Copy as prompt.
8. CI: typecheck, unit, build, e2e, axe, export build check, export pixel check. Deploy to Vercel.
9. Measure. Film on one Agent37 box. Report.
