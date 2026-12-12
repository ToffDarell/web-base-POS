'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
  type SetStateAction
} from 'react';
import { usePathname } from 'next/navigation';
import { transferInventory, type BranchInventory } from '../lib/inventory';
import type {
  BranchInfo,
  ChargeAccountRecord,
  ProductMasterRecord,
  PulloutRecord,
  ReceivingDeliveryRecord,
  SalesInvoiceRecord,
  SupplierRecord
} from '../lib/pasarabu-data';
import type {
  AppNotificationRecord,
  DeliveryPlanRecord,
  ExpiringBatchRecord,
  RestockAuditEventRecord,
  RestockRequestMode,
  RestockRequestRecord,
  RestockSyncPayload,
  SupplierAvailability,
  SupplierCatalogItemRecord,
  SupplierPayableRecord,
  SupplierPaymentMethod,
  SupplierReplyCode
} from '../lib/restock-types';

export interface SupplierBill {
  branchId: string;
  id: string;
  supplierCode: string;
  reference: string;
  date: string;
  total: number;
  paid: number;
  payments: { reference: string; date: string; amount: number }[];
}

export interface StockTransfer {
  id: string;
  date: string;
  from: string;
  to: string;
  barcode: string;
  itemName: string;
  qty: number;
}

export interface SubmitOrderPayload {
  branchId: string;
  pricingTier: 'RETAIL' | 'WHOLESALE' | 'SPECIAL';
  paymentMethod: 'CASH' | 'GCASH' | 'MAYA' | 'CREDIT_CARD' | 'CHARGE_ACCOUNT';
  paymentRef?: string;
  customerName: string;
  discountType: 'NONE' | 'SENIOR' | 'PWD' | 'REGULAR';
  discountAmount: number;
  scPwdId?: string;
  amountTendered: number;
  isVatExemptOverride?: boolean;
  vatOverrideReason?: string;
  supervisorPassword?: string;
  items: {
    productId: string;
    qty: number;
    soldUnit?: 'UNIT' | 'PACK';
    overrideUnitPrice?: number;
    priceOverrideReason?: string;
    isVatExempt?: boolean;
  }[];
}

type InventoryState = {
  branches: BranchInventory;
  transfers: StockTransfer[];
  message: string;
};

type InventoryAction =
  | { kind: 'hydrate'; branches: BranchInventory }
  | { kind: 'products'; branch: string; update: SetStateAction<ProductMasterRecord[]> }
  | { kind: 'transfer'; record: StockTransfer; productId: string }
  | { kind: 'message'; message: string };

