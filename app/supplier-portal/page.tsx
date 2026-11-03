'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  Package,
  AlertTriangle,
  TrendingUp,
  Wallet,
  Printer,
  FileDown,
  Truck,
  RotateCcw,
  CheckCircle2,
  ArrowLeft,
  Calendar,
  Building2,
  Send,
  ShieldAlert,
  Sparkles,
  X
} from 'lucide-react';
import { UnifiedTopNav } from '../components/UnifiedTopNav';
import {
  INITIAL_PRODUCTS,
  INITIAL_SUPPLIERS,
  INITIAL_RECEIVINGS,
  INITIAL_PULLOUTS,
  PASARABU_BRANCHES,
  RoleType,
  computeEndingBalance
} from '../lib/pasarabu-data';

export default function SupplierPortalPage() {
  const [selectedBranchId, setSelectedBranchId] = useState<string>(PASARABU_BRANCHES[0].id);
  const [activeRole, setActiveRole] = useState<RoleType>('SUPPLIER');
  const [selectedSupplierCode, setSelectedSupplierCode] = useState<string>('2026007'); // EL RIMMS
  const [activeTab, setActiveTab] = useState<'shelf' | 'statement' | 'logistics'>('shelf');
  const [showVoucherModal, setShowVoucherModal] = useState<boolean>(false);
  const [showRestockModal, setShowRestockModal] = useState<boolean>(false);
  const [restockSentBanner, setRestockSentBanner] = useState<string | null>(null);
  const [restockNotes, setRestockNotes] = useState<string>(
    'Restocking 40 pcs Miki Crisp & 30 pcs Chicharon Bagnet tomorrow at 8:30 AM.'
  );

  // Consignment-only suppliers for vendor switcher
  const consignmentSuppliers = useMemo(
    () => INITIAL_SUPPLIERS.filter((s) => s.terms === 'CONS'),
    []
  );

  const currentSupplier = useMemo(
    () =>
      consignmentSuppliers.find((s) => s.code === selectedSupplierCode) ||
      consignmentSuppliers[0],
    [consignmentSuppliers, selectedSupplierCode]
  );

  // STRICT ISOLATION: Only products belonging to the logged-in consignment supplier
  const supplierProducts = useMemo(
    () => INITIAL_PRODUCTS.filter((p) => p.supplierCode === currentSupplier.code),
    [currentSupplier.code]
  );

  const supplierDeliveries = useMemo(
    () => INITIAL_RECEIVINGS.filter((r) => r.supplierCode === currentSupplier.code),
    [currentSupplier.code]
  );

  const supplierPullouts = useMemo(
    () => INITIAL_PULLOUTS.filter((po) => po.supplierCode === currentSupplier.code),
    [currentSupplier.code]
  );

  // Memoized Cutoff Metrics & Payout Formula
  const metrics = useMemo(() => {
    let totalBeg = 0;
    let totalDel = 0;
    let totalSold = 0;
    let totalPullout = 0;
    let totalShelfStock = 0;
    let grossSalesAtRetail = 0;
    let grossCostPayable = 0;
    let pulloutDeductionValue = 0;
    let lowStockCount = 0;

    supplierProducts.forEach((p) => {
      const endingBal = computeEndingBalance(p);
      totalBeg += p.beginningQty;
      totalDel += p.deliveriesQty;
      totalSold += p.salesQty;
      totalPullout += p.pulloutQty;
      totalShelfStock += endingBal;

      grossSalesAtRetail += p.salesQty * p.retailPrice;
      grossCostPayable += p.salesQty * p.unitCost;
      pulloutDeductionValue += p.pulloutQty * p.unitCost;

      if (endingBal <= p.minStockAlert) {
        lowStockCount += 1;
      }
    });

    const netRemittanceDue = Math.max(0, grossCostPayable - pulloutDeductionValue);
    const shelfValuationAtCost = supplierProducts.reduce(
      (acc, p) => acc + computeEndingBalance(p) * p.unitCost,
      0
    );

    return {
      totalBeg,
      totalDel,
      totalSold,
      totalPullout,
      totalShelfStock,
      grossSalesAtRetail,
      grossCostPayable,
      pulloutDeductionValue,
      netRemittanceDue,
      shelfValuationAtCost,
      lowStockCount
    };
  }, [supplierProducts]);

  const currentBranch =
    PASARABU_BRANCHES.find((b) => b.id === selectedBranchId) || PASARABU_BRANCHES[0];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Option 3: Persistent Unified Top Navigation Bar */}
      <UnifiedTopNav
        selectedBranchId={selectedBranchId}
        onBranchChange={setSelectedBranchId}
        activeRole={activeRole}
        onRoleChange={setActiveRole}
      />

      {/* Dedicated Vendor Isolation Banner */}
      <div className="border-b border-emerald-900/60 bg-emerald-950/30 px-4 py-3">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 font-mono text-xs font-bold text-emerald-300">
              <Building2 className="h-3.5 w-3.5" />
              <span>CONSIGNMENT VENDOR PORTAL (ISOLATED VIEW)</span>
            </span>
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <span className="font-semibold text-white">{currentSupplier.name}</span>
              <span className="text-slate-500">•</span>
              <span className="font-mono text-slate-400">Code: {currentSupplier.code}</span>
              <span className="text-slate-500">•</span>
              <span className="font-mono text-amber-300">Terms: {currentSupplier.terms}</span>
              <span className="hidden text-slate-500 sm:inline">•</span>
              <span className="hidden font-mono text-slate-400 sm:inline">
                TIN: {currentSupplier.tinNo}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="vendor-account-select" className="text-xs font-medium text-slate-400">
              Vendor Account:
            </label>
            <select
              id="vendor-account-select"
              value={selectedSupplierCode}
              onChange={(e) => setSelectedSupplierCode(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-bold text-emerald-300 focus:border-emerald-500 focus:outline-hidden"
            >
              {consignmentSuppliers.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name} ({s.code} - {s.terms})
                </option>
              ))}
            </select>

            <Link
              href="/"
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-bold text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Return to Store Admin</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Main Content Container */}
      <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 space-y-6">
        {/* Restock Notice Sent Banner */}
        {restockSentBanner && (
          <div className="flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-950/60 px-4 py-3 text-xs text-emerald-200">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>{restockSentBanner}</span>
            </div>
            <button
              onClick={() => setRestockSentBanner(null)}
              className="text-emerald-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Vendor Header & Action Bar */}
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/90 p-5 md:flex-row md:items-center">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-black tracking-tight text-white">
                {currentSupplier.name} — Live Shelf & Remittance Portal
              </h1>
              <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-mono text-xs font-bold text-emerald-300 border border-emerald-500/30">
                ACTIVE CONSIGNOR
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Branch Shelf Location: <strong className="text-slate-200">{currentBranch.name}</strong> •{' '}
              Cutoff Period: <strong className="text-amber-300">Oct 16 – Oct 31, 2026</strong> •{' '}
              Payout Account: <span className="font-mono text-slate-300">{currentSupplier.bankDetails}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => setShowRestockModal(true)}
              className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3.5 py-2 text-xs font-bold text-amber-300 transition-colors hover:bg-amber-500/25"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Send Restock Pre-Advice (DR)</span>
            </button>
            <button
              onClick={() => setShowVoucherModal(true)}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-black text-white shadow-md transition-colors hover:bg-emerald-500"
            >
              <FileDown className="h-4 w-4" />
              <span>Download Settlement PDF / Print</span>
            </button>
          </div>
        </div>

        {/* 4 Key Consignment Vendor KPIs */}
        <section aria-label="Vendor Performance Summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* 1. Live Shelf Stock */}
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Live Shelf Stock Remaining
              </span>
              <Package className="h-4 w-4 text-sky-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2 font-mono">
              <span className="text-3xl font-black text-white">{metrics.totalShelfStock}</span>
              <span className="text-xs font-semibold text-slate-400">packs on shelf</span>
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
              <span>Shelf Cost Value: ₱{metrics.shelfValuationAtCost.toLocaleString('en-PH', { minimumFractionDigits: 2 })}</span>
              {metrics.lowStockCount > 0 ? (
                <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-bold text-rose-300 border border-rose-500/30">
                  {metrics.lowStockCount} Need Restock
                </span>
              ) : (
                <span className="text-emerald-400 font-semibold">Healthy Stock</span>
              )}
            </div>
          </div>

          {/* 2. Cutoff Sales Counter */}
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Cutoff Units Sold
              </span>
              <TrendingUp className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2 font-mono">
              <span className="text-3xl font-black text-emerald-400">{metrics.totalSold}</span>
              <span className="text-xs font-semibold text-slate-400">units sold (Oct 16–28)</span>
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
              <span>Gross Payable (Sold × Cost):</span>
              <span className="font-mono font-bold text-slate-200">
                ₱{metrics.grossCostPayable.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>

          {/* 3. Pullout / Bad Order Deductions */}
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Pullout / BO Deductions
              </span>
              <RotateCcw className="h-4 w-4 text-rose-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2 font-mono">
              <span className="text-3xl font-black text-rose-400">
                -₱{metrics.pulloutDeductionValue.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
              <span>Total Returned / Damaged:</span>
              <span className="font-mono font-bold text-rose-300">{metrics.totalPullout} pcs</span>
            </div>
          </div>

          {/* 4. Pending Net Payout Statement */}
          <div className="rounded-xl border border-emerald-500/50 bg-emerald-950/30 p-4 shadow-[0_0_25px_rgba(16,185,129,0.12)]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                Net Remittance Payout Due
              </span>
              <Wallet className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2 font-mono">
              <span className="text-3xl font-black text-white">
                ₱{metrics.netRemittanceDue.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-emerald-200/80">
              <span>Settlement #SETTLE-202610-07</span>
              <button
                onClick={() => setShowVoucherModal(true)}
                className="font-bold text-emerald-300 underline hover:text-white"
              >
                View Voucher →
              </button>
            </div>
          </div>
        </section>

        {/* Sub-Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex flex-wrap gap-2" role="tablist">
            <button
              role="tab"
              aria-selected={activeTab === 'shelf'}
              onClick={() => setActiveTab('shelf')}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                activeTab === 'shelf'
                  ? 'bg-orange-500 text-slate-950 shadow-sm'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Package className="h-4 w-4" />
              <span>1. Live Shelf Stock & Restock Alerts ({supplierProducts.length} SKUs)</span>
            </button>
            <button
              role="tab"
              aria-selected={activeTab === 'statement'}
              onClick={() => setActiveTab('statement')}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                activeTab === 'statement'
                  ? 'bg-orange-500 text-slate-950 shadow-sm'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Wallet className="h-4 w-4" />
              <span>2. Pending Payout & Remittance Statement</span>
            </button>
            <button
              role="tab"
              aria-selected={activeTab === 'logistics'}
              onClick={() => setActiveTab('logistics')}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                activeTab === 'logistics'
                  ? 'bg-orange-500 text-slate-950 shadow-sm'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Truck className="h-4 w-4" />
              <span>
                3. Delivery History ({supplierDeliveries.length}) & Pullouts Log ({supplierPullouts.length})
              </span>
            </button>
          </div>

          <div className="font-mono text-xs text-slate-400">
            Formula: <span className="text-slate-200">Beg + Del - Sales - Pullouts = Ending Shelf Stock</span>
          </div>
        </div>

        {/* TAB 1: LIVE SHELF STOCK & RESTOCK ALERTS */}
        {activeTab === 'shelf' && (
          <div className="space-y-4">
            {metrics.lowStockCount > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-950/30 p-4">
                <div className="flex items-center gap-3">
                  <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />
                  <div>
                    <h2 className="text-sm font-bold text-amber-200">
                      Restock Alert: {metrics.lowStockCount} item(s) at or below minimum shelf threshold
                    </h2>
                    <p className="text-xs text-amber-300/80">
                      Deliver fresh batches to {currentBranch.shortName} before the weekend Tagaytay tourist rush.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowRestockModal(true)}
                  className="rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-black text-slate-950 hover:bg-amber-400"
                >
                  Schedule Delivery Batch
                </button>
              </div>
            )}

            <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-950/80 font-mono text-[11px] font-bold uppercase text-slate-400">
                      <th className="py-3 px-4">Barcode / Code</th>
                      <th className="py-3 px-4">Product Description</th>
                      <th className="py-3 px-3 text-center">UOM</th>
                      <th className="py-3 px-3 text-right">Agreed Cost</th>
                      <th className="py-3 px-3 text-right">Store Retail</th>
                      <th className="py-3 px-3 text-right">Beg.</th>
                      <th className="py-3 px-3 text-right text-sky-400">+ Del.</th>
                      <th className="py-3 px-3 text-right text-emerald-400">- Sold</th>
                      <th className="py-3 px-3 text-right text-rose-400">- Pullout</th>
                      <th className="py-3 px-4 text-right text-amber-300">Live Shelf Bal</th>
                      <th className="py-3 px-4 text-center">Shelf Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 text-xs">
                    {supplierProducts.map((item) => {
                      const endingBal = computeEndingBalance(item);
                      const needsRestock = endingBal <= item.minStockAlert;
                      return (
                        <tr key={item.id} className="hover:bg-slate-800/40">
                          <td className="py-3 px-4 font-mono text-slate-300">{item.barcode}</td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-white">{item.itemName}</div>
                            <div className="text-[11px] text-slate-400">
                              Rack: {item.section} • Min Threshold: {item.minStockAlert} {item.uom}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center font-mono text-slate-400">{item.uom}</td>
                          <td className="py-3 px-3 text-right font-mono font-semibold text-slate-200">
                            ₱{item.unitCost.toFixed(2)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-slate-400">
                            ₱{item.retailPrice.toFixed(2)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-slate-300">
                            {item.beginningQty}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-semibold text-sky-400">
                            +{item.deliveriesQty}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-bold text-emerald-400">
                            {item.salesQty}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-rose-400">
                            {item.pulloutQty > 0 ? `-${item.pulloutQty}` : '0'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-sm font-black text-amber-300">
                            {endingBal} {item.uom}
                          </td>
                          <td className="py-3 px-4 text-center">
                            {needsRestock ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2.5 py-1 text-[11px] font-bold text-rose-300 border border-rose-500/40">
                                <ShieldAlert className="h-3 w-3" />
                                <span>NEED RESTOCK</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300 border border-emerald-500/30">
                                <CheckCircle2 className="h-3 w-3" />
                                <span>IN STOCK</span>
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-700 bg-slate-950 font-mono text-xs font-bold text-white">
                      <td colSpan={5} className="py-3 px-4 text-right uppercase text-slate-400">
                        Total {currentSupplier.name} Consignment Summary:
                      </td>
                      <td className="py-3 px-3 text-right">{metrics.totalBeg}</td>
                      <td className="py-3 px-3 text-right text-sky-400">+{metrics.totalDel}</td>
                      <td className="py-3 px-3 text-right text-emerald-400">{metrics.totalSold}</td>
                      <td className="py-3 px-3 text-right text-rose-400">-{metrics.totalPullout}</td>
                      <td className="py-3 px-4 text-right text-amber-300 text-sm">
                        {metrics.totalShelfStock} pcs
                      </td>
                      <td className="py-3 px-4 text-center text-emerald-400">
                        ₱{metrics.shelfValuationAtCost.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: PENDING PAYOUT & REMITTANCE STATEMENT */}
        {activeTab === 'statement' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
                <div>
                  <h2 className="text-lg font-black text-white">
                    Consignment Settlement Calculation — {currentSupplier.name}
                  </h2>
                  <p className="text-xs text-slate-400">
                    Formula: [Units Sold × Agreed Supplier Unit Cost] − [Pullout / Bad Order Deductions] = Net Remittance Due
                  </p>
                </div>
                <button
                  onClick={() => setShowVoucherModal(true)}
                  className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-black text-white hover:bg-emerald-500"
                >
                  <Printer className="h-4 w-4" />
                  <span>Open Printable Remittance Voucher</span>
                </button>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-950 font-mono text-[11px] font-bold uppercase text-slate-400">
                      <th className="py-3 px-4">Item Name</th>
                      <th className="py-3 px-3 text-right">Agreed Unit Cost</th>
                      <th className="py-3 px-3 text-right">Units Sold</th>
                      <th className="py-3 px-4 text-right">Gross Cost Payable</th>
                      <th className="py-3 px-3 text-right">Pullout Qty</th>
                      <th className="py-3 px-4 text-right">Pullout Deduction</th>
                      <th className="py-3 px-4 text-right text-emerald-400">Net Item Payout</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 font-mono text-xs">
                    {supplierProducts.map((p) => {
                      const grossCost = p.salesQty * p.unitCost;
                      const deduction = p.pulloutQty * p.unitCost;
                      const netLine = grossCost - deduction;
                      return (
                        <tr key={p.id} className="hover:bg-slate-800/40">
                          <td className="py-3 px-4 font-sans font-bold text-white">{p.itemName}</td>
                          <td className="py-3 px-3 text-right text-slate-300">
                            ₱{p.unitCost.toFixed(2)}
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-emerald-400">
                            {p.salesQty} {p.uom}
                          </td>
                          <td className="py-3 px-4 text-right text-slate-200">
                            ₱{grossCost.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-3 px-3 text-right text-rose-400">
                            {p.pulloutQty} {p.uom}
                          </td>
                          <td className="py-3 px-4 text-right text-rose-400">
                            -₱{deduction.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-emerald-300">
                            ₱{netLine.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-700 bg-slate-950 font-mono text-sm font-black text-white">
                      <td className="py-3.5 px-4 font-sans uppercase text-slate-400">
                        Cutoff Totals:
                      </td>
                      <td className="py-3.5 px-3 text-right">—</td>
                      <td className="py-3.5 px-3 text-right text-emerald-400">
                        {metrics.totalSold} pcs
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        ₱{metrics.grossCostPayable.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-3.5 px-3 text-right text-rose-400">
                        {metrics.totalPullout} pcs
                      </td>
                      <td className="py-3.5 px-4 text-right text-rose-400">
                        -₱{metrics.pulloutDeductionValue.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-3.5 px-4 text-right text-base text-emerald-400">
                        ₱{metrics.netRemittanceDue.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: DELIVERY HISTORY & PULLOUTS LOG */}
        {activeTab === 'logistics' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Delivery History (DR#) */}
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Truck className="h-4 w-4 text-sky-400" />
                  <h2 className="text-sm font-black uppercase tracking-wider text-white">
                    Received Delivery Batches (DR# Log)
                  </h2>
                </div>
                <span className="font-mono text-xs text-slate-400">
                  {supplierDeliveries.length} Batch(es)
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {supplierDeliveries.map((dr) => (
                  <div
                    key={dr.id}
                    className="rounded-lg border border-slate-800 bg-slate-950/70 p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-sm font-bold text-sky-400">{dr.drNumber}</span>
                      <span className="rounded bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                        {dr.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400">
                      Received: <span className="text-slate-200">{dr.receivedAt}</span> • Clerk:{' '}
                      <span className="text-slate-200">{dr.receivedBy}</span>
                    </div>
                    <p className="text-xs text-slate-300 italic">&ldquo;{dr.notes}&rdquo;</p>
                    <div className="border-t border-slate-800/80 pt-2 font-mono text-xs flex justify-between text-slate-300">
                      <span>Total Delivered: {dr.totalQty} pcs</span>
                      <span className="font-bold text-white">
                        Batch Value: ₱{dr.totalCost.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Pullouts & Bad Orders Log */}
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <RotateCcw className="h-4 w-4 text-rose-400" />
                  <h2 className="text-sm font-black uppercase tracking-wider text-white">
                    Pullout & Bad Order Deductions Log
                  </h2>
                </div>
                <span className="font-mono text-xs text-rose-400">
                  {supplierPullouts.length} Record(s)
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {supplierPullouts.map((po) => (
                  <div
                    key={po.id}
                    className="rounded-lg border border-slate-800 bg-slate-950/70 p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-rose-300">
                        {po.pulloutNumber} • {po.itemName}
                      </span>
                      <span className="rounded bg-rose-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-300">
                        {po.reason}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">{po.notes}</p>
                    <div className="flex items-center justify-between pt-1 font-mono text-xs">
                      <span className="text-slate-400">
                        {po.createdAt} • Qty: {po.qty} {po.uom} × ₱{po.unitCost.toFixed(2)}
                      </span>
                      <span className="font-bold text-rose-400">
                        -₱{po.totalCost.toFixed(2)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* =====================================================================
          PRINTABLE CONSIGNMENT SETTLEMENT VOUCHER MODAL (Screenshot 200200.png)
      ====================================================================== */}
      {showVoucherModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs print:static print:bg-white print:p-0">
          <div id="printable-voucher" className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-xl border border-slate-700 bg-white text-slate-900 shadow-2xl print:max-h-none print:overflow-visible print:border-none print:shadow-none print:max-w-full print:p-0">
            {/* Modal Top Controls */}
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-6 py-4 text-white print:hidden">
              <div className="flex items-center gap-2">
                <Printer className="h-5 w-5 text-emerald-400" />
                <span className="text-sm font-black uppercase tracking-wider">
                  Official Consignment Remittance & Stock Card Voucher
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-black text-white hover:bg-emerald-500 cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>PRINT / SAVE PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowVoucherModal(false)}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
                >
                  CLOSE
                </button>
              </div>
            </div>

            {/* Printable Voucher Document Body */}
            <div className="p-8 font-mono text-xs space-y-6">
              <div className="flex flex-wrap justify-between border-b-2 border-slate-900 pb-4">
                <div>
                  <div className="text-lg font-black tracking-tight text-slate-900">
                    BEST4GOODS / PASARABU PASALUBONG STORE
                  </div>
                  <div className="text-xs font-bold text-purple-800">
                    GENERAL STOCKS INVENTORY & CONSIGNMENT REMITTANCE VOUCHER
                  </div>
                  <div className="text-[11px] text-slate-600 mt-1">
                    Branch: {currentBranch.name} • TIN: {currentBranch.tinNo}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-bold">VOUCHER #: SETTLE-202610-{currentSupplier.code}</div>
                  <div>DATE PRINTED: 10/28/2026</div>
                  <div className="mt-1 inline-block rounded bg-slate-900 px-2 py-0.5 text-white font-bold">
                    SUPPLIER: {currentSupplier.name} ({currentSupplier.terms})
                  </div>
                </div>
              </div>

              {/* Stock Card & Payout Table */}
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-y-2 border-slate-900 bg-slate-100 text-[10px] font-black uppercase">
                    <th className="py-2 px-2">ITEMCODE</th>
                    <th className="py-2 px-2">ITEMNAME</th>
                    <th className="py-2 px-1 text-center">UOM</th>
                    <th className="py-2 px-2 text-right">U.COST</th>
                    <th className="py-2 px-2 text-right">S.PRICE</th>
                    <th className="py-2 px-2 text-right">BEG.</th>
                    <th className="py-2 px-2 text-right">DEL.</th>
                    <th className="py-2 px-2 text-right">SALES</th>
                    <th className="py-2 px-2 text-right">PULLOUT</th>
                    <th className="py-2 px-2 text-right">BAL.</th>
                    <th className="py-2 px-2 text-right">NET PAYOUT DUE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-[11px]">
                  {supplierProducts.map((p) => {
                    const bal = computeEndingBalance(p);
                    const netDue = p.salesQty * p.unitCost - p.pulloutQty * p.unitCost;
                    return (
                      <tr key={p.id}>
                        <td className="py-2 px-2">{p.barcode}</td>
                        <td className="py-2 px-2 font-bold">{p.itemName}</td>
                        <td className="py-2 px-1 text-center">{p.uom}</td>
                        <td className="py-2 px-2 text-right">{p.unitCost.toFixed(2)}</td>
                        <td className="py-2 px-2 text-right">{p.retailPrice.toFixed(2)}</td>
                        <td className="py-2 px-2 text-right">{p.beginningQty.toFixed(2)}</td>
                        <td className="py-2 px-2 text-right">{p.deliveriesQty.toFixed(2)}</td>
                        <td className="py-2 px-2 text-right font-bold">{p.salesQty.toFixed(2)}</td>
                        <td className="py-2 px-2 text-right">{p.pulloutQty}</td>
                        <td className="py-2 px-2 text-right font-bold">{bal.toFixed(2)}</td>
                        <td className="py-2 px-2 text-right font-bold">
                          ₱{netDue.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-y-2 border-slate-900 bg-slate-100 font-black text-xs">
                    <td colSpan={5} className="py-2.5 px-2 text-right">
                      TOTALS:
                    </td>
                    <td className="py-2.5 px-2 text-right">{metrics.totalBeg.toFixed(2)}</td>
                    <td className="py-2.5 px-2 text-right">{metrics.totalDel.toFixed(2)}</td>
                    <td className="py-2.5 px-2 text-right">{metrics.totalSold.toFixed(2)}</td>
                    <td className="py-2.5 px-2 text-right">{metrics.totalPullout}</td>
                    <td className="py-2.5 px-2 text-right">{metrics.totalShelfStock.toFixed(2)}</td>
                    <td className="py-2.5 px-2 text-right text-emerald-800">
                      ₱{metrics.netRemittanceDue.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                </tfoot>
              </table>

              {/* Payout Calculation Box */}
              <div className="grid grid-cols-1 gap-4 rounded-lg border border-slate-300 bg-slate-50 p-4 sm:grid-cols-3">
                <div>
                  <div className="text-[10px] uppercase text-slate-500">
                    Gross Cost of Sold Units ({metrics.totalSold} pcs)
                  </div>
                  <div className="text-base font-black text-slate-900">
                    ₱{metrics.grossCostPayable.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-500">
                    Less: Pullout / Bad Order Deductions ({metrics.totalPullout} pcs)
                  </div>
                  <div className="text-base font-black text-rose-700">
                    -₱{metrics.pulloutDeductionValue.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                  </div>
                </div>
                <div className="border-l border-slate-300 pl-4">
                  <div className="text-[10px] font-bold uppercase text-emerald-800">
                    Net Consignment Remittance Due
                  </div>
                  <div className="text-xl font-black text-emerald-700">
                    ₱{metrics.netRemittanceDue.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                  </div>
                </div>
              </div>

              {/* 3 Official Sign-Offs from Screenshot 200200.png */}
              <div className="grid grid-cols-3 gap-8 pt-10 text-center">
                <div>
                  <div className="border-t border-slate-900 pt-2 font-bold">Received by:</div>
                  <div className="text-[10px] text-slate-500">
                    {currentSupplier.contactPerson} ({currentSupplier.name})
                  </div>
                </div>
                <div>
                  <div className="border-t border-slate-900 pt-2 font-bold">Verified by:</div>
                  <div className="text-[10px] text-slate-500">Inventory Audit Clerk</div>
                </div>
                <div>
                  <div className="border-t border-slate-900 pt-2 font-bold">Approved by:</div>
                  <div className="text-[10px] text-slate-500">DBA / Store Owner</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* RESTOCK PRE-ADVICE MODAL */}
      {showRestockModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-700 bg-slate-900 p-6 text-slate-100 shadow-2xl">
            <h3 className="text-base font-black text-white">
              Send Delivery Restock Pre-Advice (DR Notice)
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Notify {currentBranch.shortName} receiving clerk of your upcoming consignment drop-off.
            </p>
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Delivery Note & Expected Items
                </label>
                <textarea
                  rows={3}
                  value={restockNotes}
                  onChange={(e) => setRestockNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-xs text-white focus:border-emerald-500 focus:outline-hidden"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={() => setShowRestockModal(false)}
                  className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-bold text-slate-300"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    setShowRestockModal(false);
                    setRestockSentBanner(
                      `Restock Pre-Advice sent to ${currentBranch.shortName} Receiving Desk: "${restockNotes}"`
                    );
                  }}
                  className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-black text-white hover:bg-emerald-500"
                >
                  Transmit DR Pre-Advice
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
