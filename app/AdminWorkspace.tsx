'use client';

import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import type {
  BranchInfo,
  ProductMasterRecord,
  SupplierRecord
} from './lib/pasarabu-data';
import { UnifiedTopNav, ADMIN_NAV_TABS, AdminTabId, ThemeMode } from './components/UnifiedTopNav';
import { useOperations } from './components/OperationsContext';
import { DashboardOverviewTab } from './components/admin/DashboardOverviewTab';
import { ProductMasterTab } from './components/admin/ProductMasterTab';
import { SuppliersConsignmentTab } from './components/admin/SuppliersConsignmentTab';
import { InventoryLogisticsTab } from './components/admin/InventoryLogisticsTab';
import { SalesInvoicingTab } from './components/admin/SalesInvoicingTab';
import { ReportsHub } from './components/reports/ReportsHub';
import { useAccount } from './components/AccountContext';
import { UsersSecurityTab } from './components/admin/UsersSecurityTab';
import { NotificationBell } from './components/NotificationBell';
import { NotificationPopupStack } from './components/NotificationPopupStack';
import { RequestStockModal } from './components/admin/RequestStockModal';
import { usePersistedState } from './lib/usePersistedState';

const VALID_ADMIN_TABS: readonly AdminTabId[] = [
  'overview',
  'products',
  'suppliers',
  'inventory',
  'sales',
  'reports',
  'users'
];

const EMPTY_BRANCH: BranchInfo = {
  id: '',
  code: 'BRANCH',
  name: 'Loading branch…',
  shortName: 'Loading…',
  address: '',
  tinNo: '',
  minNo: '',
  permitNo: '',
  shiftNo: '',
  registerNo: ''
};

