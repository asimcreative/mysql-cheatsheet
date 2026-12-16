// Page controller: loads the data file, renders cards, wires up search,
// filters, copy buttons, deep links, keyboard shortcuts and the theme.
// Everything specific to this cheat sheet lives in ./entry.js.

import { createIndex, search, tokenize, countByCategory, groupByCategory, formatInline, escapeHtml } from './search.js';
import { highlight } from './highlight.js';
import * as site from './entry.js';

const els = {
  search: document.getElementById('search'),
  chips: document.getElementById('categories'),
  status: document.getElementById('status'),
  results: document.getElementById('results'),
  toast: document.getElementById('toast'),
  theme: document.getElementById('theme-toggle'),
};

const state = {
  data: null,
  index: null,
  query: '',
  category: null,
};

const copyTexts = new Map();
const highlightCache = new Map();

const ICON_COPY = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>';
const ICON_LINK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1l-1.1 1.1"/><path d="M14 10a5 5 0 0 0-7.1 0l-3 3a5 5 0 0 0 7.1 7.1l1.1-1.1"/></svg>';

/* ---------- Rendering ---------- */

function highlighted(code, lang) {
  const key = `${lang}\u0000${code}`;
  if (!highlightCache.has(key)) highlightCache.set(key, highlight(code, lang));
  return highlightCache.get(key);
}

// Helpers handed to entry.js so every cheat sheet renders blocks the same way.
function makeContext(terms) {
  return {
    terms,
    inline: (text) => formatInline(text, terms),
    escape: escapeHtml,
    code(text, { lang = 'text', label = lang, copy = true, output = false, wrap = true } = {}) {
      const key = `c${copyTexts.size}`;
      if (copy) copyTexts.set(key, text);
      const button = copy
        ? `<button class="copy-button" type="button" data-copy="${key}" aria-label="Copy ${escapeHtml(label)} code">${ICON_COPY}<span>Copy</span></button>`
        : '';
      return `<div class="code-block"><div class="code-label"><span>${escapeHtml(label)}</span>${button}</div>`
        + `<pre class="code${output ? ' output' : ''}${wrap ? '' : ' nowrap'}" tabindex="0"><code>${output ? escapeHtml(text) : highlighted(text, lang)}</code></pre></div>`;
    },
  };
}

function renderCard(entry, ctx) {
  const id = escapeHtml(entry.id);
  const title = site.entryTitle(entry);
  const badges = site.entryBadges(entry)
    .map((b) => `<span class="badge${b.kind ? ` badge-${b.kind}` : ''}"${b.title ? ` title="${escapeHtml(b.title)}"` : ''}>${escapeHtml(b.text)}</span>`)
    .join('');
  return `<article class="card" id="${id}" tabindex="-1" aria-labelledby="t-${id}">
    <div class="card-head">
      <h3 id="t-${id}"><a href="#${id}">${ctx.inline(title)}</a></h3>
      <div class="card-actions">
        <button class="link-button" type="button" data-link="${id}" aria-label="Copy link to ${escapeHtml(title)}" title="Copy link">${ICON_LINK}</button>
      </div>
    </div>
    ${badges ? `<div class="card-meta">${badges}</div>` : ''}
    ${site.renderBody(entry, ctx)}
  </article>`;
}

function currentResults() {
  return search(state.index, state.query, { category: state.category });
}

function renderChips(allMatches) {
  const counts = countByCategory(allMatches);
  const total = allMatches.length;
  const chip = (id, name, count) => {
    const pressed = (state.category ?? '') === id;
    const disabled = !pressed && id !== '' && count === 0;
    return `<button class="chip" type="button" data-category="${escapeHtml(id)}" aria-pressed="${pressed}"${disabled ? ' disabled' : ''}>`
      + `${escapeHtml(name)}<span class="chip-count">${count}</span></button>`;
  };
  els.chips.innerHTML = chip('', 'All', total)
    + state.data.categories.map((c) => chip(c.id, c.name, counts[c.id] ?? 0)).join('');
}

function render() {
  const terms = tokenize(state.query);
  const allMatches = search(state.index, state.query);
  const results = state.category ? allMatches.filter((r) => r.entry.category === state.category) : allMatches;
  renderChips(allMatches);
  copyTexts.clear();

  const totalEntries = state.data.entries.length;
  const categoryName = state.category ? state.data.categories.find((c) => c.id === state.category)?.name : null;
  let status = `${results.length} of ${totalEntries} ${site.NOUN}`;
  if (state.query.trim()) status += ` matching “${state.query.trim()}”`;
  if (categoryName) status += ` in ${categoryName}`;
  els.status.textContent = status;

  if (results.length === 0) {
    els.results.innerHTML = `<div class="empty"><p>No ${site.NOUN} match <strong>${escapeHtml(state.query.trim())}</strong>${categoryName ? ` in ${escapeHtml(categoryName)}` : ''}.</p>`
      + '<button class="button" type="button" data-action="clear">Clear search</button></div>';
    return;
  }

  const ctx = makeContext(terms);
  const groups = groupByCategory(results, state.data.categories, { byRelevance: terms.length > 0 });
  els.results.innerHTML = groups
    .map(({ category, entries }) => {
      const headingId = `cat-${escapeHtml(category.id)}`;
      return `<section class="group" aria-labelledby="${headingId}">
        <div class="group-header"><h2 id="${headingId}">${escapeHtml(category.name)}</h2>`
        + (category.description ? `<p>${formatInline(category.description)}</p>` : '')
        + `</div><div class="cards">${entries.map((entry) => renderCard(entry, ctx)).join('')}</div></section>`;
    })
    .join('');
}

