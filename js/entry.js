// Everything specific to the MySQL cheat sheet: where the data lives,
// which fields are searched and how one entry is rendered.

export const DATA_URL = 'data/mysql.json';
export const THEME_KEY = 'mysqlcs-theme';
export const NOUN = 'entries';

const LABELS = { sql: 'sql', bash: 'shell', ini: 'my.cnf', text: 'text' };

export const SEARCH_FIELDS = [
  { name: 'title', weight: 10, get: (e) => e.title },
  { name: 'id', weight: 7, get: (e) => e.id.replace(/-/g, ' ') },
  { name: 'tags', weight: 6, get: (e) => e.tags ?? [] },
  { name: 'summary', weight: 3, get: (e) => e.summary },
  { name: 'notes', weight: 1.5, get: (e) => e.notes ?? [] },
  { name: 'code', weight: 1, get: (e) => e.code },
];

export function entryTitle(entry) {
  return entry.title;
}

export function entryBadges(entry) {
  return entry.since ? [{ text: `MySQL ${entry.since}+`, title: `Needs MySQL ${entry.since} or newer` }] : [];
}

export function renderBody(entry, ctx) {
  const lang = entry.lang ?? 'sql';
  let html = `<p class="summary">${ctx.inline(entry.summary)}</p>`;
  if (entry.setup) {
    html += '<details class="setup"><summary>Setup used for this result</summary>'
      + `${ctx.code(entry.setup, { lang: 'sql', label: 'setup' })}</details>`;
  }
  html += ctx.code(entry.code, { lang, label: LABELS[lang] ?? lang });
  if (entry.output !== undefined) {
    html += ctx.code(entry.output, { label: 'result', copy: false, output: true, wrap: false });
  }
  if (entry.notes?.length) {
    html += `<ul class="notes">${entry.notes.map((note) => `<li>${ctx.inline(note)}</li>`).join('')}</ul>`;
  }
  return html;
}
