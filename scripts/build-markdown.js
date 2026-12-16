// Build CHEATSHEET.md from data/mysql.json so the full text is readable
// (and searchable) on GitHub without JavaScript.
//
//   npm run build
//
// The test suite fails when CHEATSHEET.md is out of date.

import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
export const SITE_URL = 'https://asimcreative.github.io/mysql-cheatsheet/';
const SCHEMA_URL = 'https://github.com/asimcreative/mysql-cheatsheet/blob/main/sql/sample-schema.sql';

// Heading anchors the way GitHub generates them.
export function githubSlug(text) {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

// Escape Markdown outside `code spans`, which are kept as they are.
export function mdInline(text) {
  return String(text)
    .split(/(`[^`]+`)/g)
    .map((part) => (part.startsWith('`') && part.endsWith('`') && part.length > 2
      ? part
      : part.replace(/([\\*_[\]<>])/g, '\\$1')))
    .join('');
}

function fence(code, lang) {
  const ticks = code.includes('```') ? '~~~~' : '```';
  return `${ticks}${lang}\n${code}\n${ticks}`;
}

function renderEntry(entry) {
  const lines = [`<a id="${entry.id}"></a>`, '', `### ${mdInline(entry.title)}`, ''];
  const meta = [];
  if (entry.since) meta.push(`MySQL ${entry.since}+`);
  meta.push(`[permalink](${SITE_URL}#${entry.id})`);
  lines.push(`<sub>${meta.join(' · ')}</sub>`, '');
  lines.push(mdInline(entry.summary), '');
  if (entry.setup) {
    lines.push('<details><summary>Setup used for this result</summary>', '', fence(entry.setup, 'sql'), '', '</details>', '');
  }
  lines.push(fence(entry.code, entry.lang ?? 'sql'), '');
  if (entry.output !== undefined) {
    lines.push('Result:', '', fence(entry.output, 'text'), '');
  }
  if (entry.notes?.length) {
    for (const note of entry.notes) lines.push(`- ${mdInline(note)}`);
    lines.push('');
  }
  return lines.join('\n');
}

export function renderMarkdown(data) {
  const out = [];
  out.push(`# ${data.title}`, '');
  out.push(`${mdInline(data.description)}`, '');
  out.push(`Searchable version with instant search, filters and copy buttons: **${SITE_URL}**`, '');
  out.push(
    `Every SQL example runs against ${data.testedWith} with the [sample shop schema](${SCHEMA_URL}) loaded, `
      + 'and the result shown is the real output of the mysql client. Shell commands (mysqldump and friends) are not run by the verifier.',
    '',
  );
  out.push('> This file is built from `data/mysql.json` by `npm run build`. Edit the JSON, not this file.', '');

  out.push('## Contents', '');
  for (const category of data.categories) {
    const count = data.entries.filter((e) => e.category === category.id).length;
    out.push(`- [${category.name}](#${githubSlug(category.name)}) (${count})`);
  }
  out.push('');

  for (const category of data.categories) {
    out.push(`## ${category.name}`, '');
    if (category.description) out.push(mdInline(category.description), '');
    for (const entry of data.entries.filter((e) => e.category === category.id)) {
      out.push(renderEntry(entry));
    }
  }

  out.push('---', '');
  out.push('Built by [Muhammad Asim Saleem](https://www.asimsaleem.dev). Code: MIT. Content: CC BY 4.0.', '');
  return out.join('\n');
}

function main() {
  const data = JSON.parse(readFileSync(join(root, 'data', 'mysql.json'), 'utf8'));
  writeFileSync(join(root, 'CHEATSHEET.md'), renderMarkdown(data));
  console.log(`CHEATSHEET.md: ${data.entries.length} entries in ${data.categories.length} sections.`);
}

if (process.argv[1] && resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
  main();
}
