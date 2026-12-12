import { createHash, timingSafeEqual } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { database } from './db';
import { verifyPassword } from './account-security';
import type { currentAccount } from './accounts';
import {
  computeDenominationTotal,
  DENOMINATION_SPECS,
  emptyDenominations,
  type DenominationCounts,
  type PaymentBreakdown,
  type ShiftStatePayload,
  type ShiftSummaryRecord,
  type ZReadingRecord,
  type ZReadingsPayload
} from '@/app/lib/shift-types';

type AuthedUser = NonNullable<Awaited<ReturnType<typeof currentAccount>>>;

function fail(message: string, status: number): never {
  throw Object.assign(new Error(message), { status });
}

function toNum(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

export function manilaDateOnly(date = new Date()): string {
  return date.toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
}

function emptyPaymentBreakdown(): PaymentBreakdown {
  return {
    CASH: 0,
    GCASH: 0,
    MAYA: 0,
    CREDIT_CARD: 0,
    CHARGE_ACCOUNT: 0
  };
}

function parseDenominations(raw: unknown): DenominationCounts | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const out = emptyDenominations();
  for (const spec of DENOMINATION_SPECS) {
    const n = Math.floor(Number(obj[spec.key] ?? 0));
    out[spec.key] = Number.isFinite(n) && n > 0 ? Math.min(n, 999999) : 0;
  }
  return out;
}

/**
 * Verifies a supervisor approval password either against:
 * 1) A specific or any active ADMIN/MANAGER user in the branch (returns their userId for audit), OR
 * 2) The configured POS_SUPERVISOR_PASSWORD env secret (fallback if admin/manager accounts use different password).
 */
export async function verifySupervisorApproval(
  password: unknown,
  branchId: string,
  supervisorUsername?: unknown
): Promise<{ supervisorId: string | null; supervisorName: string }> {
  if (typeof password !== 'string' || password.length === 0 || password.length > 256) {
    fail('Supervisor password is required.', 400);
  }

  const db = database();
  const uname =
    typeof supervisorUsername === 'string' && supervisorUsername.trim()
      ? supervisorUsername.trim().toLowerCase()
      : null;

  // 1. Check active ADMIN or branch MANAGER accounts
  const candidates = await db.user.findMany({
    where: {
      isActive: true,
      role: { in: ['ADMIN', 'MANAGER'] },
      ...(uname ? { username: uname } : { OR: [{ role: 'ADMIN' }, { branchId }] })
    },
    select: { id: true, username: true, fullName: true, passwordHash: true, role: true },
    take: 15
  });

  for (const cand of candidates) {
    if (await verifyPassword(password, cand.passwordHash)) {
      return { supervisorId: cand.id, supervisorName: cand.fullName || cand.username };
    }
  }

  // 2. Fallback to configured POS_SUPERVISOR_PASSWORD
  const configured = process.env.POS_SUPERVISOR_PASSWORD;
  if (configured && configured.length >= 4) {
    const digest = (value: string) => createHash('sha256').update(value).digest();
    if (timingSafeEqual(digest(password), digest(configured))) {
      return { supervisorId: null, supervisorName: 'Branch Supervisor' };
    }
  }

  fail('Incorrect supervisor password.', 401);
}

type ShiftWithRelations = Prisma.ShiftGetPayload<{
  include: {
    branch: { select: { name: true } };
    cashier: { select: { username: true; fullName: true } };
    cashMovements: {
      include: { createdBy: { select: { fullName: true; username: true } } };
      orderBy: { createdAt: 'asc' };
    };
    orders: {
      select: {
        id: true;
        orderNumber: true;
        invoiceNumber: true;
        status: true;
        subtotal: true;
        discountType: true;
        discountAmount: true;
        vatableSales: true;
        vatExemptSales: true;
        vatAmount: true;
        totalAmount: true;
        paymentMethod: true;
        items: { select: { qty: true } };
      };
      orderBy: { createdAt: 'asc' };
    };
  };
}>;

