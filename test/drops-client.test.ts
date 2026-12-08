import { test } from 'node:test';
import assert from 'node:assert/strict';
import { insertedNear, shouldFade } from '../src/scripts/drops-client.ts';

// The DOM behaviour itself is verified in the browser — there is no DOM
// implementation available to node:test here, and the spec fixes this test runner
// with no new dependencies. What is unit-tested is the logic that can be wrong
// quietly: which reveal a fragment asks for, and which element the fragment is.

test('shouldFade is true only for the build-time fade marker', () => {
  const withAttribute = (value: string | null) => ({ getAttribute: () => value });

  assert.equal(shouldFade(withAttribute('fade')), true);
  assert.equal(shouldFade(withAttribute('word')), false);
  assert.equal(shouldFade(withAttribute(null)), false);
});

test('insertedNear finds the fragment HTMX put after the swap target', () => {
  const fragment = { id: 'p1s1l1-exp' };
  assert.equal(insertedNear({ nextElementSibling: fragment, previousElementSibling: null }), fragment);
});

// Paragraph mode swaps `beforebegin`, so its fragment is the target's *previous*
// sibling. The reveal runs for every swap and is told only which element the mode
// targeted, so it has to look on both sides.
test('insertedNear finds a fragment HTMX put before the swap target', () => {
  const fragment = { id: 'p4-exp' };
  assert.equal(insertedNear({ nextElementSibling: null, previousElementSibling: fragment }), fragment);
});

test('insertedNear prefers the next sibling when both sides hold one', () => {
  const after = { id: 'p1s1l1-exp' };
  const before = { id: 'p4-exp' };
  assert.equal(
    insertedNear({ nextElementSibling: after, previousElementSibling: before }),
    after,
    'the afterend modes are the common case, so their side is checked first',
  );
});

test('insertedNear ignores a sibling that is not an expansion', () => {
  const neighbours = { nextElementSibling: { id: 'ind-p1s1l1' }, previousElementSibling: { id: 'p3' } };
  assert.equal(insertedNear(neighbours), null);
  assert.equal(insertedNear({ nextElementSibling: null, previousElementSibling: null }), null);
  assert.equal(insertedNear({ nextElementSibling: undefined, previousElementSibling: undefined }), null);
});
