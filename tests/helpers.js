import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export function readText(relative) {
  return readFileSync(join(root, relative), 'utf8');
}

export function readJson(relative) {
  return JSON.parse(readText(relative));
}

// Remove tags and decode entities, the inverse of escapeHtml + <span> wrapping.
export function plain(html) {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}