function computeShiftSummary(shift: ShiftWithRelations): ShiftSummaryRecord {
  const paymentBreakdown = emptyPaymentBreakdown();
  let grossSales = 0;
  let netSales = 0;
  let discountTotal = 0;
  let regDiscAmount = 0;
  let scDiscAmount = 0;
  let pwdDiscAmount = 0;
  let scLessVatAmount = 0;
  let totalItems = 0;
  let vatableSales = 0;
  let vatExemptSales = 0;
  let vatAmount = 0;
  let voidCount = 0;
  let voidTotal = 0;
  let returnCount = 0;
  let returnTotal = 0;
  let transactionCount = 0;
  let firstSi: string | null = shift.firstSiNumber ?? null;
  let lastSi: string | null = shift.lastSiNumber ?? null;

  for (const o of shift.orders) {
    const si = o.invoiceNumber || o.orderNumber;
    if (!firstSi) firstSi = si;
    lastSi = si;

    if (o.status === 'VOIDED') {
      voidCount += 1;
      voidTotal = roundMoney(voidTotal + toNum(o.totalAmount));
      continue;
    }
    if (o.status === 'RETURNED') {
      returnCount += 1;
      returnTotal = roundMoney(returnTotal + toNum(o.totalAmount));
      continue;
    }
    if (o.status !== 'COMPLETED') continue;

    transactionCount += 1;
    const sub = toNum(o.subtotal);
    const net = toNum(o.totalAmount);
    const disc = toNum(o.discountAmount);
    grossSales = roundMoney(grossSales + sub);
    netSales = roundMoney(netSales + net);
    discountTotal = roundMoney(discountTotal + disc);
    if (o.discountType === 'REGULAR' || o.discountType === 'LINE_ITEM') {
      regDiscAmount = roundMoney(regDiscAmount + disc);
    } else if (o.discountType === 'SENIOR') {
      scDiscAmount = roundMoney(scDiscAmount + disc);
      const exempt = toNum(o.vatExemptSales);
      scLessVatAmount = roundMoney(scLessVatAmount + Math.max(0, sub - exempt - disc));
    } else if (o.discountType === 'PWD') {
      pwdDiscAmount = roundMoney(pwdDiscAmount + disc);
      const exempt = toNum(o.vatExemptSales);
      scLessVatAmount = roundMoney(scLessVatAmount + Math.max(0, sub - exempt - disc));
    }
    for (const li of o.items) {
      totalItems = roundMoney(totalItems + toNum(li.qty));
    }
    vatableSales = roundMoney(vatableSales + toNum(o.vatableSales));
    vatExemptSales = roundMoney(vatExemptSales + toNum(o.vatExemptSales));
    vatAmount = roundMoney(vatAmount + toNum(o.vatAmount));

    const method = o.paymentMethod;
    paymentBreakdown[method] = roundMoney((paymentBreakdown[method] ?? 0) + net);
  }

  const cashSales = paymentBreakdown.CASH;
  const chargeAmount = paymentBreakdown.CHARGE_ACCOUNT;
  const othersPayment = roundMoney(
    paymentBreakdown.GCASH + paymentBreakdown.MAYA + paymentBreakdown.CREDIT_CARD
  );

  const openingFund = roundMoney(toNum(shift.openingFund));
  const cashInTotal = roundMoney(toNum(shift.cashInTotal));
  const cashOutTotal = roundMoney(toNum(shift.cashOutTotal));
  const expectedCash = roundMoney(openingFund + cashSales + cashInTotal - cashOutTotal);

  let denominations: DenominationCounts | null = null;
  if (shift.denominationJson) {
    try {
      denominations = parseDenominations(JSON.parse(shift.denominationJson));
    } catch {
      denominations = null;
    }
  }

  const actualCashCount = shift.actualCashCount != null ? roundMoney(toNum(shift.actualCashCount)) : null;
  const cashDiscrepancy =
    actualCashCount != null ? roundMoney(actualCashCount - expectedCash) : null;

  // Include partial returns recorded directly on the shift (where original receipt remained COMPLETED)
  const effectiveReturnCount = Math.max(returnCount, shift.returnCount ?? 0);
  const effectiveReturnTotal = Math.max(returnTotal, roundMoney(toNum(shift.returnTotal)));

  return {
    id: shift.id,
    branchId: shift.branchId,
    branchName: shift.branch.name,
    registerNo: shift.registerNo,
    status: shift.status,
    cashierId: shift.cashierId,
    cashierName: shift.cashier.fullName || shift.cashier.username,
    cashierUsername: shift.cashier.username,
    openedAt: shift.openedAt.toISOString(),
    closedAt: shift.closedAt ? shift.closedAt.toISOString() : null,
    xReadingNo: shift.xReadingNo,
    openingFund,
    cashInTotal,
    cashOutTotal,
    grossSales,
    netSales,
    cashSales,
    othersPayment,
    chargeAmount,
    discountTotal,
    regDiscAmount,
    scDiscAmount,
    pwdDiscAmount,
    scLessVatAmount,
    vatableSales,
    vatExemptSales,
    vatAmount,
    voidCount,
    voidTotal,
    returnCount: effectiveReturnCount,
    returnTotal: effectiveReturnTotal,
    refundTotal: effectiveReturnTotal,
    totalItems,
    transactionCount,
    expectedCash,
    actualCashCount,
    cashDiscrepancy,
    firstSiNumber: firstSi,
    lastSiNumber: lastSi,
    paymentBreakdown,
    denominations,
    closingNotes: shift.closingNotes,
    cashMovements: shift.cashMovements.map((m) => ({
      id: m.id,
      type: m.type === 'CASH_OUT' ? 'CASH_OUT' : 'CASH_IN',
      amount: roundMoney(toNum(m.amount)),
      reason: m.reason,
      createdBy: m.createdBy.fullName || m.createdBy.username,
      createdAt: m.createdAt.toISOString()
    }))
  };
}