async function opsFetch<T = Record<string, unknown>>(
  path: string,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE' = 'GET',
  body?: unknown
): Promise<T> {
  const response = await fetch(`/api/operations/${path}`, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
  if (response.status === 401) {
    throw Object.assign(new Error('Sign in required.'), { status: 401 });
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(new Error((data as { error?: string }).error || 'Request failed.'), {
      status: response.status
    });
  }
  return data as T;
}

const ACTIVE_BRANCH_STORAGE_KEY = 'pasarabu-active-branch';

function useOperationsState() {
  const pathname = usePathname();
  const [branches, setBranches] = useState<BranchInfo[]>([]);
  const [selectedBranchIdState, setSelectedBranchIdState] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const setSelectedBranchId = useCallback((next: string) => {
    setSelectedBranchIdState(next);
    try {
      if (next) window.localStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const [inventory, dispatch] = useReducer(
    (state: InventoryState, action: InventoryAction): InventoryState => {
      if (action.kind === 'hydrate') {
        return { ...state, branches: action.branches };
      }
      if (action.kind === 'message') {
        return { ...state, message: action.message };
      }
      if (action.kind === 'products') {
        const current = state.branches[action.branch] ?? [];
        return {
          ...state,
          branches: {
            ...state.branches,
            [action.branch]: typeof action.update === 'function' ? action.update(current) : action.update
          }
        };
      }
      try {
        const nextBranches = transferInventory(
          state.branches,
          action.record.from,
          action.record.to,
          action.productId,
          action.record.qty
        );
        return {
          branches: nextBranches,
          transfers: [action.record, ...state.transfers],
          message: 'Stock transfer recorded.'
        };
      } catch (err) {
        return { ...state, message: (err as Error).message };
      }
    },
    { branches: {}, transfers: [], message: '' }
  );

  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [allInvoices, setInvoices] = useState<SalesInvoiceRecord[]>([]);
  const [allReceivings, setReceivings] = useState<ReceivingDeliveryRecord[]>([]);
  const [allPullouts, setPullouts] = useState<PulloutRecord[]>([]);
  const [chargeAccounts, setChargeAccounts] = useState<ChargeAccountRecord[]>([]);
  const [allSupplierBills, setSupplierBills] = useState<SupplierBill[]>([]);
  const [allRestockRequests, setAllRestockRequests] = useState<RestockRequestRecord[]>([]);
  const [allDeliveryPlans, setAllDeliveryPlans] = useState<DeliveryPlanRecord[]>([]);
  const [allAuditEvents, setAllAuditEvents] = useState<RestockAuditEventRecord[]>([]);
  const [notifications, setNotifications] = useState<AppNotificationRecord[]>([]);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState<number>(0);
  const [popupNotifications, setPopupNotifications] = useState<AppNotificationRecord[]>([]);
  const seenNotificationIdsRef = useRef<Set<string>>(new Set());
  const notifSyncInitializedRef = useRef<boolean>(false);
  const [catalogItems, setCatalogItems] = useState<SupplierCatalogItemRecord[]>([]);
  const [allExpiringBatches, setAllExpiringBatches] = useState<ExpiringBatchRecord[]>([]);
  const [allPayables, setAllPayables] = useState<SupplierPayableRecord[]>([]);

  const dismissPopupNotification = useCallback((notificationId: string) => {
    setPopupNotifications((prev) => prev.filter((n) => n.id !== notificationId));
  }, []);

  const clearPopupNotifications = useCallback(() => {
    setPopupNotifications([]);
  }, []);

  const refreshRestockSync = useCallback(async () => {
    try {
      const sync = await opsFetch<RestockSyncPayload>('restock-sync', 'GET');
      const incomingNotifs = sync.notifications || [];
      setAllRestockRequests(sync.restockRequests || []);
      setAllDeliveryPlans(sync.deliveryPlans || []);
      setAllAuditEvents(sync.auditEvents || []);
      setNotifications(incomingNotifs);
      setUnreadNotificationCount(sync.unreadCount || 0);
      setCatalogItems(sync.catalogItems || []);
      setAllExpiringBatches(sync.expiringBatches || []);
      setAllPayables(sync.payables || []);

      if (!notifSyncInitializedRef.current) {
        for (const n of incomingNotifs) {
          seenNotificationIdsRef.current.add(n.id);
        }
        notifSyncInitializedRef.current = true;
      } else {
        const newlyArrived = incomingNotifs.filter(
          (n) => !n.isRead && !seenNotificationIdsRef.current.has(n.id)
        );
        for (const n of incomingNotifs) {
          seenNotificationIdsRef.current.add(n.id);
        }
        if (newlyArrived.length > 0) {
          setPopupNotifications((prev) => {
            const existingIds = new Set(prev.map((item) => item.id));
            const fresh = newlyArrived.filter((item) => !existingIds.has(item.id));
            return [...fresh, ...prev].slice(0, 4);
          });
        }
      }
    } catch {
      // Ignore silent polling errors (e.g. unauthenticated or transient offline)
    }
  }, []);

  const refreshOperations = useCallback(async () => {
    try {
      setError(null);
      const data = await opsFetch<{
        branches: BranchInfo[];
        suppliers: SupplierRecord[];
        categories: string[];
        branchInventory: BranchInventory;
        invoices: SalesInvoiceRecord[];
        receivings: ReceivingDeliveryRecord[];
        pullouts: PulloutRecord[];
      }>('bootstrap', 'GET');

      setBranches(data.branches);
      setSuppliers(data.suppliers);
      setCategories(data.categories || []);
      dispatch({ kind: 'hydrate', branches: data.branchInventory });
      setInvoices(data.invoices);
      setReceivings(data.receivings);
      setPullouts(data.pullouts);
      setSelectedBranchIdState((prev) => {
        if (prev && data.branches.some((b) => b.id === prev)) return prev;
        try {
          const saved = window.localStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY);
          if (saved && data.branches.some((b) => b.id === saved)) return saved;
        } catch {
          // Ignore storage errors
        }
        return data.branches[0]?.id ?? '';
      });
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status !== 401) {
        setError((err as Error).message || 'Could not load store data.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (pathname === '/login') {
      seenNotificationIdsRef.current.clear();
      notifSyncInitializedRef.current = false;
      setPopupNotifications([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    void refreshOperations();
    void refreshRestockSync();

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshRestockSync();
      }
    }, 10_000);

    const onFocus = () => {
      void refreshRestockSync();
    };
    window.addEventListener('focus', onFocus);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [pathname, refreshOperations, refreshRestockSync]);

  const activeBranchId = useMemo(
    () =>
      selectedBranchIdState && branches.some((b) => b.id === selectedBranchIdState)
        ? selectedBranchIdState
        : branches[0]?.id ?? '',
    [selectedBranchIdState, branches]
  );

  const products = useMemo(
    () => inventory.branches[activeBranchId] ?? [],
    [inventory.branches, activeBranchId]
  );

  const setProducts = useCallback(
    (update: SetStateAction<ProductMasterRecord[]>) => {
      if (!activeBranchId) return;
      dispatch({ kind: 'products', branch: activeBranchId, update });
    },
    [activeBranchId]
  );

  const recordTransfer = useCallback(
    (record: StockTransfer, productId: string) => {
      void (async () => {
        try {
          await opsFetch('transfers', 'POST', {
            fromBranchId: record.from,
            toBranchId: record.to,
            productId,
            qty: record.qty
          });
          dispatch({ kind: 'transfer', record, productId });
          await refreshOperations();
        } catch (err) {
          dispatch({ kind: 'message', message: (err as Error).message });
        }
      })();
    },
    [refreshOperations]
  );

  const submitOrder = useCallback(
    async (payload: SubmitOrderPayload) => {
      const result = await opsFetch<{ orderId: string; orderNumber: string }>('orders', 'POST', payload);
      await refreshOperations();
      return result;
    },
    [refreshOperations]
  );

  const saveProduct = useCallback(
    async (
      product: Partial<ProductMasterRecord> & {
        barcode: string;
        itemName: string;
        unitCost: number;
        retailPrice: number;
        supplierId?: string;
      },
      branchId?: string
    ) => {
      const res = await opsFetch<{ productId: string }>('products', 'POST', {
        ...product,
        branchId: branchId || activeBranchId
      });
      await refreshOperations();
      return res.productId;
    },
    [activeBranchId, refreshOperations]
  );

  const deleteProduct = useCallback(
    async (productId: string) => {
      await opsFetch(`products/${encodeURIComponent(productId)}`, 'DELETE');
      await refreshOperations();
    },
    [refreshOperations]
  );

  const bulkUpdatePrices = useCallback(
    async (supplierCode: string, percentDelta: number) => {
      await opsFetch('bulk-price', 'POST', { supplierCode, percentDelta });
      await refreshOperations();
    },
    [refreshOperations]
  );

  const createSupplier = useCallback(
    async (supplier: Partial<SupplierRecord> & { name: string; terms: 'COD' | 'CONS' }) => {
      const res = await opsFetch<{
        supplierId: string;
        supplier: SupplierRecord;
      }>('suppliers', 'POST', supplier);
      await refreshOperations();
      return res.supplier;
    },
    [refreshOperations]
  );

  const updateSupplier = useCallback(
    async (
      supplierId: string,
      patch: {
        name?: string;
        tinNo?: string;
        address?: string;
        contactPerson?: string;
        phone?: string;
        email?: string;
        terms?: 'COD' | 'CONS';
        branchScope?: 'ALL_BRANCHES' | 'SELECTED_BRANCHES';
        branchIds?: string[];
        paymentTiming?: 'ON_DELIVERY' | 'NET_DAYS' | 'WEEKLY' | 'BI_MONTHLY' | 'PDC' | 'CUSTOM';
        paymentNetDays?: number | null;
        paymentTermsNote?: string | null;
      }
    ) => {
      const res = await opsFetch<{ supplier: SupplierRecord }>(
        `suppliers/${encodeURIComponent(supplierId)}`,
        'PATCH',
        patch
      );
      await refreshOperations();
      return res.supplier;
    },
    [refreshOperations]
  );

  const createCategory = useCallback(
    async (name: string) => {
      const res = await opsFetch<{ category: { id: string; name: string } }>('categories', 'POST', { name });
      await refreshOperations();
      return res.category.name;
    },
    [refreshOperations]
  );

  const recordDelivery = useCallback(
    async (
      drNumber: string,
      productId: string,
      qty: number,
      notes: string,
      expiryDate?: string | null,
      batchNo?: string | null,
      receiveUnit?: 'PACK' | 'UNIT'
    ) => {
      await opsFetch('receivings', 'POST', {
        branchId: activeBranchId,
        drNumber,
        productId,
        qty,
        receiveUnit: receiveUnit ?? 'UNIT',
        notes,
        expiryDate: expiryDate || null,
        batchNo: batchNo || null
      });
      await Promise.all([refreshOperations(), refreshRestockSync()]);
    },
    [activeBranchId, refreshOperations, refreshRestockSync]
  );

  const receivePlannedDelivery = useCallback(
    async (payload: {
      branchId?: string;
      deliveryPlanId: string;
      drNumber: string;
      notes?: string;
      items: {
        productId: string;
        qty: number;
        receiveUnit?: 'PACK' | 'UNIT';
        expiryDate?: string | null;
        batchNo?: string | null;
      }[];
    }) => {
      await opsFetch('receivings', 'POST', {
        branchId: payload.branchId || activeBranchId,
        deliveryPlanId: payload.deliveryPlanId,
        drNumber: payload.drNumber,
        notes: payload.notes || '',
        items: payload.items
      });
      await Promise.all([refreshOperations(), refreshRestockSync()]);
    },
    [activeBranchId, refreshOperations, refreshRestockSync]
  );

  const createRestockRequest = useCallback(
    async (payload: {
      branchId: string;
      supplierId: string;
      mode: RestockRequestMode;
      categoryName?: string | null;
      customItemName?: string | null;
      customQty?: number | null;
      customUom?: string | null;
      neededByDate?: string | null;
      notes?: string;
      items: { productId: string; requestedQty: number }[];
    }) => {
      const res = await opsFetch<{ requestId: string; requestNumber: string }>(
        'restock-requests',
        'POST',
        payload
      );
      await refreshRestockSync();
      return res;
    },
    [refreshRestockSync]
  );

  const updateRestockRequest = useCallback(
    async (
      requestId: string,
      patch: {
        status: 'CANCELLED' | 'DECLINED' | 'REPLY' | 'RECEIVED';
        supplierReply?: string;
        supplierReplyCode?: SupplierReplyCode | null;
        backInStockDate?: string | null;
      }
    ) => {
      await opsFetch(`restock-requests/${encodeURIComponent(requestId)}`, 'PATCH', patch);
      await refreshRestockSync();
    },
    [refreshRestockSync]
  );

  const upsertSupplierCatalogItem = useCallback(
    async (
      payload: {
        id?: string;
        productId?: string | null;
        name?: string;
        category?: string;
        uom?: string;
        restockUom?: string;
        brand?: string;
        qtyPerBox?: number;
        supplierCost?: number;
        availableQty: number;
        availability: SupplierAvailability;
        minOrderQty?: number;
        notes?: string;
        updateProductDetails?: boolean;
      }
    ) => {
      const { id, ...body } = payload;
      if (id) {
        await opsFetch(`supplier-catalog/${encodeURIComponent(id)}`, 'PATCH', body);
      } else {
        await opsFetch('supplier-catalog', 'POST', body);
      }
      if (payload.updateProductDetails) {
        await Promise.all([refreshOperations(), refreshRestockSync()]);
      } else {
        await refreshRestockSync();
      }
    },
    [refreshOperations, refreshRestockSync]
  );

  const reviewSupplierCatalogItem = useCallback(
    async (
      catalogId: string,
      payload: {
        decision: 'APPROVE' | 'REJECT';
        retailPrice?: number;
        wholesalePrice?: number;
        barcode?: string;
        minStockAlert?: number;
        rejectionReason?: string;
      }
    ) => {
      await opsFetch(`supplier-catalog/${encodeURIComponent(catalogId)}/review`, 'POST', payload);
      await Promise.all([refreshOperations(), refreshRestockSync()]);
    },
    [refreshOperations, refreshRestockSync]
  );

  const recordSupplierPayment = useCallback(
    async (
      payableId: string,
      payload: {
        amount: number;
        method: SupplierPaymentMethod;
        referenceNo?: string;
        notes?: string;
        proofImageUrl?: string | null;
        proofFileName?: string | null;
      }
    ) => {
      await opsFetch(`payables/${encodeURIComponent(payableId)}/payments`, 'POST', payload);
      await refreshRestockSync();
    },
    [refreshRestockSync]
  );

  const updateSupplierPayment = useCallback(
    async (
      paymentId: string,
      payload: {
        amount?: number;
        method?: SupplierPaymentMethod;
        referenceNo?: string;
        notes?: string;
        proofImageUrl?: string | null;
        proofFileName?: string | null;
      }
    ) => {
      await opsFetch(`payables/payments/${encodeURIComponent(paymentId)}`, 'PATCH', payload);
      await refreshRestockSync();
    },
    [refreshRestockSync]
  );

  const deleteSupplierPayment = useCallback(
    async (paymentId: string) => {
      await opsFetch(`payables/payments/${encodeURIComponent(paymentId)}`, 'DELETE');
      await refreshRestockSync();
    },
    [refreshRestockSync]
  );

  const deleteSupplier = useCallback(
    async (supplierId: string) => {
      await opsFetch(`suppliers/${encodeURIComponent(supplierId)}`, 'DELETE');
      await Promise.all([refreshOperations(), refreshRestockSync()]);
    },
    [refreshOperations, refreshRestockSync]
  );

  const restoreSupplier = useCallback(
    async (supplierId: string) => {
      await opsFetch(`suppliers/${encodeURIComponent(supplierId)}/restore`, 'POST');
      await Promise.all([refreshOperations(), refreshRestockSync()]);
    },
    [refreshOperations, refreshRestockSync]
  );

  const createDeliveryPlan = useCallback(
    async (payload: {
      branchId: string;
      restockRequestId?: string | null;
      expectedDate?: string | null;
      notes?: string;
      items: { productId: string; plannedQty: number }[];
    }) => {
      const res = await opsFetch<{ planId: string; planNumber: string }>(
        'delivery-plans',
        'POST',
        payload
      );
      await refreshRestockSync();
      return res;
    },
    [refreshRestockSync]
  );

  const cancelDeliveryPlan = useCallback(
    async (planId: string) => {
      await opsFetch(`delivery-plans/${encodeURIComponent(planId)}`, 'PATCH', {
        status: 'CANCELLED'
      });
      await refreshRestockSync();
    },
    [refreshRestockSync]
  );

  const markNotificationRead = useCallback(
    async (notificationId: string) => {
      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, isRead: true } : n))
      );
      setPopupNotifications((prev) => prev.filter((n) => n.id !== notificationId));
      setUnreadNotificationCount((prev) => Math.max(0, prev - 1));
      try {
        await opsFetch('notifications/read', 'POST', { notificationId });
      } finally {
        await refreshRestockSync();
      }
    },
    [refreshRestockSync]
  );

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setPopupNotifications([]);
    setUnreadNotificationCount(0);
    try {
      await opsFetch('notifications/read', 'POST', { all: true });
    } finally {
      await refreshRestockSync();
    }
  }, [refreshRestockSync]);

  const recordPullout = useCallback(
    async (
      productId: string,
      qty: number,
      reason: 'EXPIRED' | 'BAD_ORDER' | 'STORE_RECALL',
      notes: string,
      options?: { requestReplacement?: boolean; replacementNeededBy?: string | null }
    ) => {
      const result = await opsFetch<{
        pulloutId: string;
        pulloutNumber?: string;
        replacementRequestNumber?: string | null;
      }>('pullouts', 'POST', {
        branchId: activeBranchId,
        productId,
        qty,
        reason,
        notes,
        requestReplacement: Boolean(options?.requestReplacement),
        replacementNeededBy: options?.replacementNeededBy ?? null
      });
      await Promise.all([refreshOperations(), refreshRestockSync()]);
      return result;
    },
    [activeBranchId, refreshOperations, refreshRestockSync]
  );

  const recordPhysicalCount = useCallback(
    async (productId: string, countedQty: number) => {
      await opsFetch('adjustments', 'POST', {
        branchId: activeBranchId,
        productId,
        countedQty
      });
      await refreshOperations();
    },
    [activeBranchId, refreshOperations]
  );

  const activeBranch = useMemo(
    () => branches.find((b) => b.id === activeBranchId) ?? branches[0],
    [branches, activeBranchId]
  );

  const transfers = useMemo(
    () => inventory.transfers.filter((record) => record.from === activeBranchId || record.to === activeBranchId),
    [inventory.transfers, activeBranchId]
  );

  const payables = useMemo(
    () => allPayables.filter((p) => p.branchId === activeBranchId),
    [allPayables, activeBranchId]
  );

  const expiringBatches = useMemo(
    () => allExpiringBatches.filter((b) => b.branchId === activeBranchId),
    [allExpiringBatches, activeBranchId]
  );

  const supplierBills = useMemo(() => {
    const fromDb: SupplierBill[] = payables.map((p) => ({
      branchId: p.branchId,
      id: p.id,
      supplierCode: p.supplierCode,
      reference: p.drNumber ? `${p.billNumber} (${p.drNumber})` : p.billNumber,
      date: p.dueDate,
      total: p.amountDue,
      paid: p.amountPaid,
      payments: p.payments.map((pay) => ({
        reference: pay.referenceNo || pay.method,
        date: pay.paidAt.slice(0, 10),
        amount: pay.amount
      }))
    }));
    const manual = allSupplierBills.filter((bill) => bill.branchId === activeBranchId);
    return [...fromDb, ...manual];
  }, [payables, allSupplierBills, activeBranchId]);

  const invoices = useMemo(
    () => allInvoices.filter((sale) => sale.branchId === activeBranchId),
    [allInvoices, activeBranchId]
  );

  const receivings = useMemo(
    () => (activeBranch ? allReceivings.filter((record) => record.branchCode === activeBranch.code) : []),
    [allReceivings, activeBranch]
  );

  const pullouts = useMemo(
    () => allPullouts.filter((record) => record.branchId === activeBranchId),
    [allPullouts, activeBranchId]
  );

  const restockRequests = useMemo(
    () => allRestockRequests.filter((record) => record.branchId === activeBranchId),
    [allRestockRequests, activeBranchId]
  );

  const deliveryPlans = useMemo(
    () => allDeliveryPlans.filter((record) => record.branchId === activeBranchId),
    [allDeliveryPlans, activeBranchId]
  );

  const auditEvents = useMemo(
    () => allAuditEvents.filter((record) => record.branchId === activeBranchId),
    [allAuditEvents, activeBranchId]
  );

  return {
    branches,
    selectedBranchId: activeBranchId,
    setSelectedBranchId,
    loading,
    error,
    refreshOperations,
    refreshRestockSync,
    submitOrder,
    saveProduct,
    deleteProduct,
    bulkUpdatePrices,
    createSupplier,
    updateSupplier,
    createCategory,
    recordDelivery,
    receivePlannedDelivery,
    recordPullout,
    recordPhysicalCount,
    recordTransfer,
    transferMessage: inventory.message,
    supplierBills,
    setSupplierBills,
    products,
    setProducts,
    suppliers,
    setSuppliers,
    categories,
    invoices,
    setInvoices,
    allInvoices,
    allPullouts,
    branchInventory: inventory.branches,
    receivings,
    setReceivings,
    pullouts,
    setPullouts,
    restockRequests,
    allRestockRequests,
    deliveryPlans,
    allDeliveryPlans,
    auditEvents,
    allAuditEvents,
    catalogItems,
    expiringBatches,
    allExpiringBatches,
    payables,
    allPayables,
    notifications,
    unreadNotificationCount,
    popupNotifications,
    dismissPopupNotification,
    clearPopupNotifications,
    createRestockRequest,
    updateRestockRequest,
    createDeliveryPlan,
    cancelDeliveryPlan,
    upsertSupplierCatalogItem,
    reviewSupplierCatalogItem,
    recordSupplierPayment,
    updateSupplierPayment,
    deleteSupplierPayment,
    deleteSupplier,
    restoreSupplier,
    markNotificationRead,
    markAllNotificationsRead,
    chargeAccounts,
    setChargeAccounts,
    transfers
  };
}

const OperationsContext = createContext<ReturnType<typeof useOperationsState> | null>(null);

export function OperationsProvider({ children }: { children: ReactNode }) {
  const state = useOperationsState();
  return <OperationsContext.Provider value={state}>{children}</OperationsContext.Provider>;
}

export function useOperations() {
  const value = useContext(OperationsContext);
  if (!value) throw new Error('OperationsProvider is required.');
  return value;
}
