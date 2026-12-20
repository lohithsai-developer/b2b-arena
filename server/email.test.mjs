import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, rmdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('email relay protects configuration, OAuth and sending', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'arena-email-test-'));
  const file = join(dir, 'tokens.json');
  const key = randomUUID();
  process.env.EMAIL_RELAY_KEY = key;
  process.env.EMAIL_TOKEN_FILE = file;
  process.env.EMAIL_PUBLIC_ORIGIN = 'http://localhost:5173';
  const { server } = await import('./email-server.mjs');
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(async () => {
    await new Promise((done) => server.close(done));
    await rm(file, { force: true });
    await rmdir(dir);
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = (path, body, authenticated = true) => fetch(base + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Forwarded-Host': 'attacker.example',
      ...(authenticated ? { Authorization: 'Bearer ' + key } : {}),
    },
    body: JSON.stringify(body),
  });
  for (const path of ['/api/oauth/config', '/api/oauth/google/start', '/api/email/send']) {
    assert.equal((await post(path, {}, false)).status, 401);
  }
  assert.equal((await post('/api/oauth/config', null)).status, 400);
  assert.equal((await post('/api/oauth/config', {
    clientId: 'test', clientSecret: 'test', senderEmail: 'a@example.com\r\nBcc: x@example.com',
  })).status, 400);
  assert.equal((await post('/api/oauth/config', {
    clientId: 'test', clientSecret: 'test', senderEmail: 'sender@example.com',
  })).status, 200);
  const status = await (await fetch(base + '/api/oauth/status')).json();
  assert.equal(status.connectedEmail, '');
  const start = await (await post('/api/oauth/google/start', {})).json();
  const url = new URL(start.url);
  assert.equal(url.searchParams.get('redirect_uri'), 'http://localhost:5173/api/oauth/google/callback');
  const state = url.searchParams.get('state');
  assert.ok(state);
  assert.equal((await fetch(base + '/api/oauth/google/callback?code=x&state=bad')).status, 400);
  assert.equal((await fetch(base + '/api/oauth/google/callback?error=denied&state=' + state)).status, 400);
  assert.equal((await fetch(base + '/api/oauth/google/callback?code=x&state=' + state)).status, 400);
  await writeFile(file, JSON.stringify({ accessToken: 'test', expiresAt: Date.now() + 3600000 }));
  const result = await (await post('/api/email/send', {
    messages: [{ id: 'bad', to: 'a@example.com\r\nBcc: x@example.com', html: '' }],
  })).json();
  assert.equal(result.sentCount, 0);
  assert.equal(result.results[0].ok, false);
});
