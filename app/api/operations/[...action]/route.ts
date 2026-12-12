import { supplierPolicy, supplierFields, validateCoverageBranches, requireSupplierCoverage } from '@/lib/supplier-policy';
import { database } from '@/lib/db';
import { currentAccount } from '@/lib/accounts';
import { allowedOrigin } from '@/lib/account-security';
import {
  listProductCategories,
  loadOperationsBootstrap,
  upsertProductCategory
} from '@/lib/operations-db';
import {
  createDeliveryPlan,
  createRestockRequest,
  loadRestockSync,
  markNotificationsRead,
  updateDeliveryPlan,
  updateRestockRequest
} from '@/lib/restock-workflow';
import {
  createPayableForReceivingTx,
  deleteSupplier,
  deleteSupplierPayment,
  listArchivedSuppliers,
  recordSupplierPayment,
  restoreSupplier,
  reviewSupplierCatalogItem,
  updateSupplierPayment,
  upsertSupplierCatalogItem
} from '@/lib/supplier-supply-chain';
import {
  closeCashierShift,
  finalizeZReading,
  loadShiftState,
  loadZReadings,
  openCashierShift,
  recordShiftCashMovement,
  returnSettledOrder,
  verifySupervisorApproval,
  voidSettledOrder
} from '@/lib/shift-readings';
import type { DiscountType, PaymentMethod, PricingTier, PulloutReason, SupplierTerms } from '@prisma/client';

const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

function fail(message: string, status: number): never {
  throw Object.assign(new Error(message), { status });
}

async function readJson(request: Request, maxBytes = 65536) {
  const reader = request.body?.getReader();
  if (!reader) return fail('JSON body required.', 400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return fail('Request payload too large.', 413);
    }
    chunks.push(value);
  }
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') throw new Error();
    return parsed as Record<string, unknown>;
  } catch {
    return fail('Invalid JSON body.', 400);
  }
}

function moneyStr(cents: number): string {
  return (Math.round(cents) / 100).toFixed(2);
}

function toCents(n: unknown): number {
  const v = Number(n);
  if (!Number.isFinite(v)) return 0;
  return Math.round(v * 100);
}

function resolveBranchId(user: NonNullable<Awaited<ReturnType<typeof currentAccount>>>, requestedBranchId: unknown): string {
  if (user.role === 'MANAGER' || user.role === 'CASHIER') {
    if (!user.branchId) return fail('Your account is missing an assigned branch.', 403);
    return user.branchId;
  }
  if (typeof requestedBranchId !== 'string' || !requestedBranchId.trim()) {
    return fail('A valid branchId is required.', 400);
  }
  return requestedBranchId.trim();
}

