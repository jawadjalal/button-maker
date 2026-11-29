# Button maker

A small Figma-style workspace for designing buttons, in the browser. Pick a shape, a fill (solid, gradient, frosted glass or a live shader), light and depth, type and an icon, then tune how it moves: every state (rest, hover, press, focus, disabled, loading) has its own targets and its own spring. Take it home as React + Tailwind, React + CSS, plain HTML, a shadcn registry item, or a prompt an AI coding agent can rebuild it from.

**Live:** https://captain-buttons.vercel.app

The default is a clean frosted-glass button: a lit rim, a sheen across the top, a light that follows the pointer, a lift on hover and a springy press.

## What you get

- **The canvas renders the export.** One compiler turns a design into CSS and a markup tree. The canvas injects exactly that, and every exporter prints the same output in its own syntax. CI builds every export of every preset in clean projects and compares it to the canvas pixel by pixel.
- **Springs that need no JavaScript.** A state's spring is integrated, sampled and printed as a CSS `linear()` easing. State values are registered custom properties (`@property`), so the press, the shadow, the light and even the shader all ride the same spring.
- **Shaders.** Hand-written WebGL: mesh gradient, dither, halftone, grain, liquid metal, aurora and a glass lens with dispersion. Each has its own parameters, reacts to hover through the button's animated `--bm-shader` value, follows the pointer, pauses off screen, and stops time under `prefers-reduced-motion`. One shared WebGL context draws every shader button on a page. A shader button exports with its shader and a 4 KB runtime, no dependencies.
- **Shapes and layouts.** Pill, squircle (`corner-shape: squircle`), rounded, square or four custom corners; label, icon and label, icon only, or a split button; five size presets.
- **Motion editing.** Each state has a curve you can see, a replay, and a timeline that seeks the real CSS transition, so the frame you scrub to is the frame the export shows.
- **Share, undo, shortcuts.** The URL carries the whole document (deflated into the hash). Undo folds a drag into one step. Shortcuts follow Figma where Figma has one: ⌘Z, ⇧⌘Z, ⌘D, ⌘\\, ⌘L, ⇧0, ⇧1, plus 1 to 6 to pin a state and 0 to go live. Press ? for the list.
- **Phone.** Under 760 px the inspector is a bottom sheet with three snap points.

## Install a preset in one command

Every preset is served as a shadcn registry item from the live site, built from the same exporter as the canvas:

```bash
npx shadcn@latest add https://captain-buttons.vercel.app/r/glass.json
```

The others are `paper`, `jelly`, `dither`, `liquid-metal`, `deploy` and `print`; the index is at [`/r/registry.json`](https://captain-buttons.vercel.app/r/registry.json). Your own designs export the same item from the Export panel.

## Export targets

| Target | What you get | Checked by |
|---|---|---|
| React + Tailwind | One `.tsx`, Tailwind v4 classes (arbitrary properties where Tailwind has no utility), React 19 | `tsc` strict + `vite build` with `@tailwindcss/vite` |
| React + CSS | A `.tsx` and a `.css`, React 18 or 19, no Tailwind | `tsc` strict + `vite build` |
| HTML | One file with the CSS, the markup and (for shaders) the runtime inline | opened in Chromium |
| shadcn | A `registry:ui` item; `npx shadcn@latest add ./item.json` | installed by the shadcn CLI, then built |
| Prompt | A Markdown spec with every number, the springs as `linear()`, and the shader source | read by a person |

## Measured

Every number below comes from CI (GitHub Actions, ubuntu-24.04, 4 vCPU, Chromium with SwiftShader, so software WebGL and no GPU). A real GPU will do better; it has not been measured.

| Check | Result |
|---|---|
| An inspector edit, input event to React commit, p95 | 4.5 ms with a shader running, 13.3 ms on glass (bar: 16 ms) |
| Frame rate, shader running, nothing edited | 55.6 fps |
| Frame rate, dragging a slider with a shader running | 44.4 fps |
| Frame rate, dragging the blur slider on glass | 22 fps (software `backdrop-filter` re-rasters every frame) |
| Exports that build in a clean project with zero edits | every preset × React + Tailwind, React + CSS, HTML, shadcn |
| Export vs canvas, pixel difference | 0 in all 84 comparisons (7 presets × 3 states × 4 targets) |
| axe (WCAG 2.2 AA) | 0 violations, light and dark, every state, export panel, phone |
| Shader runtime, gzipped | 2.8 KB (budget 3.5 KB, checked in CI); every exported component stays under 6 KB gzipped |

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

- `src/model`: the design (plain JSON), the store with undo, share links, and validation for untrusted links.
- `src/compile`: the compiler (`compile.ts`), springs to `linear()` (`spring.ts`), CSS and HTML printers, the icon set.
- `src/shaders`: the shader library and the runtime (`runtime.js`, plain JS so it ships as-is in exports).
- `src/export`: Tailwind, React, HTML, shadcn and prompt printers.
- `src/app`, `src/ui`: the workspace. Its own UI reads the shared `--captain-*` tokens from [composer](https://github.com/jawadjalal/composer/blob/main/TOKENS.md); the buttons you make never do.

## Built with

The app ships with no dependency but React. The shaders, springs, icons and exporters are written here. Checking and building lean on open source:

- [React](https://react.dev) and [Vite](https://vite.dev)
- [Tailwind CSS v4](https://tailwindcss.com) and the [shadcn CLI](https://ui.shadcn.com), used to build and install every export in CI
- [Vitest](https://vitest.dev), [Playwright](https://playwright.dev) and [axe-core](https://github.com/dequelabs/axe-core) for tests and accessibility
- [pixelmatch](https://github.com/mapbox/pixelmatch) for export-vs-canvas parity
- [Instrument Sans](https://fonts.google.com/specimen/Instrument+Sans) and the other Google Fonts in the type picker
- Reference points: Figma's inspector, Rive's state machines, uiverse.io and shadcn/ui

MIT. Made by [Jawad Jalal](https://jawadjalal.com).
