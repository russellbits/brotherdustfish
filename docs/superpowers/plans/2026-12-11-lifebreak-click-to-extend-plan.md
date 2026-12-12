# LifeBreak Click-to-Extend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a reader click a scene break's Game of Life grid to run 15 more generations on that grid, with the cursor showing `wait` while it runs and `pointer` while it rests.

**Architecture:** The click policy — what a click buys, and when it buys nothing — becomes two pure functions in `src/lib/life.ts`, where the rest of the ornament's numbers already live, so it can be pinned by unit tests. `LifeBreaks.astro` gains a per-ornament `target` generation count, keeps its single shared ticker but now runs it while *any* grid is short of its target, and marks each grid `is-playable` (takes clicks) and `is-running` (busy). The stylesheet turns those two classes into the two cursors.

**Tech Stack:** Astro, TypeScript, SCSS, Node.js test runner (`node --test`).

**Spec:** `docs/superpowers/specs/2026-12-11-lifebreak-click-to-extend-design.md`

## Global Constraints

- A click buys `ROUNDS` — the same 15 the opening run uses. No new number is introduced for it.
- `src/lib/life.ts` keeps sole ownership of every number the ornament has. The component and the stylesheet restate none of them.
- `prefers-reduced-motion: reduce` still means one static generation: no `pointer` cursor, no `wait` cursor, no click listener, no ticker.
- The grid stays decorative: `aria-hidden="true"`, never focusable, no label, no tooltip. The `<hr>` stays in the document as the scene break assistive technology reads.
- The feature is client-side only. No built HTML changes.
- Leave the three pre-existing `test/build.test.ts` failures alone: the stale `.hx-link` expectation, the `translate(-50%,100dvh)` TOC tab expectation, and the chapter-1 dropnote text. They predate this work.

## Review Focus

- A click that lands mid-run is ignored, not queued. Pinned by `test/life.test.ts` in Task 1.
- A click on a resting grid while another grid is mid-run advances only the clicked grid and leaves the other grid's cadence untouched. Hand-verified in Task 2.
- Reduced motion: no `pointer` cursor and clicks do nothing. The CSS half — that the cursor rules hang off `is-playable`, so an unmarked grid keeps the default cursor — is pinned by Task 2's build test; the withholding is hand-verified in Task 2.
- A rapid double-click on a resting grid buys one run, not two: the first click marks the grid running before the second lands. Hand-verified in Task 2.
- A pattern that has gone extinct — every cell dead — still shows the `pointer` and still runs its 15 rounds, with nothing visible changing. Hand-verified in Task 2.

---

### Task 1: The click policy in `src/lib/life.ts`

**Files:**
- Modify: `src/lib/life.ts`
- Test: `test/life.test.ts`

**Interfaces:**
- Consumes: `ROUNDS` (already in `src/lib/life.ts`).
- Produces: `isRunning(generation: number, target: number): boolean` and `nextTarget(generation: number, target: number): number`, both exported from `src/lib/life.ts`. Task 2 imports both.

- [ ] **Step 1: Write the failing tests in `test/life.test.ts`**

Add `isRunning` and `nextTarget` to the existing import block from `../src/lib/life.ts`, then append these three tests at the end of the file:

```ts
// ── what a click buys ────────────────────────────────────────────────────────

// A grid at rest takes on one more run's worth of generations — the same ROUNDS
// the opening run used, added to where it stopped rather than a reset to it.
// Continuing is the whole point: the reader wants to see what the pattern does
// next, not watch the same seed again.
test('a click on a grid at rest buys one more run, from where it stopped', () => {
    assert.equal(nextTarget(ROUNDS, ROUNDS), ROUNDS * 2);
    assert.equal(nextTarget(ROUNDS * 2, ROUNDS * 2), ROUNDS * 3);
    assert.equal(nextTarget(7, ROUNDS), 7 + ROUNDS);
});

// A click that lands mid-run is not queued. If it were, a reader drumming on the
// grid would come back to a run far longer than the 15 they asked for.
test('a click mid-run is ignored rather than queued', () => {
    assert.equal(nextTarget(0, ROUNDS), ROUNDS);
    assert.equal(nextTarget(ROUNDS - 1, ROUNDS), ROUNDS);
    assert.equal(nextTarget(3, ROUNDS * 3), ROUNDS * 3);
});

test('a run is in flight until its generation reaches its target', () => {
    assert.equal(isRunning(0, ROUNDS), true);
    assert.equal(isRunning(ROUNDS - 1, ROUNDS), true);
    assert.equal(isRunning(ROUNDS, ROUNDS), false);
    assert.equal(isRunning(ROUNDS + 1, ROUNDS), false);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test test/life.test.ts`
