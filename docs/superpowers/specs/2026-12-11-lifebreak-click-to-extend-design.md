# LifeBreak Click-to-Extend Design

## Intent & Why
The Game of Life ornaments that replace scene breaks are a decorative toy the reader
can play with. Today each one runs its 15 generations once, unprompted, and is then
dead. A reader who enjoyed watching it has no way to see it go on. This lets them buy
another run with a click — or a tap — on the grid itself.

## Goals
- Clicking a break's grid runs 15 more generations on **that grid alone**, continuing
  from the generation it was resting on. Other breaks are untouched.
- The grid is inert while it is animating: hover shows the `wait` cursor and clicks
  are ignored.
- The grid invites a click while it is at rest: hover shows the `pointer` cursor.
- A click that lands mid-run does not queue; the reader waits for the run in flight.

## Non-Goals
- Keyboard operation. The grid stays decorative and mouse/touch-only, `aria-hidden`
  and not focusable. A tab stop and an announcement at every scene break in every
  chapter is more tax than a toy earns. The `<hr>` remains in the document as the
  scene break assistive technology reads.
- A visible label, tooltip, or affordance beyond the cursor.
- Any change to the simulation rules, the geometry, the fade, or the colours.

## Anti-Goals
- A `pointer` cursor that leads to a silent instant jump. If the cursor promises 15
  rounds, 15 rounds have to run.
- Breaks animating that the reader did not click.

## Constraints
- `prefers-reduced-motion: reduce` still means one static generation. The reader
  chose that mode, so the grid stays inert there: no `pointer`, no `wait`, clicks
  ignored. A `wait` cursor for something that can never animate would be a lie.
- The whole feature is client-side; nothing about the built HTML changes.

## Approaches
**A. Per-grid target, one shared ticker — chosen.** Each ornament gains a `target`
generation count alongside its `generation`. The page keeps its single `setInterval`
but runs it while *any* grid is short of its target and stops when none are. A click
adds `ROUNDS` to that grid's target and starts the ticker if it is idle. One timer,
per-grid bookkeeping, and the cursor is a class the ticker toggles. The cost: the
current "one finishes, all finish" shortcut in `tick()` goes away, replaced by "any
still running".

**B. One timer per grid.** Each ornament owns its own interval, started at mount and
restarted on click. Simpler per-grid logic, but N timers, N handles to clear on
teardown, and the grids drift out of lockstep on load, which the current design
deliberately avoids.

**C. One shared target; clicking any break re-runs them all.** Simplest bookkeeping,
but it animates grids the reader was not pointing at, which the request rules out.

## The How

### `src/components/LifeBreaks.astro`
- `Ornament` gains `target`, seeded to `ROUNDS`. `advance()` runs while
  `generation < target` instead of `< ROUNDS`; `target += ROUNDS` is what a click
  does, so the click's number is the same 15 the opening run uses and `life.ts` needs
  no new constant.
- `finished()` becomes `idle()` — every ornament at its target — and now only decides
  whether the ticker keeps running. `tick()` stops it when every grid is idle, which
  is also the moment the `wait` cursor goes away.
- A `tick()` call advances every ornament, but an idle one is a no-op, so a grid that
  is resting while another runs stays put and stays clickable.
- Two state classes on the element, set by the script:
  - `is-playable` — added once, at `mount()`, only when motion is allowed. This is the
    class that means "this grid takes clicks", so a reduced-motion grid simply never
    gets it and falls back to the default cursor.
  - `is-running` — added while `generation < target`, removed when the run ends.
- The click listener is attached in `mount()`, not at construction, so a
  reduced-motion grid has no listener at all and cannot start a run it cannot fade.
- Ticker start is a single `ensureTicking()`: if no ticker, `tick()` once, then start
  the interval unless everything is already idle. `mount()` and the click handler both
  go through it, so a click mid-run finds the ticker already there.

### `src/components/LifeBreaks.astro` stylesheet
- `.life-break.is-playable { cursor: pointer; }` and
  `.life-break.is-playable.is-running { cursor: wait; }`. Global, like the rest of the
  ornament's rules, because the element is built by the script.

### One accepted imperfection
The shared ticker keeps a single cadence, so a click that lands while another grid is
mid-run advances the clicked grid immediately and its first fade is cut short by
however far into the current interval the click fell. The alternative — holding the
click until the next tick — trades that for up to one FADE_MS of dead-feeling delay
(500ms as the ornament ships, so half a second). For a toy, the immediate response is
worth a first step that is fractionally quicker than the rest.

## Testing
The click and scheduling policy is three lines inside an Astro `<script>`, which the
suite cannot import. Rather than extract a library API for `generation < target`, this
pins the CSS half in `test/build.test.ts` alongside the existing life-ornament
assertion — both cursor rules present, both unscoped — and verifies the run behaviour
by hand in a browser. Nothing in `src/lib/life.ts` changes, so `test/life.test.ts`
stays as it is.

## What's Left to the Builder
- The exact class names, if better ones read truer.
- Whether to also pin the run policy by extracting it into `life.ts` as a pure
  function; the call above is to leave it inline.

## Note on the Suite's Baseline
Three `test/build.test.ts` assertions already fail on this branch before any of this
work, from the recent cosmetic commits: `every expansion class is present in the
stylesheet` looks for `.hx-link`, which the dead-CSS trim removed; `the contents tab
is a trapezoid…` expects `translate(-50%,100dvh)` where `TocOverlay.astro` now writes
`translateY(100dvh)`; and `the home page carries chapter 1's dropnote links…` expects
chapter-1 text that is no longer in the chapter. None touch LifeBreaks. They are left
alone here; fixing them is a separate change.
