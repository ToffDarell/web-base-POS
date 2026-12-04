import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setupBossTest } from './setup-boss-test.mjs';
import { validScope, verifyPassword } from '../lib/account-security.ts';

function fixture(existingAdmin = null, seeded = false) {
  const users = [];
  const branches = [];
  let marked = seeded;
  const tx = {
    $executeRaw: async () => {},
    branch: { upsert: async ({ create }) => {
      const branch = { ...create, id: create.code, isActive: true };
      branches.push(branch);
      return branch;
    } },
    supplier: { upsert: async ({ create }) => ({ ...create, id: 'supplier-1', isActive: true }) },
    user: {
      findFirst: async () => existingAdmin,
      create: async ({ data }) => {
        const user = { id: data.username, ...data };
        users.push(user);
        return user;
      },
    },
    accountAudit: {
      findFirst: async () => marked ? {} : null,
      create: async () => { marked = true; },
    },
  };
  return { db: { $transaction: fn => fn(tx) }, users, branches };
}

test('creates four branches and scoped role accounts with hashed unique passwords; rerun does nothing', async () => {
  const state = fixture();
  const result = await setupBossTest(state.db);
  assert.equal(state.branches.length, 4);
  assert.deepEqual(state.users.map(user => user.role), ['ADMIN', 'MANAGER', 'CASHIER', 'SUPPLIER']);
  assert.equal(new Set(result.accounts.map(account => account.password)).size, 4);
  for (const user of state.users) {
    assert.ok(validScope(user.role, user.branchId ?? null, user.supplierId ?? null));
    assert.ok(await verifyPassword(result.accounts.find(account => account.username === user.username).password, user.passwordHash));
  }
  assert.equal(state.users[1].branchId, state.branches[0].id);
  assert.deepEqual(await setupBossTest(state.db), { skipped: true });
  assert.equal(state.users.length, 4);
  assert.equal(state.branches.length, 4);
});

test('preserves an existing Admin and creates only the other three accounts', async () => {
  const state = fixture({ id: 'existing', username: 'admin' });
  const result = await setupBossTest(state.db);
  assert.equal(result.adminUsername, 'admin');
  assert.deepEqual(state.users.map(user => user.role), ['MANAGER', 'CASHIER', 'SUPPLIER']);
});