const SHIFT_INCLUDE = {
  branch: { select: { name: true } },
  cashier: { select: { username: true, fullName: true } },
  cashMovements: {
    include: { createdBy: { select: { fullName: true, username: true } } },
    orderBy: { createdAt: 'asc' as const }
  },
  orders: {
    select: {
      id: true,
      orderNumber: true,
      invoiceNumber: true,
      status: true,
      subtotal: true,
      discountType: true,
      discountAmount: true,
      vatableSales: true,
      vatExemptSales: true,
      vatAmount: true,
      totalAmount: true,
      paymentMethod: true,
      items: { select: { qty: true } }
    },
    orderBy: { createdAt: 'asc' as const }
  }
} as const;

export async function loadShiftState(user: AuthedUser, branchId: string): Promise<ShiftStatePayload> {
  const db = database();
  const [openMine, recentDb, openBranchShiftCount] = await Promise.all([
    db.shift.findFirst({
      where: { branchId, cashierId: user.id, status: 'OPEN' },
      include: SHIFT_INCLUDE,
      orderBy: { openedAt: 'desc' }
    }),
    db.shift.findMany({
      where: user.role === 'CASHIER' ? { branchId, cashierId: user.id } : { branchId },
      include: SHIFT_INCLUDE,
      orderBy: { openedAt: 'desc' },
      take: 30
    }),
    db.shift.count({ where: { branchId, status: 'OPEN' } })
  ]);

  return {
    currentShift: openMine ? computeShiftSummary(openMine) : null,
    recentShifts: recentDb.map(computeShiftSummary),
    openBranchShiftCount
  };
}

export async function openCashierShift(
  user: AuthedUser,
  branchId: string,
  data: Record<string, unknown>
): Promise<ShiftSummaryRecord> {
  const db = database();
  const existing = await db.shift.findFirst({
    where: { branchId, cashierId: user.id, status: 'OPEN' }
  });
  if (existing) {
    fail('You already have an open shift for this branch. Close it with an X-Reading first.', 409);
  }

  const denominations = parseDenominations(data.denominations);
  let openingFund = Number(data.openingFund);
  if ((!Number.isFinite(openingFund) || openingFund < 0) && denominations) {
    openingFund = computeDenominationTotal(denominations);
  }
  if (!Number.isFinite(openingFund) || openingFund < 0 || openingFund > 10_000_000) {
    fail('Opening fund must be a valid non-negative amount.', 400);
  }
  const registerNo =
    typeof data.registerNo === 'string' && data.registerNo.trim()
      ? data.registerNo.trim().slice(0, 32)
      : 'COUNTER-1';

  const created = await db.shift.create({
    data: {
      branchId,
      cashierId: user.id,
      registerNo,
      status: 'OPEN',
      openingFund: roundMoney(openingFund).toFixed(2),
      denominationJson: denominations ? JSON.stringify(denominations) : null
    },
    include: SHIFT_INCLUDE
  });

  return computeShiftSummary(created);
}

export async function recordShiftCashMovement(
  user: AuthedUser,
  branchId: string,
  data: Record<string, unknown>
): Promise<ShiftSummaryRecord> {
  const type = String(data.type || '').toUpperCase();
  if (type !== 'CASH_IN' && type !== 'CASH_OUT') {
    fail('Movement type must be CASH_IN or CASH_OUT.', 400);
  }
  const amount = roundMoney(Number(data.amount));
  if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000) {
    fail('Amount must be greater than zero.', 400);
  }
  const reason = typeof data.reason === 'string' ? data.reason.trim().slice(0, 160) : '';
  if (!reason) fail('Please enter a reason for the cash movement.', 400);

  const db = database();
  const updated = await db.$transaction(async (tx) => {
    const shift = await tx.shift.findFirst({
      where: { branchId, cashierId: user.id, status: 'OPEN' },
      orderBy: { openedAt: 'desc' }
    });
    if (!shift) fail('Open a shift with an Opening Fund before recording cash movements.', 409);

    await tx.shiftCashMovement.create({
      data: {
        shiftId: shift.id,
        type,
        amount: amount.toFixed(2),
        reason,
        createdById: user.id
      }
    });

    return tx.shift.update({
      where: { id: shift.id },
      data:
        type === 'CASH_IN'
          ? { cashInTotal: { increment: amount } }
          : { cashOutTotal: { increment: amount } },
      include: SHIFT_INCLUDE
    });
  });

  return computeShiftSummary(updated);
}

