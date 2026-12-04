import { test } from 'node:test';
import assert from 'node:assert/strict';
import { periodRange, specialDiscount } from './reporting.ts';

test('peso and percent discounts use cents and reject invalid amounts', () => {
  assert.equal(specialDiscount(195, 'PERCENT', 10), 19.5);
  assert.equal(specialDiscount(195, 'PESO', 20), 20);
  assert.equal(specialDiscount(0.05, 'PERCENT', 10), 0.01);
  assert.equal(specialDiscount(195, 'PERCENT', 100), 195);
  for (const value of [-1, NaN, Infinity, 101]) assert.throws(() => specialDiscount(195, 'PERCENT', value));
  assert.throws(() => specialDiscount(195, 'PESO', 195.01));
});

test('weekly ranges start Monday and cross year boundaries', () => {
  assert.deepEqual(periodRange('2027-01-01', 'weekly'), { start: '2026-12-28', end: '2027-01-03' });
  assert.deepEqual(periodRange('2028-02-29', 'monthly'), { start: '2028-02-01', end: '2028-02-29' });
  assert.deepEqual(periodRange('2026-10-27', 'yearly'), { start: '2026-01-01', end: '2026-12-31' });
  assert.throws(() => periodRange('2026-02-30', 'daily'));
});
