// The local preview server must not expose the repository to the network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_HOST, startServer } from '../scripts/serve.js';

test('the preview server listens on 127.0.0.1 by default', async () => {
  const saved = process.env.HOST;
  delete process.env.HOST;
  const server = await startServer({ port: 0 });
  try {
    assert.equal(DEFAULT_HOST, '127.0.0.1');
    assert.equal(server.address().address, '127.0.0.1');
  } finally {
    server.close();
    if (saved !== undefined) process.env.HOST = saved;
  }
});

test('the preview server serves the site but never dotfiles such as .git', async () => {
  const server = await startServer({ port: 0, host: '127.0.0.1' });
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.equal((await fetch(`${base}/`)).status, 200);
    assert.equal((await fetch(`${base}/index.html`)).status, 200);
    assert.equal((await fetch(`${base}/README.md`)).status, 200);
    for (const path of ['/.git/HEAD', '/.git/config', '/.gitignore', '/scripts/.hidden', '/%2egit/HEAD']) {
      assert.equal((await fetch(base + path)).status, 404, path);
    }
  } finally {
    server.close();
  }
});
