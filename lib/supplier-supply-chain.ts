import type { Prisma, SupplierPaymentMethod, SupplierPaymentTiming } from '@prisma/client';
import { database } from './db';
import { upsertProductCategory } from './operations-db';
import type { currentAccount } from './accounts';
import type {
  ExpiringBatchRecord,
  SupplierCatalogItemRecord,
  SupplierPayableRecord
} from '@/app/lib/restock-types';

type AuthedUser = NonNullable<Awaited<ReturnType<typeof currentAccount>>>;

function fail(message: string, status: number): never {
  throw Object.assign(new Error(message), { status });
}

function toNum(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function shortDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function daysBetween(target: Date, now = new Date()): number {
  const startOfNow = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const startOfTarget = Date.UTC(
    target.getUTCFullYear(),
    target.getUTCMonth(),
    target.getUTCDate()
  );
  return Math.round((startOfTarget - startOfNow) / 86_400_000);
}

export function computePayableDueDate(
  receivedAt: Date,
  paymentTiming: SupplierPaymentTiming,
  paymentNetDays: number | null,
  paymentTermsNote: string | null
): { dueDate: Date; termsLabel: string } {
  const base = new Date(receivedAt.getTime());
  switch (paymentTiming) {
    case 'ON_DELIVERY':
      return { dueDate: base, termsLabel: 'Upon delivery' };
    case 'NET_DAYS': {
      const days = paymentNetDays && paymentNetDays > 0 ? paymentNetDays : 30;
      base.setUTCDate(base.getUTCDate() + days);
      return { dueDate: base, termsLabel: `Net ${days} days` };
    }
    case 'WEEKLY': {
      const days = paymentNetDays && paymentNetDays > 0 ? paymentNetDays : 7;
      base.setUTCDate(base.getUTCDate() + days);
      return { dueDate: base, termsLabel: 'Weekly cutoff' };
    }
    case 'BI_MONTHLY': {
      const day = base.getUTCDate();
      if (day <= 15) {
        base.setUTCDate(15);
      } else {
        base.setUTCMonth(base.getUTCMonth() + 1, 0);
      }
      return { dueDate: base, termsLabel: '15th & 30th cutoff' };
    }
    case 'PDC': {
      const days = paymentNetDays && paymentNetDays > 0 ? paymentNetDays : 30;
      base.setUTCDate(base.getUTCDate() + days);
      return { dueDate: base, termsLabel: `PDC (${days} days)` };
    }
    case 'CUSTOM': {
      const days = paymentNetDays && paymentNetDays > 0 ? paymentNetDays : 15;
      base.setUTCDate(base.getUTCDate() + days);
      const label = paymentTermsNote?.trim()
        ? paymentTermsNote.trim().slice(0, 60)
        : 'Custom agreement';
      return { dueDate: base, termsLabel: label };
    }
  }
}

export async function createPayableForReceivingTx(
  tx: Prisma.TransactionClient,
  params: {
    receivingId: string;
    drNumber: string;
    branchId: string;
    supplierId: string;
    totalCost: number;
    receivedAt?: Date;
  }
) {
  if (params.totalCost <= 0) return null;
  const supplier = await tx.supplier.findUnique({
    where: { id: params.supplierId },
    select: {
      paymentTiming: true,
      paymentNetDays: true,
      paymentTermsNote: true
    }
  });
  if (!supplier) return null;

  const receivedAt = params.receivedAt ?? new Date();
  const { dueDate, termsLabel } = computePayableDueDate(
    receivedAt,
    supplier.paymentTiming,
    supplier.paymentNetDays,
    supplier.paymentTermsNote
  );

  const now = new Date();
  const ym = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const billNumber = `AP-${ym}-${Date.now().toString().slice(-4)}${Math.floor(10 + Math.random() * 89)}`;

  return tx.supplierPayable.create({
    data: {
      billNumber,
      receivingId: params.receivingId,
      branchId: params.branchId,
      supplierId: params.supplierId,
      amountDue: params.totalCost.toFixed(2),
      amountPaid: '0.00',
      dueDate,
      termsLabel,
      status: 'UNPAID',
      notes: `Auto-generated from ${params.drNumber}`
    }
  });
}

export async function loadSupplierSupplyChainExtras(user: AuthedUser): Promise<{
  catalogItems: SupplierCatalogItemRecord[];
  expiringBatches: ExpiringBatchRecord[];
  payables: SupplierPayableRecord[];
}> {
  if (user.role === 'CASHIER') {
    return { catalogItems: [], expiringBatches: [], payables: [] };
  }

  const db = database();

  const catalogWhere =
    user.role === 'SUPPLIER' ? { supplierId: user.supplierId! } : {};

  const payableWhere =
    user.role === 'SUPPLIER'
      ? { supplierId: user.supplierId! }
      : user.role === 'MANAGER'
        ? { branchId: user.branchId! }
        : {};

  const expiryReceivingWhere =
    user.role === 'SUPPLIER'
      ? { supplierId: user.supplierId! }
      : user.role === 'MANAGER'
        ? { branchId: user.branchId! }
        : {};

  const [dbCatalog, dbPayables, dbExpiringItems] = await Promise.all([
    db.supplierCatalogItem.findMany({
      where: catalogWhere,
      include: {
        supplier: { select: { code: true, name: true } },
        product: { select: { barcode: true } }
      },
      orderBy: [{ approvalStatus: 'asc' }, { updatedAt: 'desc' }],
      take: 300
    }),
    db.supplierPayable.findMany({
      where: payableWhere,
      include: {
        branch: { select: { name: true } },
        supplier: { select: { code: true, name: true } },
        receiving: { select: { drNumber: true } },
        payments: {
          include: { recordedBy: { select: { fullName: true, username: true } } },
          orderBy: { paidAt: 'desc' }
        }
      },
      orderBy: [{ status: 'asc' }, { dueDate: 'asc' }],
      take: 200
    }),
    db.receivingItem.findMany({
      where: {
        expiryDate: { not: null },
        receiving: expiryReceivingWhere
      },
      include: {
        product: {
          select: {
            id: true,
            barcode: true,
            itemName: true,
            uom: true,
            inventoryBalances: { select: { branchId: true, currentStock: true } }
          }
        },
        receiving: {
          select: {
            id: true,
            drNumber: true,
            receivedAt: true,
            branchId: true,
            supplierId: true,
            branch: { select: { name: true } },
            supplier: { select: { code: true, name: true } }
          }
        }
      },
      orderBy: { expiryDate: 'asc' },
      take: 200
    })
  ]);

  const now = new Date();

  const catalogItems: SupplierCatalogItemRecord[] = dbCatalog.map((item) => ({
    id: item.id,
    supplierId: item.supplierId,
    supplierCode: item.supplier.code,
    supplierName: item.supplier.name,
    productId: item.productId,
    productBarcode: item.product?.barcode ?? null,
    name: item.name,
    category: item.category,
    uom: item.uom,
    supplierCost: toNum(item.supplierCost),
    availableQty: toNum(item.availableQty),
    availability: item.availability,
    minOrderQty: toNum(item.minOrderQty),
    notes: item.notes || '',
    approvalStatus: item.approvalStatus,
    rejectionReason: item.rejectionReason,
    updatedAt: item.updatedAt.toISOString()
  }));

  const payables: SupplierPayableRecord[] = dbPayables.map((p) => {
    const due = toNum(p.amountDue);
    const paid = toNum(p.amountPaid);
    const balance = Math.max(0, Math.round((due - paid) * 100) / 100);
    const daysLeft = daysBetween(p.dueDate, now);
    return {
      id: p.id,
      billNumber: p.billNumber,
      drNumber: p.receiving?.drNumber ?? null,
      receivingId: p.receivingId,
      branchId: p.branchId,
      branchName: p.branch.name,
      supplierId: p.supplierId,
      supplierCode: p.supplier.code,
      supplierName: p.supplier.name,
      amountDue: due,
      amountPaid: paid,
      balanceDue: balance,
      dueDate: shortDate(p.dueDate),
      daysUntilDue: daysLeft,
      isOverdue: p.status !== 'PAID' && daysLeft < 0,
      termsLabel: p.termsLabel,
      status: p.status,
      notes: p.notes || '',
      createdAt: p.createdAt.toISOString(),
      payments: p.payments.map((pay) => ({
        id: pay.id,
        amount: toNum(pay.amount),
        method: pay.method,
        referenceNo: pay.referenceNo,
        notes: pay.notes || '',
        proofImageUrl: pay.proofImageUrl ?? null,
        proofFileName: pay.proofFileName ?? null,
        paidAt: pay.paidAt.toISOString(),
        recordedBy: pay.recordedBy.fullName || pay.recordedBy.username
      }))
    };
  });

  const expiringBatches: ExpiringBatchRecord[] = dbExpiringItems
    .filter((i) => i.expiryDate !== null)
    .map((i) => {
      const exp = i.expiryDate!;
      const daysLeft = daysBetween(exp, now);
      const urgency =
        daysLeft < 0
          ? 'EXPIRED'
          : daysLeft <= 7
            ? 'EXPIRING_7D'
            : daysLeft <= 30
              ? 'EXPIRING_30D'
              : 'OK';
      const balRow = i.product.inventoryBalances.find(
        (b) => b.branchId === i.receiving.branchId
      );
      return {
        id: i.id,
        receivingId: i.receiving.id,
        drNumber: i.receiving.drNumber,
        receivedAt: shortDate(i.receiving.receivedAt),
        branchId: i.receiving.branchId,
        branchName: i.receiving.branch.name,
        supplierId: i.receiving.supplierId,
        supplierCode: i.receiving.supplier.code,
        supplierName: i.receiving.supplier.name,
        productId: i.product.id,
        barcode: i.product.barcode,
        itemName: i.product.itemName,
        uom: i.product.uom,
        qtyReceived: toNum(i.qtyReceived),
        currentBranchStock: balRow ? toNum(balRow.currentStock) : 0,
        batchNo: i.batchNo,
        expiryDate: shortDate(exp),
        daysUntilExpiry: daysLeft,
        urgency
      };
    });

  return { catalogItems, expiringBatches, payables };
}

export async function upsertSupplierCatalogItem(
  user: AuthedUser,
  data: Record<string, unknown>,
  existingId?: string
) {
  if (user.role !== 'SUPPLIER' || !user.supplierId) {
    fail('Sign in with a Supplier account to manage supplier catalog offerings.', 403);
  }

  const db = database();
  const productId =
    typeof data.productId === 'string' && data.productId.trim() ? data.productId.trim() : null;
  const availableQty = Math.max(0, Number(data.availableQty ?? 0));
  if (!Number.isFinite(availableQty)) fail('Available quantity must be a valid number.', 400);

  const rawAvail = String(data.availability || '').toUpperCase();
  const availability: 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK' =
    rawAvail === 'OUT_OF_STOCK'
      ? 'OUT_OF_STOCK'
      : rawAvail === 'LOW_STOCK'
        ? 'LOW_STOCK'
        : availableQty <= 0
          ? 'OUT_OF_STOCK'
          : 'IN_STOCK';

  const minOrderQty = Math.max(1, Number(data.minOrderQty ?? 1));
  const notes =
    typeof data.notes === 'string' && data.notes.trim() ? data.notes.trim().slice(0, 500) : null;

  // Update existing catalog entry (or availability on a linked product)
  if (existingId) {
    const existing = await db.supplierCatalogItem.findUnique({ where: { id: existingId } });
    if (!existing || existing.supplierId !== user.supplierId) {
      fail('Catalog item not found.', 404);
    }
    const cost =
      data.supplierCost !== undefined ? Number(data.supplierCost) : toNum(existing.supplierCost);
    if (!Number.isFinite(cost) || cost < 0) fail('Enter a valid supplier cost.', 400);

    const updated = await db.supplierCatalogItem.update({
      where: { id: existing.id },
      data: {
        name:
          typeof data.name === 'string' && data.name.trim() && existing.approvalStatus !== 'APPROVED'
            ? data.name.trim().slice(0, 120)
            : existing.name,
        category:
          typeof data.category === 'string' && data.category.trim()
            ? data.category.trim().slice(0, 60)
            : existing.category,
        uom:
          typeof data.uom === 'string' && data.uom.trim()
            ? data.uom.trim().slice(0, 24)
            : existing.uom,
        supplierCost: cost.toFixed(2),
        availableQty,
        availability,
        minOrderQty: Number.isFinite(minOrderQty) ? minOrderQty : 1,
        notes,
        ...(existing.approvalStatus === 'REJECTED'
          ? { approvalStatus: 'PENDING', rejectionReason: null, reviewedAt: null, reviewedById: null }
          : {})
      }
    });
    return { id: updated.id };
  }

  // Upsert availability (and optionally edit supplier-owned product details) for an ALREADY-APPROVED store product belonging to this supplier
  if (productId) {
    const product = await db.product.findFirst({
      where: { id: productId, supplierId: user.supplierId, isActive: true }
    });
    if (!product) fail('Product does not belong to your supplier account.', 404);

    const cost =
      data.supplierCost !== undefined && Number.isFinite(Number(data.supplierCost))
        ? Math.max(0, Number(data.supplierCost))
        : toNum(product.unitCost);

    const shouldUpdateProduct = data.updateProductDetails === true;
    const nextName =
      shouldUpdateProduct && typeof data.name === 'string' && data.name.trim().length >= 2
        ? data.name.trim().slice(0, 120)
        : product.itemName;
    const nextCategory =
      shouldUpdateProduct && typeof data.category === 'string' && data.category.trim()
        ? data.category.trim().slice(0, 60)
        : product.department || 'Grocery';
    const nextUom =
      shouldUpdateProduct && typeof data.uom === 'string' && data.uom.trim()
        ? data.uom.trim().slice(0, 24)
        : product.uom;
    const nextRestockUom =
      shouldUpdateProduct && typeof data.restockUom === 'string' && data.restockUom.trim()
        ? data.restockUom.trim().slice(0, 24)
        : product.restockUom || nextUom;
    const nextBrand =
      shouldUpdateProduct && typeof data.brand === 'string'
        ? data.brand.trim().slice(0, 80) || null
        : product.brand;
    const nextQtyPerBox =
      shouldUpdateProduct && data.qtyPerBox !== undefined && Number.isFinite(Number(data.qtyPerBox))
        ? Math.max(1, Math.round(Number(data.qtyPerBox)))
        : product.qtyPerBox;

    return db.$transaction(async (tx) => {
      if (shouldUpdateProduct) {
        const retail = toNum(product.retailPrice);
        const rawMarkup =
          cost > 0 ? Math.round(((retail - cost) / cost) * 10000) / 100 : 0;
        const markupPercent = Math.max(-999.99, Math.min(999.99, rawMarkup));

        await tx.product.update({
          where: { id: product.id },
          data: {
            itemName: nextName,
            stickerName: nextName.slice(0, 24),
            department: nextCategory,
            uom: nextUom,
            restockUom: nextRestockUom,
            brand: nextBrand,
            qtyPerBox: nextQtyPerBox,
            unitCost: cost.toFixed(2),
            markupPercent: markupPercent.toFixed(2)
          }
        });

        await tx.productCategory
          .upsert({
            where: { name: nextCategory },
            update: {},
            create: { name: nextCategory }
          })
          .catch(() => {});
      }

      const existingLinked = await tx.supplierCatalogItem.findFirst({
        where: { supplierId: user.supplierId!, productId: product.id }
      });

      if (existingLinked) {
        const updated = await tx.supplierCatalogItem.update({
          where: { id: existingLinked.id },
          data: {
            name: nextName,
            category: nextCategory,
            uom: nextUom,
            supplierCost: cost.toFixed(2),
            availableQty,
            availability,
            minOrderQty: Number.isFinite(minOrderQty) ? minOrderQty : 1,
            notes,
            approvalStatus: 'APPROVED'
          }
        });
        return { id: updated.id };
      }

      const created = await tx.supplierCatalogItem.create({
        data: {
          supplierId: user.supplierId!,
          productId: product.id,
          name: nextName,
          category: nextCategory,
          uom: nextUom,
          supplierCost: cost.toFixed(2),
          availableQty,
          availability,
          minOrderQty: Number.isFinite(minOrderQty) ? minOrderQty : 1,
          notes,
          approvalStatus: 'APPROVED'
        }
      });
      return { id: created.id };
    });
  }

  // Submit a BRAND-NEW product offering (PENDING Admin approval!)
  const name = typeof data.name === 'string' ? data.name.trim().slice(0, 120) : '';
  if (!name || name.length < 2) fail('Enter a product name (at least 2 characters).', 400);
  const category =
    typeof data.category === 'string' && data.category.trim()
      ? data.category.trim().slice(0, 60)
      : 'Grocery';
  const uom =
    typeof data.uom === 'string' && data.uom.trim() ? data.uom.trim().slice(0, 24) : 'pcs';
  const supplierCost = Number(data.supplierCost);
  if (!Number.isFinite(supplierCost) || supplierCost < 0) {
    fail('Enter a valid supplier cost price.', 400);
  }

  return db.$transaction(async (tx) => {
    const supplier = await tx.supplier.findUnique({
      where: { id: user.supplierId! },
      include: { branches: true }
    });
    if (!supplier || !supplier.isActive) fail('Supplier account inactive.', 403);

    const created = await tx.supplierCatalogItem.create({
      data: {
        supplierId: supplier.id,
        name,
        category,
        uom,
        supplierCost: supplierCost.toFixed(2),
        availableQty,
        availability,
        minOrderQty: Number.isFinite(minOrderQty) ? minOrderQty : 1,
        notes,
        approvalStatus: 'PENDING'
      }
    });

    const firstBranch =
      supplier.branchScope === 'SELECTED_BRANCHES' && supplier.branches.length > 0
        ? await tx.branch.findFirst({ where: { id: supplier.branches[0].branchId, isActive: true } })
        : await tx.branch.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'asc' } });

    if (firstBranch) {
      await tx.notification.create({
        data: {
          kind: 'CATALOG_SUBMITTED',
          targetRole: 'STORE',
          title: `New product offer · ${supplier.name}`,
          message: `${name} (${uom}) at ₱${supplierCost.toFixed(2)} · ${availableQty} ${uom} available — awaiting Admin approval.`,
          entityId: created.id,
          branchId: firstBranch.id,
          supplierId: supplier.id
        }
      });
    }

    return { id: created.id };
  });
}

