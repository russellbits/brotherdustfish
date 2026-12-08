# Roman Numeral Chapter References Design

## Intent & Why
Chapter references are displayed stylistically across the site (e.g. using the Bebas display font) as Roman numerals (`Chapter I`, `Chapter II`, etc.), reflecting the book's print/editorial aesthetic. However, content files and programmatic collections should store chapter numbers as standard Arabic integers (`number: 1`, `number: 2`) for clean ordering, validation, and content editing.

## Goals, Non-Goals, and Anti-Goals
- **Goals**:
  - Keep chapter frontmatter in MDX files as Arabic integers (`number: 1`, `number: 2`, etc.).
  - Display Roman numerals in `.chapter-ref` on chapter pages (`ChapterView.astro`).
  - Display Roman numerals in `.toc-number` in the Table of Contents overlay (`TocList.astro`).
  - Provide a pure `toRoman(num: number): string` converter utility with unit tests.
- **Non-Goals**:
  - Image `alt` text remains Arabic (e.g., `alt="Illustration for Chapter 1: ..."`).
  - URL slugs and route params remain Arabic (`/chapter/01/meet-able`).
  - Internal sorting and chapter navigation links remain based on numeric integer comparisons.
- **Anti-Goals**:
  - Do not store Roman numeral strings in `chapter.mdx` frontmatter.

## Constraints
- Astro content collection schema enforces `number: z.number()`.
- Standard Roman numeral range: positive integers (1 to 3999).
- All existing tests must pass or be updated to reflect the new Roman numeral display assertion.

## Approaches Considered
1. **CSS `list-style-type` or CSS counters**:
   - *Why not*: The markup renders static text `Chapter {number}` inside `div` and `span` elements, not `ol` list item markers. Generating "Chapter IV" via CSS `::before` would complicate accessibility and copy-paste.
2. **Pure TypeScript utility `toRoman(num: number): string` (Selected)**:
   - *Why*: Simple, explicit, framework-independent, typesafe, easily unit-tested, and directly usable across Astro components.

## Decisions Made
- `toRoman` function placed in `src/lib/chapters.ts` (alongside existing chapter helpers).
- Used in `ChapterView.astro` for `.chapter-ref`: `Chapter {toRoman(chapter.data.number)}`.
- Used in `TocList.astro` for `.toc-number`: `Chapter {toRoman(chapter.data.number)}`.
- Chapter 1 MDX file `src/content/chapters/01-meet-able/chapter.mdx` reverted/kept as `number: 1`.
- `test/build.test.ts` updated from asserting `/class="chapter-ref"[^>]*>Chapter 1</` to `/class="chapter-ref"[^>]*>Chapter I</`.
- Unit tests added in `test/chapters.test.ts` verifying `toRoman` behavior across representative numbers.