export async function closeCashierShift(
  user: AuthedUser,
  branchId: string,
  data: Record<string, unknown>
): Promise<ShiftSummaryRecord> {
  const db = database();
  const denominations = parseDenominations(data.denominations);
  let actualCash =
    denominations != null ? computeDenominationTotal(denominations) : Number(data.actualCashCount);
  if (data.actualCashCount != null && Number.isFinite(Number(data.actualCashCount)) && denominations == null) {
    actualCash = Number(data.actualCashCount);
  }
  if (!Number.isFinite(actualCash) || actualCash < 0) {
    fail('Enter a valid closing cash count or denomination breakdown.', 400);
  }
  const closingNotes =
    typeof data.notes === 'string' && data.notes.trim() ? data.notes.trim().slice(0, 240) : null;

  const targetShiftId = typeof data.shiftId === 'string' && data.shiftId.trim() ? data.shiftId.trim() : null;

  const closed = await db.$transaction(async (tx) => {
    const shift = await tx.shift.findFirst({
      where: targetShiftId
        ? {
            id: targetShiftId,
            branchId,
            status: 'OPEN',
            ...(user.role === 'CASHIER' ? { cashierId: user.id } : {})
          }
        : { branchId, cashierId: user.id, status: 'OPEN' },
      include: SHIFT_INCLUDE,
      orderBy: { openedAt: 'desc' }
    });
    if (!shift) fail('No open shift found to close.', 404);

    const summary = computeShiftSummary(shift);
    const maxX = await tx.shift.aggregate({
      where: { branchId, xReadingNo: { not: null } },
      _max: { xReadingNo: true }
    });
    const nextXReadingNo = (maxX._max.xReadingNo ?? 0) + 1;
    const variance = roundMoney(actualCash - summary.expectedCash);

    return tx.shift.update({
      where: { id: shift.id },
      data: {
        status: 'CLOSED',
        closedAt: new Date(),
        xReadingNo: nextXReadingNo,
        grossSales: summary.grossSales.toFixed(2),
        netSales: summary.netSales.toFixed(2),
        vatAmount: summary.vatAmount.toFixed(2),
        vatExemptSales: summary.vatExemptSales.toFixed(2),
        discountTotal: summary.discountTotal.toFixed(2),
        voidCount: summary.voidCount,
        voidTotal: summary.voidTotal.toFixed(2),
        returnCount: summary.returnCount,
        returnTotal: summary.returnTotal.toFixed(2),
        firstSiNumber: summary.firstSiNumber,
        lastSiNumber: summary.lastSiNumber,
        expectedCash: summary.expectedCash.toFixed(2),
        actualCashCount: roundMoney(actualCash).toFixed(2),
        cashDiscrepancy: variance.toFixed(2),
        denominationJson: denominations ? JSON.stringify(denominations) : null,
        paymentBreakdownJson: JSON.stringify(summary.paymentBreakdown),
        closingNotes
      },
      include: SHIFT_INCLUDE
    });
  });

  return computeShiftSummary(closed);
}

export async function voidSettledOrder(
  user: AuthedUser,
  orderId: string,
  data: Record<string, unknown>
) {
  const reason = typeof data.reason === 'string' ? data.reason.trim().slice(0, 200) : '';
  if (!reason) fail('Void reason is required.', 400);

  const db = database();
  const target = await db.order.findUnique({
    where: { id: orderId },
    include: {
      items: true,
      shift: { select: { id: true, status: true, cashierId: true } }
    }
  });
  if (!target) fail('Transaction not found.', 404);

  if (user.role === 'CASHIER' || user.role === 'MANAGER') {
    if (user.branchId && target.branchId !== user.branchId) {
      fail('You cannot void transactions from another branch.', 403);
    }
  }
  if (target.status !== 'COMPLETED') {
    fail(`Transaction ${target.orderNumber} is already ${target.status.toLowerCase()}.`, 409);
  }

  // Enforce same-day / current open shift for cashiers
  if (user.role === 'CASHIER') {
    const today = manilaDateOnly();
    const orderDay = manilaDateOnly(target.createdAt);
    if (target.shift.status !== 'OPEN' || orderDay !== today) {
      fail('Cashiers can only void settled transactions from their current open shift today.', 403);
    }
  }

  // Check if business day is already closed by a BIR Z-Reading
  const orderDate = manilaDateOnly(target.createdAt);
  const existingZ = await db.zReading.findUnique({
    where: { branchId_businessDate: { branchId: target.branchId, businessDate: orderDate } }
  });
  if (existingZ) {
    fail(`Business date ${orderDate} is already locked by BIR Z-Reading #${existingZ.zReadingNo}.`, 409);
  }

  // Verify supervisor approval
  const approval = await verifySupervisorApproval(
    data.supervisorPassword,
    target.branchId,
    data.supervisorUsername
  );

  const voided = await db.$transaction(async (tx) => {
    const fresh = await tx.order.findUnique({
      where: { id: orderId },
      include: { items: true }
    });
    if (!fresh || fresh.status !== 'COMPLETED') {
      fail('Transaction is no longer eligible for voiding.', 409);
    }

    // Restore inventory stock for every line item (in base selling units)
    for (const item of fresh.items) {
      const restoreQty = Number(item.baseQty ?? item.qty);
      await tx.inventoryBalance.upsert({
        where: { branchId_productId: { branchId: fresh.branchId, productId: item.productId } },
        update: { currentStock: { increment: restoreQty } },
        create: {
          branchId: fresh.branchId,
          productId: item.productId,
          beginningQty: 0,
          currentStock: restoreQty
        }
      });
    }

    const updatedOrder = await tx.order.update({
      where: { id: fresh.id },
      data: {
        status: 'VOIDED',
        supervisorId: approval.supervisorId,
        voidReason: reason,
        voidedAt: new Date()
      }
    });

    await tx.shift.update({
      where: { id: fresh.shiftId },
      data: {
        grossSales: { decrement: Number(fresh.subtotal) },
        netSales: { decrement: Number(fresh.totalAmount) },
        vatAmount: { decrement: Number(fresh.vatAmount) },
        vatExemptSales: { decrement: Number(fresh.vatExemptSales) },
        discountTotal: { decrement: Number(fresh.discountAmount) },
        voidCount: { increment: 1 },
        voidTotal: { increment: Number(fresh.totalAmount) }
      }
    });

    return updatedOrder;
  });

  return {
    orderId: voided.id,
    orderNumber: voided.orderNumber,
    status: voided.status,
    voidedAt: voided.voidedAt?.toISOString() ?? new Date().toISOString(),
    voidReason: voided.voidReason,
    approvedBy: approval.supervisorName
  };
}

