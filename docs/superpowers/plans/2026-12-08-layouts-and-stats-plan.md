# Shared Layout, Site Statistics & Sidebar Toggle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove obsolete root index.html, embed GoatCounter analytics with View Transitions support in Layout.astro, and implement a morphing hamburger/close toggle button centered on the sidebar's right edge when open and anchored to the top-left corner when collapsed.

**Architecture:** Update `Layout.astro` with GoatCounter inline script before `</body>` plus an `astro:page-load` handler. Redesign `.nav-toggle` with three animated bar spans in `Layout.astro` and transition rules in `_layout.scss` keyed off `.layout-wrapper:has(.sidebar.hidden)`. Remove `index.html`. Update build tests.

**Tech Stack:** Astro, SCSS, GoatCounter, Node.js test runner.

**Spec:** `docs/superpowers/specs/2026-12-08-layouts-and-stats-design.md`

## Global Constraints
- Ribbon remains on home page only (`src/pages/index.astro`).
- GoatCounter script must be placed before `</body>` in `Layout.astro`.
- Navigation toggle must be accessible (`<button>` with `aria-label`).
- All existing tests must pass cleanly.

## Review Focus
- Every rendered page (`build/**/*.html` excluding redirects/drops) contains the GoatCounter script before `</body>`.
- GoatCounter counts on initial load and triggers on `astro:page-load` for subsequent router navigations.
- Sidebar open: toggle sits at `left: $sidebar-width; transform: translateX(-50%)` and renders as ✕.
- Sidebar collapsed: toggle sits at `left: 20px; transform: none` and renders as hamburger (☰).
- Mobile layout (`$tablet-max`): toggle remains hidden (`display: none;`).

---

### Task 1: Remove legacy `index.html`

**Files:**
- Delete: `index.html`

- [ ] **Step 1: Remove file**

Run: `git rm index.html`

- [ ] **Step 2: Verify git status and build**

Run: `npm run build`
Expected: Build succeeds without errors.

- [ ] **Step 3: Commit**

```bash
git commit -m "chore: remove obsolete root index.html"
```

---

### Task 2: GoatCounter analytics in `Layout.astro`

**Files:**
- Modify: `src/components/Layout.astro`
- Modify: `test/build.test.ts`

- [ ] **Step 1: Write failing test in `test/build.test.ts`**

Add test asserting every file in `renderedPages()` includes the GoatCounter script tag before `</body>`.
Add test asserting the router `astro:page-load` listener for GoatCounter is present.

- [ ] **Step 2: Run test to verify failure**

Run: `node --test test/build.test.ts`
Expected: FAIL (missing goatcounter script)

- [ ] **Step 3: Add GoatCounter script and page-load listener to `src/components/Layout.astro`**

Place right before `</body>`:
```astro
        <script
            is:inline
            data-goatcounter="https://brotherdustfish.goatcounter.com/count"
            async
            src="//gc.zgo.at/count.js"
        ></script>
        <script>
            document.addEventListener('astro:page-load', () => {
                if (typeof (window as any).goatcounter?.count === 'function') {
                    (window as any).goatcounter.count({
                        path: location.pathname + location.search + location.hash,
                    });
                }
            });
        </script>
```

- [ ] **Step 4: Run test to verify pass**

Run: `npm run build && node --test test/build.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/Layout.astro test/build.test.ts
git commit -m "feat: add goatcounter analytics with client router tracking"
```

---

### Task 3: Morphing Hamburger / Close Sidebar Toggle

**Files:**
- Modify: `src/components/Layout.astro`
- Modify: `src/styles/_layout.scss`
- Modify: `test/build.test.ts`

- [ ] **Step 1: Update `src/components/Layout.astro` markup**

Replace `#navToggle` `<div>` and `<svg id="arrow">` with a semantic `<button>` containing three bars:
```astro
        <button id="navToggle" class="nav-toggle" type="button" aria-label="Toggle sidebar" aria-controls="sidebar">
            <span class="nav-toggle__bar top"></span>
            <span class="nav-toggle__bar middle"></span>
            <span class="nav-toggle__bar bottom"></span>
        </button>
```

- [ ] **Step 2: Update `src/styles/_layout.scss` styles**

- `.nav-toggle`:
  - `position: fixed; top: 20px; left: $sidebar-width; transform: translateX(-50%);`
  - `width: 38px; height: 38px;`
  - Style bars (`.nav-toggle__bar`): `display: block; width: 18px; height: 2px; background: currentColor; border-radius: 2px; transition: transform 0.3s ease, opacity 0.3s ease;`
  - Open state (default): bars form an ✕:
    - `.top`: `transform: translateY(6px) rotate(45deg);`
    - `.middle`: `opacity: 0;`
    - `.bottom`: `transform: translateY(-6px) rotate(-45deg);`
  - Collapsed state (`.layout-wrapper:has(.sidebar.hidden) .nav-toggle`):
    - `left: 20px; transform: none;`
    - `.top`: `transform: translateY(0) rotate(0);`
    - `.middle`: `opacity: 1;`
    - `.bottom`: `transform: translateY(0) rotate(0);`

- [ ] **Step 3: Update `test/build.test.ts`**

Update the sidebar test to assert the new `.nav-toggle` position and collapse styling instead of the old `rotate(180deg)` arrow test.

- [ ] **Step 4: Verify tests pass**

Run: `npm run build && npm test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/Layout.astro src/styles/_layout.scss test/build.test.ts
git commit -m "feat: position sidebar toggle 50% off sidebar and morph between hamburger and close"
```
