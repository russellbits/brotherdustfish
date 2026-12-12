import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

// These assert on the built site, so they need `npm run build` to have run; the
// full acceptance runs `npm run build && npm test`. They skip rather than fail when
// nothing has been built, so a fresh clone's `npm test` is still meaningful.
//
// The directory is read from the config rather than hardcoded. It *was* hardcoded
// to `dist/`, and when the site moved its output to `./build` every test in this
// file silently skipped: a moved output directory is indistinguishable from
// "nothing has been built yet", so the suite reported success while asserting
// nothing at all. `DIST` is Astro's conventional name for the output directory,
// not a claim about what astro.config.mjs sets.
const config = (await import('../astro.config.mjs')).default;
const DIST = resolve(process.cwd(), config.outDir ?? 'dist');
// Chapter 1 is the site's home page, so this is where its content is asserted.
const PAGE = join(DIST, 'index.html');
// Keyed on the home page:
// Names the directory it looked in, so a mismatch between this and outDir is
// diagnosable rather than a silent pass.
const skip = existsSync(PAGE) ? false : `nothing built in ${DIST} — run \`npm run build\` first`;

const html = () => readFileSync(PAGE, 'utf8');

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

// Astro's prerendered redirect is an HTML document whose entire content is a
// refresh to the destination, so there is nothing else in it to assert against.
const redirectTarget = (file: string): string | null =>
  readFileSync(file, 'utf8').match(/<meta http-equiv="refresh" content="0;url=([^"]*)">/)?.[1] ??
  null;

/**
 * The documents a reader lands on and reads: every built page except the `drops/`
 * fragments, which are partials swapped into a page, and the redirect pages,
 * which carry no chrome of their own. Walking the whole site rather than one
 * directory is what keeps the home page inside these assertions — chapter 1 lives
 * at `/`, so a walk of `chapter/` alone would quietly assert nothing about it.
 */
const renderedPages = (): string[] =>
  walk(DIST)
    .filter((file) => file.endsWith('.html'))
    .filter((file) => !file.startsWith(join(DIST, 'drops')))
    .filter((file) => redirectTarget(file) === null);

// ── the link ─────────────────────────────────────────────────────────────────

test("the home page carries chapter 1's dropnote links and in-page templates", { skip }, () => {
  const page = html();

  // Links
  assert.match(
    page,
    /<a href="#dropnote-skybow" class="drop-link"[^>]*data-dropnote-id="dropnote-skybow"/,
  );
  assert.match(
    page,
    /<a href="#dropnote-skybow-horizon" class="drop-link"[^>]*data-dropnote-id="dropnote-skybow-horizon"/,
  );

  // In-page templates
  assert.ok(page.includes('id="tmpl-dropnote-skybow"'));
  assert.ok(page.includes('id="tmpl-dropnote-skybow-horizon"'));
  assert.ok(page.includes('data-drop-reveal="fade"'));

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

  // The skybow dropnote's body, checked as a body rather than as a sentence. It was
  // pinned to a line of the author's prose — "The Skybow is the ring around the
  // planet of the Archelux" — so every revision of the dropnote turned this red for
  // a reason that had nothing to do with the mechanism it is here to guard. What has
  // to hold is that the template carries a paragraph at all: an empty one, or a
  // plugin that emitted the ids and dropped the body, still satisfies every
  // assertion above.
  //
  // Sliced between the two ids so the prose is the skybow dropnote's own; the closing
  // quote is what keeps `tmpl-dropnote-skybow` from matching the `-horizon` id.
  const skybow = page.slice(
    page.indexOf('id="tmpl-dropnote-skybow"'),
    page.indexOf('id="tmpl-dropnote-skybow-horizon"'),
  );
  assert.match(skybow, /<p>[\s\S]{120,}<\/p>/, 'the skybow template carries no body');

  // No footnote section or superscripts
  assert.ok(!page.includes('data-footnotes'));
  assert.ok(!page.includes('data-footnote-ref'));
});

test('no htmx CDN or script is loaded', { skip }, () => {
  assert.ok(!html().includes('unpkg.com'), 'htmx must not come from a CDN');
  assert.ok(!html().includes('htmx'), 'htmx must not appear in html');
});

