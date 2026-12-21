import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { root, readText } from './helpers.js';
import { DATA_URL } from '../js/entry.js';
import { cleanOutput, errorNumbers } from '../scripts/verify-sql.js';

const html = readText('index.html');

test('index.html has the SEO basics', () => {
  assert.match(html, /<html lang="en"/);
  assert.match(html, /<title>[^<]{20,70}<\/title>/);
  assert.match(html, /<meta name="description" content="[^"]{80,170}">/);
  assert.match(html, /<link rel="canonical" href="https:\/\/asimcreative\.github\.io\/mysql-cheatsheet\/">/);
  for (const prop of ['og:title', 'og:description', 'og:url', 'og:type']) {
    assert.match(html, new RegExp(`<meta property="${prop}" content="[^"]+">`), prop);
  }
  assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, 'exactly one h1');
});

test('footer credits the author', () => {
  assert.match(html, /Built by <a href="https:\/\/www\.asimsaleem\.dev">Muhammad Asim Saleem<\/a>/);
});

test('all local assets exist and nothing loads from a CDN', () => {
  const refs = [...html.matchAll(/(?:src|href)="([^"#]+)"/g)].map((m) => m[1]);
  for (const ref of refs) {
    if (/^https?:\/\//.test(ref)) {
      assert.ok(!/\.(js|css|woff2?|ttf)(\?|$)/.test(ref), `external asset ${ref}`);
      continue;
    }
    if (ref === './') continue;
    assert.ok(existsSync(join(root, ref)), `missing ${ref}`);
  }
  assert.ok(existsSync(join(root, DATA_URL)), `missing ${DATA_URL}`);
  assert.ok(existsSync(join(root, 'sql', 'sample-schema.sql')), 'missing sample schema');
  for (const file of ['js/app.js', 'js/search.js', 'js/highlight.js', 'js/entry.js', 'css/styles.css']) {
    assert.ok(!/https?:\/\/(?!www\.w3\.org|localhost)/.test(readText(file)), `${file} references a remote URL`);
  }
});

test('the service worker caches every file the page needs', () => {
  const sw = readText('sw.js');
  const assets = JSON.parse(sw.match(/const ASSETS = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"').replace(/,\s*\]/, ']'));
  for (const asset of assets) {
    if (asset === './') continue;
    assert.ok(existsSync(join(root, asset)), `sw.js caches a missing file: ${asset}`);
  }
  for (const file of ['index.html', 'css/styles.css', 'js/app.js', 'js/search.js', 'js/highlight.js', 'js/entry.js', DATA_URL]) {
    assert.ok(assets.includes(file), `sw.js does not cache ${file}`);
  }
});

test('the service worker only deletes its own old caches on activate', async () => {
  const listeners = {};
  const deleted = [];
  const self = {
    addEventListener: (type, fn) => { listeners[type] = fn; },
    skipWaiting() {},
    clients: { claim() {} },
    location: { origin: 'https://example.test' },
  };
  const caches = {
    keys: async () => ['mysql-cheatsheet-v0', 'mysql-cheatsheet-v1', 'php-8-cheatsheet-v1', 'other-site'],
    delete: async (key) => { deleted.push(key); return true; },
  };
  new Function('self', 'caches', readText('sw.js'))(self, caches);
  let pending;
  listeners.activate({ waitUntil: (p) => { pending = p; } });
  await pending;
  assert.deepEqual(deleted, ['mysql-cheatsheet-v0']);
});

test('verify script helpers', () => {
  assert.equal(
    cleanOutput('ERROR 1064 (42000) at line 2: You have an error  \r\n+---+\n\n'),
    'ERROR 1064 (42000): You have an error\n+---+',
  );
  assert.equal(cleanOutput('+--+\nNote (Code 1003): /* select#1 */ select 1\n+--+'), '+--+\n+--+');
  assert.deepEqual(errorNumbers('ok\nERROR 1055 (42000): x\nERROR 1064 (42000): y'), [1055, 1064]);
  assert.deepEqual(errorNumbers('no errors here'), []);
});
