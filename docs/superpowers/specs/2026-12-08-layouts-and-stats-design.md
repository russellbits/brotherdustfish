# Shared Layout, Site Statistics & Sidebar Toggle Design

## Intent & Why
Ensure site-wide analytics are accurately loaded on every page across Astro view transitions, remove confusing legacy files, and improve the sidebar toggle UX with a standard morphing hamburger/close button that straddles the sidebar edge when open and rests at the top-left corner when collapsed.

## Goals
- Remove obsolete root `index.html`.
- Place GoatCounter analytics snippet right before `</body>` in `src/components/Layout.astro` so it loads last on every page without blocking rendering.
- Track client-side page transitions (`astro:page-load`) via `window.goatcounter?.count?.()` so Astro View Transitions record subsequent chapter views.
- Keep `<Ribbon />` exclusively on the home page (`src/pages/index.astro`).
- Position the sidebar slide button (`.nav-toggle`):
  - When open: centered on the sidebar's right edge (`left: $sidebar-width; transform: translateX(-50%)`).
  - When collapsed: positioned in the top-left corner (`left: 20px; transform: none`).
- Change the toggle icon from an arrow to a standard 3-line hamburger menu that smoothly transitions to an ✕ (close) icon when the sidebar is open, and back to hamburger (open menu) when collapsed.
- Update automated build tests in `test/build.test.ts`.

## Non-Goals
- Changing sidebar contents or styles other than the toggle position and icon.
- Modifying drops or chapter rendering logic.

## Technical Details
### 1. File Cleanup
Remove root `index.html` via `git rm index.html`.

### 2. GoatCounter Script & Router Tracking
In `src/components/Layout.astro`, place right before `</body>`:
```astro
<script
    is:inline
    data-goatcounter="https://brotherdustfish.goatcounter.com/count"
    async
    src="//gc.zgo.at/count.js"
></script>
<script>
    document.addEventListener('astro:page-load', () => {
        // First load is tracked automatically by gc script; subsequent router swaps
        // trigger astro:page-load and update GoatCounter's path.
        if (typeof (window as any).goatcounter?.count === 'function') {
            (window as any).goatcounter.count({
                path: location.pathname + location.search + location.hash,
            });
        }
    });
</script>
```

### 3. Sidebar Toggle Position & Morphing Icon
In `src/components/Layout.astro`:
Replace the polygon SVG inside `#navToggle` with 3 lines (span or SVG line elements) for hamburger/✕ morphing:
```astro
<button id="navToggle" class="nav-toggle" type="button" aria-label="Toggle sidebar" aria-controls="sidebar">
    <span class="nav-toggle__bar top"></span>
    <span class="nav-toggle__bar middle"></span>
    <span class="nav-toggle__bar bottom"></span>
</button>
```
In `src/styles/_layout.scss`:
- `.nav-toggle`:
  - `position: fixed; top: 20px; left: $sidebar-width; transform: translateX(-50%);`
  - `transition: left $transition-speed ease-in-out, transform $transition-speed ease-in-out, ...`
  - Three bars styled with transitions on `transform` and `opacity`.
  - When open: bars form an ✕ (`top` rotates 45deg, `middle` opacity: 0, `bottom` rotates -45deg).
  - When collapsed (`.layout-wrapper:has(.sidebar.hidden) .nav-toggle`):
    - `left: 20px; transform: none;`
    - Bars reset to horizontal parallel lines (hamburger ☰).
