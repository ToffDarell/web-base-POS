import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POST } from './route.ts';

test('approval fails closed, validates the password on the server and limits failures', async () => {
  const previous = process.env.POS_SUPERVISOR_PASSWORD;
  const request = (password, origin = 'http://localhost:3000') => new Request('http://localhost:3000/api/supervisor-approval', {
    method: 'POST', headers: { origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ password }),
  });
  try {
    delete process.env.POS_SUPERVISOR_PASSWORD;
    assert.equal((await POST(request('incorrect'))).status, 503);
    process.env.POS_SUPERVISOR_PASSWORD = 'test-only-password-123';
    assert.equal((await POST(request('test-only-password-123', 'https://other.example'))).status, 403);
    assert.equal((await POST(request('incorrect'))).status, 401);
    assert.deepEqual(await (await POST(request('test-only-password-123'))).json(), { approved: true });
    assert.equal((await POST(new Request('http://localhost:3000/api/supervisor-approval', { method: 'POST', headers: { host: 'pos.example', origin: 'https://pos.example' }, body: JSON.stringify({ password: 'test-only-password-123' }) }))).status, 200);
    for (let index = 0; index < 4; index++) await POST(request('incorrect'));
    assert.equal((await POST(request('test-only-password-123'))).status, 429);
  } finally {
    if (previous === undefined) delete process.env.POS_SUPERVISOR_PASSWORD;
    else process.env.POS_SUPERVISOR_PASSWORD = previous;
  }
});