export async function returnSettledOrder(
  user: AuthedUser,
  orderId: string,
  data: Record<string, unknown>
) {
  const reason = typeof data.reason === 'string' ? data.reason.trim().slice(0, 180) : '';
  if (!reason) fail('Return reason is required.', 400);

  const condition =
    String(data.condition || 'GOOD_RESTOCK').toUpperCase() === 'DAMAGED_NO_RESTOCK'
      ? 'DAMAGED_NO_RESTOCK'
      : 'GOOD_RESTOCK';

  const db = database();
  const target = await db.order.findUnique({
    where: { id: orderId },
    include: { items: true }
  });
  if (!target) fail('Transaction not found.', 404);

  if (user.role === 'CASHIER' || user.role === 'MANAGER') {
    if (user.branchId && target.branchId !== user.branchId) {
      fail('You cannot process returns for another branch.', 403);
    }
  }
  if (target.status !== 'COMPLETED') {
    fail(`Transaction ${target.orderNumber} is already ${target.status.toLowerCase()}.`, 409);
  }

  const approval = await verifySupervisorApproval(
    data.supervisorPassword,
    target.branchId,
    data.supervisorUsername
  );

  // Resolve requested partial or full return items
  const rawReturnItems = Array.isArray(data.returnItems) ? data.returnItems : [];
  const requestedLines: { productId: string; description: string; qty: number; unitPrice: number; lineTotal: number }[] = [];

  if (rawReturnItems.length > 0) {
    for (const raw of rawReturnItems) {
      const entry = raw as Record<string, unknown>;
      const pid = String(entry.productId || '');
      const qty = Number(entry.qty);
      if (!pid || !Number.isFinite(qty) || qty <= 0) continue;
      const orderItem = target.items.find((i) => i.productId === pid);
      if (!orderItem) fail('Selected return item does not belong to this receipt.', 400);
      const maxQty = Number(orderItem.qty);
      if (qty > maxQty) fail(`Return qty for ${orderItem.description} cannot exceed purchased qty (${maxQty}).`, 400);
      const unitPrice = toNum(orderItem.unitPrice);
      requestedLines.push({
        productId: orderItem.productId,
        description: orderItem.description,
        qty,
        unitPrice,
        lineTotal: roundMoney(unitPrice * qty)
      });
    }
    if (requestedLines.length === 0) {
      fail('Select at least one item and quantity to return.', 400);
    }
  } else {
    for (const item of target.items) {
      requestedLines.push({
        productId: item.productId,
        description: item.description,
        qty: Number(item.qty),
        unitPrice: toNum(item.unitPrice),
        lineTotal: toNum(item.amount)
      });
    }
  }

  const isFullReturn =
    requestedLines.length === target.items.length &&
    target.items.every((item) => {
      const req = requestedLines.find((r) => r.productId === item.productId);
      return req != null && req.qty >= Number(item.qty);
    });

  const orderSubtotal = toNum(target.subtotal);
  const orderTotal = toNum(target.totalAmount);
  const returnedGross = roundMoney(requestedLines.reduce((sum, l) => sum + l.lineTotal, 0));
  const refundAmount = isFullReturn
    ? orderTotal
    : orderSubtotal > 0
      ? roundMoney((returnedGross / orderSubtotal) * orderTotal)
      : returnedGross;

  const conditionLabel = condition === 'GOOD_RESTOCK' ? 'RESTOCKED' : 'DAMAGED/NO-RESTOCK';
  const itemsTag = requestedLines.map((l) => `${l.qty}x ${l.description}`).join(', ');
  const storedReason = `[${isFullReturn ? 'RETURN' : 'PARTIAL RETURN'} · ${conditionLabel}] ${reason} (${itemsTag})`;

  const returned = await db.$transaction(async (tx) => {
    const fresh = await tx.order.findUnique({
      where: { id: orderId },
      include: { items: true }
    });
    if (!fresh || fresh.status !== 'COMPLETED') {
      fail('Transaction is no longer eligible for return.', 409);
    }

    // Only restore sellable shelf stock if returned in good condition (convert pack lines back to base selling units)
    if (condition === 'GOOD_RESTOCK') {
      for (const item of requestedLines) {
        const orderItem = fresh.items.find((fi) => fi.productId === item.productId);
        const origQty = orderItem ? Math.max(0.0001, Number(orderItem.qty)) : 1;
        const origBase = orderItem ? Number(orderItem.baseQty ?? orderItem.qty) : item.qty;
        const restoreQty =
          orderItem && orderItem.baseQty != null
            ? Math.round((item.qty * (origBase / origQty)) * 100) / 100
            : item.qty;
        await tx.inventoryBalance.upsert({
          where: { branchId_productId: { branchId: fresh.branchId, productId: item.productId } },
          update: { currentStock: { increment: restoreQty } },
          create: {
            branchId: fresh.branchId,
            productId: item.productId,
            beginningQty: 0,
            currentStock: restoreQty
          }
        });
      }
    }

    const updatedOrder = await tx.order.update({
      where: { id: fresh.id },
      data: {
        status: isFullReturn ? 'RETURNED' : 'COMPLETED',
        supervisorId: approval.supervisorId,
        voidReason: fresh.voidReason ? `${fresh.voidReason} | ${storedReason}` : storedReason,
        voidedAt: new Date()
      }
    });

    // Credit the exact refund amount to the cashier's currently open shift if available
    const activeShift = await tx.shift.findFirst({
      where: { branchId: fresh.branchId, cashierId: user.id, status: 'OPEN' },
      orderBy: { openedAt: 'desc' }
    });
    const shiftToUpdateId = activeShift?.id ?? fresh.shiftId;
    await tx.shift.update({
      where: { id: shiftToUpdateId },
      data: {
        returnCount: { increment: 1 },
        returnTotal: { increment: refundAmount }
      }
    });

    return updatedOrder;
  });

  return {
    orderId: returned.id,
    orderNumber: returned.orderNumber,
    status: returned.status,
    isFullReturn,
    refundAmount,
    returnedItems: requestedLines,
    condition,
    returnedAt: returned.voidedAt?.toISOString() ?? new Date().toISOString(),
    returnReason: storedReason,
    approvedBy: approval.supervisorName
  };
}