export async function reviewSupplierCatalogItem(
  user: AuthedUser,
  catalogId: string,
  data: Record<string, unknown>
) {
  if (user.role !== 'ADMIN') {
    fail('Only Store Administrators can approve or reject supplier product offerings.', 403);
  }

  const decision = String(data.decision || '').toUpperCase();
  if (decision !== 'APPROVE' && decision !== 'REJECT') {
    fail('Decision must be APPROVE or REJECT.', 400);
  }

  const db = database();
  return db.$transaction(async (tx) => {
    const item = await tx.supplierCatalogItem.findUnique({
      where: { id: catalogId },
      include: { supplier: { include: { branches: true } } }
    });
    if (!item) fail('Catalog offering not found.', 404);
    if (item.approvalStatus !== 'PENDING') {
      fail('This product offering has already been reviewed.', 409);
    }

    const notifyBranch =
      item.supplier.branchScope === 'SELECTED_BRANCHES' && item.supplier.branches.length > 0
        ? await tx.branch.findFirst({
            where: { id: item.supplier.branches[0].branchId, isActive: true }
          })
        : await tx.branch.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'asc' } });

    if (decision === 'REJECT') {
      const reason =
        typeof data.rejectionReason === 'string' && data.rejectionReason.trim()
          ? data.rejectionReason.trim().slice(0, 400)
          : 'Not needed at this time.';
      await tx.supplierCatalogItem.update({
        where: { id: item.id },
        data: { approvalStatus: 'REJECTED', rejectionReason: reason }
      });
      if (notifyBranch) {
        await tx.notification.create({
          data: {
            kind: 'CATALOG_REVIEWED',
            targetRole: 'SUPPLIER',
            title: `Catalog offer declined · ${item.name}`,
            message: reason,
            entityId: item.id,
            branchId: notifyBranch.id,
            supplierId: item.supplierId
          }
        });
      }
      return { id: item.id, approvalStatus: 'REJECTED' as const };
    }

    // APPROVE -> Create live Product + InventoryBalance rows across active branches
    const retailPrice = Number(data.retailPrice);
    if (!Number.isFinite(retailPrice) || retailPrice <= 0) {
      fail('Enter a valid store retail selling price to approve this product.', 400);
    }
    const wholesalePrice =
      data.wholesalePrice !== undefined && Number.isFinite(Number(data.wholesalePrice))
        ? Number(data.wholesalePrice)
        : retailPrice;
    const minStockAlert = Math.max(0, Math.round(Number(data.minStockAlert ?? 10)));
    const unitCost = toNum(item.supplierCost);
    const rawMarkup =
      unitCost > 0 ? Math.round(((retailPrice - unitCost) / unitCost) * 10000) / 100 : 0;
    const markupPercent = Math.max(-999.99, Math.min(999.99, rawMarkup));

    let barcode =
      typeof data.barcode === 'string' && data.barcode.trim()
        ? data.barcode.trim().slice(0, 40)
        : `${item.supplier.code.replace(/[^A-Z0-9]/gi, '').slice(0, 6)}-${Date.now().toString().slice(-6)}`;

    const existingBarcode = await tx.product.findUnique({ where: { barcode } });
    if (existingBarcode) {
      barcode = `${barcode}-${Math.floor(10 + Math.random() * 89)}`;
    }

    const createdProduct = await tx.product.create({
      data: {
        barcode,
        itemCode: barcode,
        stickerName: item.name.slice(0, 24),
        itemName: item.name,
        uom: item.uom,
        department: item.category || 'Grocery',
        unitCost: unitCost.toFixed(2),
        retailPrice: retailPrice.toFixed(2),
        wholesalePrice: wholesalePrice.toFixed(2),
        wholesaleDiscount: '0.00',
        specialPrice: wholesalePrice.toFixed(2),
        markupPercent: markupPercent.toFixed(2),
        minStockAlert,
        qtyPerBox: 1,
        isSeniorEligible: true,
        isActive: true,
        supplierId: item.supplierId
      }
    });

    const activeBranches = await tx.branch.findMany({ where: { isActive: true } });
    for (const b of activeBranches) {
      await tx.inventoryBalance.create({
        data: {
          branchId: b.id,
          productId: createdProduct.id,
          beginningQty: 0,
          currentStock: 0
        }
      });
    }

    await tx.supplierCatalogItem.update({
      where: { id: item.id },
      data: {
        approvalStatus: 'APPROVED',
        productId: createdProduct.id,
        rejectionReason: null
      }
    });

    if (notifyBranch) {
      await tx.notification.create({
        data: {
          kind: 'CATALOG_REVIEWED',
          targetRole: 'SUPPLIER',
          title: `Product approved · ${item.name}`,
          message: `${item.name} (${barcode}) is now active in the store catalog.`,
          entityId: item.id,
          branchId: notifyBranch.id,
          supplierId: item.supplierId
        }
      });
    }

    if (item.category) {
      void upsertProductCategory(item.category).catch(() => undefined);
    }

    return {
      id: item.id,
      approvalStatus: 'APPROVED' as const,
      productId: createdProduct.id
    };
  });
}

