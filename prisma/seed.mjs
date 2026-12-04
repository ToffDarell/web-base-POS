import { config } from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { pathToFileURL } from 'node:url';
import { hashPassword, username } from '../lib/account-security.ts';

const marker = 'RETAIL_WHOLESALE_TEST_SEED_V1';
const products = [
  ['Jasmine Rice 1kg', 'kg', 'Grocery', 5500, 6500, 6000, 0],
  ['White Sugar 1kg', 'kg', 'Grocery', 6500, 8000, 7200, 0],
  ['Cooking Oil 1L', 'bottle', 'Grocery', 11000, 14000, 12500, 0],
  ['Sardines 155g', 'can', 'Grocery', 2000, 2800, 2400, 0],
  ['Instant Noodles', 'pack', 'Grocery', 1000, 1500, 1200, 0],
  ['Bottled Water 500ml', 'bottle', 'Beverages', 800, 1500, 1100, 1],
  ['Cola 1.5L', 'bottle', 'Beverages', 5500, 7500, 6500, 1],
  ['Orange Juice 250ml', 'box', 'Beverages', 1600, 2500, 2000, 1],
  ['Ground Coffee 250g', 'pack', 'Beverages', 9000, 13000, 11000, 1],
  ['Banana Chips 100g', 'pouch', 'Snacks', 3500, 5500, 4500, 2],
  ['Peanut Brittle 150g', 'pouch', 'Snacks', 4500, 7000, 6000, 2],
  ['Coconut Cookies 200g', 'box', 'Snacks', 5000, 8000, 6500, 2],
];
const money = cents => (cents / 100).toFixed(2);

export async function seedTestData(db, { adminUsername = 'admin', adminPassword, now = new Date() } = {}) {
  const name = username(adminUsername);
  return db.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(709513)`;
    if (await tx.accountAudit.findFirst({ where: { action: marker } })) return { skipped: true };
    let admin = await tx.user.findUnique({ where: { username: name } });
    if (admin && (admin.role !== 'ADMIN' || !admin.isActive || admin.branchId || admin.supplierId)) throw new Error('The selected username must be an active, unrestricted Admin.');
    if (!admin) {
      if (await tx.user.count({ where: { role: 'ADMIN' } })) throw new Error('Set SEED_ADMIN_USERNAME to an existing Admin username.');
      admin = await tx.user.create({ data: { username: name, fullName: 'Store Administrator', role: 'ADMIN', passwordHash: await hashPassword(adminPassword) } });
    }
    const suppliers = [];
    for (const [index, supplierName] of ['Test Grocery Supply', 'Test Beverage Supply', 'Test Local Snacks'].entries()) {
      suppliers.push(await tx.supplier.create({ data: { code: `TEST-SUP-${index + 1}`, name: supplierName, terms: index === 2 ? 'CONS' : 'COD' } }));
    }
    const catalog = [];
    for (const [index, [itemName, uom, department, cost, retail, wholesale, supplierIndex]] of products.entries()) {
      catalog.push(await tx.product.create({ data: {
        barcode: `200000000${String(index + 1).padStart(4, '0')}`, itemCode: `TEST-SKU-${index + 1}`, itemName, uom, department,
        retailPrice: money(retail), wholesalePrice: money(wholesale), unitCost: money(cost),
        supplierId: suppliers[supplierIndex].id, minStockAlert: 10, isSeniorEligible: false,
      } }));
    }
    const date = new Date(`${now.toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' })}T04:00:00Z`);
    const result = [];
    for (const [branchIndex, branchName] of ['Main Branch', 'Downtown Branch', 'Market Branch'].entries()) {
      const branch = await tx.branch.create({ data: { code: `TEST-BR-${branchIndex + 1}`, name: branchName } });
      const sold = Array(products.length).fill(0);
      let branchTotal = 0;
      for (const [dayIndex, daysAgo] of [0, 1, 7, 30].entries()) {
        const createdAt = new Date(date.getTime() - daysAgo * 86400_000);
        const wholesale = dayIndex % 2 === 1;
        const paymentMethod = dayIndex % 2 === 0 ? 'CASH' : 'GCASH';
        const items = [];
        let total = 0;
        for (const productIndex of [dayIndex, dayIndex + 4, dayIndex + 8]) {
          const product = catalog[productIndex];
          const qty = (branchIndex + 1) * (wholesale ? 6 : 2);
          const unitPrice = products[productIndex][wholesale ? 5 : 4];
          const amount = qty * unitPrice;
          total += amount;
          sold[productIndex] += qty;
          items.push({ productId: product.id, barcode: product.barcode, description: product.itemName, uom: product.uom, qty,
            unitCost: product.unitCost, unitPrice: money(unitPrice), amount: money(amount) });
        }
        // Test fixture assumes VAT-inclusive prices; it is not a tax registration or official reading.
        const net = Math.round(total / 1.12);
        const vat = total - net;
        const shift = await tx.shift.create({ data: {
          branchId: branch.id, cashierId: admin.id, approvedById: admin.id, status: 'CLOSED',
          openedAt: new Date(createdAt.getTime() - 3600_000), closedAt: new Date(createdAt.getTime() + 3600_000),
          openingFund: '1000.00', expectedCash: money(100000 + (paymentMethod === 'CASH' ? total : 0)),
          actualCashCount: money(100000 + (paymentMethod === 'CASH' ? total : 0)), cashDiscrepancy: 0,
          grossSales: money(total), netSales: money(total), vatAmount: money(vat),
        } });
        await tx.order.create({ data: {
          orderNumber: `TEST-SEED-B${branchIndex + 1}-${dayIndex + 1}`, branchId: branch.id, shiftId: shift.id, cashierId: admin.id,
          createdAt, status: 'COMPLETED', pricingTier: wholesale ? 'WHOLESALE' : 'RETAIL', customerName: 'Seed test sale',
          subtotal: money(total), totalAmount: money(total), amountTendered: money(total),
          vatableSales: money(net), vatAmount: money(vat), paymentMethod,
          paymentRefNo: paymentMethod === 'GCASH' ? `TEST-B${branchIndex + 1}-${dayIndex + 1}` : null,
          items: { create: items },
        } });
        branchTotal += total;
      }
      for (const [index, product] of catalog.entries()) {
        const beginningQty = 100 + branchIndex * 50;
        await tx.inventoryBalance.create({ data: { branchId: branch.id, productId: product.id, beginningQty, currentStock: beginningQty - sold[index] } });
      }
      result.push({ branch: branch.name, orders: 4, sales: money(branchTotal) });
    }
    await tx.accountAudit.create({ data: { actorId: admin.id, targetId: admin.id, action: marker } });
    return { skipped: false, adminUsername: name, products: catalog.length, branches: result, supplierAccounts: 0 };
  }, { timeout: 60000 });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  config({ path: ['.env.local', '.env'], quiet: true });
  if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL first.');
  if (process.env.NODE_ENV === 'production') throw new Error('This seed is for development and testing only.');
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  try { console.log(JSON.stringify(await seedTestData(db, { adminUsername: process.env.SEED_ADMIN_USERNAME, adminPassword: process.env.SEED_ADMIN_PASSWORD }), null, 2)); }
  catch (error) { console.error(error?.code ? 'Seed failed; existing conflicting records were not overwritten. Check migrations and reserved TEST codes.' : error.message); process.exitCode = 1; }
  finally { await db.$disconnect(); }
}
