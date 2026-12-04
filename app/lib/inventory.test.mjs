import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeEndingBalance, transferInventory } from './inventory.ts';

test('transfers conserve units, update both branches, and reject insufficient stock', () => {
  const product = { id: 'p1', beginningQty: 10, deliveriesQty: 2, salesQty: 1, pulloutQty: 0, returnQty: 0, adjustmentQty: 0 };
  const before = { main: [product], other: [] };
  const result = transferInventory(before, 'main', 'other', 'p1', 4);
  assert.equal(computeEndingBalance(result.main[0]), 7);
  assert.equal(computeEndingBalance(result.other[0]), 4);
  assert.equal(computeEndingBalance(before.main[0]), 11);
  assert.equal(computeEndingBalance(result.main[0]) + computeEndingBalance(result.other[0]), 11);
  assert.throws(() => transferInventory(before, 'main', 'other', 'p1', 12));
  assert.throws(() => transferInventory(before, 'main', 'main', 'p1', 1));
  assert.throws(() => transferInventory(before, 'main', 'other', 'p1', NaN));
});