const ALLOWED_PAYMENT_METHODS: SupplierPaymentMethod[] = [
  'CASH',
  'BANK_TRANSFER',
  'GCASH',
  'CHECK_PDC'
];

const MAX_PROOF_DATA_URL_LENGTH = 3_200_000; // ~2.4 MB base64 image or PDF

function sanitizeProofAttachment(data: Record<string, unknown>): {
  hasProofUpdate: boolean;
  proofImageUrl: string | null;
  proofFileName: string | null;
} {
  const hasProofUpdate = Object.prototype.hasOwnProperty.call(data, 'proofImageUrl');
  if (!hasProofUpdate) {
    return { hasProofUpdate: false, proofImageUrl: null, proofFileName: null };
  }
  const rawUrl = data.proofImageUrl;
  if (rawUrl === null || rawUrl === '') {
    return { hasProofUpdate: true, proofImageUrl: null, proofFileName: null };
  }
  if (typeof rawUrl !== 'string') {
    fail('Invalid proof of payment attachment.', 400);
  }
  const trimmed = rawUrl.trim();
  const isAllowedDataUrl =
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed) ||
    /^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/.test(trimmed);
  if (!isAllowedDataUrl) {
    fail('Proof of payment must be a PNG, JPG, WebP, GIF, or PDF file.', 400);
  }
  if (trimmed.length > MAX_PROOF_DATA_URL_LENGTH) {
    fail('Proof of payment file is too large. Please upload an image/PDF under 2 MB.', 400);
  }
  const rawName = typeof data.proofFileName === 'string' ? data.proofFileName.trim().slice(0, 160) : '';
  return {
    hasProofUpdate: true,
    proofImageUrl: trimmed,
    proofFileName: rawName || 'payment-proof'
  };
}