function mapZReading(
  row: Prisma.ZReadingGetPayload<{
    include: {
      branch: { select: { name: true } };
      generatedBy: { select: { fullName: true; username: true } };
    };
  }>
): ZReadingRecord {
  let paymentBreakdown = emptyPaymentBreakdown();
  if (row.paymentBreakdownJson) {
    try {
      paymentBreakdown = { ...paymentBreakdown, ...JSON.parse(row.paymentBreakdownJson) };
    } catch {
      // keep default
    }
  }
  return {
    id: row.id,
    zReadingNo: row.zReadingNo,
    businessDate: row.businessDate,
    branchId: row.branchId,
    branchName: row.branch.name,
    registerNo: row.registerNo,
    firstSiNumber: row.firstSiNumber,
    lastSiNumber: row.lastSiNumber,
    shiftCount: row.shiftCount,
    transactionCount: row.transactionCount,
    grossSales: roundMoney(toNum(row.grossSales)),
    discountTotal: roundMoney(toNum(row.discountTotal)),
    voidCount: row.voidCount,
    voidTotal: roundMoney(toNum(row.voidTotal)),
    returnCount: row.returnCount,
    returnTotal: roundMoney(toNum(row.returnTotal)),
    netSales: roundMoney(toNum(row.netSales)),
    vatableSales: roundMoney(toNum(row.vatableSales)),
    vatExemptSales: roundMoney(toNum(row.vatExemptSales)),
    vatAmount: roundMoney(toNum(row.vatAmount)),
    previousGrandTotal: roundMoney(toNum(row.previousGrandTotal)),
    newGrandTotal: roundMoney(toNum(row.newGrandTotal)),
    cashVarianceTotal: roundMoney(toNum(row.cashVarianceTotal)),
    paymentBreakdown,
    generatedBy: row.generatedBy.fullName || row.generatedBy.username,
    notes: row.notes,
    createdAt: row.createdAt.toISOString()
  };
}

