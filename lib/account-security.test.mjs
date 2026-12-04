import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword, username, validScope, tokenHash, newToken, allowedOrigin } from './account-security.ts';

test('password hashes are salted and reject wrong passwords and malformed hashes', async () => {
  const a = await hashPassword('correct horse battery staple');
  const b = await hashPassword('correct horse battery staple');
  assert.notEqual(a, b);
  assert.ok(await verifyPassword('correct horse battery staple', a));
  assert.equal(await verifyPassword('incorrect password', a), false);
  assert.equal(await verifyPassword('correct horse battery staple', 'plaintext'), false);
  await assert.rejects(hashPassword('short'));
  await assert.rejects(hashPassword('x'.repeat(129)));
});

test('usernames are canonical and role scope prevents cross-branch or supplier assignments', () => {
  assert.equal(username('Store.Admin'), 'store.admin');
  assert.throws(() => username('a b'));
  assert.ok(validScope('ADMIN', null, null));
  assert.equal(validScope('ADMIN', 'branch', null), false);
  assert.ok(validScope('MANAGER', 'branch', null));
  assert.ok(validScope('CASHIER', 'branch', null));
  assert.equal(validScope('CASHIER', null, null), false);
  assert.ok(validScope('SUPPLIER', null, 'supplier'));
  assert.equal(validScope('SUPPLIER', 'branch', 'supplier'), false);
});

test('session tokens have entropy and persistent token hashes do not expose the cookie', () => {
  const a = newToken();
  assert.match(a, /^[a-f0-9]{64}$/);
  assert.notEqual(a, newToken());
  assert.notEqual(tokenHash(a), a);
  assert.equal(tokenHash(a), tokenHash(a));
});

test('state changes reject cross-origin and missing origins', () => {
  const previous = process.env.APP_ORIGIN;
  process.env.APP_ORIGIN = 'https://pos.example';
  try {
    const request = origin => new Request('http://localhost:3000/api/auth/login', { headers: origin ? { origin } : {} });
    assert.ok(allowedOrigin(request('https://pos.example')));
    assert.equal(allowedOrigin(request('https://evil.example')), false);
    assert.equal(allowedOrigin(request(null)), false);
  } finally {
    if (previous === undefined) delete process.env.APP_ORIGIN;
    else process.env.APP_ORIGIN = previous;
  }
});
