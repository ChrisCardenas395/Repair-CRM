const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const express = require('express');
const createAuth = require('../routes/auth');
const { hashPassword, checkPassword } = require('../password');
const password = 'Local authentication test password';
const storedHash = hashPassword(password);

async function client(t, options = {}) {
  const app = express();
  const auth = createAuth({ passwordHash: await storedHash, ...options });
  app.use('/auth', auth.router);
  app.use(['/repairs', '/notes', '/parts', '/photos'], auth.requireLogin);
  app.use((req, res) => res.json({ protected: true }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const request = async function (url, { method = 'GET', body, cookie, headers = {}, raw = false } = {}) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${url}`, {
      method,
      headers: { 'Content-Type': 'application/json', Connection: 'close', ...(cookie ? { Cookie: cookie } : {}), ...headers },
      ...(body === undefined ? {} : { body: raw ? body : JSON.stringify(body) }),
    });
    return {
      status: response.status,
      body: response.status === 204 ? null : await response.json(),
      cookie: response.headers.get('set-cookie')?.split(';')[0],
      headers: response.headers,
    };
  };
  request.origin = `http://127.0.0.1:${server.address().port}`;
  return request;
}

test('salted hashes verify the password without storing its readable value', async () => {
  const hash = await storedHash;
  assert.equal(hash.includes(password), false);
  assert.equal(await checkPassword(password, hash), true);
  assert.equal(await checkPassword('wrong', hash), false);
  assert.notEqual(hash, await hashPassword(password));
  assert.equal(await checkPassword(password, 'invalid'), false);
  await assert.rejects(hashPassword('short'));
});

test('all technician data paths require login, including photo files', async t => {
  const request = await client(t);
  for (const url of ['/repairs', '/repairs/1', '/repairs/1/notes', '/repairs/1/diagnosis', '/repairs/1/history', '/repairs/1/parts', '/repairs/1/photos', '/notes/1', '/parts/1', '/photos/1', '/photos/files/test.webp']) {
    assert.equal((await request(url)).status, 401, url);
    assert.equal((await request(url, { method: 'POST', body: {} })).status, 401, url);
  }
  assert.equal((await request('/auth/session')).body.authenticated, false);
});

test('wrong passwords cannot create a session; correct login sets a private cookie', async t => {
  const request = await client(t);
  const wrong = await request('/auth/login', { method: 'POST', body: { password: 'wrong' } });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.cookie, undefined);
  const login = await request('/auth/login', { method: 'POST', body: { password } });
  assert.equal(login.status, 200);
  assert.match(login.headers.get('set-cookie'), /HttpOnly/);
  assert.match(login.headers.get('set-cookie'), /SameSite=Strict/);
  assert.match(login.headers.get('set-cookie'), /Path=\//);
  assert.equal(login.headers.get('cache-control'), 'no-store');
  assert.equal((await request('/auth/session', { cookie: login.cookie })).body.authenticated, true);
  assert.equal((await request('/repairs', { cookie: login.cookie })).status, 200);
  assert.equal((await request('/repairs', { cookie: 'repair_session=' + '0'.repeat(64) })).status, 401);
});

test('logging in again replaces the session, and logout invalidates it', async t => {
  const request = await client(t);
  const first = await request('/auth/login', { method: 'POST', body: { password } });
  const second = await request('/auth/login', { method: 'POST', body: { password }, cookie: first.cookie });
  assert.notEqual(first.cookie, second.cookie);
  assert.equal((await request('/repairs', { cookie: first.cookie })).status, 401);
  assert.equal((await request('/auth/logout', { method: 'POST', cookie: second.cookie })).status, 204);
  assert.equal((await request('/repairs', { cookie: second.cookie })).status, 401);
});

test('sessions expire after eight hours', async t => {
  let time = Date.now();
  const request = await client(t, { now: () => time });
  const login = await request('/auth/login', { method: 'POST', body: { password } });
  time += 8 * 60 * 60 * 1000;
  assert.equal((await request('/repairs', { cookie: login.cookie })).status, 401);
});

test('production cookie is secure and bound to the site root', async t => {
  const request = await client(t, { secure: true });
  const login = await request('/auth/login', { method: 'POST', body: { password } });
  assert.match(login.cookie, /^__Host-repair_session=/);
  assert.match(login.headers.get('set-cookie'), /Secure/);
  assert.doesNotMatch(login.headers.get('set-cookie'), /Domain=/);
});

test('missing configuration locks the API instead of accepting a default password', async t => {
  const request = await client(t, { passwordHash: 'not-configured' });
  assert.equal((await request('/auth/login', { method: 'POST', body: { password } })).status, 503);
  assert.equal((await request('/repairs')).status, 401);
});

test('login rejects missing, malformed, oversized, or unsupported input', async t => {
  const request = await client(t);
  for (const body of [{}, [], { password: 12 }, { password: '' }, { password, extra: true }, { password: 'x'.repeat(1025) }]) {
    assert.equal((await request('/auth/login', { method: 'POST', body })).status, 400);
  }
  assert.equal((await request('/auth/login', { method: 'POST', body: '{', raw: true })).status, 400);
  assert.equal((await request('/auth/login', { method: 'POST', body: { password: 'x'.repeat(3000) } })).status, 413);
  assert.equal((await request('/auth/login', { method: 'POST', body: 'password', raw: true, headers: { 'Content-Type': 'text/plain' } })).status, 415);
});

test('cross-site login and authenticated writes are rejected', async t => {
  const request = await client(t);
  const headers = { Origin: 'https://other.example' };
  assert.equal((await request('/auth/login', { method: 'POST', body: { password }, headers })).status, 403);
  const login = await request('/auth/login', { method: 'POST', body: { password } });
  assert.equal((await request('/repairs', { method: 'POST', body: {}, cookie: login.cookie, headers })).status, 403);
  assert.equal((await request('/auth/logout', { method: 'POST', cookie: login.cookie, headers })).status, 403);
  assert.equal((await request('/repairs', { cookie: login.cookie })).status, 200);
});

test('the default limit allows 30 failed attempts and releases after the window ends', async t => {
  let time = Date.now();
  const request = await client(t, { now: () => time });
  for (let attempt = 0; attempt < 30; attempt++) {
    assert.equal((await request('/auth/login', { method: 'POST', body: { password: 'wrong' } })).status, 401);
  }
  const blocked = await request('/auth/login', { method: 'POST', body: { password } });
  assert.equal(blocked.status, 429);
  assert.equal(Number(blocked.headers.get('retry-after')), 900);
  time += 15 * 60 * 1000;
  assert.equal((await request('/auth/login', { method: 'POST', body: { password } })).status, 200);
});

test('a successful login resets earlier failed attempts', async t => {
  const request = await client(t, { maxAttempts: 3 });
  assert.equal((await request('/auth/login', { method: 'POST', body: { password: 'wrong' } })).status, 401);
  assert.equal((await request('/auth/login', { method: 'POST', body: { password: 'wrong' } })).status, 401);
  assert.equal((await request('/auth/login', { method: 'POST', body: { password } })).status, 200);
  assert.equal((await request('/auth/login', { method: 'POST', body: { password: 'wrong' } })).status, 401);
  assert.equal((await request('/auth/login', { method: 'POST', body: { password: 'wrong' } })).status, 401);
});

// A local alias must work even when BASE_URL uses a different address.
test('the page origin is accepted even when the configured public address differs', async t => {
  const request = await client(t, { origin: 'https://repair.example' });
  const login = await request('/auth/login', { method: 'POST', body: { password }, headers: { Origin: request.origin } });
  assert.equal(login.status, 200);
  assert.equal((await request('/repairs', { method: 'POST', body: {}, cookie: login.cookie, headers: { Origin: request.origin } })).status, 200);
  assert.equal((await request('/repairs', { method: 'POST', body: {}, cookie: login.cookie, headers: { Origin: 'https://other.example' } })).status, 403);
});
