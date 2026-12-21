// Search and text helpers. Pure functions only (no DOM), so they run
// unchanged in the browser and in the Node test runner.

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
}

// Lowercase and strip accents so "Resume" finds "résumé".
export function normalize(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

// Split a query into terms. Text inside double quotes stays one term,
// everything else splits on whitespace. Punctuation is kept on purpose:
// "?->", "::class" and "#[" are meaningful searches in code. A quote that is
// not closed yet (the search runs while you type) starts a phrase that runs
// to the end, and a lone quote is ignored, instead of searching for '"'.
export function tokenize(query) {
  const terms = [];
  const pattern = /"([^"]*)"?|(\S+)/g;
  let match;
  const text = normalize(query);
  while ((match = pattern.exec(text)) !== null) {
    const term = (match[1] ?? match[2]).trim();
    if (term && !terms.includes(term)) terms.push(term);
  }
  return terms;
}

function isWordChar(ch) {
  return ch !== undefined && /[\p{L}\p{N}_]/u.test(ch);
}

// How well one term matches one field. 0 means no match.
function termScore(text, term) {
  if (!text) return 0;
  if (text === term) return 6;
  const at = text.indexOf(term);
  if (at === -1) return 0;
  if (at === 0) return 4;
  // Starts at a word boundary, e.g. "first" inside "array_key_first".
  if (!isWordChar(text[at - 1]) || !isWordChar(term[0])) return 2.5;
  // Look for a later boundary match before settling for a mid-word hit.
  let next = text.indexOf(term, at + 1);
  while (next !== -1) {
    if (!isWordChar(text[next - 1])) return 2.5;
    next = text.indexOf(term, next + 1);
  }
  return 1;
}

/**
 * Prepare entries for searching.
 * fields: [{ name, weight, get(entry) => string | string[] }]
 */
export function createIndex(entries, fields) {
  return entries.map((entry, order) => ({
    entry,
    order,
    fields: fields.map((field) => {
      const raw = field.get(entry);
      const text = Array.isArray(raw) ? raw.join(' • ') : raw;
      return { weight: field.weight, text: normalize(text) };
    }),
  }));
}

/**
 * Search an index. Every term must match at least one field (AND).
 * Returns [{ entry, score }] sorted by score, then original order.
 * An empty query returns everything in the original order.
 */
export function search(index, query, options = {}) {
  const { category = null, categoryOf = (entry) => entry.category } = options;
  const terms = tokenize(query);
  const phrase = normalize(query).trim();
  const results = [];

  for (const item of index) {
    if (category && categoryOf(item.entry) !== category) continue;
    if (terms.length === 0) {
      results.push({ entry: item.entry, score: 0, order: item.order });
      continue;
    }

    let total = 0;
    let matchedAll = true;
    for (const term of terms) {
      let best = 0;
      for (const field of item.fields) {
        const score = termScore(field.text, term) * field.weight;
        if (score > best) best = score;
      }
      if (best === 0) {
        matchedAll = false;
        break;
      }
      total += best;
    }
    if (!matchedAll) continue;

    // Reward the whole query appearing as typed in the first (primary) field.
    if (terms.length > 1 && item.fields[0] && item.fields[0].text.includes(phrase)) {
      total += item.fields[0].weight * 3;
    }
    results.push({ entry: item.entry, score: total, order: item.order });
  }

  results.sort((a, b) => b.score - a.score || a.order - b.order);
  return results.map(({ entry, score }) => ({ entry, score }));
}

// Count matches per category for the filter chips.
export function countByCategory(results, categoryOf = (entry) => entry.category) {
  const counts = {};
  for (const { entry } of results) {
    const key = categoryOf(entry);
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

/**
 * Group results under their categories, keeping category order from the
 * data file. With a query the groups follow the best match instead, so the
 * strongest hit is always at the top of the page.
 */
export function groupByCategory(results, categories, { byRelevance = false, categoryOf = (entry) => entry.category } = {}) {
  const groups = new Map();
  for (const result of results) {
    const key = categoryOf(result.entry);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(result.entry);
  }
  const ordered = byRelevance
    ? [...groups.keys()].map((id) => categories.find((c) => c.id === id)).filter(Boolean)
    : categories.filter((c) => groups.has(c.id));
  return ordered.map((category) => ({ category, entries: groups.get(category.id) }));
}

// Escape raw text and wrap every occurrence of the terms in <mark>.
// Matching happens on the raw text, so terms like "->" or "<=>" work. The
// text is folded one character at a time the same way as normalize(), with
// a map back to the raw positions, so "resume" also marks "Résumé".
function markTerms(raw, terms) {
  if (terms.length === 0) return escapeHtml(raw);

  let folded = '';
  const starts = [];
  const ends = [];
  let at = 0;
  for (const ch of raw) {
    const f = normalize(ch);
    for (let k = 0; k < f.length; k++) {
      starts.push(at);
      ends.push(at + ch.length);
    }
    folded += f;
    at += ch.length;
  }

  const ranges = [];
  for (const term of terms) {
    let i = folded.indexOf(term);
    while (i !== -1) {
      ranges.push([starts[i], ends[i + term.length - 1]]);
      i = folded.indexOf(term, i + term.length);
    }
  }
  if (ranges.length === 0) return escapeHtml(raw);

  ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const merged = [ranges[0]];
  for (const [start, end] of ranges.slice(1)) {
    const last = merged[merged.length - 1];
    if (start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }

  let html = '';
  let cursor = 0;
  for (const [start, end] of merged) {
    html += escapeHtml(raw.slice(cursor, start)) + '<mark>' + escapeHtml(raw.slice(start, end)) + '</mark>';
    cursor = end;
  }
  return html + escapeHtml(raw.slice(cursor));
}

/**
 * Escape text, turn `backticks` into <code> and wrap search terms in <mark>.
 * Safe to insert as HTML.
 */
export function formatInline(text, terms = []) {
  const parts = String(text ?? '').split(/(`[^`]+`)/g);
  return parts
    .map((part) => {
      if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) {
        return `<code>${markTerms(part.slice(1, -1), terms)}</code>`;
      }
      return markTerms(part, terms);
    })
    .join('');
}

// Make a URL-safe id from any label, e.g. "PHP 8.1" -> "php-8-1".
export function slugify(value) {
  return normalize(value)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
