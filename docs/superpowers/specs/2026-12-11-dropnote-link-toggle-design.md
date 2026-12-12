# The Dropnote Link as Its Own Toggle Design

## Intent & Why
A dropnote opens from a link in the prose. It can already be closed two ways: the link
again, which works today, or a `✕` button inside the fragment. Two controls for one
thing — and the `✕` is only built for *image* dropnotes, so the same interaction has two
different shapes depending on what the dropnote holds. This leaves the link as the one
control and gives it a visible open state.

## Goals
- The instantiating link opens and closes its dropnote. Nothing else does.
- While its dropnote is open, the link's underline is dotted rather than solid.
- The `✕` button is gone from image dropnotes.
- The link announces whether it is open.

## Non-Goals
- No change to the reveals (word by word, fade), the collapse animation, or the
  templates.
- No change to where a fragment is inserted, or to the link's `href` and `onclick`.
- No new dependencies, and no DOM in the test runner.

## Anti-Goals
- Two controls for one dropnote.
- A dotted underline with no announced state, or an announced state with no visible
  change. They are one thing seen and heard two ways.

## Constraints
- `src/scripts/drops-client.ts` fixes the rule in its header: DOM behaviour is verified
  in the browser, because `node:test` has no DOM here and the project takes no new
  dependencies. (It lived in `test/drops-client.test.ts` when this was written; that
  file held tests for two HTMX-era helpers nothing called, and it went with them, so
  the rule moved to the module it is about.) The toggle stays browser-verified.
- `src/plugins/dropnotes.ts` builds the link and already sets `data-dropnote-id` and an
  `onclick`. The expansion's id is deterministic — `<dropnoteId>-exp` — so the build
  knows it.
- `.drop-link` has no underline declaration today; it is the browser's solid default.
  There is no global `text-decoration` rule anywhere in `src/styles/`.
- `.drop-link`'s `expanded` class is set and removed by the client and read by nothing
  else.

## Approaches
**A. `aria-expanded` is the state, and the dotted underline is keyed off it — chosen.**
The link carries `aria-expanded="false"` from the build; the client flips it to `true`
when the fragment goes in and back on collapse. The stylesheet's selector is
`.drop-link[aria-expanded="true"]`. One source of truth, and the underline is the
visible twin of what is announced.
**B. Keep the `expanded` class as the styling hook and add ARIA beside it.** Two sources
of truth that can drift — the underline saying open while `aria-expanded` says closed.
**C. Keep only the class.** Cheapest, but with the `✕` gone nothing announces the
control, and the underline is the only signal that anything changed.

## The How

### `src/plugins/dropnotes.ts`
- Delete `collapseButton()` and its push into the figcaption's children.
- On the link, beside `data-dropnote-id` and `onclick`, set `aria-expanded="false"`.
- **Emit `<figcaption>` only when there is caption text.** Today it is unconditional
  because the `✕` was always a child; with the button gone, an image whose `title` and
  `alt` are both empty would get an empty `<figcaption>`.

`aria-controls` is deliberately not set. The expansion does not exist in the document
until the link is clicked, so the attribute would reference a missing id, and screen
readers largely ignore it anyway. `aria-expanded` is the part that carries the state.

### `src/scripts/drops-client.ts`
- `handleToggle` sets `aria-expanded="true"` where it inserts the fragment.
- `collapseExpansion` sets it back to `false` where it removes the fragment, and stops
  touching the `expanded` class.
- Delete `handleCollapseControl` and the `document.addEventListener('click', …)` that
  fed it. `handleToggle` stays on `window`, because the markup's `onclick` names it.
- The `expanded` class leaves the codebase; `aria-expanded` replaces it.

### `src/styles/_drops.scss`
- The whole `.expansion-collapse` rule goes.
- `.drop-link` gains the state pair, both states spelled out:
  `.drop-link { text-decoration: underline; }` and
  `.drop-link[aria-expanded="true"] { text-decoration-style: dotted; }`.
  Spelled as a pair so it reads as one, and so a future global
  `a { text-decoration: none }` cannot silently take the underline away.

### Tests
- `test/build.test.ts`: the assertion that the page carries
  `class="expansion-collapse"` becomes one that the skybow-horizon link carries
  `aria-expanded="false"` and that the page carries no collapse button at all.
- `test/dropnotes-plugin.test.ts`: the assertions that the plugin emits `data-collapse`
  and `expansion-collapse` become assertions that it emits the link's `aria-expanded`
  and no button — plus one that an image with no title or alt gets no empty figcaption.
- `test/drops-client.test.ts` gains nothing, for the reason in Constraints — and no
  longer exists, since dropping the two dead helpers left it with no tests at all.

## What's Left to the Builder
- Whether the collapse fallback timer and `.collapsing` need anything beyond what they
  have. They do not as far as this design can tell: both are still reached from the
  link path.

## Verification
In the browser: open a text dropnote and an image dropnote from their links, close each
by clicking its link again, watch the underline turn dotted while open and solid once
closed, confirm `aria-expanded` tracks it in both directions, and confirm no `✕` appears
anywhere.