async function recalculatePayableTx(
  tx: Parameters<Parameters<ReturnType<typeof database>['$transaction']>[0]>[0],
  payableId: string
) {
  const payable = await tx.supplierPayable.findUnique({
    where: { id: payableId },
    include: { payments: { select: { amount: true } } }
  });
  if (!payable) fail('Payable bill not found.', 404);
  const dueCents = Math.round(toNum(payable.amountDue) * 100);
  const totalPaidCents = payable.payments.reduce(
    (sum, p) => sum + Math.round(toNum(p.amount) * 100),
    0
  );
  const nextStatus: 'UNPAID' | 'PARTIAL' | 'PAID' =
    totalPaidCents <= 0 ? 'UNPAID' : totalPaidCents >= dueCents ? 'PAID' : 'PARTIAL';

  await tx.supplierPayable.update({
    where: { id: payable.id },
    data: {
      amountPaid: (totalPaidCents / 100).toFixed(2),
      status: nextStatus
    }
  });

  return {
    payableId: payable.id,
    status: nextStatus,
    amountPaid: totalPaidCents / 100,
    balanceDue: Math.max(0, dueCents - totalPaidCents) / 100
  };
}

export async function recordSupplierPayment(
  user: AuthedUser,
  payableId: string,
  data: Record<string, unknown>
) {
  if (user.role !== 'ADMIN' && user.role !== 'MANAGER') {
    fail('Only Store Administrators or Branch Managers can record supplier payments.', 403);
  }

  const amount = Math.round(Number(data.amount) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0) {
    fail('Enter a payment amount greater than zero.', 400);
  }

  const rawMethod = String(data.method || 'CASH').toUpperCase();
  const method: SupplierPaymentMethod = ALLOWED_PAYMENT_METHODS.includes(
    rawMethod as SupplierPaymentMethod
  )
    ? (rawMethod as SupplierPaymentMethod)
    : 'CASH';
  const referenceNo =
    typeof data.referenceNo === 'string' && data.referenceNo.trim()
      ? data.referenceNo.trim().slice(0, 80)
      : null;
  const notes =
    typeof data.notes === 'string' && data.notes.trim() ? data.notes.trim().slice(0, 400) : null;
  const proof = sanitizeProofAttachment(data);

  const db = database();
  return db.$transaction(async (tx) => {
    const payable = await tx.supplierPayable.findUnique({
      where: { id: payableId },
      include: { branch: { select: { name: true } }, supplier: { select: { name: true } } }
    });
    if (!payable) fail('Payable bill not found.', 404);
    if (user.role === 'MANAGER' && payable.branchId !== user.branchId) {
      fail('You can only record payments for your assigned branch.', 403);
    }
    if (payable.status === 'PAID') fail('This bill is already fully paid.', 409);

    const dueCents = Math.round(toNum(payable.amountDue) * 100);
    const paidCents = Math.round(toNum(payable.amountPaid) * 100);
    const remainingCents = Math.max(0, dueCents - paidCents);
    const payCents = Math.round(amount * 100);
    if (payCents > remainingCents) {
      fail(
        `Payment exceeds remaining balance of ₱${(remainingCents / 100).toFixed(2)}.`,
        400
      );
    }

    await tx.supplierPayment.create({
      data: {
        payableId: payable.id,
        amount: (payCents / 100).toFixed(2),
        method,
        referenceNo,
        notes,
        proofImageUrl: proof.hasProofUpdate ? proof.proofImageUrl : null,
        proofFileName: proof.hasProofUpdate ? proof.proofFileName : null,
        recordedById: user.id
      }
    });

    const summary = await recalculatePayableTx(tx, payable.id);

    await tx.notification.create({
      data: {
        kind: 'PAYABLE_PAID',
        targetRole: 'SUPPLIER',
        title:
          summary.status === 'PAID'
            ? `Bill paid · ${payable.billNumber}`
            : `Partial payment · ${payable.billNumber}`,
        message: `₱${(payCents / 100).toLocaleString('en-PH', { minimumFractionDigits: 2 })} via ${method.replace('_', ' ')}${referenceNo ? ` (Ref: ${referenceNo})` : ''} from ${payable.branch.name}.`,
        entityId: payable.id,
        branchId: payable.branchId,
        supplierId: payable.supplierId
      }
    });

    return summary;
  });
}

