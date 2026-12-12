# Dropnote Link as Its Own Toggle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the link that opens a dropnote the only thing that closes it, give it a dotted underline while its dropnote is open, and remove the `✕` collapse button from image dropnotes.

**Architecture:** `aria-expanded` on the link becomes the single source of truth for "open". The build sets it to `false`; the client flips it in `handleToggle` and back in `collapseExpansion`; the stylesheet keys the dotted underline off `[aria-expanded="true"]`. The `expanded` class and the `✕` control both leave the codebase, along with the document-level click listener that existed only to serve the button.

**Tech Stack:** Astro, TypeScript, SCSS, Sätteri hast plugins, Node.js test runner (`node --test`).

**Spec:** `docs/superpowers/specs/2026-12-11-dropnote-link-toggle-design.md`

## Global Constraints

- The toggle already works: `handleToggle` closes an open dropnote today. This change gives that one control a visible and announced state; it does not add the ability to close.
- `aria-expanded` is the only state. No `expanded` class survives, and no `aria-controls` is set — the expansion does not exist in the document until the link is clicked, so the attribute would reference a missing id.
- No new dependencies, and no DOM in the test runner. `test/drops-client.test.ts`'s header fixes this: DOM behaviour is verified in the browser, and only pure logic is unit-tested. Task 2 therefore has no unit test, and its verification is the browser.
- The reveals (word by word, fade), the collapse animation, `COLLAPSE_FALLBACK_MS`, `.collapsing` and the insertion point are all unchanged.
- `src/plugins/dropnotes.ts` sets properties by hast name: `ariaExpanded` serialises to `aria-expanded`, as `dataDropnoteId` already serialises to `data-dropnote-id`.

## Review Focus

- **A second click during the ~400ms collapse animation.** The fragment is still in the document while `.collapsing`, so the link's toggle finds it and closes again instead of reopening — an ordinary impatient double-click loses the dropnote. Hand-verified in Task 3; if it reproduces, it is a finding against this spec's own goal and gets a fix and a ruling.
- **Clicking a second dropnote's link while the first is open.** Only the clicked link's own dropnote may answer; the first must stay open. Hand-verified in Task 3.
- **An image dropnote with neither `title` nor `alt`.** No `<figcaption>` at all, rather than an empty one, and it still opens and closes from its link. Pinned by `test/dropnotes-plugin.test.ts` in Task 1.
- **Reduced motion.** Collapse runs at a near-instant duration; `animationend` and the fallback timer both still have to land, and `aria-expanded` has to return to `false`. Hand-verified in Task 3.
- **Keyboard activation.** The link is focusable and Enter activates it, so the toggle and its announced state have to work without a pointer — and with the `✕` gone, no other control is reachable. Hand-verified in Task 3.

---

### Task 1: The build side — no button, and a link that declares its state

**Files:**
- Modify: `src/plugins/dropnotes.ts`
- Test: `test/dropnotes-plugin.test.ts`
- Test: `test/build.test.ts`

**Interfaces:**
- Produces: a dropnote link carrying `aria-expanded="false"`, and an image template whose `<figcaption>` exists only when the image has a `title` or an `alt`. Task 2 flips the attribute; Task 3 styles it.

- [ ] **Step 1: Write the failing tests in `test/dropnotes-plugin.test.ts`**

In `dropnotes plugin transforms links and creates template element from footnote`, add to the "Link is transformed" block:

```ts
  // The link is the control, and it declares its own state from the build, so the
  // disclosure relationship is in the markup rather than only in the script.
  assert.ok(result.code.includes('"aria-expanded": "false"'));
```

Rename `dropnotes plugin handles image dropnotes with figure and collapse button` to `dropnotes plugin handles image dropnotes with a figure and its caption`, and replace its two collapse assertions with:

