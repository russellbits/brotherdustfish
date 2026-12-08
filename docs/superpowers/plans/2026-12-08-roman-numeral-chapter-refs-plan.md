# Roman Numeral Chapter References Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Store chapter numbers as Arabic integers in MDX frontmatter while rendering them as Roman numerals in `.chapter-ref` and `.toc-number` HTML templates.

**Architecture:** Add a pure `toRoman(num: number): string` converter in `src/lib/chapters.ts`, use it in `ChapterView.astro` for `.chapter-ref` and in `TocList.astro` for `.toc-number`, keep image alt text as Arabic numerals, ensure MDX frontmatter has integer numbers, and update build tests.

**Tech Stack:** Astro, TypeScript, Node.js test runner (`node --test`).

**Spec:** `docs/superpowers/specs/2026-12-08-roman-numeral-chapter-refs-design.md`

## Global Constraints
- `number` frontmatter property remains `z.number()` integer.
- Image `alt` text must remain Arabic numerals (`Illustration for Chapter 1:`).
- URL routes and chapter ordering logic remain unchanged.
- All test suites must pass cleanly.

## Review Focus
- Boundary values in `toRoman`: 1 ('I'), 4 ('IV'), 5 ('V'), 9 ('IX'), 10 ('X'), 40 ('XL'), 50 ('L'), 90 ('XC'), 100 ('C'), 400 ('CD'), 500 ('D'), 900 ('CM'), 1000 ('M').
- Non-integer or non-positive values passed to `toRoman` fail cleanly with an informative error.
- Chapter view header displays `Chapter I` for chapter 1 in `.chapter-ref`.
- TOC list entries display `Chapter I`, `Chapter II`, etc. in `.toc-number`.
- Chapter view image alt retains Arabic number format: `Illustration for Chapter 1: ...`.

---

### Task 1: `toRoman` utility and unit tests

**Files:**
- Modify: `src/lib/chapters.ts`
- Modify: `test/chapters.test.ts`

**Interfaces:**
- Produces: `toRoman(num: number): string` in `src/lib/chapters.ts`

- [ ] **Step 1: Write the failing tests in `test/chapters.test.ts`**

Add tests asserting:
- `toRoman(1)` === `'I'`
- `toRoman(4)` === `'IV'`
- `toRoman(5)` === `'V'`
- `toRoman(9)` === `'IX'`
- `toRoman(10)` === `'X'`
- `toRoman(14)` === `'XIV'`
- `toRoman(40)` === `'XL'`
- `toRoman(99)` === `'XCIX'`
- `toRoman(0)` and `toRoman(-1)` throw `RangeError`
- `toRoman(1.5)` throws `TypeError`

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/chapters.test.ts`
Expected: FAIL (`toRoman is not defined` or export missing)

- [ ] **Step 3: Implement `toRoman(num: number): string` in `src/lib/chapters.ts`**

Implement standard Roman numeral lookup table for values 1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1. Validate that input is a positive integer between 1 and 3999.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/chapters.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/chapters.ts test/chapters.test.ts
git commit -m "feat: add toRoman utility and unit tests"
```

---

### Task 2: Ensure chapter MDX frontmatter uses Arabic numbers

**Files:**
- Modify: `src/content/chapters/01-meet-able/chapter.mdx`

- [ ] **Step 1: Verify MDX files have Arabic numbers**

Check that `src/content/chapters/01-meet-able/chapter.mdx` has `number: 1` (reverting any `"I"` string).
Check that all chapters 01–05 have integer numbers.

- [ ] **Step 2: Run content sync/build check**

Run: `npm run build`
Expected: Content validation succeeds with no Zod schema errors.

- [ ] **Step 3: Commit**

```bash
git add src/content/chapters/01-meet-able/chapter.mdx
git commit -m "fix: store chapter 1 number as arabic integer in frontmatter"
```

---

### Task 3: Render Roman numerals in templates (`ChapterView.astro` & `TocList.astro`)

**Files:**
- Modify: `src/components/ChapterView.astro`
- Modify: `src/components/TocList.astro`

**Interfaces:**
- Consumes: `toRoman(num: number): string` from `../lib/chapters`

- [ ] **Step 1: Update `src/components/ChapterView.astro`**

Import `toRoman` from `../lib/chapters`.
Update line 60: `<div class="chapter-ref">Chapter {toRoman(chapter.data.number)}</div>`.
Keep line 57 image alt unchanged: `alt={`Illustration for Chapter ${chapter.data.number}: ${chapter.data.title}`}`.

- [ ] **Step 2: Update `src/components/TocList.astro`**

Import `toRoman` from `../lib/chapters`.
Update line 22: `<span class="toc-number">Chapter {toRoman(chapter.data.number)}</span>`.

- [ ] **Step 3: Run astro check or build**

Run: `npm run build`
Expected: Static build completes successfully.

- [ ] **Step 4: Commit**

```bash
git add src/components/ChapterView.astro src/components/TocList.astro
git commit -m "feat: render chapter reference and toc numbers as roman numerals"
```

---

### Task 4: Update build tests and run full verification

**Files:**
- Modify: `test/build.test.ts`

- [ ] **Step 1: Update build assertions in `test/build.test.ts`**

Update `test/build.test.ts`:
Line 143: change regex from `/class="chapter-ref"[^>]*>Chapter 1</` to `/class="chapter-ref"[^>]*>Chapter I</`.
Add assertion that TOC includes `Chapter I` in `.toc-number`.
Add assertion that the chapter image alt attribute still contains `Chapter 1`.

- [ ] **Step 2: Run tests**

Run: `npm test`
Expected: PASS (all tests pass).

- [ ] **Step 3: Build static site and verify**

Run: `npm run build && npm test`
Expected: Build succeeds, all tests pass.

- [ ] **Step 4: Commit**

```bash
git add test/build.test.ts
git commit -m "test: assert roman numerals in chapter-ref and toc-number in build tests"
```
