import assert from 'node:assert/strict';
import { config } from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { seedTestData } from '../prisma/seed.mjs';
import { verifyPassword } from '../lib/account-security.ts';

config({ path: ['.env.local', '.env'], quiet: true });
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
try {
  const branches = await db.branch.findMany({ where: { code: { startsWith: 'TEST-BR-' } }, orderBy: { code: 'asc' }, include: { orders: { include: { items: true, shift: true } }, inventory: true } });
  assert.equal(branches.length, 3);
  assert.equal(await db.product.count({ where: { itemCode: { startsWith: 'TEST-SKU-' } } }), 12);
  const suppliers = await db.supplier.findMany({ where: { code: { startsWith: 'TEST-SUP-' } } });
  assert.equal(suppliers.length, 3);
  assert.equal(await db.user.count({ where: { role: 'SUPPLIER' } }), 0);
  const admin = await db.user.findUniqueOrThrow({ where: { username: process.env.SEED_ADMIN_USERNAME ?? 'admin' } });
  assert.equal(admin.role, 'ADMIN');
  assert.equal(admin.branchId, null);
  assert.equal(admin.supplierId, null);
  assert.ok(admin.isActive);
  if (process.env.SEED_ADMIN_PASSWORD) assert.ok(await verifyPassword(process.env.SEED_ADMIN_PASSWORD, admin.passwordHash));
  const totals = [];
  for (const branch of branches) {
    assert.equal(branch.orders.length, 4);
    assert.equal(branch.inventory.length, 12);
    for (const order of branch.orders) {
      const sum = order.items.reduce((value, item) => value + Math.round(Number(item.unitPrice) * 100) * Number(item.qty), 0);
      assert.equal(Math.round(Number(order.totalAmount) * 100), sum);
      assert.equal(Math.round(Number(order.vatableSales) * 100) + Math.round(Number(order.vatAmount) * 100), sum);
      assert.equal(order.shift.netSales.toString(), order.totalAmount.toString());
      assert.equal(order.shift.branchId, branch.id);
      assert.equal(order.cashierId, admin.id);
    }
    for (const stock of branch.inventory) {
      const sold = branch.orders.flatMap(order => order.items).filter(item => item.productId === stock.productId).reduce((sum, item) => sum + Number(item.qty), 0);
      assert.equal(Number(stock.currentStock), Number(stock.beginningQty) - sold);
      assert.ok(Number(stock.currentStock) >= 0);
    }
    totals.push(branch.orders.reduce((sum, order) => sum + Math.round(Number(order.totalAmount) * 100), 0));
  }
  assert.equal(new Set(totals).size, 3);
  const before = JSON.stringify({ users: await db.user.findMany(), stock: await db.inventoryBalance.findMany(), orders: await db.order.findMany() });
  assert.deepEqual(await seedTestData(db), { skipped: true });
  const after = JSON.stringify({ users: await db.user.findMany(), stock: await db.inventoryBalance.findMany(), orders: await db.order.findMany() });
  assert.equal(after, before);
  console.log('Seed verified: 3 branches, 12 products, distinct sales totals, stock reconciliation, valid Admin password, no supplier accounts, unchanged records on rerun.');
  console.log(JSON.stringify(branches.map((branch, index) => ({ branch: branch.name, sales: (totals[index] / 100).toFixed(2) }))));
} finally { await db.$disconnect(); }
