import type { SupplierReplyCode } from '@prisma/client';
import { database } from './db';
import { requireSupplierCoverage } from './supplier-policy';
import { loadSupplierSupplyChainExtras } from './supplier-supply-chain';
import type { currentAccount } from './accounts';
import {
  SUPPLIER_REPLY_LABELS,
  type AppNotificationRecord,
  type DeliveryPlanRecord,
  type RestockAuditEventRecord,
  type RestockRequestRecord,
  type RestockSyncPayload
} from '@/app/lib/restock-types';

type AuthedUser = NonNullable<Awaited<ReturnType<typeof currentAccount>>>;

function fail(message: string, status: number): never {
  throw Object.assign(new Error(message), { status });
}

function toNum(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function parseOptionalDate(raw: unknown): Date | null {
  if (raw == null || raw === '') return null;
  if (typeof raw !== 'string') fail('Invalid date format.', 400);
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) fail('Invalid date format.', 400);
  return parsed;
}

function shortDate(d: Date | null): string | null {
  if (!d) return null;
  return d.toISOString().slice(0, 10);
}

function formatCode(prefix: string): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const suffix = `${Date.now().toString().slice(-4)}${Math.floor(10 + Math.random() * 89)}`;
  return `${prefix}-${y}${m}-${suffix}`;
}

