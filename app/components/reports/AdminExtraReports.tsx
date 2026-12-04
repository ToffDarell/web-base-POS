'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Printer, Search, RefreshCw, AlertTriangle, ClipboardList, Receipt } from 'lucide-react';
import {
  computeEndingBalance,
  type BranchInfo,
  type ProductMasterRecord,
  type SalesInvoiceRecord,
  type SupplierRecord
} from '../../lib/pasarabu-data';
import type { ExpiringBatchRecord, SupplierPayableRecord } from '../../lib/restock-types';
import {
  DENOMINATION_SPECS,
  type ShiftStatePayload,
  type ShiftSummaryRecord
} from '../../lib/shift-types';
import { cents, money, num } from '../../lib/reporting';
import { printHtmlDocument } from '../../lib/print-slip';

/* ----------------------------------------------------------------------------
   1. POS SALES DETAIL REPORT (LINE-BY-LINE)
---------------------------------------------------------------------------- */
export function SalesDetailReport({
  invoices,
  branch
}: {
  invoices: SalesInvoiceRecord[];
  branch: BranchInfo;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'COMPLETED' | 'VOIDED' | 'RETURNED'>('COMPLETED');

  const lines = useMemo(() => {
    const q = search.trim().toLowerCase();
    const out: {
      siNumber: string;
      createdAt: string;
      cashierName: string;
      paymentMethod: string;
      status: SalesInvoiceRecord['status'];
      barcode: string;
      itemName: string;
      qty: number;
      uom: string;
      unitPrice: number;
      lineTotal: number;
      flags: string[];
    }[] = [];

    for (const inv of invoices) {
      if (statusFilter !== 'ALL' && inv.status !== statusFilter) continue;
      for (const item of inv.items) {
        const flags: string[] = [];
        if (item.isPriceOverridden) flags.push('PRICE OVERRIDE');
        if (item.isVatExempt || inv.isVatExemptOverride) flags.push('NON-VAT');
        if (inv.discountType === 'SENIOR' || inv.discountType === 'PWD') flags.push(inv.discountType);
        const row = {
          siNumber: inv.siNumber,
          createdAt: inv.createdAt,
          cashierName: inv.cashierName,
          paymentMethod: inv.paymentMethod,
          status: inv.status,
          barcode: item.barcode,
          itemName: item.itemName,
          qty: item.qty,
          uom: item.uom,
          unitPrice: item.unitPrice,
          lineTotal: item.lineTotal,
          flags
        };
        if (
          !q ||
          row.siNumber.toLowerCase().includes(q) ||
          row.itemName.toLowerCase().includes(q) ||
          row.barcode.toLowerCase().includes(q) ||
          row.cashierName.toLowerCase().includes(q)
        ) {
          out.push(row);
        }
      }
    }
    return out;
  }, [invoices, search, statusFilter]);

  const totalQty = useMemo(() => lines.reduce((s, r) => s + r.qty, 0), [lines]);
  const totalSales = useMemo(
    () => lines.reduce((s, r) => s + cents(r.lineTotal), 0) / 100,
    [lines]
  );

  const handlePrint = () => {
    const rowsHtml = lines
      .map(
        (r) => `<tr>
          <td>${r.siNumber}</td>
          <td>${r.createdAt}</td>
          <td>${r.cashierName}</td>
          <td>${r.itemName}</td>
          <td class="r">${num(r.qty)} ${r.uom}</td>
          <td class="r">${money(r.unitPrice)}</td>
          <td class="r">${money(r.lineTotal)}</td>
        </tr>`
      )
      .join('');

    printHtmlDocument(
      'POS Sales Detail Report',
      `
      <h1>POS Sales Detail Report (Line-by-Line)</h1>
      <p>${branch.name} · TIN ${branch.tinNo} · Status: ${statusFilter}</p>
      <p>Total Line Items: <strong>${lines.length.toLocaleString('en-PH')}</strong> · Total Units: <strong>${num(totalQty)}</strong> · Total Amount: <strong>${money(totalSales)}</strong></p>
      <table>
        <thead><tr>
          <th>SI / Order #</th><th>Date &amp; Time</th><th>Cashier</th><th>Product</th><th class="r">Qty</th><th class="r">Unit Price</th><th class="r">Line Total</th>
        </tr></thead>
        <tbody>${rowsHtml || '<tr><td colspan="7" style="text-align:center">No line items in selection.</td></tr>'}</tbody>
      </table>
      `,
      'report'
    );
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">POS Sales Detail Report (Line-by-Line)</h2>
          <p className="text-xs text-muted-foreground">
            Every product line sold in the selected period with unit price, flags, and cashier attribution.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SI#, item, barcode..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-input bg-background w-52"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-input bg-background"
          >
            <option value="COMPLETED">Completed Only</option>
            <option value="ALL">All Statuses</option>
            <option value="VOIDED">Voided Only</option>
            <option value="RETURNED">Returned Only</option>
          </select>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg border border-input bg-background px-3 py-1.5 text-xs font-semibold hover:bg-accent cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" /> Print Report
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] uppercase text-muted-foreground">Line Items</div>
          <div className="mt-1 font-mono text-xl font-bold">{lines.length.toLocaleString('en-PH')}</div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] uppercase text-muted-foreground">Total Quantity</div>
          <div className="mt-1 font-mono text-xl font-bold">{num(totalQty)}</div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] uppercase text-muted-foreground">Total Line Sales</div>
          <div className="mt-1 font-mono text-xl font-bold text-emerald-600 dark:text-emerald-400">
            {money(totalSales)}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border bg-muted/40 text-[11px] uppercase text-muted-foreground">
            <tr>
              <th className="px-3 py-2.5">SI / Order #</th>
              <th className="px-3 py-2.5">Date &amp; Time</th>
              <th className="px-3 py-2.5">Cashier</th>
              <th className="px-3 py-2.5">Product</th>
              <th className="px-3 py-2.5 text-right">Qty</th>
              <th className="px-3 py-2.5 text-right">Unit Price</th>
              <th className="px-3 py-2.5 text-right">Line Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {lines.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  No sales line items found for this filter.
                </td>
              </tr>
            ) : (
              lines.slice(0, 300).map((r, i) => (
                <tr key={`${r.siNumber}-${r.barcode}-${i}`} className="hover:bg-muted/30">
                  <td className="px-3 py-2 font-mono font-semibold">{r.siNumber}</td>
                  <td className="px-3 py-2 text-[11px] text-muted-foreground">{r.createdAt}</td>
                  <td className="px-3 py-2">{r.cashierName}</td>
                  <td className="px-3 py-2">
                    <div className="font-medium">{r.itemName}</div>
                    <div className="flex flex-wrap items-center gap-1 mt-0.5">
                      <span className="font-mono text-[10px] text-muted-foreground">{r.barcode}</span>
                      {r.flags.map((fl) => (
                        <span
                          key={fl}
                          className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300"
                        >
                          {fl}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right font-mono">
                    {num(r.qty)} {r.uom}
                  </td>
                  <td className="px-3 py-2 text-right font-mono">{money(r.unitPrice)}</td>
                  <td className="px-3 py-2 text-right font-mono font-semibold">{money(r.lineTotal)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------------------
   2. MASTER PRICE LISTING REPORT (RETAIL / WHOLESALE / SPECIAL)
---------------------------------------------------------------------------- */
export function MasterPriceListingReport({
  products,
  suppliers,
  branch
}: {
  products: ProductMasterRecord[];
  suppliers: SupplierRecord[];
  branch: BranchInfo;
}) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [supplierCode, setSupplierCode] = useState('ALL');
  const [includeCost, setIncludeCost] = useState(false);

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.department || 'General'))).sort(),
    [products]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => p.isActive)
      .filter((p) => (category === 'ALL' ? true : (p.department || 'General') === category))
      .filter((p) => (supplierCode === 'ALL' ? true : p.supplierCode === supplierCode))
      .filter(
        (p) =>
          !q ||
          p.itemName.toLowerCase().includes(q) ||
          p.barcode.toLowerCase().includes(q) ||
          p.supplierName.toLowerCase().includes(q)
      )
      .sort((a, b) => a.itemName.localeCompare(b.itemName));
  }, [products, category, supplierCode, search]);

  const handlePrint = () => {
    const rowsHtml = filtered
      .map(
        (p) => `<tr>
          <td>${p.barcode}</td>
          <td>${p.itemName}</td>
          <td>${p.department || 'General'}</td>
          <td>${p.uom}</td>
          ${includeCost ? `<td class="r">${money(p.unitCost)}</td>` : ''}
          <td class="r"><strong>${money(p.retailPrice)}</strong></td>
          <td class="r">${money(p.wholesalePrice)}</td>
          <td class="r">${money(p.specialPrice)}</td>
        </tr>`
      )
      .join('');

    printHtmlDocument(
      'Master Price Listing',
      `
      <h1>Master Price Listing</h1>
      <p>${branch.name} · ${filtered.length} Active Product(s) · Printed ${new Date().toLocaleDateString('en-PH')}</p>
      <table>
        <thead><tr>
          <th>Barcode</th><th>Product Name</th><th>Category</th><th>UOM</th>
          ${includeCost ? '<th class="r">Unit Cost</th>' : ''}
          <th class="r">Retail Price</th><th class="r">Wholesale Price</th><th class="r">Special Price</th>
        </tr></thead>
        <tbody>${rowsHtml || '<tr><td colspan="8" style="text-align:center">No products match filter.</td></tr>'}</tbody>
      </table>
      `,
      'report'
    );
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">Master Price Listing</h2>
          <p className="text-xs text-muted-foreground">
            Printable Retail, Wholesale, and Special Price catalog for counter staff and wholesale buyers.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search product or barcode..."
            className="px-3 py-1.5 text-xs rounded-lg border border-input bg-background w-48"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-input bg-background"
          >
            <option value="ALL">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select
            value={supplierCode}
            onChange={(e) => setSupplierCode(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-input bg-background"
          >
            <option value="ALL">All Suppliers</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.code}>{s.name}</option>
            ))}
          </select>
          <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={includeCost}
              onChange={(e) => setIncludeCost(e.target.checked)}
            />
            <span>Show cost (internal)</span>
          </label>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg border border-input bg-background px-3 py-1.5 text-xs font-semibold hover:bg-accent cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" /> Print Price List
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border bg-muted/40 text-[11px] uppercase text-muted-foreground">
            <tr>
              <th className="px-3 py-2.5">Barcode</th>
              <th className="px-3 py-2.5">Product</th>
              <th className="px-3 py-2.5">Category</th>
              <th className="px-3 py-2.5">Supplier</th>
              <th className="px-3 py-2.5">UOM</th>
              {includeCost && <th className="px-3 py-2.5 text-right">Unit Cost</th>}
              <th className="px-3 py-2.5 text-right">Retail</th>
              <th className="px-3 py-2.5 text-right">Wholesale</th>
              <th className="px-3 py-2.5 text-right">Special</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.map((p) => (
              <tr key={p.id} className="hover:bg-muted/30">
                <td className="px-3 py-2 font-mono text-[11px] text-muted-foreground">{p.barcode}</td>
                <td className="px-3 py-2 font-medium">{p.itemName}</td>
                <td className="px-3 py-2 text-muted-foreground">{p.department || 'General'}</td>
                <td className="px-3 py-2 text-muted-foreground">{p.supplierName}</td>
                <td className="px-3 py-2 font-mono">{p.uom}</td>
                {includeCost && <td className="px-3 py-2 text-right font-mono">{money(p.unitCost)}</td>}
                <td className="px-3 py-2 text-right font-mono font-bold">{money(p.retailPrice)}</td>
                <td className="px-3 py-2 text-right font-mono">{money(p.wholesalePrice)}</td>
                <td className="px-3 py-2 text-right font-mono">{money(p.specialPrice)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------------------
   3. INVENTORY VALUATION & REORDER LEVEL PLANNING REPORT
---------------------------------------------------------------------------- */
export function InventoryValuationReorderReport({
  products,
  branch
}: {
  products: ProductMasterRecord[];
  branch: BranchInfo;
}) {
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [search, setSearch] = useState('');

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => p.isActive)
      .map((p) => {
        const stock = computeEndingBalance(p);
        const costVal = Math.max(0, stock) * p.unitCost;
        const retailVal = Math.max(0, stock) * p.retailPrice;
        const isLow = stock <= p.minStockAlert;
        const targetStock = Math.max(p.minStockAlert * 2, 10);
        const suggestedReorder = isLow ? Math.max(1, Math.ceil(targetStock - stock)) : 0;
        return { p, stock, costVal, retailVal, margin: retailVal - costVal, isLow, suggestedReorder };
      })
      .filter((r) => (lowStockOnly ? r.isLow : true))
      .filter(
        (r) =>
          !q ||
          r.p.itemName.toLowerCase().includes(q) ||
          r.p.barcode.toLowerCase().includes(q) ||
          r.p.supplierName.toLowerCase().includes(q)
      )
      .sort((a, b) => (b.isLow ? 1 : 0) - (a.isLow ? 1 : 0) || b.costVal - a.costVal);
  }, [products, lowStockOnly, search]);

  const totals = useMemo(() => {
    let cost = 0;
    let retail = 0;
    let lowCount = 0;
    for (const r of rows) {
      cost += r.costVal;
      retail += r.retailVal;
      if (r.isLow) lowCount += 1;
    }
    return { cost, retail, margin: retail - cost, lowCount };
  }, [rows]);

  const handlePrint = () => {
    const htmlRows = rows
      .map(
        (r) => `<tr>
          <td>${r.p.barcode}</td>
          <td>${r.p.itemName}</td>
          <td>${r.p.supplierName}</td>
          <td class="r">${num(r.stock)} ${r.p.uom}</td>
          <td class="r">${r.p.minStockAlert}</td>
          <td class="r">${r.suggestedReorder > 0 ? `+${r.suggestedReorder}` : '—'}</td>
          <td class="r">${money(r.costVal)}</td>
          <td class="r">${money(r.retailVal)}</td>
        </tr>`
      )
      .join('');

    printHtmlDocument(
      'Inventory Valuation & Reorder Plan',
      `
      <h1>${lowStockOnly ? 'Reorder Level Planning Report (Low Stock)' : 'Inventory Valuation & Reorder Plan'}</h1>
      <p>${branch.name} · Total Cost Value: <strong>${money(totals.cost)}</strong> · Retail Value: <strong>${money(totals.retail)}</strong> · Projected Margin: <strong>${money(totals.margin)}</strong></p>
      <table>
        <thead><tr>
          <th>Barcode</th><th>Product</th><th>Supplier</th><th class="r">On Hand</th><th class="r">Reorder Lv</th><th class="r">Suggest Order</th><th class="r">Cost Value</th><th class="r">Retail Value</th>
        </tr></thead>
        <tbody>${htmlRows || '<tr><td colspan="8" style="text-align:center">No matching products.</td></tr>'}</tbody>
      </table>
      `,
      'report'
    );
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">Inventory Valuation &amp; Reorder Level Plan</h2>
          <p className="text-xs text-muted-foreground">
            Current stock valuation at Cost vs. Retail plus automatic reorder suggestions for items at or below alert levels.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search item or supplier..."
            className="px-3 py-1.5 text-xs rounded-lg border border-input bg-background w-48"
          />
          <button
            type="button"
            onClick={() => setLowStockOnly((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              lowStockOnly
                ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                : 'border-input bg-background'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>{lowStockOnly ? 'Showing Low Stock Only' : `Low Stock Alerts (${totals.lowCount})`}</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg border border-input bg-background px-3 py-1.5 text-xs font-semibold hover:bg-accent cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" /> Print Report
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] uppercase text-muted-foreground">Total Value (Cost)</div>
          <div className="mt-1 font-mono text-lg font-bold">{money(totals.cost)}</div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] uppercase text-muted-foreground">Total Value (Retail)</div>
          <div className="mt-1 font-mono text-lg font-bold text-emerald-600 dark:text-emerald-400">
            {money(totals.retail)}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] uppercase text-muted-foreground">Projected Gross Margin</div>
          <div className="mt-1 font-mono text-lg font-bold text-blue-600 dark:text-blue-400">
            {money(totals.margin)}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] uppercase text-muted-foreground">SKUs Below Reorder Lv</div>
          <div className="mt-1 font-mono text-lg font-bold text-amber-600 dark:text-amber-400">
            {totals.lowCount}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border bg-muted/40 text-[11px] uppercase text-muted-foreground">
            <tr>
              <th className="px-3 py-2.5">Product</th>
              <th className="px-3 py-2.5">Supplier</th>
              <th className="px-3 py-2.5 text-right">On Hand</th>
              <th className="px-3 py-2.5 text-right">Reorder Lv</th>
              <th className="px-3 py-2.5 text-right">Suggested Order</th>
              <th className="px-3 py-2.5 text-right">Cost Value</th>
              <th className="px-3 py-2.5 text-right">Retail Value</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => (
              <tr key={r.p.id} className="hover:bg-muted/30">
                <td className="px-3 py-2">
                  <div className="font-medium">{r.p.itemName}</div>
                  <div className="font-mono text-[10px] text-muted-foreground">{r.p.barcode}</div>
                </td>
                <td className="px-3 py-2 text-muted-foreground">{r.p.supplierName}</td>
                <td className="px-3 py-2 text-right font-mono font-semibold">
                  <span className={r.isLow ? 'text-amber-600 dark:text-amber-400' : ''}>
                    {num(r.stock)} {r.p.uom}
                  </span>
                </td>
                <td className="px-3 py-2 text-right font-mono text-muted-foreground">{r.p.minStockAlert}</td>
                <td className="px-3 py-2 text-right font-mono font-bold text-amber-600 dark:text-amber-400">
                  {r.suggestedReorder > 0 ? `+${r.suggestedReorder}` : 'OK'}
                </td>
                <td className="px-3 py-2 text-right font-mono">{money(r.costVal)}</td>
                <td className="px-3 py-2 text-right font-mono font-semibold">{money(r.retailVal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------------------
   4. PRINTABLE STOCK CHECK SHEET (WITH EXPIRATION COLUMN)
---------------------------------------------------------------------------- */
export function StockCheckSheetReport({
  products,
  expiringBatches,
  branch
}: {
  products: ProductMasterRecord[];
  expiringBatches: ExpiringBatchRecord[];
  branch: BranchInfo;
}) {
  const [withExpiry, setWithExpiry] = useState(true);
  const [hideSystemQty, setHideSystemQty] = useState(false);
  const [category, setCategory] = useState('ALL');

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.department || 'General'))).sort(),
    [products]
  );

  const earliestExpiryByProduct = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of expiringBatches) {
      const cur = map.get(b.productId);
      if (!cur || b.expiryDate < cur) map.set(b.productId, b.expiryDate);
    }
    return map;
  }, [expiringBatches]);

  const filtered = useMemo(
    () =>
      products
        .filter((p) => p.isActive)
        .filter((p) => (category === 'ALL' ? true : (p.department || 'General') === category))
        .sort((a, b) => (a.department || '').localeCompare(b.department || '') || a.itemName.localeCompare(b.itemName)),
    [products, category]
  );

  const handlePrint = () => {
    const rowsHtml = filtered
      .map((p) => {
        const stock = computeEndingBalance(p);
        const exp = earliestExpiryByProduct.get(p.id) || '';
        return `<tr>
          <td>${p.barcode}</td>
          <td>${p.itemName}</td>
          <td>${p.uom}</td>
          ${!hideSystemQty ? `<td class="r">${num(stock)}</td>` : ''}
          <td style="width:90px"></td>
          ${withExpiry ? `<td style="width:95px">${exp}</td>` : ''}
          <td style="width:110px"></td>
        </tr>`;
      })
      .join('');

    printHtmlDocument(
      withExpiry ? 'Stock Check Sheet (With Expiration)' : 'Stock Check Sheet',
      `
      <h1>${withExpiry ? 'Physical Stock Check Sheet (With Expiration)' : 'Physical Stock Check Sheet'}</h1>
      <p>${branch.name} · Category: ${category} · Date: ${new Date().toLocaleDateString('en-PH')} · Counted By: ______________________</p>
      <table>
        <thead><tr>
          <th>Barcode</th><th>Product Name</th><th>UOM</th>
          ${!hideSystemQty ? '<th class="r">System Qty</th>' : ''}
          <th>Actual Count</th>
          ${withExpiry ? '<th>Nearest Expiry</th>' : ''}
          <th>Variance / Notes</th>
        </tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <p style="margin-top:24px">Counted By: ________________________ &nbsp;&nbsp;&nbsp; Verified By (Supervisor): ________________________</p>
      `,
      'report'
    );
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ClipboardList className="h-4 w-4 text-blue-500" />
          <div>
            <h2 className="text-base font-bold">Printable Stock Check Sheet (With Expiration)</h2>
            <p className="text-xs text-muted-foreground">
              Print this clipboard sheet for physical shelf counts and expiration checks, then encode results in Physical Count.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-input bg-background"
          >
            <option value="ALL">All Categories ({products.filter((p) => p.isActive).length})</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
            <input type="checkbox" checked={withExpiry} onChange={(e) => setWithExpiry(e.target.checked)} />
            <span>Include Expiry Column</span>
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
            <input type="checkbox" checked={hideSystemQty} onChange={(e) => setHideSystemQty(e.target.checked)} />
            <span>Blind Count (hide system qty)</span>
          </label>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" /> Print Stock Check Sheet
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border bg-muted/40 text-[11px] uppercase text-muted-foreground">
            <tr>
              <th className="px-3 py-2.5">Barcode</th>
              <th className="px-3 py-2.5">Product</th>
              <th className="px-3 py-2.5">UOM</th>
              {!hideSystemQty && <th className="px-3 py-2.5 text-right">System Qty</th>}
              <th className="px-3 py-2.5 text-center">Actual Count (Write-in)</th>
              {withExpiry && <th className="px-3 py-2.5">Nearest Expiry</th>}
              <th className="px-3 py-2.5">Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.map((p) => (
              <tr key={p.id}>
                <td className="px-3 py-2 font-mono text-[11px] text-muted-foreground">{p.barcode}</td>
                <td className="px-3 py-2 font-medium">{p.itemName}</td>
                <td className="px-3 py-2 font-mono">{p.uom}</td>
                {!hideSystemQty && (
                  <td className="px-3 py-2 text-right font-mono">{num(computeEndingBalance(p))}</td>
                )}
                <td className="px-3 py-2 text-center text-muted-foreground">____________</td>
                {withExpiry && (
                  <td className="px-3 py-2 font-mono text-[11px] text-amber-600 dark:text-amber-400">
                    {earliestExpiryByProduct.get(p.id) || '____-__-__'}
                  </td>
                )}
                <td className="px-3 py-2 text-muted-foreground">____________</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------------------
   5. AGED SUPPLIER ANALYSIS & PRINTABLE PAYMENT VOUCHER
---------------------------------------------------------------------------- */
export function AgedSupplierAnalysisReport({
  payables,
  branch
}: {
  payables: SupplierPayableRecord[];
  branch: BranchInfo;
}) {
  const agingRows = useMemo(() => {
    const bySupplier = new Map<
      string,
      {
        supplierName: string;
        supplierCode: string;
        current: number;
        d1to30: number;
        d31to60: number;
        d60plus: number;
        totalBalance: number;
        openBills: number;
      }
    >();

    for (const p of payables) {
      if (p.balanceDue <= 0) continue;
      const cur = bySupplier.get(p.supplierId) ?? {
        supplierName: p.supplierName,
        supplierCode: p.supplierCode,
        current: 0,
        d1to30: 0,
        d31to60: 0,
        d60plus: 0,
        totalBalance: 0,
        openBills: 0
      };
      cur.openBills += 1;
      cur.totalBalance += p.balanceDue;
      const overdueDays = p.daysUntilDue < 0 ? Math.abs(p.daysUntilDue) : 0;
      if (overdueDays === 0) cur.current += p.balanceDue;
      else if (overdueDays <= 30) cur.d1to30 += p.balanceDue;
      else if (overdueDays <= 60) cur.d31to60 += p.balanceDue;
      else cur.d60plus += p.balanceDue;
      bySupplier.set(p.supplierId, cur);
    }
    return Array.from(bySupplier.values()).sort((a, b) => b.totalBalance - a.totalBalance);
  }, [payables]);

  const recentPayments = useMemo(() => {
    const out: {
      paymentId: string;
      billNumber: string;
      drNumber: string | null;
      supplierName: string;
      amount: number;
      method: string;
      referenceNo: string | null;
      paidAt: string;
      recordedBy: string;
    }[] = [];
    for (const bill of payables) {
      for (const pmt of bill.payments) {
        out.push({
          paymentId: pmt.id,
          billNumber: bill.billNumber,
          drNumber: bill.drNumber,
          supplierName: bill.supplierName,
          amount: pmt.amount,
          method: pmt.method,
          referenceNo: pmt.referenceNo,
          paidAt: pmt.paidAt,
          recordedBy: pmt.recordedBy
        });
      }
    }
    return out.sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  }, [payables]);

  const totals = useMemo(
    () =>
      agingRows.reduce(
        (acc, r) => ({
          current: acc.current + r.current,
          d1to30: acc.d1to30 + r.d1to30,
          d31to60: acc.d31to60 + r.d31to60,
          d60plus: acc.d60plus + r.d60plus,
          total: acc.total + r.totalBalance
        }),
        { current: 0, d1to30: 0, d31to60: 0, d60plus: 0, total: 0 }
      ),
    [agingRows]
  );

  const handlePrintAging = () => {
    const htmlRows = agingRows
      .map(
        (r) => `<tr>
          <td>${r.supplierCode}</td>
          <td>${r.supplierName}</td>
          <td class="r">${r.openBills}</td>
          <td class="r">${money(r.current)}</td>
          <td class="r">${money(r.d1to30)}</td>
          <td class="r">${money(r.d31to60)}</td>
          <td class="r">${money(r.d60plus)}</td>
          <td class="r"><strong>${money(r.totalBalance)}</strong></td>
        </tr>`
      )
      .join('');

    printHtmlDocument(
      'Aged Supplier Analysis',
      `
      <h1>Aged Supplier Payables Analysis</h1>
      <p>${branch.name} · Total Unpaid Balance: <strong>${money(totals.total)}</strong> · Printed ${new Date().toLocaleDateString('en-PH')}</p>
      <table>
        <thead><tr>
          <th>Code</th><th>Supplier</th><th class="r">Open Bills</th><th class="r">Current</th><th class="r">1–30d Overdue</th><th class="r">31–60d Overdue</th><th class="r">60+d Overdue</th><th class="r">Total Unpaid</th>
        </tr></thead>
        <tbody>${htmlRows || '<tr><td colspan="8" style="text-align:center">No unpaid supplier balances.</td></tr>'}</tbody>
      </table>
      `,
      'report'
    );
  };

  const handlePrintVoucher = (p: (typeof recentPayments)[number]) => {
    printHtmlDocument(
      `Payment Voucher ${p.billNumber}`,
      `
      <h2>${branch.name}</h2>
      <h3>SUPPLIER PAYMENT VOUCHER</h3>
      <p class="small">TIN: ${branch.tinNo}</p>
      <hr class="solid"/>
      <table>
        <tr><td>Payee (Supplier):</td><td class="r bold">${p.supplierName}</td></tr>
        <tr><td>Bill / AP #:</td><td class="r">${p.billNumber}</td></tr>
        <tr><td>DR #:</td><td class="r">${p.drNumber || '—'}</td></tr>
        <tr><td>Payment Date:</td><td class="r">${new Date(p.paidAt).toLocaleString('en-PH', { timeZone: 'Asia/Manila' })}</td></tr>
        <tr><td>Payment Method:</td><td class="r">${p.method}</td></tr>
        <tr><td>Reference #:</td><td class="r">${p.referenceNo || '—'}</td></tr>
        <tr><td>Recorded By:</td><td class="r">${p.recordedBy}</td></tr>
      </table>
      <hr class="solid"/>
      <table>
        <tr class="big"><td>AMOUNT PAID:</td><td class="r">${money(p.amount)}</td></tr>
      </table>
      <hr class="dash"/>
      <p style="margin-top:18px">Prepared By: _____________________</p>
      <p style="margin-top:18px">Received By: _____________________</p>
      `,
      'receipt'
    );
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">Aged Supplier Payables Analysis</h2>
          <p className="text-xs text-muted-foreground">
            Aging breakdown of unpaid supplier bills (Current, 1–30d, 31–60d, 60+d overdue) plus printable payment vouchers.
          </p>
        </div>
        <button
          type="button"
          onClick={handlePrintAging}
          className="inline-flex items-center gap-1.5 rounded-lg border border-input bg-background px-3 py-1.5 text-xs font-semibold hover:bg-accent cursor-pointer"
        >
          <Printer className="h-3.5 w-3.5" /> Print Aging Report
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          ['Current', totals.current, ''],
          ['1–30d Overdue', totals.d1to30, 'text-amber-600 dark:text-amber-400'],
          ['31–60d Overdue', totals.d31to60, 'text-orange-600 dark:text-orange-400'],
          ['60+d Overdue', totals.d60plus, 'text-rose-600 dark:text-rose-400'],
          ['Total Unpaid', totals.total, 'font-bold']
        ].map(([label, val, cls]) => (
          <div key={String(label)} className="rounded-xl border border-border bg-card p-3">
            <div className="text-[11px] uppercase text-muted-foreground">{label}</div>
            <div className={`mt-1 font-mono text-base font-bold ${cls}`}>{money(Number(val))}</div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border bg-muted/40 text-[11px] uppercase text-muted-foreground">
            <tr>
              <th className="px-3 py-2.5">Supplier</th>
              <th className="px-3 py-2.5 text-right">Open Bills</th>
              <th className="px-3 py-2.5 text-right">Current</th>
              <th className="px-3 py-2.5 text-right">1–30d</th>
              <th className="px-3 py-2.5 text-right">31–60d</th>
              <th className="px-3 py-2.5 text-right">60+d</th>
              <th className="px-3 py-2.5 text-right">Total Unpaid</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {agingRows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  No unpaid supplier bills in this branch.
                </td>
              </tr>
            ) : (
              agingRows.map((r) => (
                <tr key={r.supplierCode} className="hover:bg-muted/30">
                  <td className="px-3 py-2 font-medium">
                    {r.supplierName}{' '}
                    <span className="font-mono text-[10px] text-muted-foreground">({r.supplierCode})</span>
                  </td>
                  <td className="px-3 py-2 text-right font-mono">{r.openBills}</td>
                  <td className="px-3 py-2 text-right font-mono">{money(r.current)}</td>
                  <td className="px-3 py-2 text-right font-mono text-amber-600 dark:text-amber-400">{money(r.d1to30)}</td>
                  <td className="px-3 py-2 text-right font-mono text-orange-600 dark:text-orange-400">{money(r.d31to60)}</td>
                  <td className="px-3 py-2 text-right font-mono text-rose-600 dark:text-rose-400">{money(r.d60plus)}</td>
                  <td className="px-3 py-2 text-right font-mono font-bold">{money(r.totalBalance)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Printable Payment Vouchers */}
      <div className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Recorded Supplier Payments ({recentPayments.length})
        </h3>
        <div className="rounded-xl border border-border bg-card overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 text-[11px] uppercase text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Supplier</th>
                <th className="px-3 py-2">Bill / DR #</th>
                <th className="px-3 py-2">Method &amp; Ref</th>
                <th className="px-3 py-2 text-right">Amount Paid</th>
                <th className="px-3 py-2 text-right">Voucher</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {recentPayments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-muted-foreground">
                    No supplier payments recorded yet.
                  </td>
                </tr>
              ) : (
                recentPayments.slice(0, 40).map((p) => (
                  <tr key={p.paymentId} className="hover:bg-muted/30">
                    <td className="px-3 py-2 text-[11px] text-muted-foreground">
                      {new Date(p.paidAt).toLocaleString('en-PH', { timeZone: 'Asia/Manila' })}
                    </td>
                    <td className="px-3 py-2 font-medium">{p.supplierName}</td>
                    <td className="px-3 py-2 font-mono text-[11px]">
                      {p.billNumber} {p.drNumber ? `· ${p.drNumber}` : ''}
                    </td>
                    <td className="px-3 py-2 text-[11px]">
                      {p.method} {p.referenceNo ? `(${p.referenceNo})` : ''}
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                      {money(p.amount)}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => handlePrintVoucher(p)}
                        className="inline-flex items-center gap-1 rounded border border-input px-2 py-1 text-[11px] font-medium hover:bg-accent cursor-pointer"
                      >
                        <Receipt className="h-3 w-3" /> Print Voucher
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------------------
   6. X-READING HISTORY (PER CASHIER SHIFT CUT-OFFS)
---------------------------------------------------------------------------- */
export function XReadingHistoryReport({ branch }: { branch: BranchInfo }) {
  const [shifts, setShifts] = useState<ShiftSummaryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!branch.id) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/operations/shifts?branchId=${encodeURIComponent(branch.id)}`, {
        credentials: 'same-origin'
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load cashier shifts.');
      setShifts((data as ShiftStatePayload).recentShifts || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load X-Readings.');
    } finally {
      setLoading(false);
    }
  }, [branch.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handlePrintShift = (s: ShiftSummaryRecord) => {
    const slipDenomLabel = (v: number) =>
      v < 1 ? `.${String(Math.round(v * 100)).padStart(2, '0')}` : String(v);
    const denomRows = s.denominations
      ? DENOMINATION_SPECS.map((spec) => {
          const qty = s.denominations?.[spec.key] || 0;
          return `<tr><td class="qty">${qty.toLocaleString('en-PH')}</td><td class="x">X ${slipDenomLabel(spec.value)}</td><td class="r">${num(qty * spec.value)}</td></tr>`;
        }).join('')
      : '';

    printHtmlDocument(
      `X-Reading ${s.xReadingNo ? `#${s.xReadingNo}` : 'OPEN'}`,
      `
      <h2>${branch.name}</h2>
      <h3>X-READING REPORT</h3>
      <p class="small">X-Reading #: ${s.xReadingNo ? String(s.xReadingNo).padStart(4, '0') : 'OPEN SHIFT'} · Cashier: ${s.cashierName}</p>
      <p class="small">Opened: ${new Date(s.openedAt).toLocaleString('en-PH', { timeZone: 'Asia/Manila' })}</p>
      ${s.closedAt ? `<p class="small">Closed: ${new Date(s.closedAt).toLocaleString('en-PH', { timeZone: 'Asia/Manila' })}</p>` : ''}
      <hr class="dash"/>
      <table>
        <tr><td>NET AMOUNT:</td><td class="r bold">${num(s.netSales)}</td></tr>
        <tr><td>CASH SALES:</td><td class="r">${num(s.cashSales)}</td></tr>
        <tr><td>GCASH / MAYA / CARD:</td><td class="r">${num(s.othersPayment)}</td></tr>
        <tr><td>TOTAL VOID (${s.voidCount}):</td><td class="r">${num(s.voidTotal)}</td></tr>
        <tr><td>TOTAL RETURN (${s.returnCount}):</td><td class="r">${num(s.returnTotal)}</td></tr>
        <tr><td>OPENING FUND:</td><td class="r">${num(s.openingFund)}</td></tr>
        <tr><td>T. CASH IN / OUT:</td><td class="r">${num(s.cashInTotal)} / ${num(s.cashOutTotal)}</td></tr>
        <tr class="bold"><td>EXPECTED CASH:</td><td class="r">${num(s.expectedCash)}</td></tr>
        <tr class="bold"><td>ACTUAL CASH COUNT:</td><td class="r">${s.actualCashCount != null ? num(s.actualCashCount) : '—'}</td></tr>
        <tr class="big"><td>VARIANCE:</td><td class="r">${s.cashDiscrepancy != null ? num(s.cashDiscrepancy) : '—'}</td></tr>
      </table>
      ${denomRows ? `<hr class="dash"/><p class="bold">DENOMINATION</p><table>${denomRows}</table>` : ''}
      <hr class="solid"/>
      <p class="small">TIN: ${branch.tinNo} · MIN: ${branch.minNo}</p>
      `,
      'receipt'
    );
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">POS X-Reading History (Per-Cashier Shifts)</h2>
          <p className="text-xs text-muted-foreground">
            All open and posted cashier shift cut-offs, opening/closing funds, expected cash, and short/over variances.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-input bg-background px-3 py-1.5 text-xs font-medium hover:bg-accent cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border bg-muted/40 text-[11px] uppercase text-muted-foreground">
            <tr>
              <th className="px-3.5 py-2.5 whitespace-nowrap">X-Reading #</th>
              <th className="px-3.5 py-2.5 whitespace-nowrap">Cashier</th>
              <th className="px-3.5 py-2.5 whitespace-nowrap">Opened / Closed</th>
              <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Opening Fund</th>
              <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Net Sales</th>
              <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Voids / Returns</th>
              <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Expected Cash</th>
              <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Actual Count</th>
              <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Variance</th>
              <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Print</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {shifts.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-8 text-center text-muted-foreground">
                  No cashier shifts recorded for this branch yet.
                </td>
              </tr>
            ) : (
              shifts.map((s) => (
                <tr key={s.id} className="hover:bg-muted/30">
                  <td className="px-3.5 py-3 font-mono font-bold whitespace-nowrap">
                    {s.xReadingNo ? (
                      `X-${String(s.xReadingNo).padStart(4, '0')}`
                    ) : (
                      <span className="inline-flex items-center rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        OPEN
                      </span>
                    )}
                  </td>
                  <td className="px-3.5 py-3 font-medium whitespace-nowrap">{s.cashierName}</td>
                  <td className="px-3.5 py-3 text-xs text-muted-foreground whitespace-nowrap">
                    <div className="font-mono text-foreground/90">
                      {new Date(s.openedAt).toLocaleString('en-PH', {
                        timeZone: 'Asia/Manila',
                        month: 'short',
                        day: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </div>
                    {s.closedAt && (
                      <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                        Closed{' '}
                        {new Date(s.closedAt).toLocaleString('en-PH', {
                          timeZone: 'Asia/Manila',
                          month: 'short',
                          day: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </div>
                    )}
                  </td>
                  <td className="px-3.5 py-3 text-right font-mono whitespace-nowrap">{money(s.openingFund)}</td>
                  <td className="px-3.5 py-3 text-right font-mono font-bold whitespace-nowrap">{money(s.netSales)}</td>
                  <td className="px-3.5 py-3 text-right font-mono text-xs whitespace-nowrap">
                    {s.voidTotal === 0 && s.returnTotal === 0 ? (
                      <span className="text-muted-foreground">—</span>
                    ) : (
                      <div className="space-y-0.5">
                        {s.voidTotal > 0 && (
                          <div className="font-medium text-rose-700 dark:text-rose-400">
                            Void: {money(s.voidTotal)}
                          </div>
                        )}
                        {s.returnTotal > 0 && (
                          <div className="font-medium text-amber-700 dark:text-amber-400">
                            Return: {money(s.returnTotal)}
                          </div>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="px-3.5 py-3 text-right font-mono font-medium whitespace-nowrap">{money(s.expectedCash)}</td>
                  <td className="px-3.5 py-3 text-right font-mono whitespace-nowrap">
                    {s.actualCashCount != null ? money(s.actualCashCount) : '—'}
                  </td>
                  <td className="px-3.5 py-3 text-right font-mono font-bold whitespace-nowrap">
                    {s.cashDiscrepancy == null ? (
                      '—'
                    ) : (
                      <span
                        className={
                          s.cashDiscrepancy === 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : s.cashDiscrepancy < 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                        }
                      >
                        {s.cashDiscrepancy > 0 ? `+${money(s.cashDiscrepancy)}` : money(s.cashDiscrepancy)}
                      </span>
                    )}
                  </td>
                  <td className="px-3.5 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handlePrintShift(s)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-input bg-background px-2.5 py-1 text-xs font-medium hover:bg-accent cursor-pointer"
                    >
                      <Printer className="h-3.5 w-3.5" /> Print
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