Expected: FAIL — the import of `isRunning` and `nextTarget` does not resolve.

- [ ] **Step 3: Implement `isRunning` and `nextTarget` in `src/lib/life.ts`**

Place them next to `ROUNDS`, above `randomGrid`, with the file's existing doc-comment voice:

```ts
/**
 * Whether a grid still has generations to go: it is running while its generation
 * count is short of the target it is running toward. The seed is generation 0, so
 * a fresh grid with a target of ROUNDS has exactly ROUNDS rounds ahead of it.
 */
export function isRunning(generation: number, target: number): boolean {
    return generation < target;
}

/**
 * What a click on a grid buys. A grid at rest takes on one more run's worth of
 * generations, from wherever it stopped; a grid already running is left alone,
 * because a click is not queued — the reader waits for the run in flight.
 */
export function nextTarget(generation: number, target: number): number {
    return isRunning(generation, target) ? target : target + ROUNDS;
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test test/life.test.ts`
Expected: PASS — 13 tests, 0 failures.

- [ ] **Step 5: Commit**

```bash
git add src/lib/life.ts test/life.test.ts
git commit -m "✨ A click buys a grid one more run, unless it is mid-run"
```

---

### Task 2: The ornament runs to a target and takes clicks

**Files:**
- Modify: `src/components/LifeBreaks.astro` (the `<script>` and the `<style>`)
- Test: `test/build.test.ts`

**Interfaces:**
- Consumes: `isRunning(generation: number, target: number): boolean` and `nextTarget(generation: number, target: number): number` from Task 1.
- Produces: nothing another task imports.

- [ ] **Step 1: Write the failing test in `test/build.test.ts`**

Insert this test immediately after `the life ornament is styled globally, from the library's own numbers`:

```ts
// The cursor is the ornament's only affordance, and the script is what decides
// whether a grid gets one: a reduced-motion grid is never marked playable, so the
// rules must hang off that class rather than off `.life-break` itself — a bare
// `.life-break { cursor: pointer }` would promise a click to a grid that can
// never fade a round.
test('the life ornament’s cursor tracks whether a run is in flight', { skip }, () => {
  const css = stylesheet();

  assert.match(css, /\.life-break\.is-playable[^{]*\{[^}]*cursor:pointer/);
  assert.match(css, /\.life-break\.is-playable\.is-running[^{]*\{[^}]*cursor:wait/);
  assert.ok(
    !/\.life-break\.is-playable\[data-astro-cid-/.test(css),
    'the cursor rules are scoped and can never match the injected cells',
  );
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm run build && node --test test/build.test.ts`
Expected: FAIL — `the life ornament's cursor tracks whether a run is in flight`, with neither cursor rule present in the stylesheet. The three pre-existing failures listed under Global Constraints still fail; that is expected and not this task's business.

- [ ] **Step 3: Give `Ornament` a target, and make `advance()` stop at it**

In `src/components/LifeBreaks.astro`, add `isRunning` and `nextTarget` to the existing import block from `../lib/life`.

Add the field beside `generation`, and replace the `advance()` method with the two members below. `advance()` keeps its existing body, wrapped in the new guard, and gains the one class toggle at the end:

```ts
    generation = 0;
    /** Generations this grid is running toward. A click raises it by one run. */
    target = ROUNDS;

    /** Whether this grid still has generations to go. */
    get running(): boolean {
        return isRunning(this.generation, this.target);
    }

    /** One round, or nothing at all while this grid is at rest. */
    advance(): void {
        if (!this.running) return;

        this.grid = step(this.grid, COLS, ROWS);
        this.generation++;

        for (let i = 0; i < this.cells.length; i++) {
            this.cells[i].classList.toggle('is-alive', this.grid[i] === 1);
        }

        // The cursor follows the run, so the grid is marked on the round that
        // starts it and unmarked on the round that finishes it.
        this.element.classList.toggle('is-running', this.running);
    }
```

- [ ] **Step 4: Replace the run's bookkeeping with per-grid targets and a click**

Still in the `<script>`, `stop()` and `teardown()` are unchanged. Replace `finished()` with `idle()` — the same every-grid sweep, now asking whether each grid is at rest rather than whether each has reached `ROUNDS`:

```ts
const idle = () => [...ornaments.values()].every((ornament) => !ornament.running);
```

Then replace `tick()` and `mount()`, and add `startTicking()` and `play()`:

```ts
function tick(): void {
    ornaments.forEach((ornament) => ornament.advance());

    // Every grid ticks on the one cadence, so the run is over when the last grid
    // is at rest — not when the first one is, which was true only while they all
    // ran the same ROUNDS and started together.
    if (idle()) stop();
}

/** Starts the one cadence, if there is anything left to run and it is not going. */
function startTicking(): void {
    if (ticker !== null || idle()) return;
    ticker = window.setInterval(tick, FADE_MS);
}

/**
 * What a click on a grid buys. A click that lands mid-run is not queued — the
 * reader waits for the run in flight — so a grid that is already running is left
 * where it is.
 */
function play(ornament: Ornament): void {
    if (ornament.running) return;

    ornament.target = nextTarget(ornament.generation, ornament.target);

    // The clicked grid moves now rather than waiting for the next shared tick,
    // which is what makes the click feel answered. The other grids keep their
    // cadence; this is the only place a grid advances off it.
    ornament.advance();
    startTicking();
}

function mount(): void {
    stop();
    if (reduceMotion.matches || ornaments.size === 0) return;

    // Marking a grid playable and listening for clicks happen here, together, and
    // only once motion is allowed: a reduced-motion grid is never marked and never
    // listened to, so it cannot start a run it has no fade to show.
    ornaments.forEach((ornament) => {
        ornament.element.classList.add('is-playable');
        ornament.element.addEventListener('click', () => play(ornament));
    });

    // The first round starts now, so the run is exactly ROUNDS fades: the seed is
    // what the first fade moves away from. Ticks at 0, 1s, … ROUNDS-1 s put the
    // last fade's end at ROUNDS * FADE_MS.
    tick();
    startTicking();
}
```

- [ ] **Step 5: Add the two cursor rules to the `<style>` block**

Place them immediately after the existing `.life-break` rule:

```scss
    // The cursor is the whole affordance. `pointer` invites a click while the grid
    // is at rest, `wait` says the rounds are running. A grid that is not playable —
    // the reduced-motion case — carries neither class and keeps the default cursor,
    // so the ornament never promises a run it cannot show.
    .life-break.is-playable {
        cursor: pointer;
        // The grid is a tap target on mobile, where the default highlight would
        // flash a grey box across the cells.
        -webkit-tap-highlight-color: transparent;
    }

    .life-break.is-playable.is-running {
        cursor: wait;
    }
```

- [ ] **Step 6: Run the build and the suite**

Run: `npm run build && npm test`
Expected: `the life ornament's cursor tracks whether a run is in flight` PASSES, and `test/life.test.ts` is 13/13. The only failures left are the three pre-existing ones named under Global Constraints.

- [ ] **Step 7: Verify the behaviour by hand in a browser**

Run: `npm run dev`, then drive `http://localhost:21815/` (use the `agent-browser` skill if it is available). Confirm each of these, which the suite cannot reach because they live in a DOM script:

1. **Opening run is inert.** On load the grids run their 15 rounds. Hovering a running grid shows the `wait` cursor, and clicking it changes nothing — no extra run afterwards.
2. **A resting grid invites a click.** After one run — `ROUNDS * FADE_MS`, ~7.5s at the 500ms fade the ornament ships — every grid rests and hovering shows the `pointer`.
3. **A click buys 15 more, from where it stopped.** Click a resting grid: the pattern continues from its current generation for 15 further rounds (not a fresh random seed), the cursor goes back to `wait` immediately, and the `pointer` returns when it finishes.
4. **Grids are independent.** While grid A runs, click resting grid B. B starts and finishes 15 rounds of its own; A's cadence is unbroken — it does not jump or double-step. B's first fade is expected to be shorter than the rest: the click advances B immediately rather than holding it for the next shared tick, which is the trade-off the spec accepts.
5. **A double-click buys one run.** Double-click a resting grid. It runs 15 rounds, not 30.
6. **Reduced motion is inert.** Emulate `prefers-reduced-motion: reduce` (CDP `Emulation.setEmulatedMedia`, or the OS setting) and reload: the grid shows one static generation, the cursor stays the default arrow, and clicking does nothing.
7. **A swap mid-run is clean.** Click a grid and navigate to another chapter before it finishes. The new page's grids run normally, with no runaway ticker and no errors in the console.
8. **An extinct grid is still clickable.** Find or wait for a grid whose pattern has died out entirely. It still shows the `pointer` and a click still runs its 15 rounds — the cells simply stay dead, which is the correct outcome.

- [ ] **Step 8: Commit**

```bash
git add src/components/LifeBreaks.astro test/build.test.ts
git commit -m "✨ Click a life break to run it another 15 generations"
```