export async function loadRestockSync(user: AuthedUser): Promise<RestockSyncPayload> {
  const db = database();

  if (user.role === 'CASHIER') {
    const dbNotifs = user.branchId
      ? await db.notification.findMany({
          where: { targetRole: 'STORE', branchId: user.branchId },
          include: {
            branch: { select: { name: true } },
            supplier: { select: { name: true } },
            reads: { where: { userId: user.id }, select: { readAt: true } }
          },
          orderBy: { createdAt: 'desc' },
          take: 40
        })
      : [];
    const notifications: AppNotificationRecord[] = dbNotifs.map((n) => ({
      id: n.id,
      kind: n.kind,
      targetRole: n.targetRole,
      title: n.title,
      message: n.message,
      entityId: n.entityId,
      createdAt: n.createdAt.toISOString(),
      branchId: n.branchId,
      branchName: n.branch.name,
      supplierId: n.supplierId,
      supplierName: n.supplier.name,
      isRead: n.reads.length > 0
    }));
    return {
      restockRequests: [],
      deliveryPlans: [],
      auditEvents: [],
      notifications,
      unreadCount: notifications.filter((n) => !n.isRead).length,
      catalogItems: [],
      expiringBatches: [],
      payables: []
    };
  }

  const requestWhere =
    user.role === 'SUPPLIER'
      ? { supplierId: user.supplierId! }
      : user.role === 'MANAGER'
        ? { branchId: user.branchId! }
        : {};

  const planWhere =
    user.role === 'SUPPLIER'
      ? { supplierId: user.supplierId! }
      : user.role === 'MANAGER'
        ? { branchId: user.branchId! }
        : {};

  const notifWhere =
    user.role === 'SUPPLIER'
      ? { targetRole: 'SUPPLIER' as const, supplierId: user.supplierId! }
      : user.role === 'MANAGER'
        ? { targetRole: 'STORE' as const, branchId: user.branchId! }
        : { targetRole: 'STORE' as const };

  const [dbRequests, dbPlans, dbNotifs, dbAudits, extras] = await Promise.all([
    db.restockRequest.findMany({
      where: requestWhere,
      include: {
        branch: { select: { code: true, name: true } },
        supplier: { select: { code: true, name: true } },
        requestedBy: { select: { fullName: true, username: true } },
        items: {
          include: {
            product: { select: { barcode: true, itemName: true, uom: true, unitCost: true } }
          }
        },
        deliveryPlans: {
          where: { status: { in: ['PLANNED', 'RECEIVED', 'CANCELLED'] } },
          include: {
            createdBy: { select: { fullName: true, username: true } },
            items: {
              include: {
                product: { select: { itemName: true, uom: true } }
              }
            },
            receiving: {
              include: {
                receivedBy: { select: { fullName: true, username: true } },
                items: { select: { productId: true, qtyReceived: true } }
              }
            }
          },
          orderBy: { createdAt: 'asc' }
        }
      },
      orderBy: { createdAt: 'desc' },
      take: 150
    }),
    db.deliveryPlan.findMany({
      where: planWhere,
      include: {
        branch: { select: { code: true, name: true } },
        supplier: { select: { code: true, name: true } },
        createdBy: { select: { fullName: true, username: true } },
        restockRequest: { select: { requestNumber: true } },
        items: {
          include: {
            product: { select: { barcode: true, itemName: true, uom: true, unitCost: true } }
          }
        }
      },
      orderBy: { createdAt: 'desc' },
      take: 150
    }),
    db.notification.findMany({
      where: notifWhere,
      include: {
        branch: { select: { name: true } },
        supplier: { select: { name: true } },
        reads: { where: { userId: user.id }, select: { readAt: true } }
      },
      orderBy: { createdAt: 'desc' },
      take: 60
    }),
    (typeof (db as unknown as { restockAuditEvent?: { findMany?: unknown } }).restockAuditEvent?.findMany === 'function'
      ? db.restockAuditEvent
          .findMany({
            where: requestWhere,
            include: {
              branch: { select: { name: true } },
              supplier: { select: { name: true } },
              restockRequest: { select: { requestNumber: true } },
              deliveryPlan: { select: { planNumber: true } },
              receiving: { select: { drNumber: true } }
            },
            orderBy: { createdAt: 'desc' },
            take: 250
          })
          .catch(() => [])
      : Promise.resolve([])),
    loadSupplierSupplyChainExtras(user)
  ]);

  const restockRequests: RestockRequestRecord[] = dbRequests.map((r) => {
    const deliveredByProduct = new Map<string, number>();
    const activePlannedByProduct = new Map<string, number>();

    for (const plan of r.deliveryPlans) {
      if (plan.status === 'RECEIVED') {
        if (plan.receiving && plan.receiving.items.length > 0) {
          for (const recItem of plan.receiving.items) {
            deliveredByProduct.set(
              recItem.productId,
              (deliveredByProduct.get(recItem.productId) ?? 0) + toNum(recItem.qtyReceived)
            );
          }
        } else {
          for (const pItem of plan.items) {
            deliveredByProduct.set(
              pItem.productId,
              (deliveredByProduct.get(pItem.productId) ?? 0) + toNum(pItem.plannedQty)
            );
          }
        }
      } else if (plan.status === 'PLANNED') {
        for (const pItem of plan.items) {
          activePlannedByProduct.set(
            pItem.productId,
            (activePlannedByProduct.get(pItem.productId) ?? 0) + toNum(pItem.plannedQty)
          );
        }
      }
    }

    return {
      id: r.id,
      requestNumber: r.requestNumber,
      mode: r.mode,
      categoryName: r.categoryName,
      customItemName: r.customItemName,
      customQty: r.customQty != null ? toNum(r.customQty) : null,
      customUom: r.customUom,
      neededByDate: shortDate(r.neededByDate),
      notes: r.notes || '',
      supplierReply: r.supplierReply,
      supplierReplyCode: r.supplierReplyCode,
      backInStockDate: shortDate(r.backInStockDate),
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      branchId: r.branchId,
      branchCode: r.branch.code,
      branchName: r.branch.name,
      supplierId: r.supplierId,
      supplierCode: r.supplier.code,
      supplierName: r.supplier.name,
      requestedBy: r.requestedBy.fullName || r.requestedBy.username,
      items: r.items.map((i) => {
        const reqQty = toNum(i.requestedQty);
        const delivered = deliveredByProduct.get(i.productId) ?? 0;
        const activePlanned = activePlannedByProduct.get(i.productId) ?? 0;
        return {
          id: i.id,
          productId: i.productId,
          barcode: i.product.barcode,
          itemName: i.product.itemName,
          uom: i.product.uom,
          unitCost: toNum(i.product.unitCost),
          requestedQty: reqQty,
          deliveredQty: delivered,
          plannedQty: delivered + activePlanned,
          remainingQty: Math.max(0, reqQty - delivered - activePlanned)
        };
      })
    };
  });

  const deliveryPlans: DeliveryPlanRecord[] = dbPlans.map((p) => ({
    id: p.id,
    planNumber: p.planNumber,
    expectedDate: shortDate(p.expectedDate),
    notes: p.notes || '',
    status: p.status,
    createdAt: p.createdAt.toISOString(),
    branchId: p.branchId,
    branchCode: p.branch.code,
    branchName: p.branch.name,
    supplierId: p.supplierId,
    supplierCode: p.supplier.code,
    supplierName: p.supplier.name,
    createdBy: p.createdBy.fullName || p.createdBy.username,
    restockRequestId: p.restockRequestId,
    restockRequestNumber: p.restockRequest?.requestNumber ?? null,
    receivingId: p.receivingId,
    items: p.items.map((i) => ({
      id: i.id,
      productId: i.productId,
      barcode: i.product.barcode,
      itemName: i.product.itemName,
      uom: i.product.uom,
      unitCost: toNum(i.product.unitCost),
      plannedQty: toNum(i.plannedQty)
    }))
  }));

  const notifications: AppNotificationRecord[] = dbNotifs.map((n) => ({
    id: n.id,
    kind: n.kind,
    targetRole: n.targetRole,
    title: n.title,
    message: n.message,
    entityId: n.entityId,
    createdAt: n.createdAt.toISOString(),
    branchId: n.branchId,
    branchName: n.branch.name,
    supplierId: n.supplierId,
    supplierName: n.supplier.name,
    isRead: n.reads.length > 0
  }));

  const persistedAudits: RestockAuditEventRecord[] = dbAudits.map((a) => {
    let details: Record<string, unknown> | null = null;
    if (a.detailsJson) {
      try {
        details = JSON.parse(a.detailsJson) as Record<string, unknown>;
      } catch {
        details = null;
      }
    }
    return {
      id: a.id,
      action: a.action,
      summary: a.summary,
      details,
      actorName: a.actorName,
      actorRole: a.actorRole,
      createdAt: a.createdAt.toISOString(),
      branchId: a.branchId,
      branchName: a.branch.name,
      supplierId: a.supplierId,
      supplierName: a.supplier.name,
      restockRequestId: a.restockRequestId,
      restockRequestNumber: a.restockRequest?.requestNumber ?? null,
      deliveryPlanId: a.deliveryPlanId,
      deliveryPlanNumber: a.deliveryPlan?.planNumber ?? null,
      receivingId: a.receivingId,
      drNumber: a.receiving?.drNumber ?? null
    };
  });

  // Backfill timeline events for historical requests created before RestockAuditEvent was introduced
  const requestsWithLoggedCreation = new Set(
    persistedAudits
      .filter((ev) => ev.action === 'REQUEST_CREATED' && ev.restockRequestId)
      .map((ev) => ev.restockRequestId!)
  );
  const plansWithLoggedPlan = new Set(
    persistedAudits
      .filter((ev) => ev.action === 'DELIVERY_PLANNED' && ev.deliveryPlanId)
      .map((ev) => ev.deliveryPlanId!)
  );
  const receivingsWithLoggedReceipt = new Set(
    persistedAudits
      .filter((ev) => ev.action === 'DELIVERY_RECEIVED' && ev.receivingId)
      .map((ev) => ev.receivingId!)
  );

  const syntheticAudits: RestockAuditEventRecord[] = [];
  for (const r of dbRequests) {
    if (!requestsWithLoggedCreation.has(r.id)) {
      const reqSummary =
        r.mode === 'CUSTOM'
          ? `Custom: ${toNum(r.customQty)} ${r.customUom || 'pcs'} ${r.customItemName || ''}`
          : r.mode === 'CATEGORY'
            ? `${r.categoryName || 'Category'} restock`
            : r.items.length === 1
              ? `${toNum(r.items[0].requestedQty)} ${r.items[0].product.uom} ${r.items[0].product.itemName}`
              : `${r.items.length} products requested`;
      syntheticAudits.push({
        id: `hist-req-${r.id}`,
        action: 'REQUEST_CREATED',
        summary: `${r.requestNumber} created (${reqSummary})`,
        details: r.notes ? { notes: r.notes } : null,
        actorName: r.requestedBy.fullName || r.requestedBy.username,
        actorRole: 'ADMIN',
        createdAt: r.createdAt.toISOString(),
        branchId: r.branchId,
        branchName: r.branch.name,
        supplierId: r.supplierId,
        supplierName: r.supplier.name,
        restockRequestId: r.id,
        restockRequestNumber: r.requestNumber,
        deliveryPlanId: null,
        deliveryPlanNumber: null,
        receivingId: null,
        drNumber: null
      });

      if (r.supplierReply || r.supplierReplyCode || r.status === 'DECLINED') {
        const codeLabel = r.supplierReplyCode ? SUPPLIER_REPLY_LABELS[r.supplierReplyCode] : null;
        const replyText = [codeLabel, r.supplierReply].filter(Boolean).join(': ');
        syntheticAudits.push({
          id: `hist-reply-${r.id}`,
          action: r.status === 'DECLINED' ? 'REQUEST_DECLINED' : 'SUPPLIER_REPLIED',
          summary: `${r.requestNumber} — ${replyText || (r.status === 'DECLINED' ? 'Declined by supplier' : 'Replied by supplier')}`,
          details: null,
          actorName: r.supplier.name,
          actorRole: 'SUPPLIER',
          createdAt: r.updatedAt.toISOString(),
          branchId: r.branchId,
          branchName: r.branch.name,
          supplierId: r.supplierId,
          supplierName: r.supplier.name,
          restockRequestId: r.id,
          restockRequestNumber: r.requestNumber,
          deliveryPlanId: null,
          deliveryPlanNumber: null,
          receivingId: null,
          drNumber: null
        });
      }
    }

    for (const plan of r.deliveryPlans) {
      if (!plansWithLoggedPlan.has(plan.id)) {
        const plannedUnits = plan.items.reduce((acc, i) => acc + toNum(i.plannedQty), 0);
        const etaPart = plan.expectedDate ? ` · ETA ${shortDate(plan.expectedDate)}` : '';
        syntheticAudits.push({
          id: `hist-plan-${plan.id}`,
          action: 'DELIVERY_PLANNED',
          summary: `${plan.planNumber} scheduled${etaPart}: +${plannedUnits} units for ${r.requestNumber}`,
          details: null,
          actorName: plan.createdBy.fullName || plan.createdBy.username,
          actorRole: 'SUPPLIER',
          createdAt: plan.createdAt.toISOString(),
          branchId: r.branchId,
          branchName: r.branch.name,
          supplierId: r.supplierId,
          supplierName: r.supplier.name,
          restockRequestId: r.id,
          restockRequestNumber: r.requestNumber,
          deliveryPlanId: plan.id,
          deliveryPlanNumber: plan.planNumber,
          receivingId: null,
          drNumber: null
        });
      }

      if (plan.status === 'RECEIVED' && plan.receiving && !receivingsWithLoggedReceipt.has(plan.receiving.id)) {
        const recUnits = plan.receiving.items.reduce((acc, i) => acc + toNum(i.qtyReceived), 0);
        syntheticAudits.push({
          id: `hist-rec-${plan.receiving.id}`,
          action: 'DELIVERY_RECEIVED',
          summary: `${plan.receiving.drNumber} received against ${plan.planNumber} (+${recUnits} units)`,
          details: null,
          actorName: plan.receiving.receivedBy.fullName || plan.receiving.receivedBy.username,
          actorRole: 'ADMIN',
          createdAt: plan.receiving.receivedAt.toISOString(),
          branchId: r.branchId,
          branchName: r.branch.name,
          supplierId: r.supplierId,
          supplierName: r.supplier.name,
          restockRequestId: r.id,
          restockRequestNumber: r.requestNumber,
          deliveryPlanId: plan.id,
          deliveryPlanNumber: plan.planNumber,
          receivingId: plan.receiving.id,
          drNumber: plan.receiving.drNumber
        });
      }
    }
  }

  const auditEvents: RestockAuditEventRecord[] = [...persistedAudits, ...syntheticAudits].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const unreadCount = notifications.reduce((acc, n) => acc + (n.isRead ? 0 : 1), 0);

  return {
    restockRequests,
    deliveryPlans,
    auditEvents,
    notifications,
    unreadCount,
    ...extras
  };
}

