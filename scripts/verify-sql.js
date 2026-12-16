// Run every SQL example in data/mysql.json against a real MySQL server.
//
//   npm run verify                     check all SQL entries
//   npm run verify -- --update         also rewrite each "output" with the real result
//   npm run verify -- left-join        check a single entry by id
//
// Each entry runs in a fresh database (default: cheatsheet_verify) loaded with
// sql/sample-schema.sql. The database is dropped and recreated for every entry,
// so point this at a local or throwaway server, never at production.
//
// Connection settings come from the environment:
//   MYSQL_BIN (default "mysql"), MYSQL_HOST (127.0.0.1), MYSQL_PORT (3306),
//   MYSQL_USER (root), MYSQL_PASSWORD (empty), VERIFY_DB (cheatsheet_verify)
//
// Entry fields used here: "setup" (hidden SQL run before the example),
// "cleanup" (SQL run afterwards, e.g. DROP USER), "expectError" (a MySQL
// error number the example is meant to show) and "verify": false to skip.

import { spawnSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dataPath = join(root, 'data', 'mysql.json');
const schemaPath = join(root, 'sql', 'sample-schema.sql');

// Normalise client output: CRLF, the "at line N" part of errors, trailing space.
// --show-warnings is on so real warnings appear in results; the one exception
// is note 1003, the rewritten query that every EXPLAIN adds, which is dropped.
export function cleanOutput(text) {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/^Note \(Code 1003\): .*\n?/gm, '')
    .replace(/^(ERROR \d+ \([0-9A-Z]+\)) at line \d+/gm, '$1')
    .split('\n')
    .map((line) => line.replace(/\s+$/, ''))
    .join('\n')
    .replace(/\s+$/, '');
}

export function errorNumbers(output) {
  return [...output.matchAll(/^ERROR (\d+)/gm)].map((m) => Number(m[1]));
}

function main() {
  const args = process.argv.slice(2);
  const update = args.includes('--update');
  const onlyId = args.find((arg) => !arg.startsWith('--'));
  const env = process.env;
  const bin = env.MYSQL_BIN || 'mysql';
  const db = env.VERIFY_DB || 'cheatsheet_verify';
  if (!/^cheatsheet_verify\w*$/.test(db)) {
    console.error('VERIFY_DB must start with "cheatsheet_verify" so a real database is never dropped by mistake.');
    process.exit(2);
  }

  const work = mkdtempSync(join(tmpdir(), 'mysql-cheatsheet-'));
  const connection = [];
  if (env.MYSQL_PASSWORD) {
    // An option file keeps the password off the command line (and its warning out of the output).
    const optionFile = join(work, 'client.cnf');
    writeFileSync(optionFile, `[client]\npassword="${env.MYSQL_PASSWORD.replace(/"/g, '\\"')}"\n`);
    connection.push(`--defaults-extra-file=${optionFile}`);
  }
  connection.push(
    `--host=${env.MYSQL_HOST || '127.0.0.1'}`,
    `--port=${env.MYSQL_PORT || '3306'}`,
    `--user=${env.MYSQL_USER || 'root'}`,
    '--default-character-set=utf8mb4',
  );

  // Run SQL and return stdout and stderr interleaved, as a terminal would show them.
  function mysql(sql, extra = []) {
    const outFile = join(work, 'out.txt');
    const fd = openSync(outFile, 'w');
    const result = spawnSync(bin, [...connection, ...extra], { input: sql, stdio: ['pipe', fd, fd], timeout: 60000 });
    closeSync(fd);
    if (result.error) throw result.error;
    return { status: result.status, output: readFileSync(outFile, 'utf8') };
  }

  const probe = mysql('SELECT VERSION();', ['--batch', '--skip-column-names']);
  if (probe.status !== 0) {
    console.error(`Could not connect with "${bin}":\n${probe.output.trim()}`);
    process.exit(2);
  }
  const serverVersion = probe.output.trim();
  const schema = readFileSync(schemaPath, 'utf8');
  const data = JSON.parse(readFileSync(dataPath, 'utf8'));

  const failures = [];
  const skipped = [];
  let checked = 0;
  let changed = 0;

  for (const entry of data.entries) {
    if (onlyId && entry.id !== onlyId) continue;
    if ((entry.lang ?? 'sql') !== 'sql' || entry.verify === false) {
      skipped.push(entry.id);
      continue;
    }
    checked++;

    const reset = mysql(`DROP DATABASE IF EXISTS \`${db}\`; CREATE DATABASE \`${db}\`; USE \`${db}\`;\n${schema}`);
    if (reset.status !== 0) {
      failures.push(`${entry.id}: could not load the sample schema\n${reset.output.trim()}`);
      continue;
    }
    if (entry.setup) {
      const setup = mysql(entry.setup, [`--database=${db}`]);
      if (setup.status !== 0) {
        failures.push(`${entry.id}: setup failed\n${setup.output.trim()}`);
        continue;
      }
    }

    const run = mysql(entry.code, [`--database=${db}`, '--table', '--unbuffered', '--force', '--show-warnings']);
    const output = cleanOutput(run.output);

    if (entry.cleanup) {
      const cleanup = mysql(entry.cleanup, [`--database=${db}`, '--force']);
      if (cleanup.status !== 0) failures.push(`${entry.id}: cleanup failed\n${cleanup.output.trim()}`);
    }

    const errors = errorNumbers(output);
    if (entry.expectError) {
      if (!errors.includes(entry.expectError)) {
        failures.push(`${entry.id}: expected ERROR ${entry.expectError}, got:\n${output}`);
        continue;
      }
      if (errors.some((n) => n !== entry.expectError)) {
        failures.push(`${entry.id}: unexpected extra error:\n${output}`);
        continue;
      }
    } else if (errors.length) {
      failures.push(`${entry.id}: failed\n${output}`);
      continue;
    }

    if (entry.output !== undefined) {
      if (update) {
        if (entry.output !== output) changed++;
        entry.output = output;
      } else if (entry.output !== output) {
        failures.push(`${entry.id}: result differs\n--- expected\n${entry.output}\n--- actual\n${output}`);
      }
    }
  }

  mysql(`DROP DATABASE IF EXISTS \`${db}\`;`);
  rmSync(work, { recursive: true, force: true });
  if (update && changed > 0) writeFileSync(dataPath, `${JSON.stringify(data, null, 2)}\n`);

  console.log(`MySQL ${serverVersion}: checked ${checked} SQL entr${checked === 1 ? 'y' : 'ies'}, ${failures.length} failed.`);
  if (update) console.log(`Updated ${changed} result block(s).`);
  if (skipped.length && !onlyId) console.log(`Not run (shell commands or marked verify: false): ${skipped.length}`);
  for (const failure of failures) console.error(`\nFAIL ${failure}`);
  process.exit(failures.length ? 1 : 0);
}

if (process.argv[1] && resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
  main();
}