test('the home page loads its own module script', { skip }, () => {
  assert.match(html(), /<script[^>]+type="module"[^>]+src="\/_astro\//);
});

// The word is wrapped in the link and followed by the indicator span, so what must
// survive is the reader-visible TEXT, not any particular arrangement of tags.
test('the visible text is unchanged by the mechanism around it', { skip }, () => {
  const text = html()
    .replace(/<span class="htmx-indicator"[^>]*>[^<]*<\/span>/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ');

  assert.ok(text.includes('glowing Skybow of the Goliaths'));
  assert.ok(text.includes('beneath the great, glowing Skybow'));
});

// ── the home page ────────────────────────────────────────────────────────────

test('the home page is chapter 1 rather than a landing page', { skip }, () => {
  const page = html();

  assert.match(page, /<title>The Desert of Idex Mortez — Brother Dustfish<\/title>/);
  assert.match(page, /class="chapter-ref"[^>]*>Chapter I</);
  assert.match(page, /alt="Illustration for Chapter 1: The Desert of Idex Mortez"/);
  assert.ok(!page.includes('Start Reading'), 'the landing page CTA is still on the home page');
});

// Chapter 1 has one canonical URL, so the routes it used to live at send the
// reader on. `/chapter/01/` reaching it in one hop is the assertion that the
// number route builds its destination with chapterHref rather than by hand.
test('chapter 1 is served only from the home page', { skip }, () => {
  assert.equal(redirectTarget(join(DIST, 'chapter/01/meet-able/index.html')), '/');
  assert.equal(redirectTarget(join(DIST, 'chapter/01/index.html')), '/');
});

// The sidebar's job is the actions now, not a list of chapters: the two downloads
// and the trigger that opens the early-purchase modal.
test('every page a reader lands on carries the sidebar actions', { skip }, () => {
  for (const file of renderedPages()) {
    const page = readFileSync(file, 'utf8');

    for (const fragment of [
      'href="/downloads/brother-dustfish.250922.pdf"',
      'href="/downloads/brother-dustfish.250922.epub"',
      'popovertarget="early-purchase"',
    ]) {
      assert.ok(page.includes(fragment), `${relative(DIST, file)} is missing ${fragment}`);
    }
  }
});

// The href is the site-root path, not the /public/ path the file is authored at,
// and a download link that 404s stays invisible until a reader clicks it.
test('every download the pages link to actually shipped', { skip }, () => {
  const linked = new Set(
    renderedPages().flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/href="(\/downloads\/[^"]*)"/g)].map(
        ([, href]) => href,
      ),
    ),
  );

  assert.ok(linked.size > 0, 'no download links found on any page');

  for (const href of linked) {
    assert.ok(existsSync(join(DIST, href)), `${href} is linked but is not in ${DIST}`);
  }
});

// A form posting to a path with nothing behind it is not a visible failure: the host's
// fallback answers with the site's own index.html, htmx swaps that whole document into
// the feedback region, and the dialog fills with the site. That is what happened when
// the endpoint was renamed and this form still posted to /api/early-purchase.php — so
// the path and the file are asserted together.
test('every API endpoint a page posts to actually shipped', { skip }, () => {
  const referenced = new Set(
    renderedPages().flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/(?:hx-post|action)="(\/api\/[^"]*)"/g)].map(
        ([, href]) => href,
      ),
    ),
  );

  assert.ok(referenced.size > 0, 'no /api/ endpoints referenced on any page');

  for (const href of referenced) {
    assert.ok(existsSync(join(DIST, href)), `${href} is posted to but is not in ${DIST}`);
  }
});