export async function loadZReadings(branchId: string): Promise<ZReadingsPayload> {
  const db = database();
  const todayBusinessDate = manilaDateOnly();
  const [rows, openShiftCount, branchOrders] = await Promise.all([
    db.zReading.findMany({
      where: { branchId },
      include: {
        branch: { select: { name: true } },
        generatedBy: { select: { fullName: true, username: true } }
      },
      orderBy: { zReadingNo: 'desc' },
      take: 60
    }),
    db.shift.count({ where: { branchId, status: 'OPEN' } }),
    db.order.findMany({
      where: { branchId, status: 'COMPLETED' },
      select: {
        createdAt: true,
        subtotal: true,
        discountType: true,
        discountAmount: true,
        vatExemptSales: true,
        items: { select: { qty: true } }
      }
    })
  ]);

  const byDate = new Map<
    string,
    { totalItems: number; regDiscAmount: number; scDiscAmount: number; pwdDiscAmount: number; scLessVatAmount: number }
  >();
  for (const o of branchOrders) {
    const day = manilaDateOnly(o.createdAt);
    const cur = byDate.get(day) ?? {
      totalItems: 0,
      regDiscAmount: 0,
      scDiscAmount: 0,
      pwdDiscAmount: 0,
      scLessVatAmount: 0
    };
    const sub = toNum(o.subtotal);
    const disc = toNum(o.discountAmount);
    const exempt = toNum(o.vatExemptSales);
    if (o.discountType === 'REGULAR' || o.discountType === 'LINE_ITEM') {
      cur.regDiscAmount = roundMoney(cur.regDiscAmount + disc);
    } else if (o.discountType === 'SENIOR') {
      cur.scDiscAmount = roundMoney(cur.scDiscAmount + disc);
      cur.scLessVatAmount = roundMoney(cur.scLessVatAmount + Math.max(0, sub - exempt - disc));
    } else if (o.discountType === 'PWD') {
      cur.pwdDiscAmount = roundMoney(cur.pwdDiscAmount + disc);
      cur.scLessVatAmount = roundMoney(cur.scLessVatAmount + Math.max(0, sub - exempt - disc));
    }
    for (const li of o.items) {
      cur.totalItems = roundMoney(cur.totalItems + toNum(li.qty));
    }
    byDate.set(day, cur);
  }

  const zReadings = rows.map((r) => {
    const mapped = mapZReading(r);
    const extra = byDate.get(mapped.businessDate);
    return {
      ...mapped,
      totalItems: extra?.totalItems ?? 0,
      regDiscAmount: extra?.regDiscAmount ?? 0,
      scDiscAmount: extra?.scDiscAmount ?? 0,
      pwdDiscAmount: extra?.pwdDiscAmount ?? 0,
      scLessVatAmount: extra?.scLessVatAmount ?? 0,
      refundTotal: mapped.returnTotal
    };
  });
  const latest = zReadings[0];

  return {
    zReadings,
    todayBusinessDate,
    todayAlreadyFinalized: zReadings.some((z) => z.businessDate === todayBusinessDate),
    openShiftCount,
    lastGrandTotal: latest ? latest.newGrandTotal : 0,
    nextZReadingNo: latest ? latest.zReadingNo + 1 : 1
  };
}

