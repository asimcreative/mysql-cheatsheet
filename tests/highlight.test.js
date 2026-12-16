import { test } from 'node:test';
import assert from 'node:assert/strict';
import { highlight, supportedLanguages } from '../js/highlight.js';
import { plain } from './helpers.js';

test('unknown languages are only escaped', () => {
  assert.equal(highlight('<b>&</b>', 'nope'), '&lt;b&gt;&amp;&lt;/b&gt;');
});

test('php keywords, variables, strings and comments', () => {
  const html = highlight('$a = match ($b) { 1 => "x" }; // done', 'php');
  assert.match(html, /<span class="tok-variable">\$a<\/span>/);
  assert.match(html, /<span class="tok-keyword">match<\/span>/);
  assert.match(html, /<span class="tok-string">&quot;x&quot;<\/span>/);
  assert.match(html, /<span class="tok-comment">\/\/ done<\/span>/);
});

test('php attributes are not treated as comments', () => {
  const html = highlight('#[\\Override]\n# real comment', 'php');
  assert.match(html, /<span class="tok-attr">#\[\\Override<\/span>/);
  assert.match(html, /<span class="tok-comment"># real comment<\/span>/);
});

test('keywords inside strings and method names stay plain', () => {
  const html = highlight('echo "return"; $x->match();', 'php');
  assert.equal((html.match(/tok-keyword/g) || []).length, 1);
});

test('sql keywords are case-insensitive, strings handle doubled quotes', () => {
  const html = highlight("select 'it''s' FROM t -- note", 'sql');
  assert.match(html, /<span class="tok-keyword">select<\/span>/);
  assert.match(html, /<span class="tok-keyword">FROM<\/span>/);
  assert.match(html, /<span class="tok-string">&#39;it&#39;&#39;s&#39;<\/span>/);
  assert.match(html, /<span class="tok-comment">-- note<\/span>/);
});

test('highlighting never changes the text', () => {
  const samples = {
    php: '<?php\n$s = <<<TXT\nHi {$name}\nTXT;\nfn($x) => $x?->y ?? \'a\\\'b\';',
    sql: 'SELECT `order`, @@sql_mode, JSON_EXTRACT(doc, "$.a") FROM t WHERE x <> 1;',
    bash: 'mysqldump -u root -p --single-transaction shop | gzip > "shop.sql.gz" # backup',
    http: 'HTTP/1.1 404 Not Found\nContent-Type: application/json\n\n{"message": "Not found", "ok": false}',
    json: '{"a": [1, -2.5e3, true, null], "b": "<\\"x\\">"}',
  };
  for (const lang of supportedLanguages()) {
    assert.ok(samples[lang], `sample for ${lang}`);
    assert.equal(plain(highlight(samples[lang], lang)), samples[lang], lang);
  }
});
