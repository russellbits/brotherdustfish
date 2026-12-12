import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  preprocessDropnotes,
  dropnotes,
} from '../src/plugins/dropnotes.ts';
import { satteri } from '@astrojs/markdown-satteri';

test('preprocessDropnotes attaches [^dropnote-id] to [text](#dropnote-id)', () => {
  const input = `Able stood beneath the [Skybow](#dropnote-skybow) in the night.`;
  const output = preprocessDropnotes(input);
  assert.equal(
    output,
    `Able stood beneath the [Skybow](#dropnote-skybow)[^dropnote-skybow] in the night.`,
  );
});

test('preprocessDropnotes does not duplicate [^dropnote-id] if already present', () => {
  const input = `Able stood beneath the [Skybow](#dropnote-skybow)[^dropnote-skybow] in the night.`;
  const output = preprocessDropnotes(input);
  assert.equal(output, input);
});

test('preprocessDropnotes leaves non-dropnote links alone', () => {
  const input = `[Go to section](#section-1) and [External](https://example.com).`;
  const output = preprocessDropnotes(input);
  assert.equal(output, input);
});

test('dropnotes plugin transforms links and creates template element from footnote', async () => {
  const processor = satteri({
    hastPlugins: [dropnotes()],
  });

  const mdx = await processor.createMdxRenderer({}, {}, {});

  const raw = `
Able stood beneath the [Skybow](#dropnote-skybow).

[^dropnote-skybow]: The Skybow is the ring around the planet of the Archelux.
`;

  const processed = preprocessDropnotes(raw);
  const result = await mdx.process(processed, '/content/chapters/01-meet-able/chapter.mdx', {});

  // Link is transformed
  assert.ok(result.code.includes('class: "drop-link"'));
  assert.ok(result.code.includes('"data-dropnote-id": "dropnote-skybow"'));
  // The link is the control, and it declares its own state from the build, so the
  // disclosure relationship is in the markup rather than only in the script.
  assert.ok(result.code.includes('"aria-expanded": "false"'));
  assert.ok(result.code.includes('handleToggle(event,'));
  assert.ok(result.code.includes('dropnote-skybow-exp'));

  // Footnote superscript is removed
  assert.ok(!result.code.includes('data-footnote-ref'));
  assert.ok(!result.code.includes('user-content-fnref'));

  // Template container exists with hidden=true
  assert.ok(result.code.includes('id: "tmpl-dropnote-skybow"'));
  assert.ok(result.code.includes('The Skybow is the ring around the planet of the Archelux.'));

  // Footnotes section is removed
  assert.ok(!result.code.includes('data-footnotes'));
  assert.ok(!result.code.includes('user-content-fn-dropnote-skybow'));
});

test('dropnotes plugin throws when a dropnote link has no definition', async () => {
  const processor = satteri({
    hastPlugins: [dropnotes()],
  });

  const mdx = await processor.createMdxRenderer({}, {}, {});

  const raw = `
Able stood beneath the [Skybow](#dropnote-missing).
`;

  const processed = preprocessDropnotes(raw);
  await assert.rejects(
    async () => {
      await mdx.process(processed, '/content/chapters/01-meet-able/chapter.mdx', {});
    },
    /missing dropnote definition for "dropnote-missing"/i,
  );
});

test('dropnotes plugin handles image dropnotes with a figure and its caption', async () => {
  const processor = satteri({
    hastPlugins: [dropnotes()],
  });

  const mdx = await processor.createMdxRenderer({}, {}, {});

  const raw = `
Able looked at [the horizon](#dropnote-horizon).

[^dropnote-horizon]: ![The Skybow arcing over the desert](/images/skybow.jpg "The Skybow title")
`;

  const processed = preprocessDropnotes(raw);
  const result = await mdx.process(processed, '/content/chapters/01-meet-able/chapter.mdx', {});

  // Image dropnote has fade reveal and a caption, and no collapse control: the link
  // that opens it is what closes it.
  assert.ok(result.code.includes('"data-drop-reveal": "fade"'));
  assert.ok(result.code.includes('The Skybow title'));
  assert.ok(!result.code.includes('expansion-collapse'));
  assert.ok(!result.code.includes('data-collapse'));
});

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