// A background pointing at a path that does not exist is invisible until someone
// looks at the page and sees a flat colour where a picture should be — and the authored
// path is not the served one: `public/images/x.jpg` is served from `/images/x.jpg`.
// Asserted on the stylesheet rather than on a component, because that is where the URL
// ends up after the build. The size guard keeps it from passing vacuously if the
// declaration ever goes away.
test('every root-absolute background the stylesheet names actually shipped', { skip }, () => {
  const refs = new Set(
    [...stylesheet().matchAll(/url\((['"]?)(\/[^'")]*)\1\)/g)].map(([, , href]) => href),
  );

  assert.ok(refs.size > 0, 'the stylesheet names no root-absolute background at all');

  for (const href of refs) {
    assert.ok(existsSync(join(DIST, href)), `${href} is named by the CSS but is not in ${DIST}`);
  }
});

// The contents are one mechanism at every width: a tab that pulls the chapters
// down over the page. There is no sidebar list and no <details> disclosure left,
// so the tab is the only way to the chapters and it has to be on every page.
test('every page carries the contents tab and a panel linking every chapter', { skip }, () => {
  // Derived from the content folder rather than hardcoded, so a new chapter is
  // covered without editing this. Mirrors the <NN>-<slug> rule that chapterHref
  // owns; that rule itself is pinned by test/chapters.test.ts.
  const chapters = readdirSync(resolve(process.cwd(), 'src/content/chapters'), {
    withFileTypes: true,
  })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .map((folder) => {
      const [, number, slug] = /^(\d+)-(.+)$/.exec(folder)!;
      return number === '01' ? '/' : `/chapter/${number}/${slug}`;
    });

  assert.ok(chapters.length > 0, 'no chapters found under src/content/chapters');

  for (const file of renderedPages()) {
    const page = readFileSync(file, 'utf8');
    const where = relative(DIST, file);

    assert.ok(page.includes('id="tocTab"'), `${where} has no contents tab`);
    assert.ok(page.includes('id="tocPanel"'), `${where} has no contents panel`);
    assert.ok(!page.includes('toc-disclosure'), `${where} still renders the old disclosure`);
    assert.ok(!page.includes('<details'), `${where} still renders a <details>`);

    for (const href of chapters) {
      assert.ok(
        page.includes(`href="${href}"`),
        `${where} does not link the chapter at ${href}`,
      );
    }

    assert.match(page, /class="toc-number"[^>]*>Chapter I</);
  }
});

test('every page carries the goatcounter analytics script before </body>', { skip }, () => {
  for (const file of renderedPages()) {
    const page = readFileSync(file, 'utf8');
    const where = relative(DIST, file);

    assert.ok(
      page.includes('data-goatcounter="https://brotherdustfish.goatcounter.com/count"'),
      `${where} is missing goatcounter script`,
    );
    assert.ok(
      page.includes('src="//gc.zgo.at/count.js"'),
      `${where} is missing goatcounter src`,
    );

    const gcIndex = page.indexOf('data-goatcounter="https://brotherdustfish.goatcounter.com/count"');
    const bodyCloseIndex = page.indexOf('</body>');
    assert.ok(
      gcIndex !== -1 && bodyCloseIndex !== -1 && gcIndex < bodyCloseIndex,
      `${where} goatcounter is not before </body>`,
    );
  }
});

// ── integrity ────────────────────────────────────────────────────────────────

test('a DOM id never contains the chapter namespace', { skip }, () => {
  for (const file of walk(DIST).filter((f) => f.endsWith('.html'))) {
    for (const [, value] of readFileSync(file, 'utf8').matchAll(/\sid="([^"]*)"/g)) {
      assert.ok(!value.includes('/'), `${relative(DIST, file)} has id="${value}"`);
    }
  }
});

// `#sidebar` carries `transition:persist`, so the element and its `.hidden` class
// survive a client-side navigation — while <body>, which the router replaces, does
// not. Keying the collapsed geometry off a class on the wrapper is what left a
// collapsed sidebar replaced by a 350px strip of page background the moment a
// chapter link was followed: the sidebar stayed translated away, and the column
// reopened behind it.
test('the collapsed sidebar keys the layout off the persisted element', { skip }, () => {
  const css = stylesheet();

  assert.match(
    css,
    /\.layout-wrapper:has\(\.sidebar\.hidden\)[^{]*\{[^}]*grid-template-columns:0 1fr/,
  );
  assert.match(
    css,
    /\.layout-wrapper:has\(\.sidebar\.hidden\)[^{]*\.nav-toggle\{[^}]*left:20px/,
  );
  assert.match(
    css,
    /\.nav-toggle\{[^}]*left:350px/,
  );
  assert.ok(!css.includes('sidebar-collapsed'), 'the stylesheet still keys off the wrapper class');

  const layout = readFileSync(resolve(process.cwd(), 'src/components/Layout.astro'), 'utf8');
  assert.ok(
    !layout.includes("'sidebar-collapsed'"),
    'Layout.astro still toggles the class on the wrapper, which navigation discards',
  );
});

// ── styles ───────────────────────────────────────────────────────────────────

/**
 * The stylesheet the home page loads, read from the page rather than guessed from
 * a filename. Vite names the asset after the module that owns the shared CSS, and
 * that name moved from `Layout.` to `ChapterView.` when the chapter renderer was
 * extracted out of the route: a name-based lookup read the wrong file and failed
 * every assertion in this section. Following the page's own href also means these
 * assertions run against the CSS a reader actually receives, and that a page which
 * links no stylesheet — or links a missing one — fails here.
 */
const stylesheet = () => {
  const match = html().match(/href="(\/_astro\/[^"]+\.css)"/);

  assert.ok(match, 'the home page links no stylesheet');
  return readFileSync(join(DIST, match[1].replace(/^\//, '')), 'utf8');
};

test('every expansion class is present in the stylesheet', { skip }, () => {
  const css = stylesheet();

  // Every class here is one something actually applies — the dropnotes plugin at
  // build time, or `src/scripts/drops-client.ts` at runtime. The htmx-era pair,
  // `.hx-link` and `.htmx-indicator`, are in neither: no plugin, no client script,
  // and htmx itself was removed, so asserting they were in the stylesheet pinned
  // CSS that nothing read — and would have gone on pinning it forever, since the
  // rules sat in `_drops.scss` waiting for a class no code creates.
  for (const selector of [
    '.expansion-inline',
    '.expansion-sentence',
    '.expansion-paragraph',
    '.expansion-missing',
    '.expansion-fade',
    '.word',
    '.collapsing',
    '[data-tooltip]',
  ]) {
    assert.ok(css.includes(selector), `stylesheet is missing ${selector}`);
  }
});

// Scoped component styles compile to `.expansion-inline[data-astro-cid-…]`, and a
// fetched fragment never carries that attribute, so the rules would silently not
// apply to any expansion. They must be global.
test('the expansion rules are global, not scoped to a component', { skip }, () => {
  const scoped = [
    ...stylesheet().matchAll(
      /\.(expansion-[a-z]+|word|collapsing)\[data-astro-cid-/g,
    ),
  ].map((match) => match[1]);

  assert.deepEqual(scoped, []);
});

// ── page chrome ──────────────────────────────────────────────────────────────

test('the text-size controls are on every page', { skip }, () => {
  for (const attribute of ['data-font-scale-step="up"', 'data-font-scale-step="down"']) {
    assert.ok(html().includes(attribute), `missing ${attribute}`);
  }
});

// The steps are declared in CSS so the attribute a browser carries and the size it
// renders cannot disagree — JS only names the step.
test('the reading-scale steps live in CSS', { skip }, () => {
  const css = stylesheet();

  for (const step of ['xs', 's', 'l', 'xl']) {
    assert.ok(css.includes(`data-font-scale=${step}`), `no rule for the ${step} step`);
  }

  // Carried by the reading text and the paragraph expansions only: the inline and
  // sentence wrappers sit inside a scaled paragraph, so they inherit it. Neither
  // selector carries a scope attribute — both live in global partials — so these
  // patterns must not demand one.
  assert.match(css, /article p\{[^}]*var\(--reading-scale\)/);
  assert.match(css, /\.expansion-paragraph\{[^}]*var\(--reading-scale\)/);
});

test('the contents panel is a full screen darkened scrim, sized by the one token', { skip }, () => {
  const css = stylesheet();

  assert.match(css, /--toc-bar:3rem/);
  // 0.8 is what the reader asked for by "80% transparent": the site stays legible
  // through it. One token, so the dial is in one place. Both spellings are accepted
  // because the minifier rewrites the source's `rgba(0, 0, 0, 0.8)` to `#000c` — the
  // same colour and the same alpha — and a spelling change is not a regression.
  assert.match(css, /--scrim:\s*(rgba\(0,\s*0,\s*0,\s*0?\.8\)|#000c)/);

  assert.ok(css.includes('background:var(--scrim)'), 'the panel does not use the scrim token');
  assert.match(css, /\.toc-panel[^{]*\{[^}]*position:fixed/);
  assert.match(css, /\.toc-panel[^{]*\{[^}]*transform:translateY\(-100%\)/);

  // Two users now: the tab's own height, and the panel's clearance below that tab. It
  // used to have a third — the cover's box on a stacked layout — until the cover became
  // fitted to the screen's width, when its height stopped being a sum of the viewport.
  const users = (css.match(/var\(--toc-bar\)/g) ?? []).length;
  assert.ok(users >= 2, `--toc-bar is used by ${users} rules, expected at least 2`);
});

// The overlay was styled in two places — here and in CoverZoom.astro — where the
// component won on specificity and the global rule quietly filled any property it did
// not set. One owner, so there is nothing to reconcile.
// The action buttons' vertical padding and the room reserved below them on a stacked
// layout are one number. Below the breakpoint the stage's padding-bottom was zero, so
// the last button sat flush against the bottom of the page.
test('the sidebar actions and the room beneath them share one value', { skip }, () => {
  const css = stylesheet();

  assert.match(css, /--action-pad:\s*15px/);

  const users = (css.match(/var\(--action-pad\)/g) ?? []).length;
  assert.ok(users >= 2, `--action-pad is used by ${users} rules, expected at least 2`);
});

// The tab hangs off the top of the screen as a trapezoid — long edge up — and clicking
// it sends it down the screen alongside the panel that appears, to wait just past the
// foot of the viewport, leaving the overlay behind. Both halves matter: a shape that
// never travels, or travel with no shape, is a different thing from what was asked for.
test('the contents tab is a trapezoid that travels off the foot of the screen', { skip }, () => {
  const css = stylesheet();

  // Clipped to *something*, rather than a rectangle: the exact curve is the reader's to
  // iterate on, and has already been through a polygon and into a `shape()` with rounded
  // corners, so pinning the coordinates would only mean editing this test to match each
  // revision. The half that is behaviour rather than taste — the travel — is pinned
  // below.
  assert.match(css, /\.toc-tab[^{]*\{[^}]*clip-path:/);

  // And square corners. The design system's base `button` rule carries a 12px radius,
  // which rounds the background *inside* the clip-path and visibly blunts the wide edge
  // of the trapezoid unless this rule says otherwise.
  assert.match(css, /\.toc-tab[^{]*\{[^}]*border-radius:0/);

  // The travel is a bare `translateY`, because the horizontal half of the centring
  // lives on `.toc-tab-wrap`, which the tab sits inside. Both halves are asserted:
  // the wrapper is what keeps the tab centred over the screen, and the tab is what
  // travels — drop either and the tab slides off sideways, or never moves.
  //
  // `100dvh` only, not the `100vh` fallback the source carries: the minifier drops it
  // for the configured browser targets, the same way it rewrites a colour it can.
  assert.match(css, /\.toc-tab-wrap[^{]*\{[^}]*transform:translate\(-50%\)/);
  assert.match(css, /\.toc-tab[^{]*\.is-open[^{]*\{[^}]*transform:translateY\(100dvh\)/);
});

// The ornament's cells are built by the script, so they carry no scope attribute: a
// scoped rule would silently never match them, which is the same trap the drop
// expansions document. Their geometry and colours are the library's numbers, handed
// over as custom properties, so the stylesheet holds no second copy of either.
test('the life ornament is styled globally, from the library’s own numbers', { skip }, () => {
  const css = stylesheet();

  assert.ok(
    !/\.life-(break|cell)\[data-astro-cid-/.test(css),
    'the ornament styles are scoped and can never match the injected cells',
  );

  assert.ok(css.includes('grid-template-columns:repeat(var(--life-cols), var(--life-cell))'));
  assert.ok(css.includes('transition:background-color var(--life-fade) linear'));
  assert.ok(css.includes('background-color:var(--life-dead)'));
  assert.ok(css.includes('background-color:var(--life-alive)'));

  assert.ok(!/c3b29d|6f665a/i.test(css), 'the stylesheet hardcodes a cell colour');
});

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

// The dotted underline is the visible half of the link's `aria-expanded`: one fact,
// told to the eye and to a screen reader by the same attribute. The closed state is
// spelled too, so the pair reads as a pair and a future global
// `a { text-decoration: none }` cannot quietly take the underline away.
test('the drop link’s underline says whether its dropnote is open', { skip }, () => {
  const css = stylesheet();

  // `\.drop-link` immediately before the brace, so the open rule below cannot satisfy
  // this one: an earlier `[^{]*` would happily swallow `[aria-expanded=true]`.
  assert.match(css, /\.drop-link\s*\{[^}]*text-decoration:underline/);
  assert.match(
    css,
    /\.drop-link\[aria-expanded=["']?true["']?\][^{]*\{[^}]*text-decoration-style:dotted/,
  );
  assert.ok(
    !css.includes('.expansion-collapse'),
    'the collapse control rule is still in the stylesheet',
  );
});

// The design system has a `:where([class*="theme-"])` rule that sets the page's own
// background and foreground on *every* element whose class contains "theme-" — the
// switch's two glyphs included. Unanswered, each glyph paints itself a square of page
// colour and takes the page's text colour: a near-black sun on a square of near-white,
// sitting on a black knob, and the reverse at night. The glyphs have to say both.
test('the theme switch glyphs carry no background of their own', { skip }, () => {
  const css = stylesheet();

  // `0 0` is the minifier's spelling of `none` in a background shorthand, as it is for
  // the cover trigger, so both spellings are accepted.
  assert.match(
    css,
    /\.theme-toggle__icon\[data-astro-cid-[^\]]*\]\{[^}]*(?:background:none|background:0 0)/,
  );
  assert.match(
    css,
    /\.theme-toggle__icon\[data-astro-cid-[^\]]*\]\{[^}]*color:var\(--toggle-knob-icon\)/,
  );
});

// The two states are each other's reverse: a dark knob with a light glyph in daylight,
// a light knob with a dark glyph at night. Asserted as a relationship between the two
// tokens rather than as four hex values, so restyling the pair stays free while
// flipping one of them does not. (This one passed as written: the tokens were already
// the right way round — it was the glyphs above that disagreed with them.)
test('the theme switch inverts between its two states', { skip }, () => {
  const css = stylesheet();

  const luminance = (hex: string): number => {
    const full = hex.length === 4 ? hex.replace(/#(.)(.)(.)/, '#$1$1$2$2$3$3') : hex;
    const [r, g, b] = [1, 3, 5]
      .map((i) => parseInt(full.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  // Whole `:root…{…}` blocks, then the two that carry the switch's tokens — matched on
  // the selector *and* the body, because there are several `:root` blocks and the first
  // is the design system's.
  const roots = [...css.matchAll(/(:root[^{]*)\{([^}]*)\}/g)].map(([, selector, body]) => ({
    selector,
    body,
  }));

  const pair = (dark: boolean) => {
    const block = roots.find(
      (r) => r.body.includes('--toggle-knob:') && r.selector.includes('data-theme') === dark,
    );
    assert.ok(block, `no ${dark ? 'night' : 'daylight'} block with the knob tokens`);

    const knob = block.body.match(/--toggle-knob:\s*(#[0-9a-f]+)/i)?.[1];
    const icon = block.body.match(/--toggle-knob-icon:\s*(#[0-9a-f]+)/i)?.[1];
    assert.ok(knob && icon, `expected both knob tokens, got ${knob} and ${icon}`);

    return { knob: luminance(knob), icon: luminance(icon) };
  };

  const day = pair(false);
  const night = pair(true);

  assert.ok(day.knob < day.icon, 'in daylight the knob should be darker than its glyph');
  assert.ok(night.knob > night.icon, 'at night the knob should be lighter than its glyph');
});

test('the cover overlay is styled in one place, with the values that work', { skip }, () => {
  const css = stylesheet();
  const component = readFileSync(resolve(process.cwd(), 'src/components/CoverZoom.astro'), 'utf8');

  // Global now, so these selectors carry no scope attribute.
  assert.match(css, /\.cover-zoom\{[^}]*position:fixed/);
  assert.match(css, /\.cover-zoom\.is-visible\{/);

  // The three values deliberately kept from the component rather than the legacy
  // block: 1000 would sit under the toggles, and a hardcoded white would make a white
  // sheet in dark mode. `#fadeTarget` exists nowhere, so it could never show at all.
  assert.match(css, /\.cover-zoom\{[^}]*z-index:1200/);
  assert.match(css, /\.cover-zoom\{[^}]*background-color:var\(--cover-overlay\)/);

  assert.ok(!component.includes('lang="scss"'), 'CoverZoom.astro still carries a style block');
});

test('the toggle is two thirds scale on a stacked layout, and the font buttons match the nav button', { skip }, () => {
  const css = stylesheet();

  assert.match(css, /transform:scale\(\.667\)/);
  assert.match(css, /\.font-size-button\[[^\]]*\]\{[^}]*width:34px;height:34px/);
});

// A drop image is narrower than the reading column, so with no rules the frame
// stretches to the column and strands the picture at its left edge, and below the
// picture's own width the picture overflows the column entirely.
test('drop images are capped, and their frame hugs them', { skip }, () => {
  const css = stylesheet();

  assert.ok(/figure img\{/.test(css), 'no rule constrains an image inside a figure');
  assert.match(css, /figure img\{[^}]*max-width/, 'drop images are not capped to their container');
  assert.match(css, /:has\(> ?figure\)/, 'the frame is not sized to its contents');
});