export async function updateSupplierPayment(
  user: AuthedUser,
  paymentId: string,
  data: Record<string, unknown>
) {
  if (user.role !== 'ADMIN' && user.role !== 'MANAGER') {
    fail('Only Store Administrators or Branch Managers can update supplier payments.', 403);
  }

  const db = database();
  const proof = sanitizeProofAttachment(data);

  return db.$transaction(async (tx) => {
    const existing = await tx.supplierPayment.findUnique({
      where: { id: paymentId },
      include: {
        payable: {
          include: { payments: { select: { id: true, amount: true } } }
        }
      }
    });
    if (!existing) fail('Payment record not found.', 404);
    if (user.role === 'MANAGER' && existing.payable.branchId !== user.branchId) {
      fail('You can only update payments for your assigned branch.', 403);
    }

    const updateData: Record<string, unknown> = {};

    if (data.amount !== undefined) {
      if (user.role !== 'ADMIN') {
        fail('Only Store Administrators can edit a recorded payment amount.', 403);
      }
      const nextAmount = Math.round(Number(data.amount) * 100) / 100;
      if (!Number.isFinite(nextAmount) || nextAmount <= 0) {
        fail('Enter a payment amount greater than zero.', 400);
      }
      const dueCents = Math.round(toNum(existing.payable.amountDue) * 100);
      const otherPaidCents = existing.payable.payments
        .filter((p) => p.id !== existing.id)
        .reduce((sum, p) => sum + Math.round(toNum(p.amount) * 100), 0);
      const nextPayCents = Math.round(nextAmount * 100);
      const maxAllowedCents = Math.max(0, dueCents - otherPaidCents);
      if (nextPayCents > maxAllowedCents) {
        fail(
          `Edited amount exceeds bill balance. Maximum allowed for this payment is ₱${(maxAllowedCents / 100).toFixed(2)}.`,
          400
        );
      }
      updateData.amount = (nextPayCents / 100).toFixed(2);
    }

    if (data.method !== undefined) {
      const rawMethod = String(data.method || '').toUpperCase();
      if (ALLOWED_PAYMENT_METHODS.includes(rawMethod as SupplierPaymentMethod)) {
        updateData.method = rawMethod;
      }
    }

    if (data.referenceNo !== undefined) {
      updateData.referenceNo =
        typeof data.referenceNo === 'string' && data.referenceNo.trim()
          ? data.referenceNo.trim().slice(0, 80)
          : null;
    }

    if (data.notes !== undefined) {
      updateData.notes =
        typeof data.notes === 'string' && data.notes.trim()
          ? data.notes.trim().slice(0, 400)
          : null;
    }

    if (proof.hasProofUpdate) {
      updateData.proofImageUrl = proof.proofImageUrl;
      updateData.proofFileName = proof.proofFileName;
    }

    await tx.supplierPayment.update({
      where: { id: existing.id },
      data: updateData
    });

    return recalculatePayableTx(tx, existing.payableId);
  });
}