```ts
  // Image dropnote has fade reveal and a caption, and no collapse control: the link
  // that opens it is what closes it.
  assert.ok(result.code.includes('"data-drop-reveal": "fade"'));
  assert.ok(result.code.includes('The Skybow title'));
  assert.ok(!result.code.includes('expansion-collapse'));
  assert.ok(!result.code.includes('data-collapse'));
```

Then add a test of its own:

```ts
// The `✕` was the only reason a figcaption was unconditional. Without it, an image
// with no title and no alt would get an empty caption element — a blank line under
// the picture.
test('dropnotes plugin gives an uncaptioned image dropnote no figcaption', async () => {
  const processor = satteri({
    hastPlugins: [dropnotes()],
  });

  const mdx = await processor.createMdxRenderer({}, {}, {});

  const raw = `
Able looked at [the horizon](#dropnote-horizon).

[^dropnote-horizon]: ![](/images/skybow.jpg)
`;

  const processed = preprocessDropnotes(raw);
  const result = await mdx.process(processed, '/content/chapters/01-meet-able/chapter.mdx', {});

  assert.ok(result.code.includes('id: "tmpl-dropnote-horizon"'));
  assert.ok(!result.code.includes('figcaption'));
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test test/dropnotes-plugin.test.ts`
Expected: FAIL — the first two on the missing `aria-expanded` and the still-present `expansion-collapse`, the third on `figcaption` still being emitted.

- [ ] **Step 3: Write the failing test in `test/build.test.ts`**

In `the home page carries chapter 1's dropnote links and in-page templates`, replace `assert.ok(page.includes('class="expansion-collapse"'));` with:

```ts
  // The link is the only control, and it says so: it declares itself closed, and
  // nothing in the page carries the collapse button that used to close an image
  // dropnote. The link is pulled out whole rather than matched in place, because the
  // order Astro writes the attributes in is not ours to pin.
  const horizonLink =
    page.match(/<a [^>]*data-dropnote-id="dropnote-skybow-horizon"[^>]*>/)?.[0] ?? '';
  assert.ok(horizonLink, 'the skybow-horizon link is not in the page');
  assert.ok(
    horizonLink.includes('aria-expanded="false"'),
    `the link does not declare its state: ${horizonLink}`,
  );
  assert.ok(!page.includes('expansion-collapse'), 'the collapse button is still in the page');
```

- [ ] **Step 4: Run it to verify it fails**

Run: `npm run build && node --test test/build.test.ts`
Expected: FAIL — the link carries no `aria-expanded`, and the page still contains `expansion-collapse`.

- [ ] **Step 5: Delete `collapseButton()` and set the link's state**

In `src/plugins/dropnotes.ts`, delete the whole `collapseButton()` function.

In the link block, beside the two properties already set:

```ts
                ctx.setProperty(link, 'className', existingClasses);
                ctx.setProperty(link, 'dataDropnoteId', id);
                // The link is the control for its own dropnote, so the state lives on
                // it and nowhere else. Flipped by `handleToggle` and `collapseExpansion`.
                ctx.setProperty(link, 'ariaExpanded', 'false');
                ctx.setProperty(link, 'onclick', `handleToggle(event, "${id}-exp")`);
```

- [ ] **Step 6: Make the figcaption conditional**

In the image branch, replace the `figcaptionChildren` construction and the `figureNode` that follows it:

```ts
                            const captionChildren: AstNode[] = captionText
                                ? [
                                      {
                                          type: 'element',
                                          tagName: 'span',
                                          properties: {},
                                          children: [{ type: 'text', value: captionText }],
                                      },
                                  ]
                                : [];

                            const figureChildren: AstNode[] = [
                                {
                                    type: 'element',
                                    tagName: 'img',
                                    properties: { src, alt },
                                    children: [],
                                },
                            ];

                            // The caption is the whole of the figcaption now that the
                            // `✕` that used to follow it is gone, so a figure with no
                            // caption text gets no figcaption rather than an empty one.
                            if (captionChildren.length > 0) {
                                figureChildren.push({
                                    type: 'element',
                                    tagName: 'figcaption',
                                    properties: {},
                                    children: captionChildren,
                                });
                            }

                            const figureNode: AstNode = {
                                type: 'element',
                                tagName: 'figure',
                                properties: {},
                                children: figureChildren,
                            };
```

- [ ] **Step 7: Run the tests to verify they pass**

Run: `node --test test/dropnotes-plugin.test.ts && npm run build && node --test test/build.test.ts`
Expected: PASS both files.

- [ ] **Step 8: Confirm the built page carries the state and no button**

Run:

```bash
grep -o '<a [^>]*dropnote-skybow-horizon[^>]*>' build/index.html
grep -c 'expansion-collapse\|data-collapse' build/index.html
```

Expected: the link prints with `aria-expanded="false"` among its attributes; the second command prints `0`.

- [ ] **Step 9: Commit**

```bash
git add src/plugins/dropnotes.ts test/dropnotes-plugin.test.ts test/build.test.ts
git commit -m "✨ The dropnote link declares its own state, and the ✕ is gone"
```

---

### Task 2: The client flips the state and gives up the collapse control

**Files:**
- Modify: `src/scripts/drops-client.ts`

**Interfaces:**
- Consumes: the link's `aria-expanded="false"` from Task 1.
- Produces: `aria-expanded` on the link being `true` exactly while its expansion is in the document. Task 3's stylesheet selector reads it.

- [ ] **Step 1: Flip the state where the fragment goes in**

In `handleToggle`, replace `link.classList.add('expanded');` with:

```ts
    // The link's own state, and the only place the open/closed fact lives. The
    // stylesheet reads it for the dotted underline, so the reader's eye and a
    // screen reader are told the same thing by the same attribute.
    link.setAttribute('aria-expanded', 'true');
```

- [ ] **Step 2: Flip it back where the fragment comes out**

In `collapseExpansion`, replace `link.classList.remove('expanded');` with:

```ts
        link.setAttribute('aria-expanded', 'false');
```

and update its doc comment, which currently ends "remove it when the animation ends, and re-enable the link":

```ts
/**
 * Collapse is a DOM-only operation: mark the fragment as collapsing, remove it when
 * the animation ends, and put the link back to declaring itself closed.
 */
```

- [ ] **Step 3: Delete `handleCollapseControl` and its listener**

Delete the whole `handleCollapseControl` function, and reduce the bottom block to:

```ts
if (typeof document !== 'undefined') {
    // The link's `onclick` names `handleToggle`, so it stays on `window`. There is no
    // delegated listener any more: the `✕` it existed for is gone, and the link is the
    // only control.
    Object.assign(window, { handleToggle });
}
```

Leave the file's header comment alone: "toggle, collapse, and the two reveals" still describes the file, because `collapseExpansion` is still reached from the link.

- [ ] **Step 4: Confirm nothing is left pointing at the deleted control**

Run: `grep -rn "handleCollapseControl\|data-collapse\|expansion-collapse\|'expanded'" src/ test/`
Expected: no hits in `src/`. Hits in `test/` only where a test asserts the button is *absent*, or the `.expansion-collapse` stylesheet rule Task 3 removes.

- [ ] **Step 5: Verify the toggle and the state in the browser**

Run: `npm run dev`, then drive `http://localhost:21815/` (use the `agent-browser` skill if available). The underline will not change yet — Task 3 adds that. Confirm:

1. Click the skybow text dropnote's link: the fragment appears and the link's `aria-expanded` is `true`.
2. Click the same link again: the fragment goes, and `aria-expanded` is back to `false`.
3. Click the skybow-horizon image dropnote's link, then its own link again: same two results.
4. No console errors.

Read the attribute with `getAttribute('aria-expanded')` on the link rather than by eye.

- [ ] **Step 6: Run the whole suite**

Run: `npm test`
Expected: PASS, 72 tests, 0 failures. No test covers this task's behaviour; the suite is here to prove nothing else broke.

- [ ] **Step 7: Commit**

```bash
git add src/scripts/drops-client.ts
git commit -m "✨ The link carries the open state, and the collapse handler goes"
```

---

### Task 3: The stylesheet says what the state means

**Files:**
- Modify: `src/styles/_drops.scss`
- Test: `test/build.test.ts`

**Interfaces:**
- Consumes: `aria-expanded` on `.drop-link`, set by Task 1 and flipped by Task 2.

- [ ] **Step 1: Write the failing test in `test/build.test.ts`**

Add after `the life ornament's cursor tracks whether a run is in flight`:

```ts
// The dotted underline is the visible half of the link's `aria-expanded`: one fact,
// told to the eye and to a screen reader by the same attribute. The closed state is
// spelled too, so the pair reads as a pair and a future global
// `a { text-decoration: none }` cannot quietly take the underline away.
test('the drop link’s underline says whether its dropnote is open', { skip }, () => {
  const css = stylesheet();

  assert.match(css, /\.drop-link[^{]*\{[^}]*text-decoration:underline/);
  assert.match(css, /\.drop-link\[aria-expanded=["']?true["']?\][^{]*\{[^}]*text-decoration-style:dotted/);
  assert.ok(
    !css.includes('.expansion-collapse'),
    'the collapse control rule is still in the stylesheet',
  );
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm run build && node --test test/build.test.ts`
Expected: FAIL — no `[aria-expanded]` rule exists yet, and `.expansion-collapse` is still in the stylesheet.

- [ ] **Step 3: Delete the collapse rule and add the underline pair**

In `src/styles/_drops.scss`, delete the whole `.expansion-collapse` rule and the comment above it (`// The collapse control, at the end of a figure's caption.`).

Replace the `.drop-link` rule with the pair:

```scss
.drop-link {
    font-size: inherit;
    color: #1b3b1b;
    // The closed half of the state pair below. Spelled out rather than left to the
    // browser's default underline, so the two states read as one rule about one thing.
    text-decoration: underline;
}

// The link's own `aria-expanded`, which is the only thing that knows. Keying the
// underline off it rather than off a class means the underline cannot say "open"
// while a screen reader is told "closed".
.drop-link[aria-expanded='true'] {
    text-decoration-style: dotted;
}
```

- [ ] **Step 4: Run it to verify it passes**

Run: `npm run build && node --test test/build.test.ts`
Expected: PASS.

- [ ] **Step 5: Run the whole suite**

Run: `npm test`
Expected: PASS, 73 tests, 0 failures — the 72 from before plus the new one.

- [ ] **Step 6: Verify the whole thing by hand in the browser**

Run: `npm run dev`, then drive `http://localhost:21815/`. Confirm each of these, which the suite cannot reach because they live in a DOM script:

1. **The underline follows the state.** Click a dropnote link: it becomes dotted while the fragment is open, and solid again once closed. Check `text-decoration-style` on the link, not just by eye.
2. **The link is the only control.** With a text dropnote and an image dropnote open, there is no `✕` anywhere on the page, and no other element carries `data-collapse`.
3. **A second click during the collapse animation** (Review Focus). Click an open link, then click it again within the ~400ms animation. The dropnote should end up open again; if it ends up closed, the click was swallowed — report it rather than working around it, because it is a finding against this spec's own goal.
4. **Two dropnotes at once** (Review Focus). Open the skybow text dropnote, then the skybow-horizon image dropnote. Both stay open, each link owns its own, and closing one leaves the other alone.
5. **Reduced motion** (Review Focus). Emulate `prefers-reduced-motion: reduce` and reload: the collapse is near-instant, and `aria-expanded` still returns to `false` on the link.
6. **Keyboard** (Review Focus). Tab to a dropnote link and press Enter to open it, then Enter again to close it. `aria-expanded` tracks both, and no unreachable control is left behind.

- [ ] **Step 7: Commit**

```bash
git add src/styles/_drops.scss test/build.test.ts
git commit -m "✨ The drop link's underline turns dotted while its dropnote is open"
```
