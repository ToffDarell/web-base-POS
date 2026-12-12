import { supplierFields, supplierVisibleBranches } from './supplier-policy';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { database } from './db';
import type { currentAccount } from './accounts';

export async function listProductCategories(): Promise<{ id: string; name: string }[]> {
  const db = database();
  return db.$queryRaw<{ id: string; name: string }[]>`
    SELECT "id", "name" FROM "ProductCategory"
    WHERE "isActive" = true
    ORDER BY "name" ASC
  `;
}

export async function upsertProductCategory(rawName: string): Promise<{ id: string; name: string; created: boolean }> {
  const db = database();
  const name = rawName.trim().replace(/\s+/g, ' ');
  const existing = await db.$queryRaw<{ id: string; name: string; isActive: boolean }[]>`
    SELECT "id", "name", "isActive" FROM "ProductCategory"
    WHERE LOWER("name") = LOWER(${name})
    LIMIT 1
  `;
  if (existing[0]) {
    if (!existing[0].isActive) {
      await db.$executeRaw`
        UPDATE "ProductCategory" SET "isActive" = true WHERE "id" = ${existing[0].id}
      `;
    }
    return { id: existing[0].id, name: existing[0].name, created: false };
  }
  const id = `cat_${randomUUID().replace(/-/g, '').slice(0, 20)}`;
  await db.$executeRaw`
    INSERT INTO "ProductCategory" ("id", "name", "isActive", "createdAt")
    VALUES (${id}, ${name}, true, CURRENT_TIMESTAMP)
  `;
  return { id, name, created: true };
}
import type {
  BranchInfo,
  ProductMasterRecord,
  PulloutRecord,
  ReceivingDeliveryRecord,
  SalesInvoiceRecord,
  SupplierRecord
} from '../app/lib/pasarabu-data';
import type { BranchInventory } from '../app/lib/inventory';

type AuthedUser = NonNullable<Awaited<ReturnType<typeof currentAccount>>>;