export async function createRestockRequest(
  user: AuthedUser,
  data: Record<string, unknown>,
  branchId: string
) {
  if (user.role !== 'ADMIN' && user.role !== 'MANAGER') {
    fail('Only store administrators or branch managers can request stock.', 403);
  }

  const supplierId = typeof data.supplierId === 'string' ? data.supplierId.trim() : '';
  if (!supplierId) fail('Select a supplier.', 400);

  const mode =
    data.mode === 'CATEGORY' ? 'CATEGORY' : data.mode === 'CUSTOM' ? 'CUSTOM' : 'PRODUCT';
  const categoryName =
    typeof data.categoryName === 'string' && data.categoryName.trim()
      ? data.categoryName.trim().slice(0, 80)
      : null;
  const customItemName =
    typeof data.customItemName === 'string' && data.customItemName.trim()
      ? data.customItemName.trim().slice(0, 140)
      : null;
  const customQtyRaw = data.customQty != null ? Number(data.customQty) : null;
  const customQty =
    customQtyRaw != null && Number.isFinite(customQtyRaw) && customQtyRaw > 0
      ? customQtyRaw
      : null;
  const customUom =
    typeof data.customUom === 'string' && data.customUom.trim()
      ? data.customUom.trim().slice(0, 24)
      : 'pcs';
  const notes =
    typeof data.notes === 'string' && data.notes.trim() ? data.notes.trim().slice(0, 1000) : null;
  const neededByDate = parseOptionalDate(data.neededByDate);

  const rawItems = Array.isArray(data.items) ? data.items : [];
  const normalizedItems: { productId: string; requestedQty: number }[] = [];
  const seen = new Set<string>();
  for (const raw of rawItems) {
    const rec = raw as Record<string, unknown>;
    const productId = typeof rec.productId === 'string' ? rec.productId.trim() : '';
    const requestedQty = Number(rec.requestedQty ?? rec.qty);
    if (!productId || !Number.isFinite(requestedQty) || requestedQty <= 0) continue;
    if (seen.has(productId)) continue;
    seen.add(productId);
    normalizedItems.push({ productId, requestedQty });
  }

  if (mode === 'PRODUCT' && normalizedItems.length === 0) {
    fail('Select at least one product with a positive quantity.', 400);
  }
  if (mode === 'CATEGORY' && !categoryName) {
    fail('Select a category for a category restock request.', 400);
  }
  if (mode === 'CUSTOM' && (!customItemName || !customQty)) {
    fail('Enter the custom item name and a positive requested quantity.', 400);
  }

  const db = database();
  return db.$transaction(async (tx) => {
    const branch = await tx.branch.findFirst({ where: { id: branchId, isActive: true } });
    if (!branch) fail('Selected branch not found or inactive.', 400);

    const supplier = await tx.supplier.findFirst({ where: { id: supplierId, isActive: true } });
    if (!supplier) fail('Supplier not found or inactive.', 404);

    await requireSupplierCoverage(tx, supplier.id, branch.id);

    if (normalizedItems.length > 0) {
      const products = await tx.product.findMany({
        where: {
          id: { in: normalizedItems.map((i) => i.productId) },
          supplierId: supplier.id,
          isActive: true
        },
        select: { id: true, itemName: true }
      });
      if (products.length !== normalizedItems.length) {
        fail('One or more selected products do not belong to this supplier.', 400);
      }
    }

    const requestNumber = formatCode('REQ');
    const created = await tx.restockRequest.create({
      data: {
        requestNumber,
        mode,
        categoryName: mode === 'CATEGORY' ? categoryName : null,
        customItemName: mode === 'CUSTOM' ? customItemName : null,
        customQty: mode === 'CUSTOM' && customQty ? customQty : null,
        customUom: mode === 'CUSTOM' ? customUom : null,
        neededByDate,
        notes,
        status: 'REQUESTED',
        branchId: branch.id,
        supplierId: supplier.id,
        requestedById: user.id,
        items: {
          create: normalizedItems.map((i) => ({
            productId: i.productId,
            requestedQty: i.requestedQty
          }))
        }
      },
      include: {
        items: { include: { product: { select: { itemName: true, uom: true } } } }
      }
    });

    const summary =
      mode === 'CUSTOM'
        ? `Custom: ${customQty} ${customUom} ${customItemName}`
        : mode === 'CATEGORY'
          ? `${categoryName} restock${created.items.length > 0 ? ` (${created.items.length} low-stock SKU${created.items.length === 1 ? '' : 's'})` : ''}`
          : created.items.length === 1
            ? `${toNum(created.items[0].requestedQty)} ${created.items[0].product.uom} ${created.items[0].product.itemName}`
            : `${created.items.length} products requested`;

    await tx.notification.create({
      data: {
        kind: 'RESTOCK_REQUEST',
        targetRole: 'SUPPLIER',
        title: `Restock requested · ${branch.name}`,
        message: `${requestNumber}: ${summary}${notes ? ` — "${notes.slice(0, 120)}"` : ''}`,
        entityId: created.id,
        branchId: branch.id,
        supplierId: supplier.id
      }
    });

    await tx.restockAuditEvent.create({
      data: {
        action: 'REQUEST_CREATED',
        summary: `${requestNumber} created (${summary})`,
        detailsJson: JSON.stringify({
          mode,
          neededByDate: shortDate(neededByDate),
          notes: notes || null,
          itemCount: created.items.length
        }),
        actorName: user.fullName || user.username,
        actorRole: user.role,
        actorId: user.id,
        branchId: branch.id,
        supplierId: supplier.id,
        restockRequestId: created.id
      }
    });

    return { requestId: created.id, requestNumber: created.requestNumber };
  });
}