async function handle(request: Request) {
  try {
    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/api\/operations\/?/, '');
    const method = request.method;

    if (method !== 'GET' && !allowedOrigin(request)) {
      return reply({ error: 'Request origin is not allowed.' }, 403);
    }

    const user = await currentAccount();
    if (!user) return reply({ error: 'Sign in required.' }, 401);

    const db = database();

    // 1. BOOTSTRAP: Load real PostgreSQL branches, suppliers, inventory, orders, receivings, pullouts
    if (path === 'bootstrap' && method === 'GET') {
      const payload = await loadOperationsBootstrap(user);
      return reply(payload);
    }

    // 1b. RESTOCK REQUESTS, PLANNED DELIVERIES & NOTIFICATIONS (role-scoped inside lib/restock-workflow.ts)
    if (path === 'restock-sync' && method === 'GET') {
      const payload = await loadRestockSync(user);
      return reply(payload);
    }

    if (path === 'notifications/read' && method === 'POST') {
      const data = await readJson(request);
      const result = await markNotificationsRead(user, data);
      return reply(result);
    }

    if (path === 'restock-requests' && method === 'POST') {
      const data = await readJson(request);
      const branchId = resolveBranchId(user, data.branchId);
      const result = await createRestockRequest(user, data, branchId);
      return reply(result, 201);
    }

    const restockReqId = path.match(/^restock-requests\/([^/]+)$/)?.[1];
    if (restockReqId && method === 'PATCH') {
      const data = await readJson(request);
      const result = await updateRestockRequest(user, restockReqId, data);
      return reply(result);
    }

    if (path === 'delivery-plans' && method === 'POST') {
      const data = await readJson(request);
      const result = await createDeliveryPlan(user, data);
      return reply(result, 201);
    }

    const deliveryPlanId = path.match(/^delivery-plans\/([^/]+)$/)?.[1];
    if (deliveryPlanId && method === 'PATCH') {
      const data = await readJson(request);
      const result = await updateDeliveryPlan(user, deliveryPlanId, data);
      return reply(result);
    }

    // 1c. SUPPLIER CATALOG OFFERINGS & AVAILABILITY
    if (path === 'supplier-catalog' && method === 'POST') {
      const data = await readJson(request);
      const result = await upsertSupplierCatalogItem(user, data);
      return reply(result, 201);
    }

    const catalogReviewId = path.match(/^supplier-catalog\/([^/]+)\/review$/)?.[1];
    if (catalogReviewId && method === 'POST') {
      const data = await readJson(request);
      const result = await reviewSupplierCatalogItem(user, catalogReviewId, data);
      return reply(result);
    }

    const catalogItemId = path.match(/^supplier-catalog\/([^/]+)$/)?.[1];
    if (catalogItemId && method === 'PATCH') {
      const data = await readJson(request);
      const result = await upsertSupplierCatalogItem(user, data, catalogItemId);
      return reply(result);
    }

    // 1d. SUPPLIER ACCOUNTS PAYABLE PAYMENTS (RECORD, EDIT, PROOF, DELETE)
    const PROOF_PAYLOAD_MAX_BYTES = 4 * 1024 * 1024; // 4 MB for receipt image / PDF proof
    const editOrDeletePaymentId = path.match(/^payables\/payments\/([^/]+)$/)?.[1];
    if (editOrDeletePaymentId && method === 'PATCH') {
      const data = await readJson(request, PROOF_PAYLOAD_MAX_BYTES);
      const result = await updateSupplierPayment(user, editOrDeletePaymentId, data);
      return reply(result);
    }
    if (editOrDeletePaymentId && method === 'DELETE') {
      const result = await deleteSupplierPayment(user, editOrDeletePaymentId);
      return reply(result);
    }

    const payablePaymentId = path.match(/^payables\/([^/]+)\/payments$/)?.[1];
    if (payablePaymentId && method === 'POST') {
      const data = await readJson(request, PROOF_PAYLOAD_MAX_BYTES);
      const result = await recordSupplierPayment(user, payablePaymentId, data);
      return reply(result, 201);
    }

    if (path === 'suppliers/archived' && method === 'GET') {
      const result = await listArchivedSuppliers(user);
      return reply(result);
    }

    const restoreSupplierId = path.match(/^suppliers\/([^/]+)\/restore$/)?.[1];
    if (restoreSupplierId && method === 'POST') {
      const result = await restoreSupplier(user, restoreSupplierId);
      return reply(result);
    }

    const deleteSupplierId = path.match(/^suppliers\/([^/]+)$/)?.[1];
    if (deleteSupplierId && method === 'DELETE') {
      const result = await deleteSupplier(user, deleteSupplierId);
      return reply(result);
    }

    // Suppliers are read-only on remaining store operations endpoints
    if (user.role === 'SUPPLIER') {
      return reply({ error: 'Supplier accounts do not have write permissions here.' }, 403);
    }

    // 1c. SHIFTS (OPENING FUND, CASH IN/OUT, CLOSING FUND & X-READING) & BIR Z-READINGS
    if (path === 'shifts' && method === 'GET') {
      const branchId = resolveBranchId(user, url.searchParams.get('branchId'));
      const payload = await loadShiftState(user, branchId);
      return reply(payload);
    }

    if (path === 'shifts/open' && method === 'POST') {
      const data = await readJson(request);
      const branchId = resolveBranchId(user, data.branchId);
      const shift = await openCashierShift(user, branchId, data);
      return reply({ shift }, 201);
    }

    if (path === 'shifts/cash-movement' && method === 'POST') {
      const data = await readJson(request);
      const branchId = resolveBranchId(user, data.branchId);
      const shift = await recordShiftCashMovement(user, branchId, data);
      return reply({ shift }, 201);
    }

    if (path === 'shifts/close' && method === 'POST') {
      const data = await readJson(request);
      const branchId = resolveBranchId(user, data.branchId);
      const shift = await closeCashierShift(user, branchId, data);
      return reply({ shift }, 200);
    }

    if (path === 'z-readings' && method === 'GET') {
      const branchId = resolveBranchId(user, url.searchParams.get('branchId'));
      const payload = await loadZReadings(branchId);
      return reply(payload);
    }

    if (path === 'z-readings' && method === 'POST') {
      const data = await readJson(request);
      const branchId = resolveBranchId(user, data.branchId);
      const zReading = await finalizeZReading(user, branchId, data);
      return reply({ zReading }, 201);
    }

    const voidOrderId = path.match(/^orders\/([^/]+)\/void$/)?.[1];
    if (voidOrderId && method === 'POST') {
      const data = await readJson(request);
      const result = await voidSettledOrder(user, voidOrderId, data);
      return reply(result, 200);
    }

    const returnOrderId = path.match(/^orders\/([^/]+)\/return$/)?.[1];
    if (returnOrderId && method === 'POST') {
      const data = await readJson(request);
      const result = await returnSettledOrder(user, returnOrderId, data);
      return reply(result, 200);
    }

    // 2. COMPLETE POS ORDER (ADMIN, MANAGER, CASHIER)
    if (path === 'orders' && method === 'POST') {
      const data = await readJson(request);
      const branchId = resolveBranchId(user, data.branchId);
      const branch = await db.branch.findFirst({ where: { id: branchId, isActive: true } });
      if (!branch) return reply({ error: 'Selected branch not found or inactive.' }, 400);

      const rawItems = Array.isArray(data.items) ? data.items : [];
      if (rawItems.length === 0) return reply({ error: 'Order must contain at least one item.' }, 400);

      const pricingTier: PricingTier =
        data.pricingTier === 'WHOLESALE'
          ? 'WHOLESALE'
          : data.pricingTier === 'SPECIAL'
            ? 'SPECIAL'
            : 'RETAIL';

      const paymentMethodRaw = String(data.paymentMethod || 'CASH');
      const allowedPayments: PaymentMethod[] = ['CASH', 'GCASH', 'MAYA', 'CREDIT_CARD', 'CHARGE_ACCOUNT'];
      const paymentMethod: PaymentMethod = allowedPayments.includes(paymentMethodRaw as PaymentMethod)
        ? (paymentMethodRaw as PaymentMethod)
        : 'CASH';

      const discountTypeRaw = String(data.discountType || 'NONE');
      const allowedDiscounts: DiscountType[] = ['NONE', 'SENIOR', 'PWD', 'REGULAR', 'LINE_ITEM'];
      const discountType: DiscountType = allowedDiscounts.includes(discountTypeRaw as DiscountType)
        ? (discountTypeRaw as DiscountType)
        : 'NONE';

      const customerName =
        typeof data.customerName === 'string' && data.customerName.trim()
          ? data.customerName.trim().slice(0, 120)
          : 'Walk-in customer';
      const paymentRefNo =
        typeof data.paymentRef === 'string' && data.paymentRef.trim()
          ? data.paymentRef.trim().slice(0, 80)
          : null;
      const scPwdIdNumber =
        typeof data.scPwdId === 'string' && data.scPwdId.trim()
          ? data.scPwdId.trim().slice(0, 60)
          : null;
      const clientDiscountCents = Math.max(0, toCents(data.discountAmount));
      const amountTenderedCents = Math.max(0, toCents(data.amountTendered));
      const isVatExemptOverride = Boolean(data.isVatExemptOverride);
      const vatOverrideReason =
        typeof data.vatOverrideReason === 'string' && data.vatOverrideReason.trim()
          ? data.vatOverrideReason.trim().slice(0, 160)
          : null;

      // Detect if any line has a price override or per-item VAT exemption, or whole-order VAT override
      const hasAnyOverride =
        isVatExemptOverride ||
        rawItems.some((raw) => {
          const item = raw as Record<string, unknown>;
          return item.overrideUnitPrice != null || Boolean(item.isVatExempt);
        });

      let overrideSupervisorId: string | null = null;
      if (hasAnyOverride) {
        const approval = await verifySupervisorApproval(
          data.supervisorPassword,
          branchId,
          data.supervisorUsername
        );
        overrideSupervisorId = approval.supervisorId;
      }

      const created = await db.$transaction(async (tx) => {
        // Validate each item against live PostgreSQL product & branch inventory
        const productIds = rawItems.map((i) => String((i as Record<string, unknown>).productId || ''));
        const dbProducts = await tx.product.findMany({
          where: { id: { in: productIds }, isActive: true }
        });
        const productById = new Map(dbProducts.map((p) => [p.id, p]));

        let subtotalCents = 0;
        let vatableLineGrossCents = 0;
        let vatExemptLineGrossCents = 0;
        const orderLines: {
          productId: string;
          barcode: string;
          description: string;
          qty: number;
          baseQty: number;
          uom: string;
          unitCost: string;
          originalUnitPrice: string | null;
          unitPrice: string;
          isPriceOverridden: boolean;
          priceOverrideReason: string | null;
          isVatExempt: boolean;
          amount: string;
        }[] = [];

        for (const raw of rawItems) {
          const item = raw as Record<string, unknown>;
          const productId = String(item.productId || '');
          const qty = Number(item.qty);
          if (!Number.isFinite(qty) || qty <= 0) fail('Item quantity must be greater than zero.', 400);

          const product = productById.get(productId);
          if (!product) return fail('One or more items are no longer active.', 400);

          const packSize = Math.max(1, product.qtyPerBox ?? 1);
          const restockLabel = (product.restockUom || product.uom || '').trim();
          const canSellByPack =
            packSize > 1 &&
            restockLabel.toLowerCase() !== (product.uom || 'pcs').trim().toLowerCase();
          const soldAsPack = String(item.soldUnit || 'UNIT').toUpperCase() === 'PACK' && canSellByPack;
          const unitMultiplier = soldAsPack ? packSize : 1;
          const stockDeductQty = Math.round(qty * unitMultiplier * 100) / 100;

          const balance = await tx.inventoryBalance.findUnique({
            where: { branchId_productId: { branchId, productId } }
          });
          const available = balance ? Number(balance.currentStock) : 0;
          if (stockDeductQty > available) {
            fail(
              `Insufficient stock for ${product.itemName} (need ${stockDeductQty} ${product.uom}, available: ${available} ${product.uom}).`,
              409
            );
          }

          let catalogPriceCents: number;
          if (soldAsPack) {
            if (product.packPrice != null && Number(product.packPrice) > 0) {
              catalogPriceCents = toCents(product.packPrice);
            } else {
              const basePerUnit =
                product.wholesalePrice != null && Number(product.wholesalePrice) > 0
                  ? Number(product.wholesalePrice)
                  : Number(product.retailPrice);
              catalogPriceCents = toCents(basePerUnit * packSize);
            }
          } else {
            catalogPriceCents =
              pricingTier === 'WHOLESALE' && product.wholesalePrice != null
                ? toCents(product.wholesalePrice)
                : pricingTier === 'SPECIAL' && product.specialPrice != null
                  ? toCents(product.specialPrice)
                  : toCents(product.retailPrice);
          }

          let unitPriceCents = catalogPriceCents;
          let isPriceOverridden = false;
          let priceOverrideReason: string | null = null;
          if (item.overrideUnitPrice != null) {
            const overrideCents = toCents(item.overrideUnitPrice);
            if (!Number.isFinite(overrideCents) || overrideCents <= 0) {
              fail(`Invalid override price for ${product.itemName}.`, 400);
            }
            if (overrideCents !== catalogPriceCents) {
              unitPriceCents = overrideCents;
              isPriceOverridden = true;
              priceOverrideReason =
                typeof item.priceOverrideReason === 'string' && item.priceOverrideReason.trim()
                  ? item.priceOverrideReason.trim().slice(0, 160)
                  : 'Supervisor price override';
            }
          }

          const lineVatExempt = isVatExemptOverride || Boolean(item.isVatExempt);
          // If VAT is removed on a VAT-inclusive price (and not already SC/PWD handled via discount), strip 12% VAT cleanly
          const effectiveUnitCents =
            lineVatExempt && discountType !== 'SENIOR' && discountType !== 'PWD'
              ? Math.round(unitPriceCents / 1.12)
              : unitPriceCents;

          const lineCents = Math.round(effectiveUnitCents * qty);
          subtotalCents += lineCents;
          if (lineVatExempt) {
            vatExemptLineGrossCents += lineCents;
          } else {
            vatableLineGrossCents += lineCents;
          }

          await tx.inventoryBalance.update({
            where: { branchId_productId: { branchId, productId } },
            data: { currentStock: { decrement: stockDeductQty } }
          });

          orderLines.push({
            productId: product.id,
            barcode: product.barcode,
            description: product.itemName,
            qty,
            baseQty: stockDeductQty,
            uom: soldAsPack ? `${restockLabel} (${packSize} ${product.uom})` : product.uom,
            unitCost: (Number(product.unitCost) * unitMultiplier).toFixed(2),
            originalUnitPrice: isPriceOverridden ? moneyStr(catalogPriceCents) : null,
            unitPrice: moneyStr(effectiveUnitCents),
            isPriceOverridden,
            priceOverrideReason,
            isVatExempt: lineVatExempt,
            amount: moneyStr(lineCents)
          });
        }

        const safeDiscountCents = Math.min(subtotalCents, clientDiscountCents);
        const totalCents = Math.max(0, subtotalCents - safeDiscountCents);

        if (paymentMethod !== 'CHARGE_ACCOUNT' && amountTenderedCents < totalCents) {
          fail('Tendered amount is less than total due.', 400);
        }

        const effectiveTenderCents =
          paymentMethod === 'CHARGE_ACCOUNT' ? totalCents : amountTenderedCents;
        const changeCents = Math.max(0, effectiveTenderCents - totalCents);

        const isWholeVatExempt =
          discountType === 'SENIOR' || discountType === 'PWD' || isVatExemptOverride;
        let vatableCents = 0;
        let vatCents = 0;
        let vatExemptCents = 0;
        if (isWholeVatExempt) {
          vatExemptCents = totalCents;
        } else if (vatExemptLineGrossCents > 0 && subtotalCents > 0) {
          // Mixed cart: prorate any order discount proportionally between VATable and Non-VAT lines
          const exemptPortion = Math.round((vatExemptLineGrossCents / subtotalCents) * totalCents);
          const vatableGrossPortion = Math.max(0, totalCents - exemptPortion);
          vatableCents = Math.round(vatableGrossPortion / 1.12);
          vatCents = vatableGrossPortion - vatableCents;
          vatExemptCents = exemptPortion;
        } else {
          vatableCents = Math.round(totalCents / 1.12);
          vatCents = totalCents - vatableCents;
        }

        // Reuse open shift or open one for this cashier+branch
        let shift = await tx.shift.findFirst({
          where: { branchId, cashierId: user.id, status: 'OPEN' },
          orderBy: { openedAt: 'desc' }
        });
        if (!shift) {
          shift = await tx.shift.create({
            data: {
              branchId,
              cashierId: user.id,
              status: 'OPEN',
              openingFund: '0.00'
            }
          });
        }

        const seq = `${Date.now().toString().slice(-8)}${Math.floor(10 + Math.random() * 89)}`;
        const orderNumber = `POS-${branch.code}-${seq}`;

        const order = await tx.order.create({
          data: {
            orderNumber,
            branchId,
            shiftId: shift.id,
            cashierId: user.id,
            supervisorId: overrideSupervisorId,
            isVatExemptOverride,
            vatOverrideReason,
            status: 'COMPLETED',
            pricingTier,
            customerName,
            subtotal: moneyStr(subtotalCents),
            discountType,
            discountAmount: moneyStr(safeDiscountCents),
            scPwdIdNumber,
            vatableSales: moneyStr(vatableCents),
            vatExemptSales: moneyStr(vatExemptCents),
            vatAmount: moneyStr(vatCents),
            totalAmount: moneyStr(totalCents),
            amountTendered: moneyStr(effectiveTenderCents),
            changeAmount: moneyStr(changeCents),
            paymentMethod,
            paymentRefNo,
            items: { create: orderLines }
          }
        });

        await tx.shift.update({
          where: { id: shift.id },
          data: {
            grossSales: { increment: Number(moneyStr(subtotalCents)) },
            netSales: { increment: Number(moneyStr(totalCents)) },
            vatAmount: { increment: Number(moneyStr(vatCents)) },
            vatExemptSales: { increment: Number(moneyStr(vatExemptCents)) },
            discountTotal: { increment: Number(moneyStr(safeDiscountCents)) }
          }
        });

        return order;
      });

      return reply({ orderId: created.id, orderNumber: created.orderNumber }, 201);
    }

    // All remaining mutations require ADMIN or MANAGER
    if (user.role !== 'ADMIN' && user.role !== 'MANAGER') {
      return reply({ error: 'Manager or Administrator access required.' }, 403);
    }

    // 3. CREATE OR UPDATE PRODUCT
    if (path === 'products' && method === 'POST') {
      const data = await readJson(request);
      const barcode = typeof data.barcode === 'string' ? data.barcode.trim() : '';
      const itemName = typeof data.itemName === 'string' ? data.itemName.trim() : '';
      if (!barcode || !itemName) return reply({ error: 'Barcode and item name are required.' }, 400);

      const unitCost = Number(data.unitCost);
      const retailPrice = Number(data.retailPrice);
      const wholesalePrice = Number(data.wholesalePrice ?? retailPrice);
      const specialPrice = Number(data.specialPrice ?? wholesalePrice);
      if (!Number.isFinite(unitCost) || unitCost < 0 || !Number.isFinite(retailPrice) || retailPrice <= 0) {
        return reply({ error: 'Valid unit cost and retail price are required.' }, 400);
      }

      // Resolve supplier by id or code
      let supplier =
        typeof data.supplierId === 'string' && data.supplierId
          ? await db.supplier.findUnique({ where: { id: data.supplierId } })
          : null;
      if (!supplier && typeof data.supplierCode === 'string' && data.supplierCode) {
        supplier = await db.supplier.findUnique({ where: { code: data.supplierCode } });
      }
      if (!supplier) {
        supplier = await db.supplier.findFirst({ where: { isActive: true }, orderBy: { code: 'asc' } });
      }
      if (!supplier) return reply({ error: 'Create a supplier before adding products.' }, 400);

      const existingById =
        typeof data.id === 'string' && data.id
          ? await db.product.findUnique({ where: { id: data.id } })
          : null;

      const clampPercent = (n: number) => Math.max(-999.99, Math.min(999.99, Number.isFinite(n) ? n : 0));
      const rawMarkup =
        unitCost > 0 ? Math.round(((retailPrice - unitCost) / unitCost) * 10000) / 100 : 0;
      const markupPercent = clampPercent(rawMarkup);
      const safeWholesalePrice = Number.isFinite(wholesalePrice) ? wholesalePrice : retailPrice;
      const safeSpecialPrice = Number.isFinite(specialPrice) ? specialPrice : safeWholesalePrice;
      const rawWholesaleDiscount =
        Number.isFinite(Number(data.wholesaleDiscount))
          ? Number(data.wholesaleDiscount)
          : retailPrice > 0
            ? Math.round(((retailPrice - safeWholesalePrice) / retailPrice) * 10000) / 100
            : 0;
      const safeWholesaleDiscount = clampPercent(rawWholesaleDiscount);
      const parsedPackPrice =
        data.packPrice !== undefined &&
        data.packPrice !== null &&
        data.packPrice !== '' &&
        Number.isFinite(Number(data.packPrice)) &&
        Number(data.packPrice) > 0
          ? Number(data.packPrice)
          : null;

      const MAX_MONEY = 99_999_999.99;
      if (
        unitCost > MAX_MONEY ||
        retailPrice > MAX_MONEY ||
        safeWholesalePrice > MAX_MONEY ||
        safeSpecialPrice > MAX_MONEY ||
        (parsedPackPrice != null && parsedPackPrice > MAX_MONEY)
      ) {
        return reply({ error: 'Price or cost value is too large (max ₱99,999,999.99).' }, 400);
      }

      const productData = {
        barcode,
        itemCode: typeof data.itemCode === 'string' && data.itemCode.trim() ? data.itemCode.trim() : barcode,
        stickerName: typeof data.stickerName === 'string' && data.stickerName.trim() ? data.stickerName.trim() : itemName.slice(0, 24),
        itemName,
        genericName: typeof data.genericName === 'string' ? data.genericName.trim() || null : null,
        uom: typeof data.uom === 'string' && data.uom.trim() ? data.uom.trim() : 'pcs',
        restockUom:
          typeof data.restockUom === 'string' && data.restockUom.trim()
            ? data.restockUom.trim()
            : typeof data.uom === 'string' && data.uom.trim()
              ? data.uom.trim()
              : 'pcs',
        department: typeof data.department === 'string' && data.department.trim() ? data.department.trim() : 'Grocery',
        division: typeof data.division === 'string' ? data.division.trim() || null : null,
        brand: typeof data.brand === 'string' ? data.brand.trim() || null : null,
        section: typeof data.section === 'string' ? data.section.trim() || null : null,
        unitCost: unitCost.toFixed(2),
        retailPrice: retailPrice.toFixed(2),
        wholesalePrice: safeWholesalePrice.toFixed(2),
        wholesaleDiscount: safeWholesaleDiscount.toFixed(2),
        specialPrice: safeSpecialPrice.toFixed(2),
        packPrice: parsedPackPrice != null ? parsedPackPrice.toFixed(2) : null,
        markupPercent: markupPercent.toFixed(2),
        minStockAlert: Math.max(0, Math.min(2_147_483_647, Math.round(Number(data.minStockAlert ?? 10)))),
        qtyPerBox: Math.max(1, Math.min(2_147_483_647, Math.round(Number(data.qtyPerBox ?? 1)))),
        isSeniorEligible: Boolean(data.isSeniorEligible),
        isScaleTag: Boolean(data.isScaleTag),
        isActive: data.isActive !== false,
        supplierId: supplier.id
      };

      const saved = await db.$transaction(async (tx) => {
        if (existingById) {
          return tx.product.update({ where: { id: existingById.id }, data: productData });
        }
        const created = await tx.product.create({ data: productData });
        const activeBranches = await tx.branch.findMany({ where: { isActive: true } });
        const targetBranchId =
          user.role === 'MANAGER'
            ? user.branchId
            : typeof data.branchId === 'string' && data.branchId
              ? data.branchId
              : activeBranches[0]?.id;
        const initQty = Math.max(0, Number(data.beginningQty ?? 0));

        for (const b of activeBranches) {
          const qty = b.id === targetBranchId ? initQty : 0;
          await tx.inventoryBalance.create({
            data: {
              branchId: b.id,
              productId: created.id,
              beginningQty: qty,
              currentStock: qty
            }
          });
        }
        return created;
      });

      if (productData.department) {
        await upsertProductCategory(productData.department);
      }

      return reply({ productId: saved.id }, existingById ? 200 : 201);
    }

    // 4. SOFT-DELETE PRODUCT (ADMIN ONLY)
    const deleteProductId = path.match(/^products\/([^/]+)$/)?.[1];
    if (deleteProductId && method === 'DELETE') {
      if (user.role !== 'ADMIN') return reply({ error: 'Administrator access required.' }, 403);
      await db.product.update({ where: { id: deleteProductId }, data: { isActive: false } });
      return reply({ ok: true });
    }

    // 5. BULK PRICE UPDATE (ADMIN ONLY)
    if (path === 'bulk-price' && method === 'POST') {
      if (user.role !== 'ADMIN') return reply({ error: 'Administrator access required.' }, 403);
      const data = await readJson(request);
      const supplierCode = String(data.supplierCode || 'ALL');
      const percentDelta = Number(data.percentDelta);
      if (!Number.isFinite(percentDelta) || percentDelta <= -90 || percentDelta > 500) {
        return reply({ error: 'Invalid percentage delta.' }, 400);
      }

      const multiplier = 1 + percentDelta / 100;
      const targets = await db.product.findMany({
        where: {
          isActive: true,
          ...(supplierCode !== 'ALL' ? { supplier: { code: supplierCode } } : {})
        }
      });

      await db.$transaction(
        targets.map((p) => {
          const newRetail = Math.round(Number(p.retailPrice) * multiplier * 100) / 100;
          const newWholesale = Math.round(Number(p.wholesalePrice ?? p.retailPrice) * multiplier * 100) / 100;
          const newSpecial = Math.round(Number(p.specialPrice ?? newWholesale) * multiplier * 100) / 100;
          const cost = Number(p.unitCost);
          const markup = cost > 0 ? Math.round(((newRetail - cost) / cost) * 10000) / 100 : 0;
          return db.product.update({
            where: { id: p.id },
            data: {
              retailPrice: newRetail.toFixed(2),
              wholesalePrice: newWholesale.toFixed(2),
              specialPrice: newSpecial.toFixed(2),
              markupPercent: markup.toFixed(2)
            }
          });
        })
      );

      return reply({ updated: targets.length });
    }

    // 6. CREATE SUPPLIER (auto-generates code if omitted)
    if (path === 'suppliers' && method === 'POST') {
      const data = await readJson(request);
      const name = typeof data.name === 'string' ? data.name.trim() : '';
      if (!name || name.length < 2 || name.length > 120) {
        return reply({ error: 'Supplier name must be 2–120 characters.' }, 400);
      }
      let code = typeof data.code === 'string' ? data.code.trim().toUpperCase() : '';
      if (!code) {
        const count = await db.supplier.count();
        code = `SUP-${String(count + 1).padStart(3, '0')}`;
        while (await db.supplier.findUnique({ where: { code } })) {
          code = `SUP-${Math.floor(1000 + Math.random() * 9000)}`;
        }
      }
      const policy = supplierPolicy(user.role === 'MANAGER' ? { ...data, branchScope: 'SELECTED_BRANCHES', branchIds: [user.branchId] } : data);
      const { branchIds, ...policyData } = policy;

      const created = await db.$transaction(async tx => {
        await validateCoverageBranches(tx, branchIds);
        const saved = await tx.supplier.create({
        data: {
          code,
          name,
          ...policyData,
          branches: { create: branchIds.map(branchId => ({ branchId })) },
          tinNo: typeof data.tinNo === 'string' ? data.tinNo.trim() || null : null,
          contactPerson: typeof data.contactPerson === 'string' ? data.contactPerson.trim() || null : null,
          phone: typeof data.phone === 'string' ? data.phone.trim() || null : null,
          email: typeof data.email === 'string' ? data.email.trim() || null : null,
          address: typeof data.address === 'string' ? data.address.trim() || null : null
        }, include: { branches: true }
        });
        await tx.accountAudit.create({ data: { actorId: user.id, targetId: saved.id, action: 'SUPPLIER_CREATED' } });
        return saved;
      });
      return reply(
        {
          supplierId: created.id,
          supplier: { id: created.id, code: created.code, name: created.name, terms: created.terms, ...supplierFields(created) }
        },
        201
      );
    }

    const supplierId = path.match(/^suppliers\/([^/]+)$/)?.[1];
    if (supplierId && method === 'PATCH') {
      if (user.role !== 'ADMIN') return reply({ error: 'Administrator access required.' }, 403);
      const data = await readJson(request);
      const policyKeys = ['branchScope', 'branchIds', 'terms', 'paymentTiming', 'paymentNetDays', 'paymentTermsNote'];
      const profileKeys = ['name', 'tinNo', 'address', 'contactPerson', 'phone', 'email'];
      const hasPolicy = policyKeys.some(key => key in data);
      const hasProfile = profileKeys.some(key => key in data);
      if (!hasPolicy && !hasProfile) return reply({ error: 'Provide supplier details, coverage, or payment terms to update.' }, 400);
      const saved = await db.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM "Supplier" WHERE id = ${supplierId} FOR UPDATE`;
        const existing = await tx.supplier.findUnique({ where: { id: supplierId }, include: { branches: true } });
        if (!existing) return fail('Supplier not found.', 404);
        const policyPatch: Record<string, unknown> = {};
        if (hasPolicy) {
          const { branchIds, ...policy } = supplierPolicy(data, existing);
          const changingCoverage = 'branchIds' in data || 'branchScope' in data;
          if (changingCoverage) await validateCoverageBranches(tx, branchIds);
          Object.assign(policyPatch, policy);
          if (changingCoverage) {
            policyPatch.branches = { deleteMany: {}, create: branchIds.map(branchId => ({ branchId })) };
          }
        }
        const profilePatch: Record<string, unknown> = {};
        if ('name' in data) {
          const nextName = typeof data.name === 'string' ? data.name.trim() : '';
          if (!nextName || nextName.length < 2 || nextName.length > 120) return fail('Company name must be 2–120 characters.', 400);
          profilePatch.name = nextName;
        }
        if ('tinNo' in data) profilePatch.tinNo = typeof data.tinNo === 'string' ? data.tinNo.trim() || null : null;
        if ('address' in data) profilePatch.address = typeof data.address === 'string' ? data.address.trim() || null : null;
        if ('contactPerson' in data) profilePatch.contactPerson = typeof data.contactPerson === 'string' ? data.contactPerson.trim() || null : null;
        if ('phone' in data) profilePatch.phone = typeof data.phone === 'string' ? data.phone.trim() || null : null;
        if ('email' in data) profilePatch.email = typeof data.email === 'string' ? data.email.trim() || null : null;

        const supplier = await tx.supplier.update({
          where: { id: supplierId },
          data: { ...policyPatch, ...profilePatch },
          include: { branches: true }
        });
        await tx.accountAudit.create({ data: { actorId: user.id, targetId: supplierId, action: hasProfile ? 'SUPPLIER_UPDATED' : 'SUPPLIER_POLICY_UPDATED' } });
        return supplier;
      });
      return reply({
        supplier: {
          id: saved.id,
          code: saved.code,
          name: saved.name,
          tinNo: saved.tinNo || '—',
          address: saved.address || '—',
          contactPerson: saved.contactPerson || '—',
          phone: saved.phone || '—',
          terms: saved.terms,
          ...supplierFields(saved)
        }
      });
    }

    // 6b. LIST / CREATE PRODUCT CATEGORIES
    if (path === 'categories' && method === 'GET') {
      const rows = await listProductCategories();
      return reply({ categories: rows.map((c) => c.name) });
    }

    if (path === 'categories' && method === 'POST') {
      const data = await readJson(request);
      const name = typeof data.name === 'string' ? data.name.trim().replace(/\s+/g, ' ') : '';
      if (!name || name.length < 2 || name.length > 60) {
        return reply({ error: 'Category name must be 2–60 characters.' }, 400);
      }

      const result = await upsertProductCategory(name);
      return reply(
        { category: { id: result.id, name: result.name } },
        result.created ? 201 : 200
      );
    }

    // 7. RECORD DELIVERY / RECEIVING (supports single item or multi-item / linked deliveryPlanId)
    if (path === 'receivings' && method === 'POST') {
      const data = await readJson(request);
      const branchId = resolveBranchId(user, data.branchId);
      const drNumber =
        typeof data.drNumber === 'string' && data.drNumber.trim()
          ? data.drNumber.trim()
          : `DR-${Date.now()}`;
      const notes = typeof data.notes === 'string' ? data.notes.trim() : '';
      const linkedPlanId =
        typeof data.deliveryPlanId === 'string' && data.deliveryPlanId.trim()
          ? data.deliveryPlanId.trim()
          : null;

      const rawItems = Array.isArray(data.items)
        ? data.items
        : data.productId
          ? [
              {
                productId: data.productId,
                qty: data.qty,
                receiveUnit: data.receiveUnit,
                expiryDate: data.expiryDate,
                batchNo: data.batchNo
              }
            ]
          : [];

      const requestedLines: {
        productId: string;
        qty: number;
        receiveUnit: 'PACK' | 'UNIT';
        expiryDate: Date | null;
        batchNo: string | null;
      }[] = [];
      for (const raw of rawItems) {
        const rec = raw as Record<string, unknown>;
        const productId = String(rec.productId || '').trim();
        const qty = Number(rec.qty);
        if (!productId || !Number.isFinite(qty) || qty <= 0) {
          return reply({ error: 'Each delivery line requires a valid product and positive quantity.' }, 400);
        }
        const receiveUnit: 'PACK' | 'UNIT' =
          String(rec.receiveUnit || 'UNIT').toUpperCase() === 'PACK' ? 'PACK' : 'UNIT';
        let expiryDate: Date | null = null;
        if (typeof rec.expiryDate === 'string' && rec.expiryDate.trim()) {
          const parsed = new Date(rec.expiryDate.trim());
          if (Number.isNaN(parsed.getTime())) {
            return reply({ error: 'Invalid expiry date format.' }, 400);
          }
          expiryDate = parsed;
        }
        const batchNo =
          typeof rec.batchNo === 'string' && rec.batchNo.trim()
            ? rec.batchNo.trim().slice(0, 60)
            : null;
        requestedLines.push({ productId, qty, receiveUnit, expiryDate, batchNo });
      }

      if (requestedLines.length === 0) {
        return reply({ error: 'Valid product and positive quantity are required.' }, 400);
      }

      const dbProducts = await db.product.findMany({
        where: { id: { in: requestedLines.map((l) => l.productId) }, isActive: true }
      });
      const productById = new Map(dbProducts.map((p) => [p.id, p]));
      if (productById.size !== new Set(requestedLines.map((l) => l.productId)).size) {
        return reply({ error: 'One or more products were not found.' }, 404);
      }

      const supplierIds = new Set(requestedLines.map((l) => productById.get(l.productId)!.supplierId));
      if (supplierIds.size !== 1) {
        return reply({ error: 'All items in a single delivery receipt must belong to the same supplier.' }, 400);
      }
      const supplierId = [...supplierIds][0];

      let totalCostCents = 0;
      const convertedLines = requestedLines.map((line) => {
        const p = productById.get(line.productId)!;
        const packSize = Math.max(1, p.qtyPerBox ?? 1);
        const restockLabel = (p.restockUom || p.uom || '').trim();
        const isPackMode =
          line.receiveUnit === 'PACK' &&
          packSize > 1 &&
          restockLabel.toLowerCase() !== (p.uom || 'pcs').trim().toLowerCase();
        const stockUnitsAdded = Math.round(line.qty * (isPackMode ? packSize : 1) * 100) / 100;
        const unitCost = Number(p.unitCost);
        const lineCents = Math.round(unitCost * stockUnitsAdded * 100);
        totalCostCents += lineCents;
        return {
          ...line,
          stockUnitsAdded,
          unitCost,
          lineCents
        };
      });

      const itemCreates = convertedLines.map((line) => ({
        productId: line.productId,
        qtyReceived: line.stockUnitsAdded,
        costPerUnit: line.unitCost.toFixed(2),
        totalCost: (line.lineCents / 100).toFixed(2),
        expiryDate: line.expiryDate,
        batchNo: line.batchNo
      }));

      const created = await db.$transaction(async (tx) => {
        await requireSupplierCoverage(tx, supplierId, branchId);

        let linkedPlan: { id: string; planNumber: string; restockRequestId: string | null } | null =
          null;
        if (linkedPlanId) {
          const plan = await tx.deliveryPlan.findUnique({
            where: { id: linkedPlanId },
            select: {
              id: true,
              planNumber: true,
              branchId: true,
              supplierId: true,
              status: true,
              restockRequestId: true
            }
          });
          if (!plan || plan.branchId !== branchId || plan.supplierId !== supplierId) {
            fail('Planned delivery does not match this branch and supplier.', 400);
          }
          if (plan.status !== 'PLANNED') {
            fail('This planned delivery has already been received or cancelled.', 409);
          }
          linkedPlan = plan;
        }

        const rec = await tx.receivingDelivery.create({
          data: {
            drNumber,
            poNumber: linkedPlan ? linkedPlan.planNumber : `PO-${Date.now().toString().slice(-6)}`,
            totalCost: (totalCostCents / 100).toFixed(2),
            notes: notes || null,
            branchId,
            supplierId,
            receivedById: user.id,
            items: { create: itemCreates }
          }
        });

        for (const line of convertedLines) {
          await tx.inventoryBalance.upsert({
            where: { branchId_productId: { branchId, productId: line.productId } },
            update: { currentStock: { increment: line.stockUnitsAdded } },
            create: {
              branchId,
              productId: line.productId,
              beginningQty: 0,
              currentStock: line.stockUnitsAdded
            }
          });
        }

        // Automatically generate an Accounts Payable bill based on the supplier's payment terms
        await createPayableForReceivingTx(tx, {
          receivingId: rec.id,
          drNumber,
          branchId,
          supplierId,
          totalCost: totalCostCents / 100,
          receivedAt: rec.receivedAt
        });

        if (linkedPlan) {
          await tx.deliveryPlan.update({
            where: { id: linkedPlan.id },
            data: { status: 'RECEIVED', receivingId: rec.id }
          });

          let remainingSummary = '';
          if (linkedPlan.restockRequestId) {
            const req = await tx.restockRequest.findUnique({
              where: { id: linkedPlan.restockRequestId },
              include: {
                items: true,
                deliveryPlans: {
                  where: { status: 'RECEIVED' },
                  include: {
                    items: true,
                    receiving: { include: { items: true } }
                  }
                }
              }
            });

            if (req && req.status !== 'CANCELLED' && req.status !== 'DECLINED') {
              let stillShort = false;
              let totalRemainingUnits = 0;
              if (req.items.length > 0) {
                const deliveredByProd = new Map<string, number>();
                for (const p of req.deliveryPlans) {
                  if (p.receiving && p.receiving.items.length > 0) {
                    for (const ri of p.receiving.items) {
                      deliveredByProd.set(
                        ri.productId,
                        (deliveredByProd.get(ri.productId) ?? 0) + Number(ri.qtyReceived)
                      );
                    }
                  } else {
                    for (const pi of p.items) {
                      deliveredByProd.set(
                        pi.productId,
                        (deliveredByProd.get(pi.productId) ?? 0) + Number(pi.plannedQty)
                      );
                    }
                  }
                }
                for (const item of req.items) {
                  const rem = Math.max(
                    0,
                    Number(item.requestedQty) - (deliveredByProd.get(item.productId) ?? 0)
                  );
                  if (rem > 0) {
                    stillShort = true;
                    totalRemainingUnits += rem;
                  }
                }
              }

              await tx.restockRequest.update({
                where: { id: req.id },
                data: { status: stillShort ? 'PARTIAL' : 'RECEIVED' }
              });

              if (stillShort) {
                remainingSummary = ` · ${totalRemainingUnits} unit(s) still remaining on ${req.requestNumber}`;
              }
            }
          }

          const branch = await tx.branch.findUnique({
            where: { id: branchId },
            select: { name: true }
          });
          const totalQty = requestedLines.reduce((sum, l) => sum + l.qty, 0);
          await tx.notification.create({
            data: {
              kind: 'DELIVERY_RECEIVED',
              targetRole: 'SUPPLIER',
              title: remainingSummary
                ? `Partial delivery received · ${branch?.name || 'Store'}`
                : `Delivery received · ${branch?.name || 'Store'}`,
              message: `${drNumber} (${linkedPlan.planNumber}) verified and posted (+${totalQty} units)${remainingSummary}.`,
              entityId: linkedPlan.id,
              branchId,
              supplierId
            }
          });
          await tx.restockAuditEvent.create({
            data: {
              action: 'DELIVERY_RECEIVED',
              summary: `${drNumber} received against ${linkedPlan.planNumber} (+${totalQty} units)${remainingSummary}`,
              detailsJson: JSON.stringify({
                drNumber,
                totalQty,
                totalCost: Number(rec.totalCost)
              }),
              actorName: user.fullName || user.username,
              actorRole: user.role,
              actorId: user.id,
              branchId,
              supplierId,
              restockRequestId: linkedPlan.restockRequestId,
              deliveryPlanId: linkedPlan.id,
              receivingId: rec.id
            }
          });
        } else {
          const totalQty = requestedLines.reduce((sum, l) => sum + l.qty, 0);
          await tx.restockAuditEvent.create({
            data: {
              action: 'DELIVERY_RECEIVED',
              summary: `${drNumber} direct delivery received (+${totalQty} units)`,
              detailsJson: JSON.stringify({
                drNumber,
                totalQty,
                totalCost: Number(rec.totalCost)
              }),
              actorName: user.fullName || user.username,
              actorRole: user.role,
              actorId: user.id,
              branchId,
              supplierId,
              receivingId: rec.id
            }
          });
        }

        return rec;
      });

      return reply({ receivingId: created.id }, 201);
    }

    // 8. RECORD PULLOUT
    if (path === 'pullouts' && method === 'POST') {
      const data = await readJson(request);
      const branchId = resolveBranchId(user, data.branchId);
      const productId = String(data.productId || '');
      const qty = Number(data.qty);
      const reasonRaw = String(data.reason || 'EXPIRED');
      const reason: PulloutReason =
        reasonRaw === 'BAD_ORDER' || reasonRaw === 'STORE_RECALL' ? reasonRaw : 'EXPIRED';
      const notes = typeof data.notes === 'string' ? data.notes.trim() : '';
      const requestReplacement = Boolean(data.requestReplacement);
      const replacementNeededBy =
        typeof data.replacementNeededBy === 'string' && data.replacementNeededBy.trim()
          ? data.replacementNeededBy.trim()
          : null;

      if (!productId || !Number.isFinite(qty) || qty <= 0) {
        return reply({ error: 'Valid product and positive quantity are required.' }, 400);
      }

      const product = await db.product.findFirst({ where: { id: productId, isActive: true } });
      if (!product) return reply({ error: 'Product not found.' }, 404);

      const unitCost = Number(product.unitCost);
      const totalCost = Math.round(unitCost * qty * 100) / 100;
      const reasonLabel =
        reason === 'BAD_ORDER'
          ? 'Bad order'
          : reason === 'STORE_RECALL'
            ? 'Store recall'
            : 'Expiry pullout';

      const created = await db.$transaction(async (tx) => {
        await requireSupplierCoverage(tx, product.supplierId, branchId);
        const balance = await tx.inventoryBalance.findUnique({
          where: { branchId_productId: { branchId, productId: product.id } }
        });
        const available = balance ? Number(balance.currentStock) : 0;
        if (qty > available) {
          fail(`Cannot pull out ${qty}; only ${available} in stock at this branch.`, 409);
        }

        const po = await tx.pullout.create({
          data: {
            pulloutNumber: `PO-${Date.now().toString().slice(-8)}`,
            reason,
            notes: notes || null,
            branchId,
            supplierId: product.supplierId,
            items: {
              create: [
                {
                  productId: product.id,
                  qty,
                  costPerUnit: unitCost.toFixed(2),
                  totalCost: totalCost.toFixed(2)
                }
              ]
            }
          }
        });

        await tx.inventoryBalance.update({
          where: { branchId_productId: { branchId, productId: product.id } },
          data: { currentStock: { decrement: qty } }
        });

        const branch = await tx.branch.findUnique({
          where: { id: branchId },
          select: { name: true }
        });
        const formattedCost = `₱${totalCost.toLocaleString('en-PH', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        })}`;
        await tx.notification.create({
          data: {
            kind: 'PULLOUT_LOGGED',
            targetRole: 'SUPPLIER',
            title: `${reasonLabel} logged · ${branch?.name || 'Store'}`,
            message: `${po.pulloutNumber}: ${qty} ${product.uom} of ${product.itemName} (-${formattedCost})${notes ? ` — ${notes}` : ''}`,
            entityId: po.id,
            branchId,
            supplierId: product.supplierId
          }
        });

        return po;
      });

      let replacementRequestNumber: string | null = null;
      if (requestReplacement) {
        const reqResult = await createRestockRequest(
          user,
          {
            supplierId: product.supplierId,
            mode: 'PRODUCT',
            items: [{ productId: product.id, requestedQty: qty }],
            neededByDate: replacementNeededBy,
            notes: `Replacement for ${reasonLabel} ${created.pulloutNumber}${notes ? ` — ${notes}` : ''}`
          },
          branchId
        );
        replacementRequestNumber = reqResult.requestNumber;
      }

      return reply(
        {
          pulloutId: created.id,
          pulloutNumber: created.pulloutNumber,
          replacementRequestNumber
        },
        201
      );
    }

    // 9. PHYSICAL COUNT / STOCK ADJUSTMENT
    if (path === 'adjustments' && method === 'POST') {
      const data = await readJson(request);
      const branchId = resolveBranchId(user, data.branchId);
      const productId = String(data.productId || '');
      const countedQty = Number(data.countedQty);

      if (!productId || !Number.isFinite(countedQty) || countedQty < 0) {
        return reply({ error: 'Valid product and non-negative physical count are required.' }, 400);
      }

      await db.inventoryBalance.upsert({
        where: { branchId_productId: { branchId, productId } },
        update: { currentStock: countedQty, lastPhysicalCount: countedQty },
        create: { branchId, productId, beginningQty: 0, currentStock: countedQty, lastPhysicalCount: countedQty }
      });

      return reply({ ok: true });
    }

    // 10. INTER-BRANCH STOCK TRANSFER (ADMIN ONLY)
    if (path === 'transfers' && method === 'POST') {
      if (user.role !== 'ADMIN') return reply({ error: 'Administrator access required for inter-branch transfers.' }, 403);
      const data = await readJson(request);
      const fromBranchId = String(data.fromBranchId || '');
      const toBranchId = String(data.toBranchId || '');
      const productId = String(data.productId || '');
      const qty = Number(data.qty);

      if (!fromBranchId || !toBranchId || fromBranchId === toBranchId) {
        return reply({ error: 'Select two distinct branches for a stock transfer.' }, 400);
      }
      if (!productId || !Number.isFinite(qty) || qty <= 0) {
        return reply({ error: 'Valid product and positive transfer quantity are required.' }, 400);
      }

      await db.$transaction(async (tx) => {
        const source = await tx.inventoryBalance.findUnique({
          where: { branchId_productId: { branchId: fromBranchId, productId } }
        });
        const available = source ? Number(source.currentStock) : 0;
        if (qty > available) {
          fail(`Insufficient stock at source branch (available: ${available}).`, 409);
        }

        await tx.inventoryBalance.update({
          where: { branchId_productId: { branchId: fromBranchId, productId } },
          data: { currentStock: { decrement: qty } }
        });

        await tx.inventoryBalance.upsert({
          where: { branchId_productId: { branchId: toBranchId, productId } },
          update: { currentStock: { increment: qty } },
          create: { branchId: toBranchId, productId, beginningQty: 0, currentStock: qty }
        });
      });

      return reply({ ok: true }, 201);
    }

    // 11. LIST / CREATE / UPDATE BRANCHES (ADMIN ONLY)
    if (path === 'branches' && method === 'GET') {
      if (user.role !== 'ADMIN') return reply({ error: 'Administrator access required.' }, 403);
      const branches = await db.branch.findMany({
        orderBy: [{ createdAt: 'asc' }, { code: 'asc' }],
        include: {
          _count: {
            select: {
              users: { where: { isActive: true } },
              orders: true
            }
          }
        }
      });
      return reply({
        branches: branches.map((b) => ({
          id: b.id,
          code: b.code,
          name: b.name,
          address: b.address || '',
          phone: b.phone || '',
          tinNo: b.tinNo || '',
          permitNo: b.permitNo || '',
          minNo: b.minNo || '',
          isActive: b.isActive,
          staffCount: b._count.users,
          ordersCount: b._count.orders
        }))
      });
    }

    if (path === 'branches' && method === 'POST') {
      if (user.role !== 'ADMIN') return reply({ error: 'Administrator access required.' }, 403);
      const data = await readJson(request);
      const rawCode = typeof data.code === 'string' ? data.code.trim().toUpperCase() : '';
      const name = typeof data.name === 'string' ? data.name.trim() : '';

      if (!rawCode || !/^[A-Z0-9_-]{2,32}$/.test(rawCode)) {
        return reply({ error: 'Branch code must be 2–32 letters, numbers, hyphens, or underscores.' }, 400);
      }
      if (!name || name.length < 2 || name.length > 120) {
        return reply({ error: 'Branch name must be 2–120 characters.' }, 400);
      }

      const address = typeof data.address === 'string' ? data.address.trim().slice(0, 240) || null : null;
      const phone = typeof data.phone === 'string' ? data.phone.trim().slice(0, 60) || null : null;
      const tinNo = typeof data.tinNo === 'string' ? data.tinNo.trim().slice(0, 60) || null : null;
      const permitNo = typeof data.permitNo === 'string' ? data.permitNo.trim().slice(0, 80) || null : null;
      const minNo = typeof data.minNo === 'string' ? data.minNo.trim().slice(0, 60) || null : null;

      const created = await db.$transaction(async (tx) => {
        const branch = await tx.branch.create({
          data: {
            code: rawCode,
            name,
            address,
            phone,
            tinNo,
            permitNo,
            minNo,
            isActive: true
          }
        });

        const activeProducts = await tx.product.findMany({
          where: { isActive: true },
          select: { id: true }
        });
        if (activeProducts.length > 0) {
          await tx.inventoryBalance.createMany({
            data: activeProducts.map((p) => ({
              branchId: branch.id,
              productId: p.id,
              beginningQty: 0,
              currentStock: 0
            })),
            skipDuplicates: true
          });
        }

        await tx.accountAudit.create({
          data: { actorId: user.id, targetId: branch.id, action: 'BRANCH_CREATED' }
        });

        return branch;
      });

      return reply({ branch: created }, 201);
    }

    const patchBranchId = path.match(/^branches\/([^/]+)$/)?.[1];
    if (patchBranchId && method === 'PATCH') {
      if (user.role !== 'ADMIN') return reply({ error: 'Administrator access required.' }, 403);
      const data = await readJson(request);

      const updateData: {
        name?: string;
        address?: string | null;
        phone?: string | null;
        tinNo?: string | null;
        permitNo?: string | null;
        minNo?: string | null;
        isActive?: boolean;
      } = {};

      if (typeof data.name === 'string') {
        const trimmed = data.name.trim();
        if (trimmed.length < 2 || trimmed.length > 120) {
          return reply({ error: 'Branch name must be 2–120 characters.' }, 400);
        }
        updateData.name = trimmed;
      }
      if (typeof data.address === 'string') updateData.address = data.address.trim().slice(0, 240) || null;
      if (typeof data.phone === 'string') updateData.phone = data.phone.trim().slice(0, 60) || null;
      if (typeof data.tinNo === 'string') updateData.tinNo = data.tinNo.trim().slice(0, 60) || null;
      if (typeof data.permitNo === 'string') updateData.permitNo = data.permitNo.trim().slice(0, 80) || null;
      if (typeof data.minNo === 'string') updateData.minNo = data.minNo.trim().slice(0, 60) || null;
      if (typeof data.isActive === 'boolean') updateData.isActive = data.isActive;

      if (Object.keys(updateData).length === 0) {
        return reply({ error: 'Provide at least one field to update.' }, 400);
      }

      const updated = await db.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(709514)`;
        const existing = await tx.branch.findUnique({ where: { id: patchBranchId } });
        if (!existing) return fail('Branch not found.', 404);

        if (updateData.isActive === false && existing.isActive) {
          const activeCount = await tx.branch.count({ where: { isActive: true } });
          if (activeCount <= 1) {
            return fail('At least one active branch is required.', 409);
          }
        }

        const saved = await tx.branch.update({
          where: { id: patchBranchId },
          data: updateData
        });

        if (updateData.isActive === false) {
          await tx.accountSession.deleteMany({
            where: { user: { branchId: patchBranchId } }
          });
        }

        await tx.accountAudit.create({
          data: {
            actorId: user.id,
            targetId: patchBranchId,
            action:
              updateData.isActive === false
                ? 'BRANCH_DISABLED'
                : updateData.isActive === true
                  ? 'BRANCH_ENABLED'
                  : 'BRANCH_UPDATED'
          }
        });

        return saved;
      });

      return reply({ branch: updated });
    }

    return reply({ error: 'Operations endpoint not found.' }, 404);
  } catch (error) {
    const e = error as { status?: number; message?: string; code?: string };
    if (e.status) return reply({ error: e.message }, e.status);
    if (e.code === 'P2002') return reply({ error: 'A record with that unique code or barcode already exists.' }, 409);
    if (e.code === 'P2025') return reply({ error: 'Record not found.' }, 404);
    console.dir(error, { depth: 8 });
    return reply({ error: 'Operations service is unavailable.' }, 503);
  }
}

export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