function toNum(val: unknown): number {
  if (val == null) return 0;
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

function manilaDateOnly(date: Date): string {
  return date.toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
}

function manilaDateTime(date: Date): string {
  return date.toLocaleString('en-PH', {
    timeZone: 'Asia/Manila',
    month: '2-digit',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export interface OperationsBootstrapPayload {
  branches: BranchInfo[];
  suppliers: SupplierRecord[];
  categories: string[];
  branchInventory: BranchInventory;
  invoices: SalesInvoiceRecord[];
  receivings: ReceivingDeliveryRecord[];
  pullouts: PulloutRecord[];
}

export async function loadOperationsBootstrap(user: AuthedUser): Promise<OperationsBootstrapPayload> {
  const db = database();

  const { branchWhere, supplierWhere } = await operationsScope(user);

  const productWhere =
    user.role === 'SUPPLIER'
      ? { supplierId: user.supplierId!, isActive: true }
      : { isActive: true, supplier: supplierWhere };

  const [dbBranches, dbSuppliers, dbProducts, dbCategories] = await Promise.all([
    db.branch.findMany({ where: branchWhere, orderBy: [{ createdAt: 'asc' }, { code: 'asc' }] }),
    db.supplier.findMany({ where: supplierWhere, include: { branches: true }, orderBy: { code: 'asc' } }),
    db.product.findMany({
      where: productWhere,
      include: { supplier: true },
      orderBy: { itemName: 'asc' }
    }),
    listProductCategories()
  ]);

  const allowedBranchIds = dbBranches.map((b) => b.id);
  const allowedProductIds = dbProducts.map((p) => p.id);

  const [dbBalances, dbOrders, dbReceivings, dbPullouts] = await Promise.all([
    db.inventoryBalance.findMany({
      where: {
        branchId: { in: allowedBranchIds },
        productId: { in: allowedProductIds }
      }
    }),
    user.role === 'SUPPLIER'
      ? Promise.resolve([])
      : db.order.findMany({
          where: { branchId: { in: allowedBranchIds } },
          include: {
            cashier: { select: { username: true, fullName: true } },
            supervisor: { select: { username: true, fullName: true } },
            items: {
              include: {
                product: {
                  select: { department: true, supplier: { select: { name: true } } }
                }
              }
            }
          },
          orderBy: { createdAt: 'desc' },
          take: 500
        }),
    db.receivingDelivery.findMany({
      where: {
        branchId: { in: allowedBranchIds },
        ...(user.role === 'SUPPLIER' ? { supplierId: user.supplierId! } : {})
      },
      include: {
        branch: { select: { code: true } },
        supplier: { select: { code: true, name: true, terms: true } },
        receivedBy: { select: { username: true } },
        items: { include: { product: { select: { barcode: true, itemName: true, uom: true } } } }
      },
      orderBy: { receivedAt: 'desc' },
      take: 300
    }),
    db.pullout.findMany({
      where: {
        branchId: { in: allowedBranchIds },
        ...(user.role === 'SUPPLIER' ? { supplierId: user.supplierId! } : {})
      },
      include: {
        supplier: { select: { code: true, name: true } },
        items: { include: { product: { select: { barcode: true, itemName: true, uom: true } } } }
      },
      orderBy: { createdAt: 'desc' },
      take: 300
    })
  ]);

  // For suppliers, aggregate sold qty per (branchId, productId) without exposing customer orders
  const soldQtyMap = new Map<string, number>();
  if (user.role === 'SUPPLIER') {
    const supplierOrderItems = await db.orderItem.findMany({
      where: {
        productId: { in: allowedProductIds },
        order: { status: 'COMPLETED', branchId: { in: allowedBranchIds } }
      },
      select: { productId: true, qty: true, baseQty: true, order: { select: { branchId: true } } }
    });
    for (const item of supplierOrderItems) {
      const k = `${item.order.branchId}:${item.productId}`;
      soldQtyMap.set(k, (soldQtyMap.get(k) ?? 0) + toNum(item.baseQty ?? item.qty));
    }
  } else {
    for (const order of dbOrders) {
      if (order.status !== 'COMPLETED') continue;
      for (const item of order.items) {
        const k = `${order.branchId}:${item.productId}`;
        soldQtyMap.set(k, (soldQtyMap.get(k) ?? 0) + toNum(item.baseQty ?? item.qty));
      }
    }
  }

  const deliveredQtyMap = new Map<string, number>();
  for (const rec of dbReceivings) {
    for (const item of rec.items) {
      const k = `${rec.branchId}:${item.productId}`;
      deliveredQtyMap.set(k, (deliveredQtyMap.get(k) ?? 0) + toNum(item.qtyReceived));
    }
  }

  const pulloutQtyMap = new Map<string, number>();
  for (const po of dbPullouts) {
    for (const item of po.items) {
      const k = `${po.branchId}:${item.productId}`;
      pulloutQtyMap.set(k, (pulloutQtyMap.get(k) ?? 0) + toNum(item.qty));
    }
  }

  const balanceMap = new Map<string, (typeof dbBalances)[number]>();
  for (const b of dbBalances) {
    balanceMap.set(`${b.branchId}:${b.productId}`, b);
  }

  const branches: BranchInfo[] = dbBranches.map((b, idx) => ({
    id: b.id,
    code: b.code,
    name: b.name,
    shortName: b.name,
    address: b.address || 'Registered Store Branch',
    tinNo: b.tinNo || '000-000-000-000',
    minNo: b.minNo || `MIN-${String(idx + 1).padStart(4, '0')}`,
    permitNo: b.permitNo || 'PENDING-BIR-PERMIT',
    shiftNo: 'LIVE SHIFT',
    registerNo: `COUNTER-0${idx + 1}`
  }));

  const suppliers: SupplierRecord[] = dbSuppliers.map((s) => ({
    id: s.id,
    code: s.code,
    name: s.name,
    tinNo: s.tinNo || '—',
    terms: s.terms,
    ...supplierFields(s),
    contactPerson: s.contactPerson || '—',
    phone: s.phone || '—',
    email: s.email || '—',
    address: s.address || '—',
    bankDetails: s.terms === 'CONS' ? 'Consignment payout' : 'Outright purchase',
    cutoffSchedule: s.paymentTiming === 'NET_DAYS' ? `Net ${s.paymentNetDays} days` : s.paymentTiming === 'CUSTOM' ? s.paymentTermsNote || 'Custom' : s.paymentTiming.replaceAll('_', ' '),
    isActive: s.isActive
  }));

  const branchInventory: BranchInventory = {};
  for (const branch of dbBranches) {
    branchInventory[branch.id] = dbProducts.map((p): ProductMasterRecord => {
      const key = `${branch.id}:${p.id}`;
      const bal = balanceMap.get(key);
      const beginningQty = bal ? toNum(bal.beginningQty) : 0;
      const currentStock = bal ? toNum(bal.currentStock) : 0;
      const deliveriesQty = deliveredQtyMap.get(key) ?? 0;
      const salesQty = soldQtyMap.get(key) ?? 0;
      const pulloutQty = pulloutQtyMap.get(key) ?? 0;
      // Ensure computeEndingBalance(p) always equals authoritative DB currentStock
      const expectedFromMovements = beginningQty + deliveriesQty - salesQty - pulloutQty;
      const adjustmentQty = Math.round((currentStock - expectedFromMovements) * 100) / 100;

      const unitCost = toNum(p.unitCost);
      const retailPrice = toNum(p.retailPrice);
      const wholesalePrice = p.wholesalePrice != null ? toNum(p.wholesalePrice) : retailPrice;
      const specialPrice = p.specialPrice != null ? toNum(p.specialPrice) : wholesalePrice;
      const markupPercent =
        p.markupPercent != null
          ? toNum(p.markupPercent)
          : unitCost > 0
            ? Math.round(((retailPrice - unitCost) / unitCost) * 10000) / 100
            : 0;

      return {
        id: p.id,
        barcode: p.barcode,
        itemCode: p.itemCode || p.barcode,
        stickerName: p.stickerName || p.itemName.slice(0, 24),
        itemName: p.itemName,
        genericName: p.genericName || p.department || 'General',
        uom: p.uom,
        restockUom: p.restockUom || p.uom,
        department: p.department || 'General',
        division: p.division || 'Retail & Wholesale',
        brand: p.brand || p.supplier.name,
        section: p.section || p.department || 'Main',
        supplierId: p.supplierId,
        supplierCode: p.supplier.code,
        supplierName: p.supplier.name,
        supplierTerms: p.supplier.terms,
        unitCost,
        retailPrice,
        wholesalePrice,
        wholesaleDiscount: toNum(p.wholesaleDiscount),
        specialPrice,
        packPrice: p.packPrice != null ? toNum(p.packPrice) : undefined,
        markupPercent,
        beginningQty,
        deliveriesQty,
        salesQty,
        pulloutQty,
        returnQty: 0,
        adjustmentQty,
        lastPhysicalCount: bal?.lastPhysicalCount != null ? toNum(bal.lastPhysicalCount) : undefined,
        minStockAlert: p.minStockAlert,
        qtyPerBox: p.qtyPerBox ?? 1,
        vatTag: 'V',
        isSeniorEligible: p.isSeniorEligible,
        isScaleTag: p.isScaleTag,
        isPharmaTag: false,
        isSerialTag: false,
        isActive: p.isActive,
        lastModified: manilaDateOnly(p.updatedAt)
      };
    });
  }

  const invoices: SalesInvoiceRecord[] = dbOrders.map((o) => {
    const status: SalesInvoiceRecord['status'] =
      o.status === 'VOIDED' ? 'VOIDED' : o.status === 'RETURNED' ? 'RETURNED' : 'COMPLETED';
    const pricingTier: SalesInvoiceRecord['pricingTier'] =
      o.pricingTier === 'RETAIL' ? 'RETAIL' : o.pricingTier === 'SPECIAL' ? 'SPECIAL' : 'WHOLESALE';
    const discountType: SalesInvoiceRecord['discountType'] =
      o.discountType === 'SENIOR'
        ? 'SENIOR'
        : o.discountType === 'PWD'
          ? 'PWD'
          : o.discountType === 'REGULAR' || o.discountType === 'LINE_ITEM'
            ? 'REGULAR'
            : 'NONE';

    return {
      branchId: o.branchId,
      id: o.id,
      siNumber: o.invoiceNumber || o.orderNumber,
      transNumber: o.orderNumber,
      createdAt: manilaDateTime(o.createdAt),
      dateOnly: manilaDateOnly(o.createdAt),
      customerName: o.customerName || 'WALK-IN',
      cashierName: o.cashier.username,
      pricingTier,
      paymentMethod: o.paymentMethod,
      paymentRef: o.paymentRefNo || undefined,
      grossAmount: toNum(o.subtotal),
      discountType,
      scPwdId: o.scPwdIdNumber || undefined,
      discountAmount: toNum(o.discountAmount),
      vatableSales: toNum(o.vatableSales),
      vatExemptSales: toNum(o.vatExemptSales),
      vatAmount: toNum(o.vatAmount),
      netAmount: toNum(o.totalAmount),
      amountTendered: toNum(o.amountTendered),
      changeAmount: toNum(o.changeAmount),
      status,
      shiftId: o.shiftId,
      supervisorVoidBy: o.supervisor?.fullName || o.supervisor?.username,
      voidReason: o.voidReason || undefined,
      voidedAt: o.voidedAt ? manilaDateTime(o.voidedAt) : undefined,
      isVatExemptOverride: o.isVatExemptOverride,
      vatOverrideReason: o.vatOverrideReason || undefined,
      agentName: o.agentName || undefined,
      items: o.items.map((item) => ({
        productId: item.productId,
        barcode: item.barcode,
        itemName: item.description,
        department: item.product.department || 'General',
        supplierName: item.product.supplier.name,
        qty: toNum(item.qty),
        uom: item.uom,
        unitPrice: toNum(item.unitPrice),
        originalUnitPrice: item.originalUnitPrice != null ? toNum(item.originalUnitPrice) : undefined,
        isPriceOverridden: item.isPriceOverridden,
        priceOverrideReason: item.priceOverrideReason || undefined,
        isVatExempt: item.isVatExempt,
        unitCost: toNum(item.unitCost),
        lineTotal: toNum(item.amount)
      }))
    };
  });

  const receivings: ReceivingDeliveryRecord[] = dbReceivings.map((rec) => ({
    id: rec.id,
    drNumber: rec.drNumber,
    poNumber: rec.poNumber || '—',
    receivedAt: rec.receivedAt.toISOString(),
    supplierCode: rec.supplier.code,
    supplierName: rec.supplier.name,
    supplierTerms: rec.supplier.terms,
    receivedBy: rec.receivedBy.username,
    branchCode: rec.branch.code,
    itemsCount: rec.items.length,
    totalQty: rec.items.reduce((sum, i) => sum + toNum(i.qtyReceived), 0),
    totalCost: toNum(rec.totalCost),
    status: 'VERIFIED',
    notes: rec.notes || '',
    lines: rec.items.map((i) => ({
      barcode: i.product.barcode,
      itemName: i.product.itemName,
      qty: toNum(i.qtyReceived),
      uom: i.product.uom,
      unitCost: toNum(i.costPerUnit),
      lineTotal: toNum(i.totalCost)
    }))
  }));

  const pullouts: PulloutRecord[] = dbPullouts.flatMap((po) =>
    po.items.map((item) => ({
      branchId: po.branchId,
      id: `${po.id}-${item.id}`,
      pulloutNumber: po.pulloutNumber,
      createdAt: manilaDateTime(po.createdAt),
      supplierCode: po.supplier.code,
      supplierName: po.supplier.name,
      barcode: item.product.barcode,
      itemName: item.product.itemName,
      uom: item.product.uom,
      qty: toNum(item.qty),
      unitCost: toNum(item.costPerUnit),
      totalCost: toNum(item.totalCost),
      reason: po.reason,
      notes: po.notes || '',
      loggedBy: 'STAFF',
      status: 'DEDUCTED' as const
    }))
  );

  const categorySet = new Map<string, string>();
  for (const cat of dbCategories) {
    const trimmed = cat.name.trim();
    if (trimmed) categorySet.set(trimmed.toLowerCase(), trimmed);
  }
  for (const p of dbProducts) {
    const trimmed = (p.department || '').trim();
    if (trimmed && !categorySet.has(trimmed.toLowerCase())) {
      categorySet.set(trimmed.toLowerCase(), trimmed);
    }
  }
  const categories = [...categorySet.values()].sort((a, b) => a.localeCompare(b));

  return {
    branches,
    suppliers,
    categories,
    branchInventory,
    invoices,
    receivings,
    pullouts
  };
}

export async function operationsScope(user: AuthedUser) {
  const db = database();
  let branchWhere: Prisma.BranchWhereInput = { isActive: true };
  let supplierWhere: Prisma.SupplierWhereInput = { isActive: true };
  if (user.role === 'SUPPLIER') {
    const supplier = await db.supplier.findUnique({ where: { id: user.supplierId! } });
    branchWhere = supplierVisibleBranches(user.supplierId!, supplier?.branchScope === 'ALL_BRANCHES');
    supplierWhere = { id: user.supplierId!, isActive: true };
  } else if (user.role === 'MANAGER' || user.role === 'CASHIER') {
    const branchId = user.branchId!;
    branchWhere = { id: branchId, isActive: true };
    supplierWhere = { isActive: true, OR: [
      { branchScope: 'ALL_BRANCHES' }, { branches: { some: { branchId } } },
      { receivings: { some: { branchId } } }, { pullouts: { some: { branchId } } },
      { settlements: { some: { branchId } } },
      { products: { some: { OR: [
        { inventoryBalances: { some: { branchId, OR: [{ currentStock: { not: 0 } }, { beginningQty: { not: 0 } }, { lastPhysicalCount: { not: null } }] } } },
        { orderItems: { some: { order: { branchId } } } },
      ] } } },
    ] };
  }
  return { branchWhere, supplierWhere };
}

export async function loadAccountScopes(user: AuthedUser) {
  const { branchWhere, supplierWhere } = await operationsScope(user);
  const [branches, suppliers] = await Promise.all([
    database().branch.findMany({ where: branchWhere, select: { id: true, code: true, name: true, isActive: true }, orderBy: { code: 'asc' } }),
    database().supplier.findMany({ where: supplierWhere, include: { branches: true }, orderBy: { code: 'asc' } }),
  ]);
  return { branches, suppliers: suppliers.map(s => ({ id: s.id, code: s.code, name: s.name, terms: s.terms, ...supplierFields(s) })) };
}
