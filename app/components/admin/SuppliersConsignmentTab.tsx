'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  Printer,
  FileSpreadsheet,
  Building2,
  Plus,
  ExternalLink,
  X
} from 'lucide-react';
import {
  ProductMasterRecord,
  SupplierRecord,
  SupplierTerms,
  computeEndingBalance
} from '../../lib/pasarabu-data';

interface SuppliersConsignmentTabProps {
  suppliers: SupplierRecord[];
  products: ProductMasterRecord[];
  onAddSupplier: (supplier: SupplierRecord) => void;
  branchName: string;
  branchTin: string;
}

export function SuppliersConsignmentTab({
  suppliers,
  products,
  onAddSupplier,
  branchName,
  branchTin
}: SuppliersConsignmentTabProps) {
  // Default to EL RIMMS (2026007) to match Screenshot 200200.png immediately
  const [selectedSupplierCode, setSelectedSupplierCode] = useState<string>('2026007');
  const [withBalanceOnly, setWithBalanceOnly] = useState<boolean>(false);
  const [showVoucherModal, setShowVoucherModal] = useState<boolean>(false);
  const [showDirectoryModal, setShowDirectoryModal] = useState<boolean>(false);

  // New Supplier Form State
  const [newSupCode, setNewSupCode] = useState<string>('2026014');
  const [newSupName, setNewSupName] = useState<string>('');
  const [newSupTin, setNewSupTin] = useState<string>('');
  const [newSupTerms, setNewSupTerms] = useState<SupplierTerms>('CONS');
  const [newSupContact, setNewSupContact] = useState<string>('');
  const [newSupPhone, setNewSupPhone] = useState<string>('');

  const activeSupplier = useMemo(
    () => suppliers.find((s) => s.code === selectedSupplierCode) || suppliers[0],
    [suppliers, selectedSupplierCode]
  );

  // Stock Card Rows (Screenshot 200200.png)
  const stockCardProducts = useMemo(() => {
    return products.filter((p) => {
      if (selectedSupplierCode !== 'ALL' && p.supplierCode !== selectedSupplierCode) {
        return false;
      }
      if (withBalanceOnly && computeEndingBalance(p) <= 0) {
        return false;
      }
      return true;
    });
  }, [products, selectedSupplierCode, withBalanceOnly]);

  // Stock Card Totals & Automated Consignment Settlement Calculation
  const stockCardSummary = useMemo(() => {
    let sumUnitCost = 0;
    let sumBeg = 0;
    let sumDel = 0;
    let sumSales = 0;
    let sumPullout = 0;
    let sumReturn = 0;
    let sumAdj = 0;
    let sumBal = 0;
    let sumEndingCostValue = 0;

    let grossSalesAtCost = 0;
    let pulloutDeductionsAtCost = 0;
    let grossSalesAtRetail = 0;

    for (let i = 0; i < stockCardProducts.length; i++) {
      const p = stockCardProducts[i];
      const bal = computeEndingBalance(p);
      sumUnitCost += p.unitCost;
      sumBeg += p.beginningQty;
      sumDel += p.deliveriesQty;
      sumSales += p.salesQty;
      sumPullout += p.pulloutQty;
      sumReturn += p.returnQty;
      sumAdj += p.adjustmentQty;
      sumBal += bal;
      sumEndingCostValue += bal * p.unitCost;

      grossSalesAtCost += p.salesQty * p.unitCost;
      pulloutDeductionsAtCost += p.pulloutQty * p.unitCost;
      grossSalesAtRetail += p.salesQty * p.retailPrice;
    }

    const netRemittanceDue = Math.max(0, grossSalesAtCost - pulloutDeductionsAtCost);

    return {
      sumUnitCost,
      sumBeg,
      sumDel,
      sumSales,
      sumPullout,
      sumReturn,
      sumAdj,
      sumBal,
      sumEndingCostValue,
      grossSalesAtCost,
      pulloutDeductionsAtCost,
      grossSalesAtRetail,
      netRemittanceDue
    };
  }, [stockCardProducts]);

  const handleExportCsv = () => {
    const headers = [
      'ITEMCODE',
      'ITEMNAME',
      'UOM',
      'U.COST',
      'S.PRICE',
      'BEGINNING',
      'DELIVERED',
      'SALES',
      'PULLOUT',
      'RETURN',
      'ADJ',
      'ENDING_BALANCE'
    ];
    const rows = stockCardProducts.map((p) => {
      const bal = computeEndingBalance(p);
      return [
        p.barcode,
        `"${p.itemName}"`,
        p.uom,
        p.unitCost.toFixed(2),
        p.retailPrice.toFixed(2),
        p.beginningQty.toFixed(2),
        p.deliveriesQty.toFixed(2),
        p.salesQty.toFixed(2),
        p.pulloutQty,
        p.returnQty.toFixed(2),
        p.adjustmentQty,
        bal.toFixed(2)
      ].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `general-stocks-${activeSupplier.name.toLowerCase().replace(/\s+/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex h-full flex-col bg-slate-950 text-slate-100">
      {/* 1. CLEAN TOP FILTER & ACTION STRIP (Single Compact Row) */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/70 px-3 py-2 shrink-0">
        {/* Left: Supplier Dropdown + With Balance Only */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <label
              htmlFor="supplier-stock-card-select"
              className="text-xs font-medium text-slate-400"
            >
              Supplier:
            </label>
            <select
              id="supplier-stock-card-select"
              aria-label="Supplier Stock Card Filter"
              value={selectedSupplierCode}
              onChange={(e) => setSelectedSupplierCode(e.target.value)}
              className="h-7 rounded-md border border-slate-700 bg-slate-950 px-2.5 text-xs font-semibold text-white focus:border-amber-500 focus:outline-hidden cursor-pointer"
            >
              {suppliers.map((sup) => (
                <option key={sup.id} value={sup.code}>
                  {sup.name} ({sup.terms})
                </option>
              ))}
              <option value="ALL">ALL SUPPLIERS (CONSOLIDATED)</option>
            </select>
          </div>

          <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={withBalanceOnly}
              onChange={(e) => setWithBalanceOnly(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-700 bg-slate-950 accent-amber-500"
            />
            <span>With Balance Only</span>
          </label>
        </div>

        {/* Right: Directory, Export, & Vendor Portal */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowDirectoryModal(true)}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/90 px-2.5 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Building2 className="h-3.5 w-3.5 text-slate-400" />
            <span>Supplier Directory ({suppliers.length})</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/90 px-2.5 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-slate-400" />
            <span>Export CSV</span>
          </button>

          <Link
            href="/supplier-portal"
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/90 px-2.5 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white whitespace-nowrap"
          >
            <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
            <span>Vendor Portal</span>
          </Link>
        </div>
      </div>

      {/* 2. FULL GENERAL STOCKS INVENTORY CARD TABLE (Screenshot 200200.png) */}
      <div className="flex-1 overflow-auto bg-slate-950">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-slate-800 bg-slate-900/95 text-[11px] font-semibold uppercase tracking-wider text-slate-400 backdrop-blur-xs">
            <tr>
              <th className="px-2.5 py-2">Item Code</th>
              <th className="px-2.5 py-2">Item Name</th>
              <th className="px-2 py-2 text-center">UOM</th>
              <th className="px-2.5 py-2 text-right">U.Cost</th>
              <th className="px-2.5 py-2 text-right">S.Price</th>
              <th className="px-2.5 py-2 text-right">Beginning</th>
              <th className="px-2.5 py-2 text-right">Delivered</th>
              <th className="px-2.5 py-2 text-right">Sales</th>
              <th className="px-2.5 py-2 text-right">Pullout</th>
              <th className="px-2.5 py-2 text-right">Return</th>
              <th className="px-2.5 py-2 text-right">Adj</th>
              <th className="px-2.5 py-2 text-right">Ending Balance</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {stockCardProducts.map((p) => {
              const bal = computeEndingBalance(p);
              return (
                <tr key={p.id} className="hover:bg-slate-900/80 transition-colors">
                  <td className="px-2.5 py-2 font-mono text-slate-300 whitespace-nowrap">{p.barcode}</td>
                  <td className="px-2.5 py-2 whitespace-nowrap font-medium text-white">
                    {p.itemName}
                  </td>
                  <td className="px-2 py-2 text-center font-mono text-slate-400">{p.uom}</td>
                  <td className="px-2.5 py-2 text-right tabular-nums text-slate-300">
                    ₱{p.unitCost.toFixed(2)}
                  </td>
                  <td className="px-2.5 py-2 text-right tabular-nums text-slate-200">
                    ₱{p.retailPrice.toFixed(2)}
                  </td>
                  <td className="px-2.5 py-2 text-right tabular-nums text-slate-300">
                    {p.beginningQty.toFixed(2)}
                  </td>
                  <td className="px-2.5 py-2 text-right tabular-nums text-slate-300">
                    {p.deliveriesQty.toFixed(2)}
                  </td>
                  <td className="px-2.5 py-2 text-right tabular-nums font-semibold text-white">
                    {p.salesQty.toFixed(2)}
                  </td>
                  <td className="px-2.5 py-2 text-right tabular-nums text-slate-400">
                    {p.pulloutQty}
                  </td>
                  <td className="px-2.5 py-2 text-right tabular-nums text-slate-500">
                    {p.returnQty.toFixed(2)}
                  </td>
                  <td className="px-2.5 py-2 text-right tabular-nums text-slate-500">
                    {p.adjustmentQty}
                  </td>
                  <td className="px-2.5 py-2 text-right tabular-nums">
                    <span className="inline-flex items-center rounded bg-emerald-500/10 px-2 py-0.5 font-semibold text-emerald-400">
                      {bal.toFixed(2)}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="sticky bottom-0 border-t border-slate-700 bg-slate-900 tabular-nums text-xs font-semibold text-white">
            <tr>
              <td colSpan={3} className="px-2.5 py-2 text-right text-slate-400">
                STOCK CARD TOTALS:
              </td>
              <td className="px-2.5 py-2 text-right text-slate-300">
                ₱{stockCardSummary.sumUnitCost.toFixed(2)}
              </td>
              <td className="px-2.5 py-2 text-right text-slate-500">—</td>
              <td className="px-2.5 py-2 text-right text-slate-300">
                {stockCardSummary.sumBeg.toFixed(2)}
              </td>
              <td className="px-2.5 py-2 text-right text-slate-300">
                {stockCardSummary.sumDel.toFixed(2)}
              </td>
              <td className="px-2.5 py-2 text-right text-white">
                {stockCardSummary.sumSales.toFixed(2)}
              </td>
              <td className="px-2.5 py-2 text-right text-slate-300">
                {stockCardSummary.sumPullout}
              </td>
              <td className="px-2.5 py-2 text-right text-slate-500">
                {stockCardSummary.sumReturn.toFixed(2)}
              </td>
              <td className="px-2.5 py-2 text-right text-slate-500">
                {stockCardSummary.sumAdj}
              </td>
              <td className="px-2.5 py-2 text-right text-emerald-400 whitespace-nowrap">
                {stockCardSummary.sumBal.toFixed(2)} (₱
                {stockCardSummary.sumEndingCostValue.toLocaleString('en-PH', {
                  minimumFractionDigits: 2
                })}
                )
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* 3. BOTTOM SETTLEMENT BOX: [Units Sold × Agreed Cost - Pullout Deductions = Net Remittance Due] */}
      <div className="flex items-center justify-between gap-3 border-t border-slate-800 bg-slate-900 pl-14 pr-4 py-2 text-xs shrink-0 tabular-nums">
        <div className="flex items-center gap-3 overflow-x-auto no-scrollbar whitespace-nowrap">
          <span className="font-semibold text-slate-300">
            Settlement ({selectedSupplierCode === 'ALL' ? 'All' : activeSupplier.name}):
          </span>

          <span className="text-slate-400">
            Units Sold ({stockCardSummary.sumSales} pcs) × Agreed Cost:{' '}
            <strong className="text-white">
              ₱{stockCardSummary.grossSalesAtCost.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
            </strong>
          </span>

          <span className="text-slate-600">−</span>

          <span className="text-slate-400">
            Pullout Deductions ({stockCardSummary.sumPullout} pcs):{' '}
            <strong className="text-slate-300">
              ₱{stockCardSummary.pulloutDeductionsAtCost.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
            </strong>
          </span>

          <span className="text-slate-600">=</span>

          <span className="inline-flex items-center gap-1.5 rounded border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5">
            <span className="text-amber-300">Net Remittance Due:</span>
            <strong className="text-amber-400">
              ₱{stockCardSummary.netRemittanceDue.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
            </strong>
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowVoucherModal(true)}
          className="inline-flex h-7 items-center gap-1.5 rounded-md bg-amber-600 px-3 text-xs font-semibold text-white hover:bg-amber-500 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Printer className="h-3.5 w-3.5" />
          <span>[Print Settlement Slip]</span>
        </button>
      </div>

      {/* 4. MODAL: PRINTABLE SETTLEMENT SLIP WITH 3 OFFICIAL SIGN-OFFS (Screenshot 200200.png) */}
      {showVoucherModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs print:static print:bg-white print:p-0">
          <div id="printable-voucher" className="w-full max-w-4xl overflow-hidden rounded-lg border border-slate-700 bg-white text-slate-900 shadow-2xl print:border-none print:shadow-none print:max-w-full">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-3 text-white print:hidden">
              <div className="flex items-center gap-2">
                <Printer className="h-4 w-4 text-amber-400" />
                <span className="text-xs font-semibold">
                  General Stocks Inventory & Consignment Settlement Slip
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                >
                  Print Slip
                </button>
                <button
                  type="button"
                  onClick={() => setShowVoucherModal(false)}
                  className="rounded bg-slate-800 px-3 py-1 text-xs text-slate-300 hover:bg-slate-700 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>

            <div className="p-6 font-mono text-xs space-y-5 max-h-[82vh] overflow-y-auto print:max-h-none print:overflow-visible print:p-0">
              <div className="flex flex-wrap justify-between gap-4 border-b-2 border-slate-900 pb-3">
                <div>
                  <div className="text-base font-black text-slate-900">
                    BEST4GOODS / PASARABU PASALUBONG STORE
                  </div>
                  <div className="text-xs font-bold text-slate-700">
                    GENERAL STOCKS INVENTORY & SETTLEMENT VOUCHER
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Branch: {branchName} • TIN: {branchTin}
                  </div>
                </div>
                <div className="text-right text-[11px]">
                  <div className="font-bold">
                    SUPPLIER: {selectedSupplierCode === 'ALL' ? 'ALL SUPPLIERS' : `${activeSupplier.name} (${activeSupplier.terms})`}
                  </div>
                  <div>DATE: 10/28/2026 20:01 • Page 1 of 1</div>
                  <div>TIN: {activeSupplier.tinNo}</div>
                </div>
              </div>

              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="border-y-2 border-slate-900 text-left font-bold">
                    <th className="py-1.5">SUPPLIER</th>
                    <th className="py-1.5">ITEMCODE</th>
                    <th className="py-1.5">ITEMNAME</th>
                    <th className="py-1.5 text-center">UOM</th>
                    <th className="py-1.5 text-right">U.COST</th>
                    <th className="py-1.5 text-right">S.PRICE</th>
                    <th className="py-1.5 text-right">BEG.</th>
                    <th className="py-1.5 text-right">SALES</th>
                    <th className="py-1.5 text-right">PULLOUT</th>
                    <th className="py-1.5 text-right">DEL.</th>
                    <th className="py-1.5 text-right">BAL.</th>
                    <th className="py-1.5 text-right">NET PAYOUT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {stockCardProducts.map((p) => {
                    const bal = computeEndingBalance(p);
                    const netLine = Math.max(0, (p.salesQty - p.pulloutQty) * p.unitCost);
                    return (
                      <tr key={p.id}>
                        <td className="py-1.5">{p.supplierName}</td>
                        <td className="py-1.5">{p.barcode}</td>
                        <td className="py-1.5 font-semibold">{p.itemName}</td>
                        <td className="py-1.5 text-center">{p.uom}</td>
                        <td className="py-1.5 text-right">{p.unitCost.toFixed(2)}</td>
                        <td className="py-1.5 text-right">{p.retailPrice.toFixed(2)}</td>
                        <td className="py-1.5 text-right">{p.beginningQty.toFixed(2)}</td>
                        <td className="py-1.5 text-right font-bold">{p.salesQty.toFixed(2)}</td>
                        <td className="py-1.5 text-right">{p.pulloutQty}</td>
                        <td className="py-1.5 text-right">{p.deliveriesQty.toFixed(2)}</td>
                        <td className="py-1.5 text-right font-bold">{bal.toFixed(2)}</td>
                        <td className="py-1.5 text-right font-bold">
                          ₱{netLine.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-900 font-bold">
                    <td colSpan={4} className="py-2 text-right">
                      TOTALS:
                    </td>
                    <td className="py-2 text-right">{stockCardSummary.sumUnitCost.toFixed(2)}</td>
                    <td className="py-2 text-right" />
                    <td className="py-2 text-right">{stockCardSummary.sumBeg.toFixed(2)}</td>
                    <td className="py-2 text-right">{stockCardSummary.sumSales.toFixed(2)}</td>
                    <td className="py-2 text-right">{stockCardSummary.sumPullout}</td>
                    <td className="py-2 text-right">{stockCardSummary.sumDel.toFixed(2)}</td>
                    <td className="py-2 text-right">{stockCardSummary.sumBal.toFixed(2)}</td>
                    <td className="py-2 text-right text-emerald-800">
                      ₱{stockCardSummary.netRemittanceDue.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                </tfoot>
              </table>

              {/* 3 Official Sign-Offs (Matches Screenshot 200200.png) */}
              <div className="grid grid-cols-3 gap-8 pt-10 text-center text-xs">
                <div>
                  <div className="border-b border-slate-900 pb-1 font-bold">
                    {activeSupplier.contactPerson} ({activeSupplier.name})
                  </div>
                  <div className="mt-1 text-slate-600">Received by:</div>
                  <div className="mt-1 text-[10px] text-slate-500">PRINTED: 10/28/2026 20:01</div>
                </div>
                <div>
                  <div className="border-b border-slate-900 pb-1 font-bold">
                    DBA (Inventory Audit Clerk)
                  </div>
                  <div className="mt-1 text-slate-600">Verified by:</div>
                </div>
                <div>
                  <div className="border-b border-slate-900 pb-1 font-bold">
                    Cristofferson (Store Owner)
                  </div>
                  <div className="mt-1 text-slate-600">Approved by:</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. MODAL: SUPPLIER DIRECTORY (Screenshot 201532.png) */}
      {showDirectoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-4xl overflow-hidden rounded-lg border border-slate-800 bg-slate-900 shadow-2xl text-xs">
            <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Supplier Directory (COD Outright vs. CONS Consignment)
                </h3>
                <p className="text-slate-400">
                  Click any supplier row to load their Stock Card, or register a new vendor below
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowDirectoryModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
              <table className="w-full border-collapse text-left">
                <thead className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                  <tr>
                    <th className="py-2 px-3">Code</th>
                    <th className="py-2 px-3">Supplier Name</th>
                    <th className="py-2 px-3">TIN No</th>
                    <th className="py-2 px-3">Terms</th>
                    <th className="py-2 px-3">Contact Person</th>
                    <th className="py-2 px-3">Settlement Schedule</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {suppliers.map((sup) => (
                    <tr
                      key={sup.id}
                      onClick={() => {
                        setSelectedSupplierCode(sup.code);
                        setShowDirectoryModal(false);
                      }}
                      className="hover:bg-slate-800/60 cursor-pointer"
                    >
                      <td className="py-2 px-3 font-mono text-slate-300">{sup.code}</td>
                      <td className="py-2 px-3 font-semibold text-white">{sup.name}</td>
                      <td className="py-2 px-3 font-mono text-slate-400">{sup.tinNo}</td>
                      <td className="py-2 px-3">
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                            sup.terms === 'CONS'
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {sup.terms}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-slate-300">
                        {sup.contactPerson} ({sup.phone})
                      </td>
                      <td className="py-2 px-3 text-slate-400">{sup.cutoffSchedule}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Quick Add Supplier Inline Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newSupName.trim()) return;
                  onAddSupplier({
                    id: `sup-${Date.now()}`,
                    code: newSupCode,
                    name: newSupName.toUpperCase(),
                    tinNo: newSupTin || '000-000-000-000',
                    terms: newSupTerms,
                    contactPerson: newSupContact || 'Vendor Representative',
                    phone: newSupPhone || '0917-000-0000',
                    email: 'vendor@pasarabu.ph',
                    address: 'Tagaytay / Cavite Supplier',
                    bankDetails: 'BDO / GCash Remittance',
                    cutoffSchedule:
                      newSupTerms === 'CONS'
                        ? '15th & 30th Bi-Monthly Consignment Cutoff'
                        : 'Upon Delivery (Outright COD)',
                    isActive: true
                  });
                  setSelectedSupplierCode(newSupCode);
                  setNewSupName('');
                  setShowDirectoryModal(false);
                }}
                className="rounded-lg border border-slate-800 bg-slate-950 p-4 space-y-3"
              >
                <div className="font-semibold text-slate-200">+ Register New Supplier</div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
                  <input
                    type="text"
                    placeholder="Code"
                    value={newSupCode}
                    onChange={(e) => setNewSupCode(e.target.value)}
                    className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-white"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Supplier Name"
                    value={newSupName}
                    onChange={(e) => setNewSupName(e.target.value)}
                    className="col-span-2 rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                  />
                  <input
                    type="text"
                    placeholder="TIN No"
                    value={newSupTin}
                    onChange={(e) => setNewSupTin(e.target.value)}
                    className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-white"
                  />
                  <select
                    value={newSupTerms}
                    onChange={(e) => setNewSupTerms(e.target.value as SupplierTerms)}
                    className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-white"
                  >
                    <option value="CONS">CONS (Consignment)</option>
                    <option value="COD">COD (Outright)</option>
                  </select>
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1 rounded bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-500"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Save</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