const VALID_REPLY_CODES: SupplierReplyCode[] = [
  'OUT_OF_STOCK',
  'NOT_AVAILABLE',
  'PRICE_CHANGED',
  'MIN_ORDER_NOT_MET',
  'PARTIAL_AVAILABLE',
  'OTHER'
];

export async function updateRestockRequest(
  user: AuthedUser,
  requestId: string,
  data: Record<string, unknown>
) {
  const nextStatus = typeof data.status === 'string' ? data.status.trim().toUpperCase() : '';
  const supplierReply =
    typeof data.supplierReply === 'string' && data.supplierReply.trim()
      ? data.supplierReply.trim().slice(0, 600)
      : null;
  const rawCode =
    typeof data.supplierReplyCode === 'string' ? data.supplierReplyCode.trim().toUpperCase() : '';
  const supplierReplyCode: SupplierReplyCode | null = VALID_REPLY_CODES.includes(
    rawCode as SupplierReplyCode
  )
    ? (rawCode as SupplierReplyCode)
    : null;
  const backInStockDate = parseOptionalDate(data.backInStockDate);

  const db = database();
  return db.$transaction(async (tx) => {
    const existing = await tx.restockRequest.findUnique({
      where: { id: requestId },
      include: { branch: { select: { name: true } }, supplier: { select: { name: true } } }
    });
    if (!existing) fail('Restock request not found.', 404);

    if (user.role === 'SUPPLIER') {
      if (existing.supplierId !== user.supplierId) fail('Access denied for this request.', 403);
      if (existing.status === 'RECEIVED' || existing.status === 'CANCELLED') {
        fail('Closed restock requests cannot be updated.', 409);
      }

      const isDecline = nextStatus === 'DECLINED';
      const isReplyOnly = nextStatus === 'REPLY' || nextStatus === '';

      if (!isDecline && !isReplyOnly) {
        fail('Suppliers can reply to or decline an open restock request.', 400);
      }
      if (!supplierReply && !supplierReplyCode) {
        fail('Select a status reason or enter a reply message.', 400);
      }

      const updatedStatus = isDecline ? 'DECLINED' : existing.status;
      await tx.restockRequest.update({
        where: { id: existing.id },
        data: {
          status: updatedStatus,
          supplierReply,
          supplierReplyCode,
          backInStockDate
        }
      });

      const codeLabel = supplierReplyCode ? SUPPLIER_REPLY_LABELS[supplierReplyCode] : null;
      const restockHint = backInStockDate ? ` · Restock ETA ${shortDate(backInStockDate)}` : '';
      const detail = [codeLabel, supplierReply].filter(Boolean).join(': ');

      await tx.notification.create({
        data: {
          kind: isDecline ? 'RESTOCK_DECLINED' : 'RESTOCK_REPLIED',
          targetRole: 'STORE',
          title: isDecline
            ? `Restock declined · ${existing.supplier.name}`
            : `Supplier replied · ${existing.supplier.name}`,
          message: `${existing.requestNumber} (${existing.branch.name}) — ${detail || 'Updated by supplier'}${restockHint}`,
          entityId: existing.id,
          branchId: existing.branchId,
          supplierId: existing.supplierId
        }
      });
      await tx.restockAuditEvent.create({
        data: {
          action: isDecline ? 'REQUEST_DECLINED' : 'SUPPLIER_REPLIED',
          summary: `${existing.requestNumber} — ${detail || (isDecline ? 'Declined by supplier' : 'Replied by supplier')}${restockHint}`,
          detailsJson: JSON.stringify({
            replyCode: supplierReplyCode,
            reply: supplierReply,
            backInStockDate: shortDate(backInStockDate)
          }),
          actorName: user.fullName || user.username,
          actorRole: user.role,
          actorId: user.id,
          branchId: existing.branchId,
          supplierId: existing.supplierId,
          restockRequestId: existing.id
        }
      });
      return { id: existing.id, status: updatedStatus };
    }

    if (user.role === 'MANAGER' && existing.branchId !== user.branchId) {
      fail('You can only update restock requests for your assigned branch.', 403);
    }
    if (user.role !== 'ADMIN' && user.role !== 'MANAGER') {
      fail('Permission denied.', 403);
    }
    if (nextStatus === 'RECEIVED' || nextStatus === 'COMPLETE') {
      if (existing.status !== 'PARTIAL' && existing.status !== 'PLANNED') {
        fail('Only partial or planned requests can be closed as complete.', 409);
      }
      await tx.restockRequest.update({
        where: { id: existing.id },
        data: { status: 'RECEIVED' }
      });
      await tx.notification.create({
        data: {
          kind: 'DELIVERY_RECEIVED',
          targetRole: 'SUPPLIER',
          title: `Request closed · ${existing.branch.name}`,
          message: `${existing.requestNumber} marked complete by store — remaining backorder balance closed.`,
          entityId: existing.id,
          branchId: existing.branchId,
          supplierId: existing.supplierId
        }
      });
      await tx.restockAuditEvent.create({
        data: {
          action: 'REQUEST_CLOSED',
          summary: `${existing.requestNumber} closed as complete by store`,
          actorName: user.fullName || user.username,
          actorRole: user.role,
          actorId: user.id,
          branchId: existing.branchId,
          supplierId: existing.supplierId,
          restockRequestId: existing.id
        }
      });
      return { id: existing.id, status: 'RECEIVED' as const };
    }
    if (nextStatus !== 'CANCELLED') {
      fail('Only cancellation or closing a partial request is supported from the store side.', 400);
    }
    if (existing.status === 'RECEIVED') {
      fail('Received restock requests cannot be cancelled.', 409);
    }
    await tx.restockRequest.update({
      where: { id: existing.id },
      data: { status: 'CANCELLED' }
    });
    await tx.restockAuditEvent.create({
      data: {
        action: 'REQUEST_CANCELLED',
        summary: `${existing.requestNumber} cancelled by store`,
        actorName: user.fullName || user.username,
        actorRole: user.role,
        actorId: user.id,
        branchId: existing.branchId,
        supplierId: existing.supplierId,
        restockRequestId: existing.id
      }
    });
    return { id: existing.id, status: 'CANCELLED' as const };
  });
}