/* ---------- URL state and deep links ---------- */

function readUrlState() {
  const params = new URLSearchParams(location.search);
  state.query = params.get('q') ?? '';
  const cat = params.get('cat');
  state.category = state.data.categories.some((c) => c.id === cat) ? cat : null;
  els.search.value = state.query;
}

function writeUrlState() {
  const params = new URLSearchParams();
  if (state.query.trim()) params.set('q', state.query.trim());
  if (state.category) params.set('cat', state.category);
  const qs = params.toString();
  history.replaceState(null, '', location.pathname + (qs ? `?${qs}` : ''));
}

function markTarget(id) {
  document.querySelectorAll('.card.is-target').forEach((el) => el.classList.remove('is-target'));
  const card = document.getElementById(id);
  if (!card || !card.classList.contains('card')) return false;
  card.classList.add('is-target');
  card.scrollIntoView({ block: 'start' });
  card.focus({ preventScroll: true });
  return true;
}

function openHash() {
  const id = decodeURIComponent(location.hash.slice(1));
  if (!id) return;
  const entry = state.data.entries.find((e) => e.id === id);
  if (!entry) return;
  if (!currentResults().some((r) => r.entry.id === id)) {
    state.query = '';
    state.category = null;
    els.search.value = '';
    history.replaceState(null, '', location.pathname + location.hash);
    render();
  }
  markTarget(id);
}

/* ---------- Clipboard and toast ---------- */

let toastTimer;
function toast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('is-visible'), 1600);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for non-secure contexts such as a LAN IP.
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

/* ---------- Theme ---------- */

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  els.theme.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#030807' : '#f4faf7');
}

/* ---------- Events ---------- */

function isTyping(target) {
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
}

function bindEvents() {
  els.search.addEventListener('input', () => {
    state.query = els.search.value;
    writeUrlState();
    render();
  });

  els.search.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (els.search.value) {
        els.search.value = '';
        state.query = '';
        writeUrlState();
        render();
      } else {
        els.search.blur();
      }
    } else if (event.key === 'Enter') {
      const first = els.results.querySelector('.card');
      if (first) {
        event.preventDefault();
        first.scrollIntoView({ block: 'start' });
        first.focus({ preventScroll: true });
      }
    }
  });

  els.chips.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-category]');
    if (!button) return;
    const id = button.dataset.category;
    state.category = id && id !== state.category ? id : null;
    writeUrlState();
    render();
  });

  els.results.addEventListener('click', async (event) => {
    const copyButton = event.target.closest('[data-copy]');
    if (copyButton) {
      const ok = await copyText(copyTexts.get(copyButton.dataset.copy) ?? '');
      toast(ok ? 'Copied to clipboard' : 'Copy failed');
      return;
    }
    const linkButton = event.target.closest('[data-link]');
    if (linkButton) {
      const id = linkButton.dataset.link;
      history.replaceState(null, '', `${location.pathname}${location.search}#${id}`);
      markTarget(id);
      const ok = await copyText(location.href);
      toast(ok ? 'Link copied' : 'Copy failed');
      return;
    }
    if (event.target.closest('[data-action="clear"]')) {
      state.query = '';
      state.category = null;
      els.search.value = '';
      writeUrlState();
      render();
      els.search.focus();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !isTyping(event.target)) {
      event.preventDefault();
      els.search.focus();
      els.search.select();
    }
  });

  window.addEventListener('hashchange', openHash);

  els.theme.addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try {
      localStorage.setItem(site.THEME_KEY, next);
    } catch {
      /* private mode: theme just will not persist */
    }
  });
}

/* ---------- Start ---------- */

async function start() {
  applyTheme(document.documentElement.getAttribute('data-theme') || 'dark');
  try {
    const response = await fetch(site.DATA_URL);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    state.data = await response.json();
  } catch (error) {
    els.results.innerHTML = `<div class="empty"><p>Could not load <code>${escapeHtml(site.DATA_URL)}</code> (${escapeHtml(error.message)}).</p>`
      + '<p>Opened the file straight from disk? Browsers block that. Run <code>npm start</code> and open <code>http://localhost:8080</code>.</p></div>';
    return;
  }

  state.index = createIndex(state.data.entries, site.SEARCH_FIELDS);
  readUrlState();
  bindEvents();
  render();
  openHash();

  // Offline cache for repeat visits (needs https or localhost).
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

start();
