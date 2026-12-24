# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## Unreleased

### Fixed

- Offline cache: the service worker deleted every cache on the shared `asimcreative.github.io` origin when it activated, including caches of other projects. It now removes only old `mysql-cheatsheet-` caches.

### Security

- `npm start` listened on all network interfaces and served every file in the folder, so anyone on the same network could read the repository, `.git` included. It now listens on `127.0.0.1` (`HOST=0.0.0.0` opts in to network access) and never serves paths with a dot segment. New tests cover both.

## 1.1.0 - 2026-12-21

### Fixed

- Search: a phrase whose closing quote is not typed yet (`"group by`) now searches for the phrase instead of for the text with a quote in front, which found nothing. A lone `"` is ignored.
- Search highlighting: matches in accented text are now marked. Search already ignored accents (`cafe` finds the entry with `'café'`), but the yellow highlight compared the raw text and skipped those matches.

### Added

- Entries for a very common task that was missing: "Find duplicate rows" and "Delete duplicate rows, keep one", with real output and a unique key to stop the duplicates coming back.

## 1.0.1 - 2026-12-16

### Fixed

- "Create and select a database" showed a stale `Note (Code 1007): Can't create database 'blog'; database exists` line left over from an earlier run. On a fresh server the example prints no note. The result block was re-captured with `npm run verify -- --update create-database` on MySQL 8.4.3, and a new test flags a "database exists" note unless the example really creates that database twice.
- `package.json` licence is now `(MIT AND CC-BY-4.0)`, matching LICENSE (code) and LICENSE-CONTENT (cheat sheet content).

## 1.0.0 - 2026-12-16

### Added

- 142 entries in fifteen sections: databases and tables, data types, insert, update and delete, select and filter, joins and subqueries, aggregation, window functions, CTEs, JSON, indexes and EXPLAIN, transactions and locking, users and privileges, backup and restore, server admin, and common gotchas.
- A sample shop schema (`sql/sample-schema.sql`) that every example runs against, and `npm run verify`, which runs each SQL example in a fresh database and checks the result shown on the card. Results come from MySQL 8.4 LTS.
- Instant search with accent-insensitive, punctuation-aware matching, category filters with live counts, copy buttons, deep links (`#entry-id`) and shareable search URLs (`?q=lateral&cat=joins`).
- Keyboard shortcuts: `/` to search, `Esc` to clear, `Enter` to jump to the first result.
- Dark and light themes, responsive layout, print styles and an offline cache for repeat visits.
- `CHEATSHEET.md`, a plain Markdown version built from `data/mysql.json`.
- `npm test` suites for the data shape, unique ids, search, highlighter, Markdown sync and page SEO basics.