export default function PasarabuAdminHubPage() {
  const { role: activeRole } = useAccount();
  const [rawActiveTab, setActiveTab] = usePersistedState<AdminTabId>(
    'pasarabu-admin-tab',
    'overview',
    VALID_ADMIN_TABS,
    'tab'
  );
  const activeTab: AdminTabId =
    rawActiveTab === 'users' && activeRole !== 'ADMIN' ? 'overview' : rawActiveTab;
  const [themeMode, setThemeMode] = useState<ThemeMode>('light');

  useEffect(() => {
    const saved = window.localStorage.getItem('pasarabu-theme');
    if (saved === 'dark' || saved === 'light') {
      setThemeMode(saved);
    }
  }, []);

  const handleToggleTheme = useCallback(() => {
    setThemeMode((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      window.localStorage.setItem('pasarabu-theme', next);
      return next;
    });
  }, []);

  // Database-Backed Store Datasets
  const {
    branches,
    selectedBranchId,
    setSelectedBranchId,
    loading,
    error,
    refreshOperations,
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
    suppliers,
    categories,
    products,
    receivings,
    pullouts,
    restockRequests,
    deliveryPlans,
    catalogItems,
    expiringBatches,
    payables,
    notifications,
    unreadNotificationCount,
    createRestockRequest,
    updateRestockRequest,
    cancelDeliveryPlan,
    reviewSupplierCatalogItem,
    recordSupplierPayment,
    updateSupplierPayment,
    deleteSupplierPayment,
    deleteSupplier,
    restoreSupplier,
    markNotificationRead,
    markAllNotificationsRead,
    invoices,
    allInvoices,
    allPullouts,
    branchInventory,
    chargeAccounts,
    setChargeAccounts
  } = useOperations();

  const [toast, setToast] = useState<{ message: string; tone: 'ok' | 'error' } | null>(null);
  const [requestStockContext, setRequestStockContext] = useState<{
    supplierId?: string;
    productId?: string;
  } | null>(null);
  const [focusRequestsKey, setFocusRequestsKey] = useState<number>(0);
  const [focusCatalogKey, setFocusCatalogKey] = useState<number>(0);

  const showToast = useCallback((message: string, tone: 'ok' | 'error' = 'ok') => {
    setToast({ message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const ms = toast.tone === 'error' ? 7000 : 4000;
    const timer = window.setTimeout(() => setToast(null), ms);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const currentBranch = useMemo(
    () => branches.find((b) => b.id === selectedBranchId) || branches[0] || EMPTY_BRANCH,
    [branches, selectedBranchId]
  );

  // Products Tab Handlers (Persisted to PostgreSQL)
  const handleSaveProduct = useCallback(
    (updated: ProductMasterRecord) => {
      void (async () => {
        try {
          await saveProduct(updated, currentBranch.id);
          showToast(`Saved "${updated.itemName}" (${updated.barcode}).`);
        } catch (err) {
          showToast((err as Error).message || 'Could not save product.', 'error');
        }
      })();
    },
    [saveProduct, currentBranch.id, showToast]
  );

  const handleDeleteProduct = useCallback(
    (productId: string) => {
      void (async () => {
        try {
          await deleteProduct(productId);
          showToast('Deactivated product from master list.');
        } catch (err) {
          showToast((err as Error).message || 'Could not remove product.', 'error');
        }
      })();
    },
    [deleteProduct, showToast]
  );

  const handleBulkPriceUpdate = useCallback(
    (supplierCode: string, percentDelta: number) => {
      void (async () => {
        try {
          await bulkUpdatePrices(supplierCode, percentDelta);
          showToast(
            `Applied ${percentDelta > 0 ? `+${percentDelta}%` : `${percentDelta}%`} bulk price update.`
          );
        } catch (err) {
          showToast((err as Error).message || 'Could not apply bulk price update.', 'error');
        }
      })();
    },
    [bulkUpdatePrices, showToast]
  );

  // Suppliers Handlers (Persisted to PostgreSQL)
  const handleAddSupplier = useCallback(
    async (newSup: Partial<SupplierRecord> & { name: string; terms: 'COD' | 'CONS' }) => {
      const created = await createSupplier(newSup);
      showToast(`Registered supplier "${created.name}".`);
      return created;
    },
    [createSupplier, showToast]
  );

  const handleUpdateSupplier = useCallback(
    async (
      supplierId: string,
      patch: {
        terms?: 'COD' | 'CONS';
        branchScope?: 'ALL_BRANCHES' | 'SELECTED_BRANCHES';
        branchIds?: string[];
        paymentTiming?: 'ON_DELIVERY' | 'NET_DAYS' | 'WEEKLY' | 'BI_MONTHLY' | 'PDC' | 'CUSTOM';
        paymentNetDays?: number | null;
        paymentTermsNote?: string | null;
      }
    ) => {
      const updated = await updateSupplier(supplierId, patch);
      showToast(`Updated coverage & terms for "${updated.name}".`);
      return updated;
    },
    [updateSupplier, showToast]
  );

  // Receiving, Pullouts & Physical Count Handlers (Persisted to PostgreSQL)
  const handleRecordDelivery = useCallback(
    (
      drNumber: string,
      productId: string,
      qty: number,
      notes: string,
      expiryDate?: string | null,
      batchNo?: string | null,
      receiveUnit?: 'PACK' | 'UNIT'
    ) => {
      const targetProd = products.find((p) => p.id === productId);
      if (!targetProd) return;
      void (async () => {
        try {
          await recordDelivery(drNumber, productId, qty, notes, expiryDate, batchNo, receiveUnit);
          const isPack =
            receiveUnit === 'PACK' &&
            targetProd.qtyPerBox > 1 &&
            (targetProd.restockUom || targetProd.uom) !== targetProd.uom;
          const addedUnits = isPack ? qty * targetProd.qtyPerBox : qty;
          showToast(
            isPack
              ? `Posted ${drNumber}: +${qty} ${targetProd.restockUom} (+${addedUnits} ${targetProd.uom}) of ${targetProd.itemName}.`
              : `Posted ${drNumber}: +${qty} ${targetProd.uom} of ${targetProd.itemName}.`
          );
        } catch (err) {
          showToast((err as Error).message || 'Could not post delivery.', 'error');
        }
      })();
    },
    [products, recordDelivery, showToast]
  );

  const handleRecordPullout = useCallback(
    (
      productId: string,
      qty: number,
      reason: 'EXPIRED' | 'BAD_ORDER' | 'STORE_RECALL',
      notes: string,
      options?: { requestReplacement?: boolean; replacementNeededBy?: string | null }
    ) => {
      const targetProd = products.find((p) => p.id === productId);
      if (!targetProd) return;
      void (async () => {
        try {
          const result = await recordPullout(productId, qty, reason, notes, options);
          if (result?.replacementRequestNumber) {
            showToast(
              `Logged pullout (-${qty} ${targetProd.uom}) for ${targetProd.itemName} & sent replacement request ${result.replacementRequestNumber}.`
            );
          } else {
            showToast(`Logged pullout (-${qty} ${targetProd.uom}) for ${targetProd.itemName}.`);
          }
        } catch (err) {
          showToast((err as Error).message || 'Could not record pullout.', 'error');
        }
      })();
    },
    [products, recordPullout, showToast]
  );

  const handleAdjustCount = useCallback(
    (productId: string, actualPhysicalCount: number) => {
      if (!Number.isFinite(actualPhysicalCount) || actualPhysicalCount < 0) return;
      void (async () => {
        try {
          await recordPhysicalCount(productId, actualPhysicalCount);
          showToast('Saved physical count adjustment to inventory.');
        } catch (err) {
          showToast((err as Error).message || 'Could not save physical count.', 'error');
        }
      })();
    },
    [recordPhysicalCount, showToast]
  );

  // Charge Account Payment Handler
  const handleRecordPayment = useCallback(
    (accountId: string, amountPaid: number) => {
      setChargeAccounts((prev) =>
        prev.map((acc) => {
          if (acc.id !== accountId) return acc;
          let remaining = amountPaid;
          const deduct = (bucket: number) => {
            const d = Math.min(bucket, remaining);
            remaining -= d;
            return Math.max(0, bucket - d);
          };
          const d90 = deduct(acc.days90Plus);
          const d60 = deduct(acc.days60);
          const d30 = deduct(acc.days30);
          const dCurr = deduct(acc.current0to15);
          return {
            ...acc,
            days90Plus: d90,
            days60: d60,
            days30: d30,
            current0to15: dCurr,
            lastTransactionDate: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' })
          };
        })
      );
      showToast(
        `Posted AR payment of ₱${amountPaid.toLocaleString('en-PH', { minimumFractionDigits: 2 })}.`
      );
    },
    [setChargeAccounts, showToast]
  );

  const currentTabMeta = ADMIN_NAV_TABS.find((tab) => tab.id === activeTab);

  const handleSelectNotification = useCallback(
    (notif: (typeof notifications)[number]) => {
      if (activeRole === 'ADMIN' && notif.branchId && notif.branchId !== selectedBranchId) {
        setSelectedBranchId(notif.branchId);
      }
      if (notif.kind === 'CATALOG_SUBMITTED') {
        setActiveTab('suppliers');
        setFocusCatalogKey((k) => k + 1);
      } else {
        setActiveTab('inventory');
        setFocusRequestsKey((k) => k + 1);
      }
    },
    [activeRole, selectedBranchId, setActiveTab, setSelectedBranchId]
  );

  const notificationBellNode = (
    <NotificationBell
      notifications={notifications}
      unreadCount={unreadNotificationCount}
      onMarkRead={markNotificationRead}
      onMarkAllRead={markAllNotificationsRead}
      onSelectNotification={handleSelectNotification}
    />
  );

  return (
    <div
      className={`flex h-screen flex-col lg:flex-row overflow-hidden bg-background text-foreground ${
        themeMode === 'light' ? 'theme-light' : 'theme-dark dark'
      }`}
    >
      {/* 1. LEFT COLLAPSIBLE SIDEBAR (Desktop) + SLIDE-OVER HEADER (Mobile) */}
      <UnifiedTopNav
        branches={branches}
        selectedBranchId={selectedBranchId}
        onBranchChange={setSelectedBranchId}
        activeRole={activeRole}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        themeMode={themeMode}
        onToggleTheme={handleToggleTheme}
        mobileHeaderActions={notificationBellNode}
      />

      {/* 2. RIGHT WORKSPACE COLUMN */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Quiet Section Context Header (Desktop only — Mobile uses unified compact bar above) */}
        <div className="hidden lg:flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-card px-6 py-2.5">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 min-w-0">
            <h1 className="text-lg font-semibold tracking-tight text-foreground">
              {currentTabMeta?.label}
            </h1>
            {currentTabMeta?.description && (
              <p className="text-xs text-muted-foreground">
                {currentTabMeta.description}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            {notificationBellNode}
            {currentBranch.id && (
              <div className="flex items-center gap-2 rounded-lg border border-border bg-secondary/60 px-2.5 py-1 text-xs">
                <span className="h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-400" aria-hidden="true" />
                <span className="font-medium text-foreground">{currentBranch.shortName}</span>
                <span className="text-muted-foreground">·</span>
                <span className="text-muted-foreground">{currentBranch.code}</span>
              </div>
            )}
          </div>
        </div>

        {/* Active Workspace Content */}
        <main className="min-h-0 flex-1 overflow-hidden">
          {error && (
            <div className="m-4 flex items-center justify-between gap-3 rounded-xl border border-rose-300 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/15 px-4 py-3 text-xs text-rose-800 dark:text-rose-200">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => void refreshOperations()}
                className="rounded-md border border-rose-400/50 px-2.5 py-1 font-semibold hover:bg-rose-100 dark:hover:bg-rose-500/20 cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {loading && branches.length === 0 && activeTab !== 'users' ? (
            <div className="flex h-full items-center justify-center p-6 text-sm text-muted-foreground">
              Loading live branch sales and inventory from database…
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <DashboardOverviewTab
                  activeRole={activeRole}
                  branches={branches}
                  currentBranch={currentBranch}
                  suppliers={suppliers}
                  products={products}
                  invoices={invoices}
                  allInvoices={allInvoices}
                  allPullouts={allPullouts}
                  branchInventory={branchInventory}
                  chargeAccounts={chargeAccounts}
                  pullouts={pullouts}
                  onSelectBranch={setSelectedBranchId}
                  onNavigateTab={setActiveTab}
                />
              )}

              {activeTab === 'products' && (
                <ProductMasterTab
                  activeRole={activeRole}
                  branches={branches}
                  currentBranch={currentBranch}
                  products={products}
                  suppliers={suppliers}
                  categories={categories}
                  onSaveProduct={handleSaveProduct}
                  onDeleteProduct={handleDeleteProduct}
                  onBulkPriceUpdate={handleBulkPriceUpdate}
                  onCreateCategory={createCategory}
                  onCreateSupplier={createSupplier}
                />
              )}

              {activeTab === 'suppliers' && (
                <SuppliersConsignmentTab
                  activeRole={activeRole}
                  branches={branches}
                  currentBranch={currentBranch}
                  suppliers={suppliers}
                  products={products}
                  onAddSupplier={handleAddSupplier}
                  onUpdateSupplier={handleUpdateSupplier}
                  onDeleteSupplier={async (supplierId, supplierName) => {
                    await deleteSupplier(supplierId);
                    showToast(`Archived supplier "${supplierName}" (can be restored in Directory).`);
                  }}
                  onRestoreSupplier={async (supplierId, supplierName) => {
                    await restoreSupplier(supplierId);
                    showToast(`Restored supplier "${supplierName}" to active directory.`);
                  }}
                  onOpenRequestStock={(supplierId) => setRequestStockContext({ supplierId })}
                  payables={payables}
                  catalogItems={catalogItems}
                  focusCatalogKey={focusCatalogKey}
                  onRecordPayablePayment={async (payableId, payload) => {
                    await recordSupplierPayment(payableId, payload);
                    showToast('Recorded supplier payment and notified vendor.');
                  }}
                  onUpdatePayablePayment={async (paymentId, payload) => {
                    await updateSupplierPayment(paymentId, payload);
                    showToast('Updated supplier payment record.');
                  }}
                  onDeletePayablePayment={async (paymentId) => {
                    await deleteSupplierPayment(paymentId);
                    showToast('Cancelled payment and restored bill balance.');
                  }}
                  onReviewCatalogItem={async (catalogId, payload) => {
                    await reviewSupplierCatalogItem(catalogId, payload);
                    showToast(
                      payload.decision === 'APPROVE'
                        ? 'Approved product and published to store catalog.'
                        : 'Declined supplier product offering.'
                    );
                  }}
                  branchName={currentBranch.name}
                  branchTin={currentBranch.tinNo}
                />
              )}

              {activeTab === 'inventory' && (
                <InventoryLogisticsTab
                  currentBranch={currentBranch}
                  suppliers={suppliers}
                  products={products}
                  categories={categories}
                  receivings={receivings}
                  pullouts={pullouts}
                  restockRequests={restockRequests}
                  deliveryPlans={deliveryPlans}
                  expiringBatches={expiringBatches}
                  focusRequestsKey={focusRequestsKey}
                  onOpenRequestStock={() => setRequestStockContext({})}
                  onQuickCreateProduct={async (payload) => {
                    const productId = await saveProduct(payload, currentBranch.id);
                    return productId;
                  }}
                  onRecordDelivery={handleRecordDelivery}
                  onReceivePlannedDelivery={async (payload) => {
                    try {
                      await receivePlannedDelivery(payload);
                      showToast(`Verified delivery ${payload.drNumber} and updated branch stock.`);
                    } catch (err) {
                      showToast((err as Error).message || 'Could not receive planned delivery.', 'error');
                      throw err;
                    }
                  }}
                  onCancelRestockRequest={async (requestId) => {
                    try {
                      await updateRestockRequest(requestId, { status: 'CANCELLED' });
                      showToast('Restock request cancelled.');
                    } catch (err) {
                      showToast((err as Error).message || 'Could not cancel request.', 'error');
                    }
                  }}
                  onCompleteRestockRequest={async (requestId) => {
                    try {
                      await updateRestockRequest(requestId, { status: 'RECEIVED' });
                      showToast('Closed remaining balance — restock request marked complete.');
                    } catch (err) {
                      showToast((err as Error).message || 'Could not close request.', 'error');
                    }
                  }}
                  onCancelDeliveryPlan={async (planId) => {
                    try {
                      await cancelDeliveryPlan(planId);
                      showToast('Planned delivery cancelled.');
                    } catch (err) {
                      showToast((err as Error).message || 'Could not cancel delivery plan.', 'error');
                    }
                  }}
                  onRecordPullout={handleRecordPullout}
                  onRequestPulloutReplacement={async (pullout) => {
                    const matchedProduct = products.find(
                      (p) => p.barcode === pullout.barcode || p.itemName === pullout.itemName
                    );
                    const matchedSupplier = suppliers.find(
                      (s) => s.code === pullout.supplierCode || s.name === pullout.supplierName
                    );
                    if (!matchedProduct || !matchedSupplier || !currentBranch.id) {
                      showToast('Could not match product or supplier for replacement request.', 'error');
                      return;
                    }
                    try {
                      const reasonLabel =
                        pullout.reason === 'BAD_ORDER'
                          ? 'Bad order'
                          : pullout.reason === 'STORE_RECALL'
                            ? 'Store recall'
                            : 'Expiry pullout';
                      await createRestockRequest({
                        branchId: currentBranch.id,
                        supplierId: matchedSupplier.id,
                        mode: 'PRODUCT',
                        items: [{ productId: matchedProduct.id, requestedQty: pullout.qty }],
                        notes: `Replacement for ${reasonLabel} ${pullout.pulloutNumber}${pullout.notes ? ` — ${pullout.notes}` : ''}`
                      });
                      showToast(
                        `Sent replacement request for ${pullout.qty} ${pullout.uom} of ${pullout.itemName} to ${matchedSupplier.name}.`
                      );
                    } catch (err) {
                      showToast(
                        (err as Error).message || 'Could not send replacement request.',
                        'error'
                      );
                    }
                  }}
                  onAdjustCount={handleAdjustCount}
                />
              )}

              {activeTab === 'sales' && (
                <SalesInvoicingTab
                  invoices={invoices}
                  chargeAccounts={chargeAccounts}
                  onRecordPayment={handleRecordPayment}
                  branchName={currentBranch.name}
                  branchTin={currentBranch.tinNo}
                  branchMin={currentBranch.minNo}
                />
              )}

              {activeTab === 'reports' && (
                <ReportsHub branch={currentBranch} onAdjustCount={handleAdjustCount} />
              )}

              {activeTab === 'users' && activeRole === 'ADMIN' && (
                <UsersSecurityTab />
              )}
            </>
          )}
        </main>
      </div>

      {/* Request Stock Modal (Store -> Supplier) */}
      {requestStockContext !== null && currentBranch.id && (
        <RequestStockModal
          branch={currentBranch}
          suppliers={suppliers}
          products={products}
          categories={categories}
          catalogItems={catalogItems}
          initialSupplierId={requestStockContext.supplierId}
          initialProductId={requestStockContext.productId}
          onClose={() => setRequestStockContext(null)}
          onSubmit={async (payload) => {
            const res = await createRestockRequest(payload);
            showToast(`Sent restock request ${res.requestNumber} to supplier.`);
          }}
        />
      )}

      {/* Non-intrusive floating toast notification */}
      {toast && (
        <div
          role={toast.tone === 'error' ? 'alert' : 'status'}
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-xl border border-border bg-card px-4 py-2.5 text-xs font-medium text-card-foreground shadow-lg"
        >
          {toast.tone === 'error' ? (
            <AlertCircle className="h-4 w-4 text-rose-700 dark:text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
          )}
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      <NotificationPopupStack onSelectNotification={handleSelectNotification} />
    </div>
  );
}