export async function deleteSupplierPayment(user: AuthedUser, paymentId: string) {
  if (user.role !== 'ADMIN') {
    fail('Only Store Administrators can cancel or delete a supplier payment.', 403);
  }

  const db = database();
  return db.$transaction(async (tx) => {
    const existing = await tx.supplierPayment.findUnique({
      where: { id: paymentId }
    });
    if (!existing) fail('Payment record not found.', 404);

    await tx.supplierPayment.delete({ where: { id: existing.id } });
    return recalculatePayableTx(tx, existing.payableId);
  });
}

export async function deleteSupplier(user: AuthedUser, supplierId: string) {
  if (user.role !== 'ADMIN') {
    fail('Only Store Administrators can delete a supplier.', 403);
  }

  const db = database();
  return db.$transaction(async (tx) => {
    const supplier = await tx.supplier.findUnique({
      where: { id: supplierId },
      select: { id: true, name: true, code: true, isActive: true }
    });
    if (!supplier || !supplier.isActive) fail('Supplier not found.', 404);

    const openBillsCount = await tx.supplierPayable.count({
      where: { supplierId: supplier.id, status: { in: ['UNPAID', 'PARTIAL'] } }
    });
    if (openBillsCount > 0) {
      fail(
        `Cannot delete ${supplier.name}: there ${openBillsCount === 1 ? 'is 1 unpaid bill' : `are ${openBillsCount} unpaid bills`} remaining. Settle or clear open bills first.`,
        409
      );
    }

    await tx.supplier.update({
      where: { id: supplier.id },
      data: { isActive: false }
    });

    return { deletedId: supplier.id, name: supplier.name };
  });
}

