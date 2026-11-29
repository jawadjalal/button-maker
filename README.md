# Button maker

Make one button by touching it. The whole screen is the button on a flat ground: drag a corner to round it (out to a true squircle), drag an edge to pad it, click the label and type, scroll on it to change material, and hold it to feel the press. Take it home as React + Tailwind, React + CSS, plain HTML, a shadcn registry item, or a prompt an AI coding agent can rebuild it from.

**Live:** https://captain-buttons.vercel.app

## Make it

| Do this | To change |
|---|---|
| Drag a corner handle | The radius of all four corners. The handle rides the curve. Alt-drag moves one corner; double-click switches round and squircle. |
| Drag an edge handle | Left and right set the padding, top and bottom the height. |
| Click the label | Type a new one. Enter or Escape to finish. |
| Scroll on the button, or press 1 to 4 | The material: Paper, Squircle, Glass, Dither. |
| Hold the button | Feel the press. |
| Press feel, in the bar | One handle: across is time, down is depth. The default press is scale 0.97 over 160 ms. |
| T | Light or dark ground. |
| ⌘Z, ⇧⌘Z | Undo and redo. A whole drag is one step. |

Handles show only while you hover or drag. At rest the button stands alone.

## Four materials

- **Paper.** A solid ink block, 4 px corners, a lowercase label. On a dark ground it turns ivory with dark text.
- **Squircle.** A soft ink block with squircle corners (`corner-shape: squircle`, round where a browser lacks it).
- **Glass.** Neutral white at 12%, a 14 px backdrop blur, a hairline rim light and a soft band along the top. The stage puts a photograph behind it, because glass over a grey ground is just grey.
- **Dither.** An ordered (Bayer) dither field drawn by a small WebGL shader. Light gathers under the pointer on hover.

Motion stays crisp: every state finishes within 300 ms, hover in 150 ms, the press in 160 ms.

## Install a material in one command

Each material is served as a shadcn registry item from the live site, built by the same exporter the stage uses:

```bash
npx shadcn@latest add https://captain-buttons.vercel.app/r/paper.json
```

The others are `squircle`, `glass` and `dither`; the index is at [`/r/registry.json`](https://captain-buttons.vercel.app/r/registry.json). Your own button exports the same item from Export.

## Export targets

| Target | What you get | Checked by |
|---|---|---|
| React + Tailwind | One `.tsx`, Tailwind v4 classes, React 19 | `tsc` strict + `vite build` with `@tailwindcss/vite` |
| React + CSS | A `.tsx` and a `.css`, React 18 or 19, no Tailwind | `tsc` strict + `vite build` |
| HTML | One file: CSS, markup and, for Dither, the shader runtime inline | opened in Chromium |
| shadcn | A `registry:ui` item | installed by the shadcn CLI, then built |
| Prompt | A Markdown spec with every number and the shader source | read by a person |

**The stage renders the export.** One compiler turns a design into CSS and a markup tree. The stage injects exactly that, and every exporter prints the same output in its own syntax. CI builds every export of every material in clean projects and compares it to the stage pixel by pixel.

## Measured

From CI (GitHub Actions, ubuntu-24.04, 4 vCPU, Chromium with SwiftShader: software WebGL, no GPU). A real GPU has not been measured.

| Check | Result |
|---|---|
| A corner-drag edit, store edit to React commit, p95 | 6.5 ms on Paper, 11 ms on Glass, 2.8 ms on Dither with its shader running (bar: 16 ms) |
| Frame rate while dragging a corner | 60 fps on Paper, 55.8 fps on Dither, 12.9 fps on Glass (software `backdrop-filter` over a full-screen photo re-rasters every frame) |
| Frame rate, Dither shader running, nothing edited | 46.6 fps |
| Motion | every state 300 ms or less; the press is scale 0.97 over 160 ms |
| Exports that build in a clean project with zero edits | every material × React + Tailwind, React + CSS, HTML, shadcn |
| Export vs stage, pixel difference | 0 in all 48 comparisons (4 materials × 3 states × 4 targets) |
| axe (WCAG 2.2 AA) | 0 violations: every material on light and dark, press feel, export, label editing, phone |
| Shader runtime, gzipped | under the 3.5 KB budget checked in CI; every exported component stays under 6 KB gzipped |

## Develop

```bash
npm install
npm run dev
```

```bash
npm test             # unit tests, including a strict tsc pass over every React export
npm run e2e          # Playwright: interactions, axe, the perf run
bash scripts/export-check.sh && PARITY=1 npx playwright test e2e/parity.spec.ts
```

## How it is built

- `src/model`: the design (plain JSON), the four materials, the store with undo, share links, and validation for untrusted links.
- `src/compile`: the compiler, the CSS and HTML printers.
- `src/shaders`: the shader runtime (`runtime.js`, plain JS so it ships as-is in exports).
- `src/export`: Tailwind, React, HTML, shadcn and prompt printers.
- `src/app`: the stage (`App.tsx`), the press-feel handle and the export sheet.

The Glass backdrops are public-domain NASA photographs from the International Space Station: [ISS039-E-12272](https://images.nasa.gov/details/iss039e012272) (the Bahamas) and [ISS058-E-5282](https://images.nasa.gov/details/iss058e005282) (aurora over the night side).

## Built with

The app ships with no dependency but React. Checking and building lean on open source:

- [React](https://react.dev) and [Vite](https://vite.dev)
- [Tailwind CSS v4](https://tailwindcss.com) and the [shadcn CLI](https://ui.shadcn.com), used to build and install every export in CI
- [Vitest](https://vitest.dev), [Playwright](https://playwright.dev) and [axe-core](https://github.com/dequelabs/axe-core) for tests and accessibility
- [pixelmatch](https://github.com/mapbox/pixelmatch) for export-vs-stage parity
- [Instrument Sans](https://fonts.google.com/specimen/Instrument+Sans) and [JetBrains Mono](https://www.jetbrains.com/lp/mono/)

MIT. Made by [Jawad Jalal](https://jawadjalal.com).
