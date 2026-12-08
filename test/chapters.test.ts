import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chapterHref, isHomeChapter, toRoman, type Chapter } from '../src/lib/chapters.ts';

// Only `id` and `data.number` are read by the URL helpers; the rest of the entry
// (body, rendered content, file path) is not, so a partial cast keeps the test
// focused on the rule rather than on the shape of a collection entry.
const chapter = (id: string, number: number): Chapter =>
  ({ id, data: { number, title: id, summary: '' } }) as unknown as Chapter;

test('chapterHref sends the opening chapter to the site root', () => {
  assert.equal(chapterHref(chapter('01-meet-able', 1)), '/');
});

test('chapterHref keeps later chapters under their own route', () => {
  assert.equal(chapterHref(chapter('02-able-is-exiled', 2)), '/chapter/02/able-is-exiled');
});

test('isHomeChapter is true only for the opening chapter', () => {
  assert.equal(isHomeChapter(chapter('01-meet-able', 1)), true);
  assert.equal(isHomeChapter(chapter('02-able-is-exiled', 2)), false);
});

test('toRoman converts arabic integers to roman numerals', () => {
  assert.equal(toRoman(1), 'I');
  assert.equal(toRoman(2), 'II');
  assert.equal(toRoman(3), 'III');
  assert.equal(toRoman(4), 'IV');
  assert.equal(toRoman(5), 'V');
  assert.equal(toRoman(8), 'VIII');
  assert.equal(toRoman(9), 'IX');
  assert.equal(toRoman(10), 'X');
  assert.equal(toRoman(14), 'XIV');
  assert.equal(toRoman(40), 'XL');
  assert.equal(toRoman(50), 'L');
  assert.equal(toRoman(90), 'XC');
  assert.equal(toRoman(99), 'XCIX');
  assert.equal(toRoman(100), 'C');
  assert.equal(toRoman(400), 'CD');
  assert.equal(toRoman(500), 'D');
  assert.equal(toRoman(900), 'CM');
  assert.equal(toRoman(1000), 'M');
  assert.equal(toRoman(2026), 'MMXXVI');
});

test('toRoman validates input ranges and types', () => {
  assert.throws(() => toRoman(0), RangeError);
  assert.throws(() => toRoman(-1), RangeError);
  assert.throws(() => toRoman(4000), RangeError);
  assert.throws(() => toRoman(1.5), TypeError);
  assert.throws(() => toRoman(NaN), TypeError);
});