export async function createDeliveryPlan(user: AuthedUser, data: Record<string, unknown>) {
  if (user.role !== 'SUPPLIER' || !user.supplierId) {
    fail('Sign in with a Supplier account to submit a delivery plan.', 403);
  }

  const branchId = typeof data.branchId === 'string' ? data.branchId.trim() : '';
  if (!branchId) fail('Select a target branch.', 400);

  const restockRequestId =
    typeof data.restockRequestId === 'string' && data.restockRequestId.trim()
      ? data.restockRequestId.trim()
      : null;
  const expectedDate = parseOptionalDate(data.expectedDate);
  const notes =
    typeof data.notes === 'string' && data.notes.trim() ? data.notes.trim().slice(0, 1000) : null;

  const rawItems = Array.isArray(data.items) ? data.items : [];
  const normalizedItems: { productId: string; plannedQty: number }[] = [];
  const seen = new Set<string>();
  for (const raw of rawItems) {
    const rec = raw as Record<string, unknown>;
    const productId = typeof rec.productId === 'string' ? rec.productId.trim() : '';
    const plannedQty = Number(rec.plannedQty ?? rec.qty);
    if (!productId || !Number.isFinite(plannedQty) || plannedQty <= 0) continue;
    if (seen.has(productId)) continue;
    seen.add(productId);
    normalizedItems.push({ productId, plannedQty });
  }

  if (normalizedItems.length === 0 && !notes) {
    fail('Add at least one planned product or a delivery note.', 400);
  }

  const db = database();
  return db.$transaction(async (tx) => {
    const branch = await tx.branch.findFirst({ where: { id: branchId, isActive: true } });
    if (!branch) fail('Target branch not found or inactive.', 400);

    const supplier = await tx.supplier.findFirst({
      where: { id: user.supplierId!, isActive: true }
    });
    if (!supplier) fail('Supplier account not found or inactive.', 403);

    await requireSupplierCoverage(tx, supplier.id, branch.id);

    if (normalizedItems.length > 0) {
      const products = await tx.product.findMany({
        where: {
          id: { in: normalizedItems.map((i) => i.productId) },
          supplierId: supplier.id,
          isActive: true
        },
        select: { id: true }
      });
      if (products.length !== normalizedItems.length) {
        fail('One or more planned products do not belong to your supplier account.', 400);
      }
    }

    let linkedRequestNumber: string | null = null;
    let isPartialDelivery = false;

    const planNumber = formatCode('PLN');
    const created = await tx.deliveryPlan.create({
      data: {
        planNumber,
        expectedDate,
        notes,
        status: 'PLANNED',
        branchId: branch.id,
        supplierId: supplier.id,
        createdById: user.id,
        restockRequestId,
        items: {
          create: normalizedItems.map((i) => ({
            productId: i.productId,
            plannedQty: i.plannedQty
          }))
        }
      }
    });

    if (restockRequestId) {
      const req = await tx.restockRequest.findUnique({
        where: { id: restockRequestId },
        include: {
          items: true,
          deliveryPlans: {
            where: { status: { in: ['PLANNED', 'RECEIVED'] } },
            include: { items: true }
          }
        }
      });
      if (!req || req.supplierId !== supplier.id || req.branchId !== branch.id) {
        fail('Linked restock request does not match this supplier and branch.', 400);
      }
      linkedRequestNumber = req.requestNumber;

      if (req.items.length > 0) {
        const totalPlannedByProduct = new Map<string, number>();
        for (const p of req.deliveryPlans) {
          for (const pi of p.items) {
            totalPlannedByProduct.set(
              pi.productId,
              (totalPlannedByProduct.get(pi.productId) ?? 0) + toNum(pi.plannedQty)
            );
          }
        }
        isPartialDelivery = req.items.some(
          (ri) => (totalPlannedByProduct.get(ri.productId) ?? 0) < toNum(ri.requestedQty)
        );
      }

      if (req.status === 'REQUESTED' || req.status === 'PARTIAL') {
        await tx.restockRequest.update({
          where: { id: req.id },
          data: { status: isPartialDelivery ? 'PARTIAL' : 'PLANNED' }
        });
      }
    }

    const totalUnits = normalizedItems.reduce((sum, i) => sum + i.plannedQty, 0);
    const etaPart = expectedDate ? ` · ETA ${shortDate(expectedDate)}` : '';
    const itemPart =
      normalizedItems.length > 0
        ? `${totalUnits} units across ${normalizedItems.length} SKU${normalizedItems.length === 1 ? '' : 's'}`
        : notes?.slice(0, 120) || 'Upcoming delivery';
    const refPart = linkedRequestNumber
      ? ` (${isPartialDelivery ? 'partial for ' : 'for '}${linkedRequestNumber})`
      : '';

    await tx.notification.create({
      data: {
        kind: 'DELIVERY_PLANNED',
        targetRole: 'STORE',
        title: isPartialDelivery
          ? `Partial delivery planned · ${supplier.name}`
          : `Delivery planned · ${supplier.name}`,
        message: `${planNumber} to ${branch.name}${etaPart}: ${itemPart}${refPart}`,
        entityId: created.id,
        branchId: branch.id,
        supplierId: supplier.id
      }
    });

    await tx.restockAuditEvent.create({
      data: {
        action: 'DELIVERY_PLANNED',
        summary: `${planNumber} scheduled${etaPart}: ${itemPart}${refPart}`,
        detailsJson: JSON.stringify({
          expectedDate: shortDate(expectedDate),
          isPartial: isPartialDelivery,
          itemCount: normalizedItems.length,
          notes: notes || null
        }),
        actorName: user.fullName || user.username,
        actorRole: user.role,
        actorId: user.id,
        branchId: branch.id,
        supplierId: supplier.id,
        restockRequestId,
        deliveryPlanId: created.id
      }
    });

    return { planId: created.id, planNumber: created.planNumber, isPartial: isPartialDelivery };
  });
}