export async function listArchivedSuppliers(user: AuthedUser) {
  if (user.role !== 'ADMIN') {
    fail('Only Store Administrators can view archived suppliers.', 403);
  }
  const db = database();
  const rows = await db.supplier.findMany({
    where: { isActive: false },
    select: {
      id: true,
      code: true,
      name: true,
      terms: true,
      contactPerson: true,
      phone: true,
      updatedAt: true
    },
    orderBy: { updatedAt: 'desc' }
  });
  return {
    suppliers: rows.map((s) => ({
      id: s.id,
      code: s.code,
      name: s.name,
      terms: s.terms,
      contactPerson: s.contactPerson || '—',
      phone: s.phone || '—',
      archivedAt: s.updatedAt.toISOString()
    }))
  };
}

export async function restoreSupplier(user: AuthedUser, supplierId: string) {
  if (user.role !== 'ADMIN') {
    fail('Only Store Administrators can restore an archived supplier.', 403);
  }
  const db = database();
  const supplier = await db.supplier.findUnique({
    where: { id: supplierId },
    select: { id: true, name: true, isActive: true }
  });
  if (!supplier) fail('Supplier not found.', 404);
  if (supplier.isActive) return { restoredId: supplier.id, name: supplier.name };

  await db.supplier.update({
    where: { id: supplier.id },
    data: { isActive: true }
  });

  return { restoredId: supplier.id, name: supplier.name };
}
