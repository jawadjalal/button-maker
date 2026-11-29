# The outside judge

Can the stage rebuild a real product's button? Six buttons, captured from their live pages, each rebuilt using **only the stage UI**: grips, the label typed in place, the part panels, the state strip and the motion panel. No code, no store calls. Each one is then exported as HTML, drawn on the reference's own ground, and diffed against the reference pixels.

Run on 29 Nov 2026, Chromium 143 (Playwright 1.57), 2x device pixels. Scripts: [`scripts/judge`](../scripts/judge). To rerun: install `playwright@1.57.0 pixelmatch@7 pngjs@7` beside them, serve the build on :4173 (`npx vite preview --host 127.0.0.1`), then `node refs.mjs <refs>`, `node judge.mjs <refs> <out>` and `node record.mjs`.

| Button | Source | Size, ours / theirs | Pixels that differ | Stage actions | Within 3% | What is missing |
| --- | --- | --- | --- | --- | --- | --- |
| Linear, "Sign up" | linear.app | 72×32 / 72×32 | **0.33%** | 26 | yes | nothing |
| Vercel, "Deploy now" | vercel.com | 124×40 / 124×40 | **0.00%** | 16 | yes | nothing |
| Raycast, "Download for Mac" | raycast.com | 180×36 / 180×36 | **0.82%** | 73 | yes | nothing. Tracking was matched by eye (0.045em, not 0.2px), because Google's Inter sets narrower than Raycast's build |
| Josh Comeau's 3D "Push Me" | joshwcomeau.com | 180×54 / 180×54 | **2.56%** | 48, plus 53 for its motion | yes | **the font**: Wotfard is a paid face, so DM Sans stands in, with padding matched to the width. **A gradient edge**: their edge darkens at both ends; a shadow layer here is one colour |
| Apple, "Buy" | apple.com/iphone | 70×44 / 73×44 | **3.46%** | 28 | no | **the font**: SF Pro Text is Apple's licensed face and can't ship in an export. Helvetica is the nearest of the 13 fonts, and it sets 3px narrower |
| Stripe, "Pay" | Stripe Checkout | 378×55 / 378×55 | **4.88%** | 59 | no | **the font**: Stripe asks for the system UI font, which resolved on the judge machine to a face that isn't in the list. **Sub-pixel placement**: their button sits at a half pixel inside a nested iframe, so every edge pixel is anti-aliased differently. The diff images show both: glyph edges and a one-pixel ring |

**How the score is taken.** The reference is screenshotted with 20 px of its page around it. The export gets the same crop on the same ground (the reference's corner pixel). The two are aligned to the best whole-pixel shift within ±8 device px, because where a button sits on its page isn't a property of the button. Pixels are compared with pixelmatch (threshold 0.1) over the button's box plus 6 px for its shadow. The total is divided by the button's own area. Actions count every click, keystroke batch, drag and key press, including opening the export.

**Motion.** The 3D button's hover and press were rebuilt through the state strip:

- hover lifts 2 px over 250 ms on a (0.3, 0.7, 0.4, 1.5) curve, with the brightness at 1.1;
- press drops 4 px in 34 ms;
- release settles over 600 ms;
- the edge and shadow layers move per state.

The same scripted pointer then ran on the live page and on the export, recorded side by side: [`judge/pushable-motion.mp4`](judge/pushable-motion.mp4).

| | Reference | Export | Diff |
| --- | --- | --- | --- |
| Linear | ![](judge/linear-reference.png) | ![](judge/linear-export.png) | ![](judge/linear-diff.png) |
| Vercel | ![](judge/vercel-reference.png) | ![](judge/vercel-export.png) | ![](judge/vercel-diff.png) |
| Raycast | ![](judge/raycast-reference.png) | ![](judge/raycast-export.png) | ![](judge/raycast-diff.png) |
| 3D Push Me | ![](judge/pushable-reference.png) | ![](judge/pushable-export.png) | ![](judge/pushable-diff.png) |
| Apple | ![](judge/apple-reference.png) | ![](judge/apple-export.png) | ![](judge/apple-diff.png) |
| Stripe | ![](judge/stripe-reference.png) | ![](judge/stripe-export.png) | ![](judge/stripe-diff.png) |

**What the judge changed in the product.** Each of these was a real bug or gap, now fixed:

- Edge drags measured against a box that moved as it grew, so they overshot.
- The stage refit its zoom mid-drag.
- A short corner drag read as a click and opened the edge panel late.
- Sentence case lowercased "Mac".
- Padding capped at 160 px.
- The edge band was hidden behind the label's box.
- There was no Helvetica-class font.

The references are small crops of each company's public page, used only to measure against. The trademarks belong to their owners.