export async function updateDeliveryPlan(
  user: AuthedUser,
  planId: string,
  data: Record<string, unknown>
) {
  const nextStatus = typeof data.status === 'string' ? data.status.trim().toUpperCase() : '';
  if (nextStatus !== 'CANCELLED') {
    fail('Only cancelling an open planned delivery is supported here.', 400);
  }

  const db = database();
  return db.$transaction(async (tx) => {
    const existing = await tx.deliveryPlan.findUnique({ where: { id: planId } });
    if (!existing) fail('Delivery plan not found.', 404);

    if (user.role === 'SUPPLIER' && existing.supplierId !== user.supplierId) {
      fail('Access denied for this delivery plan.', 403);
    }
    if (user.role === 'MANAGER' && existing.branchId !== user.branchId) {
      fail('You can only update delivery plans for your assigned branch.', 403);
    }
    if (user.role !== 'ADMIN' && user.role !== 'MANAGER' && user.role !== 'SUPPLIER') {
      fail('Permission denied.', 403);
    }
    if (existing.status !== 'PLANNED') {
      fail('Only open planned deliveries can be cancelled.', 409);
    }

    await tx.deliveryPlan.update({
      where: { id: existing.id },
      data: { status: 'CANCELLED' }
    });

    if (existing.restockRequestId) {
      const otherActive = await tx.deliveryPlan.count({
        where: {
          restockRequestId: existing.restockRequestId,
          status: 'PLANNED',
          id: { not: existing.id }
        }
      });
      if (otherActive === 0) {
        await tx.restockRequest.updateMany({
          where: { id: existing.restockRequestId, status: { in: ['PLANNED', 'PARTIAL'] } },
          data: { status: 'REQUESTED' }
        });
      }
    }

    await tx.restockAuditEvent.create({
      data: {
        action: 'DELIVERY_PLAN_CANCELLED',
        summary: `${existing.planNumber} delivery plan cancelled`,
        actorName: user.fullName || user.username,
        actorRole: user.role,
        actorId: user.id,
        branchId: existing.branchId,
        supplierId: existing.supplierId,
        restockRequestId: existing.restockRequestId,
        deliveryPlanId: existing.id
      }
    });

    return { id: existing.id, status: 'CANCELLED' as const };
  });
}

