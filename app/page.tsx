'use client';

import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import {
  PASARABU_BRANCHES,
  INITIAL_SUPPLIERS,
  INITIAL_PRODUCTS,
  INITIAL_RECEIVINGS,
  INITIAL_PULLOUTS,
  INITIAL_SALES_INVOICES,
  INITIAL_CHARGE_ACCOUNTS,
  INITIAL_AGENT_COMMISSIONS,
  INITIAL_STAFF_USERS,
  ProductMasterRecord,
  SupplierRecord,
  ReceivingDeliveryRecord,
  PulloutRecord,
  ChargeAccountRecord,
  StaffUserRecord,
  RoleType
} from './lib/pasarabu-data';
import { UnifiedTopNav, AdminTabId, ThemeMode } from './components/UnifiedTopNav';
import { ProductMasterTab } from './components/admin/ProductMasterTab';
import { SuppliersConsignmentTab } from './components/admin/SuppliersConsignmentTab';
import { InventoryLogisticsTab } from './components/admin/InventoryLogisticsTab';
import { SalesInvoicingTab } from './components/admin/SalesInvoicingTab';
import { ReportsComplianceTab } from './components/admin/ReportsComplianceTab';
import { UsersSecurityTab } from './components/admin/UsersSecurityTab';

export default function PasarabuAdminHubPage() {
  const [selectedBranchId, setSelectedBranchId] = useState<string>('b-tagaytay');
  const [activeRole, setActiveRole] = useState<RoleType>('ADMIN');
  const [activeTab, setActiveTab] = useState<AdminTabId>('products');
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

  // Reactive Store Datasets
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>(INITIAL_SUPPLIERS);
  const [products, setProducts] = useState<ProductMasterRecord[]>(INITIAL_PRODUCTS);
  const [receivings, setReceivings] = useState<ReceivingDeliveryRecord[]>(INITIAL_RECEIVINGS);
  const [pullouts, setPullouts] = useState<PulloutRecord[]>(INITIAL_PULLOUTS);
  const [invoices] = useState(INITIAL_SALES_INVOICES);
  const [chargeAccounts, setChargeAccounts] = useState<ChargeAccountRecord[]>(
    INITIAL_CHARGE_ACCOUNTS
  );
  const [agentCommissions] = useState(INITIAL_AGENT_COMMISSIONS);
  const [staffUsers, setStaffUsers] = useState<StaffUserRecord[]>(INITIAL_STAFF_USERS);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const currentBranch = useMemo(
    () => PASARABU_BRANCHES.find((b) => b.id === selectedBranchId) || PASARABU_BRANCHES[0],
    [selectedBranchId]
  );

  // Products Tab Handlers
  const handleSaveProduct = useCallback((updated: ProductMasterRecord) => {
    setProducts((prev) => {
      const exists = prev.some((p) => p.id === updated.id);
      if (exists) {
        return prev.map((p) => (p.id === updated.id ? updated : p));
      }
      return [updated, ...prev];
    });
    setToastMessage(`Saved "${updated.itemName}" (${updated.barcode}).`);
  }, []);

  const handleDeleteProduct = useCallback((productId: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== productId));
    setToastMessage('Removed product from master list.');
  }, []);

  const handleBulkPriceUpdate = useCallback((supplierCode: string, percentDelta: number) => {
    const multiplier = 1 + percentDelta / 100;
    setProducts((prev) =>
      prev.map((p) => {
        if (supplierCode !== 'ALL' && p.supplierCode !== supplierCode) return p;
        const newRetail = Math.round(p.retailPrice * multiplier * 100) / 100;
        const newWholesale = Math.round(p.wholesalePrice * multiplier * 100) / 100;
        const newSpecial = Math.round(p.specialPrice * multiplier * 100) / 100;
        const newMarkup =
          p.unitCost > 0
            ? Math.round(((newRetail - p.unitCost) / p.unitCost) * 10000) / 100
            : p.markupPercent;
        return {
          ...p,
          retailPrice: newRetail,
          wholesalePrice: newWholesale,
          specialPrice: newSpecial,
          markupPercent: newMarkup,
          lastModified: '10/28/2026'
        };
      })
    );
    setToastMessage(
      `Applied ${percentDelta > 0 ? `+${percentDelta}%` : `${percentDelta}%`} bulk price update.`
    );
  }, []);

  // Suppliers & Consignment Handler
  const handleAddSupplier = useCallback((newSup: SupplierRecord) => {
    setSuppliers((prev) => [newSup, ...prev]);
    setToastMessage(`Registered supplier "${newSup.name}" (${newSup.terms}).`);
  }, []);

  // Receiving & Pullouts Handlers
  const handleRecordDelivery = useCallback(
    (drNumber: string, productId: string, qty: number, notes: string) => {
      const targetProd = products.find((p) => p.id === productId);
      if (!targetProd) return;

      setProducts((prev) =>
        prev.map((p) =>
          p.id === productId
            ? { ...p, deliveriesQty: p.deliveriesQty + qty, lastModified: '10/28/2026' }
            : p
        )
      );

      const newRec: ReceivingDeliveryRecord = {
        id: `rec-${Date.now()}`,
        drNumber,
        poNumber: `PO-2026-${Math.floor(420 + Math.random() * 70)}`,
        receivedAt: '10/28/2026 Just Now',
        supplierCode: targetProd.supplierCode,
        supplierName: targetProd.supplierName,
        supplierTerms: targetProd.supplierTerms,
        receivedBy: 'DBA',
        branchCode: currentBranch.code,
        itemsCount: 1,
        totalQty: qty,
        totalCost: qty * targetProd.unitCost,
        status: 'VERIFIED',
        notes,
        lines: [
          {
            barcode: targetProd.barcode,
            itemName: targetProd.itemName,
            qty,
            uom: targetProd.uom,
            unitCost: targetProd.unitCost,
            lineTotal: qty * targetProd.unitCost
          }
        ]
      };

      setReceivings((prev) => [newRec, ...prev]);
      setToastMessage(`Posted ${drNumber}: +${qty} ${targetProd.uom} of ${targetProd.itemName}.`);
    },
    [products, currentBranch.code]
  );

  const handleRecordPullout = useCallback(
    (
      productId: string,
      qty: number,
      reason: 'EXPIRED' | 'BAD_ORDER' | 'STORE_RECALL',
      notes: string
    ) => {
      const targetProd = products.find((p) => p.id === productId);
      if (!targetProd) return;

      setProducts((prev) =>
        prev.map((p) =>
          p.id === productId
            ? { ...p, pulloutQty: p.pulloutQty + qty, lastModified: '10/28/2026' }
            : p
        )
      );

      const newPullout: PulloutRecord = {
        id: `po-${Date.now()}`,
        pulloutNumber: `PO-202610-00${pullouts.length + 1}`,
        createdAt: '10/28/2026 Just Now',
        supplierCode: targetProd.supplierCode,
        supplierName: targetProd.supplierName,
        barcode: targetProd.barcode,
        itemName: targetProd.itemName,
        uom: targetProd.uom,
        qty,
        unitCost: targetProd.unitCost,
        totalCost: qty * targetProd.unitCost,
        reason,
        notes,
        loggedBy: 'DBA',
        status: 'DEDUCTED'
      };

      setPullouts((prev) => [newPullout, ...prev]);
      setToastMessage(`Logged pullout (-${qty} ${targetProd.uom}) for ${targetProd.itemName}.`);
    },
    [products, pullouts.length]
  );

  const handleAdjustCount = useCallback((productId: string, actualPhysicalCount: number) => {
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== productId) return p;
        const baseWithoutAdj =
          p.beginningQty + p.deliveriesQty - p.salesQty - p.pulloutQty - p.returnQty;
        const newAdjustment = actualPhysicalCount - baseWithoutAdj;
        return {
          ...p,
          adjustmentQty: newAdjustment,
          lastModified: '10/28/2026'
        };
      })
    );
    setToastMessage('Updated physical count adjustment on Stock Card.');
  }, []);

  // Charge Account Payment Handler
  const handleRecordPayment = useCallback((accountId: string, amountPaid: number) => {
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
          lastTransactionDate: '10/28/2026'
        };
      })
    );
    setToastMessage(
      `Posted AR payment of ₱${amountPaid.toLocaleString('en-PH', { minimumFractionDigits: 2 })}.`
    );
  }, []);

  // Users Handlers
  const handleUpdatePin = useCallback((userId: string, newPin: string) => {
    setStaffUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, supervisorPin: newPin } : u))
    );
    setToastMessage('Updated 4-digit Supervisor Override PIN.');
  }, []);

  const handleToggleUserActive = useCallback((userId: string) => {
    setStaffUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, isActive: !u.isActive } : u))
    );
  }, []);

  return (
    <div
      className={`flex h-screen flex-col overflow-hidden ${
        themeMode === 'light'
          ? 'theme-light bg-slate-50 text-slate-900'
          : 'theme-dark bg-slate-900 text-slate-100'
      }`}
    >
      <style>{`
        /* Unified Inter Font & Tabular Numerals */
        .theme-light, .theme-dark,
        .theme-light *, .theme-dark * {
          font-family: var(--font-inter), system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
          font-variant-numeric: tabular-nums;
          font-feature-settings: "tnum" 1, "cv02" 1, "cv03" 1, "cv04" 1;
        }

        /* =====================================================================
           1. DAYLIGHT LEDGER PALETTE (.theme-light)
           - Top Nav stays authoritative Slate-900 (#0F172A)
           - Workspace & Tables use crisp Daylight Paper (#FFFFFF / #F8FAFC)
           ===================================================================== */
        .theme-light,
        .theme-light * {
          color-scheme: light !important;
        }
        .theme-dark,
        .theme-dark * {
          color-scheme: dark !important;
        }
        .theme-light main,
        .theme-light main .bg-slate-950 {
          background-color: #ffffff !important;
          color: #0f172a !important;
        }
        .theme-light main [class*="bg-slate-900/70"] {
          background-color: #f1f5f9 !important;
          border-color: #cbd5e1 !important;
        }
        .theme-light main thead[class*="bg-slate-900"] {
          background-color: #f8fafc !important;
          border-color: #cbd5e1 !important;
          color: #475569 !important;
        }
        .theme-light main tfoot.bg-slate-900,
        .theme-light main div.bg-slate-900 {
          background-color: #f1f5f9 !important;
          border-color: #cbd5e1 !important;
          color: #0f172a !important;
        }
        .theme-light main .border-slate-800,
        .theme-light main .border-slate-700 {
          border-color: #e2e8f0 !important;
        }
        .theme-light main tbody tr {
          border-bottom: 1px solid #f1f5f9 !important;
        }
        .theme-light main tbody tr:nth-child(even) {
          background-color: #f8fafc !important;
        }
        .theme-light main tbody tr:hover {
          background-color: #fffbeb !important;
        }
        .theme-light main .text-white,
        .theme-light main .text-slate-100 {
          color: #0f172a !important;
        }
        .theme-light main .text-slate-200,
        .theme-light main .text-slate-300 {
          color: #334155 !important;
        }
        .theme-light main .text-slate-400,
        .theme-light main .text-slate-500 {
          color: #64748b !important;
        }
        .theme-light main input,
        .theme-light main select,
        .theme-light main pre {
          background-color: #ffffff !important;
          border-color: #cbd5e1 !important;
          color: #0f172a !important;
        }
        .theme-light main input::placeholder {
          color: #94a3b8 !important;
        }
        .theme-light main [class*="bg-slate-800"],
        .theme-light main td button.bg-slate-900 {
          background-color: #ffffff !important;
          border-color: #cbd5e1 !important;
          color: #334155 !important;
        }
        .theme-light main [class*="bg-slate-800"]:hover,
        .theme-light main td button.bg-slate-900:hover {
          background-color: #f1f5f9 !important;
          color: #0f172a !important;
        }
        .theme-light main .inline-flex.bg-slate-950 {
          background-color: #e2e8f0 !important;
          border-color: #cbd5e1 !important;
        }
        .theme-light main .inline-flex.bg-slate-950 button.bg-slate-800 {
          background-color: #ffffff !important;
          color: #0f172a !important;
          box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
        }
        .theme-light main [class*="bg-amber-500/1"] {
          background-color: #fef3c7 !important;
          border-color: #f59e0b !important;
          color: #b45309 !important;
        }
        .theme-light main .text-amber-300,
        .theme-light main .text-amber-400 {
          color: #b45309 !important;
        }
        .theme-light main [class*="bg-emerald-500/10"] {
          background-color: #d1fae5 !important;
          color: #047857 !important;
        }
        .theme-light main .text-emerald-400 {
          color: #047857 !important;
        }
        .theme-light main button.bg-amber-600,
        .theme-light main button.bg-emerald-600,
        .theme-light main button.bg-amber-600 *,
        .theme-light main button.bg-emerald-600 * {
          color: #ffffff !important;
        }
        /* Admin Hub Modals in Light Mode */
        .theme-light main .fixed.inset-0 {
          background-color: rgba(15, 23, 42, 0.45) !important;
        }
        .theme-light main .fixed > div.bg-slate-900 {
          background-color: #ffffff !important;
          border-color: #cbd5e1 !important;
          box-shadow: 0 20px 25px -5px rgba(15, 23, 42, 0.15), 0 8px 10px -6px rgba(15, 23, 42, 0.08) !important;
        }
        .theme-light main .fixed .bg-slate-950 {
          background-color: #f8fafc !important;
          border-color: #e2e8f0 !important;
        }

        /* =====================================================================
           2. LIFTED GRAPHITE DARK PALETTE (.theme-dark)
           - Lifts pitch-black #020617 to softer Slate-900 (#0F172A) & Slate-800
           ===================================================================== */
        .theme-dark main,
        .theme-dark main .bg-slate-950 {
          background-color: #0f172a !important;
        }
        .theme-dark main [class*="bg-slate-900"] {
          background-color: #1e293b !important;
        }
        .theme-dark main tbody tr:nth-child(even) {
          background-color: rgba(30, 41, 59, 0.4) !important;
        }
        .theme-dark main tbody tr:hover {
          background-color: rgba(51, 65, 85, 0.65) !important;
        }
      `}</style>
      {/* 1. SINGLE SLEEK TOP HEADER (h-14) */}
      <UnifiedTopNav
        selectedBranchId={selectedBranchId}
        onBranchChange={setSelectedBranchId}
        activeRole={activeRole}
        onRoleChange={setActiveRole}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        themeMode={themeMode}
        onToggleTheme={handleToggleTheme}
      />

      {/* 2. FULL-HEIGHT HERO WORKSPACE (90%+ VIEWPORT HEIGHT, ZERO TOP CLUTTER) */}
      <main className="flex-1 overflow-hidden">
        {activeTab === 'products' && (
          <ProductMasterTab
            products={products}
            suppliers={suppliers}
            onSaveProduct={handleSaveProduct}
            onDeleteProduct={handleDeleteProduct}
            onBulkPriceUpdate={handleBulkPriceUpdate}
          />
        )}

        {activeTab === 'suppliers' && (
          <SuppliersConsignmentTab
            suppliers={suppliers}
            products={products}
            onAddSupplier={handleAddSupplier}
            branchName={currentBranch.name}
            branchTin={currentBranch.tinNo}
          />
        )}

        {activeTab === 'inventory' && (
          <InventoryLogisticsTab
            products={products}
            receivings={receivings}
            pullouts={pullouts}
            onRecordDelivery={handleRecordDelivery}
            onRecordPullout={handleRecordPullout}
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
          <ReportsComplianceTab
            products={products}
            invoices={invoices}
            commissions={agentCommissions}
            branchName={currentBranch.name}
            branchTin={currentBranch.tinNo}
            branchMin={currentBranch.minNo}
            branchPermit={currentBranch.permitNo}
          />
        )}

        {activeTab === 'users' && (
          <UsersSecurityTab
            users={staffUsers}
            onUpdatePin={handleUpdatePin}
            onToggleUserActive={handleToggleUserActive}
          />
        )}
      </main>

      {/* Non-intrusive floating toast notification (no layout shift) */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-12 right-4 z-50 flex items-center gap-2.5 rounded-md border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs text-slate-100 shadow-lg"
        >
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-slate-400 hover:text-white"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
