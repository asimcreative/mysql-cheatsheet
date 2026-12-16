import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readJson, readText } from './helpers.js';
import { renderMarkdown, githubSlug, mdInline } from '../scripts/build-markdown.js';

const data = readJson('data/mysql.json');

test('CHEATSHEET.md is in sync with data/mysql.json (run npm run build)', () => {
  const onDisk = readText('CHEATSHEET.md').replace(/\r\n/g, '\n');
  assert.equal(onDisk, renderMarkdown(data));
});

test('every entry has an anchor and its code in the Markdown', () => {
  const md = readText('CHEATSHEET.md');
  for (const entry of data.entries) {
    assert.ok(md.includes(`<a id="${entry.id}"></a>`), entry.id);
    assert.ok(md.includes(entry.code), `${entry.id} code`);
  }
});

test('githubSlug matches GitHub heading anchors', () => {
  assert.equal(githubSlug('Insert, update, delete'), 'insert-update-delete');
  assert.equal(githubSlug('Indexes and EXPLAIN'), 'indexes-and-explain');
  assert.equal(githubSlug('1xx Informational'), '1xx-informational');
});

test('mdInline escapes Markdown outside code spans only', () => {
  assert.equal(mdInline('a_b and `a_b`'), 'a\\_b and `a_b`');
  assert.equal(mdInline('*.* and [x]'), '\\*.\\* and \\[x\\]');
  assert.equal(mdInline('a <b> c'), 'a \\<b\\> c');
});