export async function markNotificationsRead(user: AuthedUser, data: Record<string, unknown>) {
  const db = database();
  const markAll = data.all === true;
  const notificationId =
    typeof data.notificationId === 'string' ? data.notificationId.trim() : '';

  const notifWhere =
    user.role === 'SUPPLIER'
      ? { targetRole: 'SUPPLIER' as const, supplierId: user.supplierId! }
      : user.role === 'MANAGER' || user.role === 'CASHIER'
        ? user.branchId
          ? { targetRole: 'STORE' as const, branchId: user.branchId }
          : null
        : user.role === 'ADMIN'
          ? { targetRole: 'STORE' as const }
          : null;

  if (!notifWhere) return { marked: 0 };

  if (markAll) {
    const visible = await db.notification.findMany({
      where: {
        ...notifWhere,
        reads: { none: { userId: user.id } }
      },
      select: { id: true },
      take: 200
    });
    if (visible.length === 0) return { marked: 0 };
    await db.notificationRead.createMany({
      data: visible.map((n) => ({ notificationId: n.id, userId: user.id })),
      skipDuplicates: true
    });
    return { marked: visible.length };
  }

  if (!notificationId) fail('Provide notificationId or all: true.', 400);

  const visible = await db.notification.findFirst({
    where: { id: notificationId, ...notifWhere },
    select: { id: true }
  });
  if (!visible) fail('Notification not found.', 404);

  await db.notificationRead.upsert({
    where: { notificationId_userId: { notificationId: visible.id, userId: user.id } },
    update: {},
    create: { notificationId: visible.id, userId: user.id }
  });
  return { marked: 1 };
}
