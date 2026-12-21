import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeHtml,
  normalize,
  tokenize,
  createIndex,
  search,
  countByCategory,
  groupByCategory,
  formatInline,
  slugify,
} from '../js/search.js';

const entries = [
  { id: 'match', category: 'a', title: 'match expression', summary: 'Strict comparison switch', tags: ['switch'], code: '$x = match ($y) { 1 => "one" };' },
  { id: 'nullsafe', category: 'a', title: 'Nullsafe operator', summary: 'Short-circuit on null', tags: [], code: '$user?->address?->city' },
  { id: 'array-find', category: 'b', title: 'array_find()', summary: 'First element matching a callback', tags: ['search'], code: 'array_find($list, fn ($v) => $v > 1);' },
  { id: 'str-contains', category: 'b', title: 'str_contains()', summary: 'Résumé friendly substring check', tags: ['string'], code: 'str_contains($haystack, "needle");' },
];

const fields = [
  { name: 'title', weight: 10, get: (e) => e.title },
  { name: 'tags', weight: 6, get: (e) => e.tags },
  { name: 'summary', weight: 3, get: (e) => e.summary },
  { name: 'code', weight: 1, get: (e) => e.code },
];

const index = createIndex(entries, fields);
const ids = (results) => results.map((r) => r.entry.id);

test('escapeHtml escapes the five special characters', () => {
  assert.equal(escapeHtml(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  assert.equal(escapeHtml(null), '');
});

test('normalize lowercases and strips accents', () => {
  assert.equal(normalize('Résumé MATCH'), 'resume match');
});

test('tokenize keeps punctuation and quoted phrases', () => {
  assert.deepEqual(tokenize('  ?-> ::class  '), ['?->', '::class']);
  assert.deepEqual(tokenize('"match expression" strict'), ['match expression', 'strict']);
  assert.deepEqual(tokenize('a a A'), ['a']);
  assert.deepEqual(tokenize(''), []);
});

test('tokenize handles a quote that is not closed yet', () => {
  assert.deepEqual(tokenize('"match expr'), ['match expr']);
  assert.deepEqual(tokenize('strict "match'), ['strict', 'match']);
  assert.deepEqual(tokenize('"'), []);
  assert.deepEqual(tokenize('"" match'), ['match']);
  assert.deepEqual(ids(search(index, '"match')), ids(search(index, 'match')));
});

test('empty query returns every entry in data order', () => {
  assert.deepEqual(ids(search(index, '')), ['match', 'nullsafe', 'array-find', 'str-contains']);
});

test('title matches rank above code matches', () => {
  // "match" is the title of one entry and only appears in the code of none else,
  // "find" is in a title; both should put the title hit first.
  assert.equal(ids(search(index, 'match'))[0], 'match');
  assert.equal(ids(search(index, 'find'))[0], 'array-find');
});

test('all terms must match (AND)', () => {
  assert.deepEqual(ids(search(index, 'array callback')), ['array-find']);
  assert.deepEqual(ids(search(index, 'array nothing-here')), []);
});

test('punctuation searches hit code', () => {
  assert.deepEqual(ids(search(index, '?->')), ['nullsafe']);
});

test('accent-insensitive search', () => {
  assert.deepEqual(ids(search(index, 'resume')), ['str-contains']);
});

test('category filter limits results', () => {
  assert.deepEqual(ids(search(index, '', { category: 'b' })), ['array-find', 'str-contains']);
  assert.deepEqual(ids(search(index, 'nullsafe', { category: 'b' })), []);
});

test('word-boundary hits beat mid-word hits', () => {
  const idx = createIndex(
    [
      { id: 'mid', category: 'x', title: 'unmatched' },
      { id: 'word', category: 'x', title: 'the match' },
    ],
    [{ name: 'title', weight: 1, get: (e) => e.title }],
  );
  assert.deepEqual(ids(search(idx, 'match')), ['word', 'mid']);
});

test('countByCategory and groupByCategory', () => {
  const categories = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
  const results = search(index, 'contains');
  assert.deepEqual(countByCategory(results), { b: 1 });

  const all = search(index, '');
  const groups = groupByCategory(all, categories);
  assert.deepEqual(groups.map((g) => g.category.id), ['a', 'b']);
  assert.deepEqual(groups[1].entries.map((e) => e.id), ['array-find', 'str-contains']);

  const relevance = groupByCategory(search(index, 'array'), categories, { byRelevance: true });
  assert.deepEqual(relevance.map((g) => g.category.id), ['b']);
});

test('formatInline marks accented text that the search matched', () => {
  assert.equal(formatInline('Résumé friendly', ['resume']), '<mark>Résumé</mark> friendly');
  assert.equal(formatInline('SELECT `élan`', ['elan']), 'SELECT <code><mark>élan</mark></code>');
  assert.equal(formatInline('Straße', ['strasse']), 'Straße');
  assert.equal(formatInline('İstanbul i', ['i']), '<mark>İ</mark>stanbul <mark>i</mark>');
});

test('formatInline escapes, renders code spans and marks terms', () => {
  assert.equal(formatInline('Use `<?php` & more'), 'Use <code>&lt;?php</code> &amp; more');
  assert.equal(formatInline('match expression', ['match']), '<mark>match</mark> expression');
  assert.equal(formatInline('a -> b', ['->']), 'a <mark>-&gt;</mark> b');
  assert.equal(formatInline('Match MATCH', ['match']), '<mark>Match</mark> <mark>MATCH</mark>');
  // Overlapping terms collapse into one mark.
  assert.equal(formatInline('readonly', ['read', 'readonly']), '<mark>readonly</mark>');
});

test('slugify', () => {
  assert.equal(slugify('PHP 8.1'), 'php-8-1');
  assert.equal(slugify('  Strings & Arrays! '), 'strings-arrays');
});