export async function finalizeZReading(
  user: AuthedUser,
  branchId: string,
  data: Record<string, unknown>
): Promise<ZReadingRecord> {
  if (user.role !== 'ADMIN' && user.role !== 'MANAGER') {
    fail('Manager or Administrator access is required to post a BIR Z-Reading.', 403);
  }

  const businessDate =
    typeof data.businessDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.businessDate.trim())
      ? data.businessDate.trim()
      : manilaDateOnly();
  const notes =
    typeof data.notes === 'string' && data.notes.trim() ? data.notes.trim().slice(0, 240) : null;

  const db = database();
  const created = await db.$transaction(async (tx) => {
    const existing = await tx.zReading.findUnique({
      where: { branchId_businessDate: { branchId, businessDate } }
    });
    if (existing) {
      fail(`Z-Reading #${existing.zReadingNo} has already been finalized for ${businessDate}.`, 409);
    }

    const openShifts = await tx.shift.count({ where: { branchId, status: 'OPEN' } });
    if (openShifts > 0) {
      fail(
        `Cannot finalize Z-Reading while ${openShifts} cashier shift(s) are still OPEN. Post X-Reading cut-offs first.`,
        409
      );
    }

    // Load all orders and shifts for this branch and filter by Manila businessDate
    const [branchOrders, branchShifts, prevZ] = await Promise.all([
      tx.order.findMany({
        where: { branchId },
        orderBy: { createdAt: 'asc' }
      }),
      tx.shift.findMany({
        where: { branchId, status: 'CLOSED' }
      }),
      tx.zReading.findFirst({
        where: { branchId },
        orderBy: { zReadingNo: 'desc' }
      })
    ]);

    const dayOrders = branchOrders.filter((o) => manilaDateOnly(o.createdAt) === businessDate);
    const dayShifts = branchShifts.filter(
      (s) => manilaDateOnly(s.closedAt ?? s.openedAt) === businessDate
    );

    const paymentBreakdown = emptyPaymentBreakdown();
    let grossSales = 0;
    let discountTotal = 0;
    let voidCount = 0;
    let voidTotal = 0;
    let returnCount = 0;
    let returnTotal = 0;
    let netSales = 0;
    let vatableSales = 0;
    let vatExemptSales = 0;
    let vatAmount = 0;
    let transactionCount = 0;
    let firstSiNumber: string | null = null;
    let lastSiNumber: string | null = null;

    for (const o of dayOrders) {
      const si = o.invoiceNumber || o.orderNumber;
      if (!firstSiNumber) firstSiNumber = si;
      lastSiNumber = si;

      if (o.status === 'VOIDED') {
        voidCount += 1;
        voidTotal = roundMoney(voidTotal + toNum(o.totalAmount));
        continue;
      }
      if (o.status === 'RETURNED') {
        returnCount += 1;
        returnTotal = roundMoney(returnTotal + toNum(o.totalAmount));
        continue;
      }
      if (o.status !== 'COMPLETED') continue;

      transactionCount += 1;
      grossSales = roundMoney(grossSales + toNum(o.subtotal));
      discountTotal = roundMoney(discountTotal + toNum(o.discountAmount));
      netSales = roundMoney(netSales + toNum(o.totalAmount));
      vatableSales = roundMoney(vatableSales + toNum(o.vatableSales));
      vatExemptSales = roundMoney(vatExemptSales + toNum(o.vatExemptSales));
      vatAmount = roundMoney(vatAmount + toNum(o.vatAmount));
      paymentBreakdown[o.paymentMethod] = roundMoney(
        (paymentBreakdown[o.paymentMethod] ?? 0) + toNum(o.totalAmount)
      );
    }

    const shiftReturnCount = dayShifts.reduce((sum, s) => sum + (s.returnCount ?? 0), 0);
    const shiftReturnTotal = roundMoney(
      dayShifts.reduce((sum, s) => sum + toNum(s.returnTotal), 0)
    );
    const finalReturnCount = Math.max(returnCount, shiftReturnCount);
    const finalReturnTotal = Math.max(returnTotal, shiftReturnTotal);

    const cashVarianceTotal = roundMoney(
      dayShifts.reduce((sum, s) => sum + toNum(s.cashDiscrepancy), 0)
    );
    const previousGrandTotal = prevZ ? roundMoney(toNum(prevZ.newGrandTotal)) : 0;
    const newGrandTotal = roundMoney(previousGrandTotal + netSales);
    const nextZReadingNo = prevZ ? prevZ.zReadingNo + 1 : 1;

    const saved = await tx.zReading.create({
      data: {
        zReadingNo: nextZReadingNo,
        businessDate,
        branchId,
        generatedById: user.id,
        firstSiNumber,
        lastSiNumber,
        shiftCount: dayShifts.length,
        transactionCount,
        grossSales: grossSales.toFixed(2),
        discountTotal: discountTotal.toFixed(2),
        voidCount,
        voidTotal: voidTotal.toFixed(2),
        returnCount: finalReturnCount,
        returnTotal: finalReturnTotal.toFixed(2),
        netSales: netSales.toFixed(2),
        vatableSales: vatableSales.toFixed(2),
        vatExemptSales: vatExemptSales.toFixed(2),
        vatAmount: vatAmount.toFixed(2),
        previousGrandTotal: previousGrandTotal.toFixed(2),
        newGrandTotal: newGrandTotal.toFixed(2),
        cashVarianceTotal: cashVarianceTotal.toFixed(2),
        paymentBreakdownJson: JSON.stringify(paymentBreakdown),
        notes
      },
      include: {
        branch: { select: { name: true } },
        generatedBy: { select: { fullName: true, username: true } }
      }
    });

    // Stamp zReadingNo on the day's closed shifts
    if (dayShifts.length > 0) {
      await tx.shift.updateMany({
        where: { id: { in: dayShifts.map((s) => s.id) } },
        data: { zReadingNo: nextZReadingNo }
      });
    }

    return saved;
  });

  return mapZReading(created);
}
