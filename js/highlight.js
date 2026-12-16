// A tiny, dependency-free syntax highlighter for the code samples.
// It is a tokenizer, not a parser: good enough to colour short snippets,
// and it never changes the text (stripping the tags gives the input back).

import { escapeHtml } from './search.js';

const words = (list) => new RegExp(`(?<![\\w$\\\\]|->|::)(?:${list.trim().split(/\s+/).join('|')})\\b`);

const PHP_KEYWORDS = `
  abstract and array as break callable case catch class clone const continue declare default do
  echo else elseif empty enum extends final finally fn for foreach function global goto if
  implements include include_once instanceof insteadof interface isset list match namespace new
  or print private protected public readonly require require_once return static switch throw
  trait try unset use var while xor yield from self parent
`;
const PHP_TYPES = 'int float string bool void never mixed iterable object null true false';

const SQL_KEYWORDS = `
  add after all alter analyze and any as asc auto_increment before begin between by cascade case
  change character charset check collate column columns commit constraint create cross current
  current_timestamp database databases default definer delete desc describe distinct drop
  duplicate else end engine enum escape exists explain false first following for foreign format
  from full function generated global grant group having identified if ignore in index inner
  insert interval into invisible is isolation join json key keys lateral left level like limit
  lock modify natural not null nulls offset on only or order outer over partition password
  persist preceding primary privileges procedure range read recursive references rename repeatable
  replace restrict revoke right role rollback row rows savepoint select serializable session set
  share show start stored table temporary then to transaction trigger true truncate unbounded union
  unique unsigned update use user using values view virtual visible when where window with work
  write committed uncommitted except intersect
`;
const SQL_TYPES = `
  bigint binary bit blob boolean char date datetime decimal double float int integer longtext
  mediumint mediumtext smallint text time timestamp tinyint tinytext varbinary varchar year
`;

// Each rule is [token type, regex source]. Order matters: earlier rules win.
const LANGUAGES = {
  php: [
    ['comment', /\/\/[^\n]*|#(?!\[)[^\n]*|\/\*[\s\S]*?\*\//],
    ['attr', /#\[[\\\w]+/],
    ['string', /'(?:\\[\s\S]|[^'\\])*'|"(?:\\[\s\S]|[^"\\])*"/],
    ['variable', /\$[A-Za-z_]\w*/],
    ['number', /\b(?:0[xX][\da-fA-F_]+|0[oObB][\d_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)\b/],
    ['keyword', words(PHP_KEYWORDS)],
    ['type', words(PHP_TYPES)],
    ['fn', /\b[A-Za-z_]\w*(?=\s*\()/],
    ['type', /\\?\b[A-Z]\w*(?:\\[A-Z]\w*)*/],
  ],
  sql: [
    ['comment', /--[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\//],
    ['string', /'(?:''|\\[\s\S]|[^'\\])*'|"(?:""|\\[\s\S]|[^"\\])*"/],
    ['variable', /`[^`]*`|@@?[\w.]+/],
    ['number', /\b\d+(?:\.\d+)?\b/],
    ['fn', /\b[A-Za-z_]\w*(?=\()/],
    ['keyword', new RegExp(words(SQL_KEYWORDS).source, 'i')],
    ['type', new RegExp(words(SQL_TYPES).source, 'i')],
  ],
  bash: [
    ['comment', /(?<![\w$])#[^\n]*/],
    ['string', /'[^']*'|"(?:\\[\s\S]|[^"\\])*"/],
    ['variable', /\$\{?[A-Za-z_]\w*\}?/],
    ['attr', /(?<![\w-])--?[A-Za-z][\w-]*(?:=[^\s'"]*)?/],
    ['keyword', /(?<![\w-])(?:sudo|cd|export|if|then|fi|for|do|done)\b/],
    ['fn', /(?<=^|[|;&]\s*|\n)[a-z][\w.-]*/],
  ],
  http: [
    ['keyword', /\b(?:GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS|TRACE|CONNECT)\b|\bHTTP\/\d(?:\.\d)?/],
    ['attr', /^[A-Za-z][\w-]*(?=:)/m],
    ['string', /"(?:\\[\s\S]|[^"\\])*"/],
    ['number', /\b\d+(?:\.\d+)?\b/],
    ['type', /\b(?:true|false|null)\b/],
  ],
  json: [
    ['attr', /"(?:\\[\s\S]|[^"\\])*"(?=\s*:)/],
    ['string', /"(?:\\[\s\S]|[^"\\])*"/],
    ['number', /-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b/],
    ['type', /\b(?:true|false|null)\b/],
  ],
};

const COMPILED = {};
function compile(lang) {
  if (!COMPILED[lang]) {
    const rules = LANGUAGES[lang];
    // The combined regex only gets the "i" flag when every rule is
    // case-insensitive; otherwise insensitive rules are case-folded.
    const allInsensitive = rules.every(([, re]) => re.flags.includes('i'));
    const source = rules
      .map(([, re]) => {
        const body = re.source;
        if (allInsensitive || !re.flags.includes('i')) return `(${body})`;
        return `(${caseFold(body)})`;
      })
      .join('|');
    COMPILED[lang] = { regex: new RegExp(source, allInsensitive ? 'gmi' : 'gm'), types: rules.map(([type]) => type) };
  }
  return COMPILED[lang];
}

// Turn letters into [aA] classes so one rule can be case-insensitive
// inside a case-sensitive combined regex. Only used on keyword lists.
function caseFold(source) {
  let out = '';
  let inClass = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (ch === '\\') {
      out += ch + source[i + 1];
      i++;
      continue;
    }
    if (ch === '[') inClass = true;
    if (ch === ']') inClass = false;
    if (!inClass && /[a-z]/i.test(ch)) out += `[${ch.toLowerCase()}${ch.toUpperCase()}]`;
    else out += ch;
  }
  return out;
}

export function supportedLanguages() {
  return Object.keys(LANGUAGES);
}

/** Return highlighted, HTML-escaped markup for a code sample. */
export function highlight(code, lang) {
  const text = String(code ?? '');
  if (!LANGUAGES[lang]) return escapeHtml(text);
  const { regex, types } = compile(lang);
  regex.lastIndex = 0;

  let html = '';
  let cursor = 0;
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (match[0] === '') {
      regex.lastIndex++;
      continue;
    }
    const group = match.findIndex((value, i) => i > 0 && value !== undefined);
    html += escapeHtml(text.slice(cursor, match.index));
    html += `<span class="tok-${types[group - 1]}">${escapeHtml(match[0])}</span>`;
    cursor = match.index + match[0].length;
  }
  return html + escapeHtml(text.slice(cursor));
}
