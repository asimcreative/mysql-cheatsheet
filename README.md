# MySQL 8 Cheat Sheet: queries, joins, window functions and mysqldump

MySQL 8 Cheat Sheet is a free, open-source reference for PHP and web developers with the MySQL 8 queries and commands you look up every week, and every SQL example shows the real result from a MySQL server. It is built by [Muhammad Asim Saleem](https://www.asimsaleem.dev).

**Live demo: https://asimcreative.github.io/mysql-cheatsheet/** · Run it locally: `git clone https://github.com/asimcreative/mysql-cheatsheet.git && cd mysql-cheatsheet && npm start`

[![CI](https://github.com/asimcreative/mysql-cheatsheet/actions/workflows/ci.yml/badge.svg)](https://github.com/asimcreative/mysql-cheatsheet/actions/workflows/ci.yml)

![MySQL 8 Cheat Sheet: search box, topic filters and query cards with real results](docs/screenshot.png)

It covers DDL, DML, joins, aggregation, window functions, CTEs (including recursive ones), JSON, indexes and `EXPLAIN`, transactions and isolation levels, users and privileges, `mysqldump` backup and restore, and the gotchas that bite in production: 144 entries in 15 topics. Instant search, works offline, no tracking.

Prefer plain text? The whole sheet is also in [CHEATSHEET.md](CHEATSHEET.md).

## Features

- **Real results.** The examples run against one small [sample shop schema](sql/sample-schema.sql) (customers, products, orders, order items, employees). `npm run verify` loads it into a fresh database for every entry, runs the SQL with the `mysql` client and compares the output with the result block on the card. Warnings are kept, so you see what MySQL really says.
- **Shows the errors too.** Gotchas such as `ONLY_FULL_GROUP_BY`, `NOT IN` with `NULL`, `utf8` vs `utf8mb4`, unsigned subtraction and "can't specify target table for update" show the actual error number and message.
- **Fast to use.** Press <kbd>/</kbd> and type: `row_number`, `recursive`, `->>`, `skip locked`, `mysqldump`. Filter by topic, copy any snippet in one click, and link straight to a card (`#top-n-per-group`).
- **No build step, no dependencies.** Plain HTML, CSS and ES modules. Nothing loads from a CDN.

## Contents

| Section | Highlights |
| --- | --- |
| Databases and tables | `CREATE TABLE` with constraints, foreign keys, `ALTER TABLE`, generated columns, views, procedures, triggers |
| Data types | numeric and string types, `DATETIME` vs `TIMESTAMP`, booleans, `ENUM`, UUIDs as `BINARY(16)` |
| Insert, update, delete | multi-row insert, upserts with `ON DUPLICATE KEY UPDATE`, `INSERT IGNORE` vs `REPLACE`, multi-table update and delete |
| Select and filter | `NULL` handling, `CASE`, string and date functions, `REGEXP`, `UNION`, `INTERSECT`/`EXCEPT` (8.0.31+) |
| Joins and subqueries | inner, left, anti and semi joins, self joins, emulated full outer join, derived tables, `LATERAL` |
| Aggregation | `GROUP BY`/`HAVING`, conditional aggregation, `GROUP_CONCAT`, `WITH ROLLUP`, `ONLY_FULL_GROUP_BY` |
| Window functions | `ROW_NUMBER`/`RANK`/`DENSE_RANK`, top N per group, running totals, `LAG`/`LEAD`, `NTILE`, share of total |
| CTEs | `WITH`, recursive number and date series, org charts and ancestor paths, CTEs in `UPDATE` |
| JSON | `->` and `->>`, `JSON_TABLE`, `MEMBER OF`, building and modifying documents, schema validation |
| Indexes and EXPLAIN | composite and covering indexes, reading `EXPLAIN`, `EXPLAIN ANALYZE`, functional, multi-valued, invisible and full-text indexes |
| Transactions and locking | savepoints, isolation levels, `SELECT ... FOR UPDATE`, `SKIP LOCKED` job queues, optimistic locking, deadlocks |
| Users and privileges | `CREATE USER`, host patterns, `GRANT`/`REVOKE`, roles, password options, a least-privilege backup user |
| Backup and restore | `mysqldump` flags for consistent dumps, schema-only and data-only, gzip, restore, copying a database, Windows notes |
| Server admin | `SET PERSIST`, processlist, table sizes, the slow query log, top queries from `performance_schema` |
| Common gotchas | `NULL` comparisons, implicit casts, collations, trailing spaces, integer division, `GROUP_CONCAT` truncation, `BETWEEN` on datetimes |

## FAQ

### What is the difference between DATETIME and TIMESTAMP in MySQL?

`TIMESTAMP` is stored in UTC and converted to the session time zone, and it only covers 1970-01-01 to 2038-01-19 UTC. `DATETIME` is stored exactly as written, so prefer it for dates far in the past or future.

### Should I use utf8 or utf8mb4 in MySQL?

Use `utf8mb4`. In MySQL, `utf8` is an alias of `utf8mb3` and stores at most 3 bytes per character, so emoji and some CJK characters fail.

### How do I back up a MySQL database without locking tables?

Run `mysqldump` with `--single-transaction`, which takes a consistent snapshot without locking InnoDB tables (it does not protect MyISAM tables). Add `--routines --events`, because stored routines and events are not dumped by default.

### Are the query results real?

Yes. `npm run verify` loads the [sample shop schema](sql/sample-schema.sql) into a fresh database for every entry, runs the SQL with the `mysql` client and compares the output with the result on the card. The published results come from MySQL 8.4 LTS; shell commands in the backup section are not run.

### Is it free, and does it work offline?

Yes. The code is MIT licensed and the content is CC BY 4.0. After the first visit a service worker keeps a copy of the page and data, so it also works offline. Nothing loads from a CDN and there is no tracking.

## Run locally

Requires Node.js 22+. A MySQL 8 server is only needed for `npm run verify`.

```bash
git clone https://github.com/asimcreative/mysql-cheatsheet.git
cd mysql-cheatsheet
npm start          # http://127.0.0.1:8080 (HOST=0.0.0.0 opens it to your network)
```

Browsers block ES modules and `fetch()` on `file://` URLs, so open the page through `npm start` (or any static server, e.g. `php -S localhost:8080`) rather than double-clicking `index.html`.

| Command | What it does |
| --- | --- |
| `npm start` | Serve the site locally with a tiny zero-dependency Node server (`PORT` to change the port) |
| `npm test` | Check the data shape, unique ids, search and highlighter, and that `CHEATSHEET.md` is in sync |
| `npm run verify` | Run every SQL example against a MySQL server and compare the results |
| `npm run verify -- --update` | Same, but write the real results back into `data/mysql.json` |
| `npm run verify -- top-n-per-group` | Check a single entry by id |
| `npm run build` | Regenerate `CHEATSHEET.md` from `data/mysql.json` |

### Verifying the SQL

> **Use a local or throwaway server, never production.** The verifier drops and recreates its database (`cheatsheet_verify` by default) for every entry, and some entries create and drop users and roles or change and restore global settings such as `slow_query_log` and `max_connections`.

Connection settings come from environment variables:

| Variable | Default |
| --- | --- |
| `MYSQL_BIN` | `mysql` (path to the client) |
| `MYSQL_HOST` | `127.0.0.1` |
| `MYSQL_PORT` | `3306` |
| `MYSQL_USER` | `root` |
| `MYSQL_PASSWORD` | empty (passed through a temporary option file, not the command line) |
| `VERIFY_DB` | `cheatsheet_verify` (must start with `cheatsheet_verify`) |

```bash
MYSQL_PORT=3307 npm run verify
```

The published results come from MySQL 8.4 LTS. `EXPLAIN` row estimates and costs can differ slightly on other versions. Shell commands in the backup section are not run by the verifier, and a few entries whose output changes on every run (timings, processlists, server status) are run but have no result block.

## Project layout

```
index.html            page shell and SEO tags
css/styles.css        dark and light themes
js/app.js             rendering, filters, copy buttons, deep links, keyboard shortcuts
js/search.js          search and text helpers (pure, unit tested)
js/highlight.js       tiny syntax highlighter
js/entry.js           how a MySQL entry is searched and rendered
data/mysql.json       all content: the single source of truth
sql/sample-schema.sql the sample database every example runs against
CHEATSHEET.md         Markdown version, built from the JSON
scripts/              local server, Markdown builder, SQL verifier
tests/                node:test suites
sw.js                 offline cache for repeat visits
docs/screenshot.png   preview image for the README and social cards
```

## Contributing

Corrections and new entries are welcome.

1. Edit `data/mysql.json`. Each entry has an `id` (kebab-case, unique), `category`, `title`, `summary` and `code`, plus optional `since`, `lang` (`sql` by default, or `bash`), `setup` (hidden SQL run first and shown under "Setup used for this result"), `cleanup`, `expectError`, `output`, `notes` and `tags`.
2. Write examples against the sample schema. For a new SQL entry add `"output": ""` and run `npm run verify -- --update <id>` to fill in the real result.
3. Run `npm run build` to refresh `CHEATSHEET.md`, then `npm test`.
4. Open a pull request explaining what changed and why. Links to the MySQL reference manual help.

Keep examples small and focused: one idea per card, with a result that fits on a screen.

## License

Code is released under the [MIT License](LICENSE). The cheat sheet content (`data/mysql.json`, `sql/sample-schema.sql` and `CHEATSHEET.md`) is licensed under [CC BY 4.0](LICENSE-CONTENT).

MySQL is a trademark of Oracle Corporation and/or its affiliates. This project is not affiliated with Oracle.

---

Built by [Muhammad Asim Saleem](https://www.asimsaleem.dev).
