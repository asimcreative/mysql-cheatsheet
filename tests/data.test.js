import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readJson, plain } from './helpers.js';
import { highlight } from '../js/highlight.js';
import { SEARCH_FIELDS } from '../js/entry.js';

const data = readJson('data/mysql.json');
const LANGS = ['sql', 'bash', 'text'];
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

test('top level shape', () => {
  assert.equal(typeof data.title, 'string');
  assert.equal(typeof data.description, 'string');
  assert.equal(typeof data.testedWith, 'string');
  assert.ok(Array.isArray(data.categories) && data.categories.length > 0);
  assert.ok(Array.isArray(data.entries) && data.entries.length > 0);
});

test('categories have unique ids, names and at least one entry', () => {
  const ids = new Set();
  for (const category of data.categories) {
    assert.match(category.id, ID, category.id);
    assert.ok(!ids.has(category.id), `duplicate category ${category.id}`);
    ids.add(category.id);
    assert.ok(category.name.trim(), `${category.id} name`);
    assert.ok(data.entries.some((e) => e.category === category.id), `${category.id} is empty`);
  }
});

test('entry ids are unique slugs', () => {
  const seen = new Set();
  for (const entry of data.entries) {
    assert.match(entry.id, ID, entry.id);
    assert.ok(!seen.has(entry.id), `duplicate id ${entry.id}`);
    seen.add(entry.id);
  }
});

test('every entry has the required fields with the right types', () => {
  const categoryIds = new Set(data.categories.map((c) => c.id));
  const allowed = new Set(['id', 'category', 'title', 'since', 'summary', 'lang', 'code', 'output', 'setup', 'cleanup', 'expectError', 'verify', 'notes', 'tags']);
  for (const e of data.entries) {
    for (const key of Object.keys(e)) assert.ok(allowed.has(key), `${e.id}: unknown key ${key}`);
    assert.ok(categoryIds.has(e.category), `${e.id}: unknown category ${e.category}`);
    for (const key of ['title', 'summary', 'code']) {
      assert.equal(typeof e[key], 'string', `${e.id}.${key}`);
      assert.ok(e[key].trim(), `${e.id}.${key} is empty`);
    }
    if (e.since !== undefined) assert.match(e.since, /^8\.\d+(\.\d+)?$/, `${e.id}: since ${e.since}`);
    if (e.lang !== undefined) assert.ok(LANGS.includes(e.lang), `${e.id}: lang ${e.lang}`);
    for (const key of ['output', 'setup', 'cleanup']) {
      if (e[key] !== undefined) assert.equal(typeof e[key], 'string', `${e.id}.${key}`);
    }
    if (e.expectError !== undefined) assert.ok(Number.isInteger(e.expectError), `${e.id}.expectError`);
    if (e.verify !== undefined) assert.equal(e.verify, false, `${e.id}.verify`);
    for (const key of ['notes', 'tags']) {
      if (e[key] === undefined) continue;
      assert.ok(Array.isArray(e[key]) && e[key].length > 0, `${e.id}.${key}`);
      for (const item of e[key]) assert.ok(typeof item === 'string' && item.trim(), `${e.id}.${key} item`);
    }
  }
});

test('results are only attached to SQL that the verifier runs', () => {
  for (const e of data.entries) {
    if (e.output === undefined) continue;
    assert.equal(e.lang ?? 'sql', 'sql', `${e.id}: only SQL entries can show a verified result`);
    assert.notEqual(e.verify, false, `${e.id}: has a result but is not verified`);
    assert.ok(e.output.length > 0, `${e.id}: empty result (run npm run verify -- --update)`);
  }
});

test('expected errors appear in the result, unexpected ones never do', () => {
  for (const e of data.entries) {
    if (e.output === undefined) continue;
    const errors = [...e.output.matchAll(/^ERROR (\d+)/gm)].map((m) => Number(m[1]));
    if (e.expectError) assert.ok(errors.includes(e.expectError), `${e.id}: result does not show ERROR ${e.expectError}`);
    else assert.deepEqual(errors, [], `${e.id}: result contains an error`);
  }
});

test('shell commands are marked as such and are not given setup SQL', () => {
  for (const e of data.entries.filter((x) => x.lang === 'bash')) {
    assert.equal(e.setup, undefined, e.id);
    assert.equal(e.cleanup, undefined, e.id);
  }
});

test('code is tidy: no tabs, trailing spaces or blank edges', () => {
  for (const e of data.entries) {
    for (const key of ['code', 'setup']) {
      if (e[key] === undefined) continue;
      assert.ok(!e[key].includes('\t'), `${e.id}.${key}: use spaces`);
      assert.ok(!/[ \t]+$/m.test(e[key]), `${e.id}.${key}: trailing whitespace`);
      assert.equal(e[key], e[key].trim(), `${e.id}.${key}: leading or trailing blank lines`);
    }
  }
});

test('highlighting round-trips every code sample', () => {
  for (const e of data.entries) {
    assert.equal(plain(highlight(e.code, e.lang ?? 'sql')), e.code, e.id);
    if (e.setup) assert.equal(plain(highlight(e.setup, 'sql')), e.setup, `${e.id} setup`);
  }
});

test('search fields return text for every entry', () => {
  for (const e of data.entries) {
    for (const field of SEARCH_FIELDS) {
      const value = field.get(e);
      assert.ok(typeof value === 'string' || Array.isArray(value), `${e.id}.${field.name}`);
    }
  }
});

test('a "database exists" note only appears when the example really creates that database twice', () => {
  // Each entry runs on a fresh server, so CREATE DATABASE IF NOT EXISTS only
  // warns when the same example (or its setup) already created the database.
  for (const e of data.entries) {
    if (typeof e.output !== 'string') continue;
    for (const [, name] of e.output.matchAll(/Note \(Code 1007\): Can't create database '([^']+)'/g)) {
      const sql = `${e.setup ?? ''}\n${e.code}`;
      const creates = sql.match(new RegExp(`CREATE DATABASE (IF NOT EXISTS )?\`?${name}\\b`, 'gi')) ?? [];
      assert.ok(creates.length >= 2, `${e.id}: stale "database exists" note for ${name}`);
    }
  }
});
