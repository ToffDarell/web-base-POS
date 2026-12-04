'use client';

import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Boxes,
  Calendar,
  FileCheck2,
  Plus,
  Truck,
  X
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useOperations } from '../OperationsContext';
import { ReportsComplianceTab } from '../admin/ReportsComplianceTab';
import { computeEndingBalance, type BranchInfo } from '../../lib/pasarabu-data';
import { cents, money, periodRange, rankedItems, type ReportPeriod } from '../../lib/reporting';
import { productCarriedInBranch } from '../../lib/supplier-formatting';
import { usePersistedState } from '../../lib/usePersistedState';
import { PrintReportButton } from './PrintReportButton';
import { ReportTable } from './ReportTable';
import { ZReadingReport } from './ZReadingReport';
import { VoidSummaryReport } from './VoidSummaryReport';
import {
  AgedSupplierAnalysisReport,
  InventoryValuationReorderReport,
  MasterPriceListingReport,
  SalesDetailReport,
  StockCheckSheetReport,
  XReadingHistoryReport
} from './AdminExtraReports';

const VALID_REPORTS = [
  'sales',
  'sales_detail',
  'price_list',
  'receivables',
  'statistics',
  'movement',
  'valuation',
  'stock_check',
  'physical',
  'transfers',
  'supplier_stock',
  'payables',
  'aged_suppliers',
  'supplier_statistics',
  'x_readings',
  'z',
  'voids',
  'compliance'
] as const;

const VALID_PERIODS: readonly ReportPeriod[] = ['daily', 'weekly', 'monthly', 'yearly'];

const REPORT_GROUPS: {
  id: 'sales' | 'inventory' | 'suppliers' | 'closing';
  name: string;
  icon: typeof BarChart3;
  reports: { id: (typeof VALID_REPORTS)[number]; tabLabel: string; title: string }[];
}[] = [
  {
    id: 'sales',
    name: 'Sales',
    icon: BarChart3,
    reports: [
      { id: 'sales', tabLabel: 'Sales report', title: 'Sales report' },
      { id: 'sales_detail', tabLabel: 'Sales detail (line-by-line)', title: 'POS Sales Detail Report' },
      { id: 'price_list', tabLabel: 'Master price listing', title: 'Master Price Listing' },
      { id: 'receivables', tabLabel: 'Accounts receivable', title: 'Accounts receivable' },
      { id: 'statistics', tabLabel: 'Top 10 items', title: 'Sales statistics · Top 10' }
    ]
  },
  {
    id: 'inventory',
    name: 'Inventory',
    icon: Boxes,
    reports: [
      { id: 'movement', tabLabel: 'Sales movement', title: 'Inventory sales movement' },
      { id: 'valuation', tabLabel: 'Valuation & reorder plan', title: 'Inventory Valuation & Reorder Plan' },
      { id: 'stock_check', tabLabel: 'Stock check sheet (w/ expiry)', title: 'Stock Check Sheet (With Expiration)' },
      { id: 'physical', tabLabel: 'Physical count', title: 'Physical count & adjustments' },
      { id: 'transfers', tabLabel: 'Stock transfers', title: 'Stock transfers' }
    ]
  },
  {
    id: 'suppliers',
    name: 'Suppliers',
    icon: Truck,
    reports: [
      { id: 'supplier_stock', tabLabel: 'Supplier stock', title: 'Current supplier inventory' },
      { id: 'payables', tabLabel: 'Accounts payable', title: 'Accounts payable' },
      { id: 'aged_suppliers', tabLabel: 'Aged supplier analysis', title: 'Aged Supplier Payables & Vouchers' },
      { id: 'supplier_statistics', tabLabel: 'Supplier statistics', title: 'Supplier statistics' }
    ]
  },
  {
    id: 'closing',
    name: 'Closing & BIR',
    icon: FileCheck2,
    reports: [
      { id: 'x_readings', tabLabel: 'X-Reading history (shifts)', title: 'POS X-Reading History' },
      { id: 'z', tabLabel: 'Z-Reading (BIR)', title: 'End-of-Day BIR Z-Reading' },
      { id: 'voids', tabLabel: 'Void transactions', title: 'Void Transactions Summary Report' },
      { id: 'compliance', tabLabel: 'Tax books & exports', title: 'Tax books & mall exports' }
    ]
  }
];

function todayManilaIso(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
}

/**
 * Converts ISO timestamps (UTC or offset) or MM/DD/YYYY locale strings into YYYY-MM-DD in Asia/Manila time.
 */
function toManilaDateOnly(raw: string | null | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  // Pure YYYY-MM-DD date string
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  // US/PH locale date like "11/26/2026, 03:11 PM"
  const slashMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (slashMatch) {
    return `${slashMatch[3]}-${slashMatch[1].padStart(2, '0')}-${slashMatch[2].padStart(2, '0')}`;
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
  }
  return trimmed.slice(0, 10);
}

export function ReportsHub({
  branch,
  onAdjustCount
}: {
  branch: BranchInfo;
  onAdjustCount: (id: string, count: number) => void;
}) {
  const {
    branches,
    products,
    suppliers,
    invoices,
    receivings,
    pullouts,
    chargeAccounts,
    transfers,
    recordTransfer,
    transferMessage,
    supplierBills,
    setSupplierBills,
    payables,
    expiringBatches
  } = useOperations();

  const [report, setReport] = usePersistedState<string>(
    'pasarabu-reports-active',
    'sales',
    VALID_REPORTS,
    'report'
  );
  const [period, setPeriod] = usePersistedState<ReportPeriod>(
    'pasarabu-reports-period',
    'daily',
    VALID_PERIODS
  );
  const [date, setDate] = useState<string>(() => todayManilaIso());
  const [cashier, setCashier] = useState('ALL');
  const [scope, setScope] = useState('ALL');
  const [sort, setSort] = useState('BEST');
  const [showAllCatalog, setShowAllCatalog] = useState(false);
  const [movementActiveOnly, setMovementActiveOnly] = useState(false);
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [showBill, setShowBill] = useState(false);
  const [billError, setBillError] = useState('');
  const [showTransfer, setShowTransfer] = useState(false);
  const [paymentBillId, setPaymentBillId] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState('');

  const activeGroup =
    REPORT_GROUPS.find((g) => g.reports.some((r) => r.id === report)) ?? REPORT_GROUPS[0];
  const currentMeta =
    REPORT_GROUPS.flatMap((g) => g.reports).find((r) => r.id === report) ??
    REPORT_GROUPS[0].reports[0];

  const selectReport = (nextReport: string) => {
    setReport(nextReport);
    setScope('ALL');
    setCashier('ALL');
  };

  const todayDisplay = useMemo(
    () =>
      new Date().toLocaleDateString('en-PH', {
        timeZone: 'Asia/Manila',
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      }),
    []
  );

  // Branch-carried products (matches Products & POS Find Item)
  const supplierByCode = useMemo(
    () => new Map(suppliers.map((s) => [s.code, s])),
    [suppliers]
  );

  const branchProducts = useMemo(
    () =>
      products.filter((product) =>
        productCarriedInBranch(product, supplierByCode.get(product.supplierCode), branch.id)
      ),
    [products, supplierByCode, branch.id]
  );

  const scopedProducts = showAllCatalog ? products : branchProducts;

  const range = periodRange(date, report === 'z' ? 'daily' : period);

  const selected = invoices
    .filter(
      (sale) =>
        sale.dateOnly >= range.start &&
        sale.dateOnly <= range.end &&
        (cashier === 'ALL' || sale.cashierName === cashier)
    )
    .map((sale) => {
      const items = sale.items.filter(
        (item) =>
          scope !== 'CONS' ||
          products.find((product) => product.barcode === item.barcode)?.supplierTerms === 'CONS'
      );
      return { ...sale, items };
    })
    .filter(
      (sale) =>
        (scope !== 'CHARGE' || sale.paymentMethod === 'CHARGE_ACCOUNT') &&
        (scope !== 'CONS' || sale.items.length)
    );

  const completed = selected.filter((sale) => sale.status === 'COMPLETED');
  const ranking = rankedItems(completed);
  const topItems = (sort === 'BEST' ? ranking : [...ranking].reverse()).slice(0, 10);
  const maxUnits = Math.max(1, ...ranking.map((row) => row.qty));
  const snapshot = [
    'receivables',
    'physical',
    'supplier_stock',
    'payables',
    'price_list',
    'valuation',
    'stock_check',
    'aged_suppliers',
    'x_readings'
  ].includes(report);
  const showCashierFilter = ['sales', 'statistics', 'supplier_statistics', 'z', 'compliance'].includes(report);
  const showSalesTypeFilter = ['sales', 'statistics', 'supplier_statistics'].includes(report);
  const showCatalogScopeToggle = ['movement', 'physical', 'supplier_stock'].includes(report);

  const sum = (field: 'grossAmount' | 'discountAmount' | 'netAmount') =>
    completed.reduce((total, sale) => total + cents(sale[field]), 0) / 100;

  const supplierStats = suppliers
    .map((supplier) => {
      const items = completed
        .flatMap((sale) => sale.items)
        .filter(
          (item) =>
            products.find((product) => product.barcode === item.barcode)?.supplierCode ===
            supplier.code
        );
      return {
        supplier,
        units: items.reduce((total, item) => total + item.qty, 0),
        gross: items.reduce((total, item) => total + cents(item.lineTotal), 0) / 100
      };
    })
    .sort((a, b) => b.units - a.units);

  // Inventory sales movement rows (Manila-date normalized, branch-scoped, sortable)
  const movementRows = useMemo(() => {
    const inRange = (raw: string) => {
      const day = toManilaDateOnly(raw);
      return day >= range.start && day <= range.end;
    };

    const computed = scopedProducts.map((product) => {
      const sold = ranking.find((item) => item.barcode === product.barcode);
      const soldQty = sold?.qty ?? 0;
      const grossCents = sold?.grossCents ?? 0;
      const receivedQty = receivings
        .filter((record) => inRange(record.receivedAt))
        .flatMap((record) => record.lines)
        .filter((line) => line.barcode === product.barcode)
        .reduce((total, line) => total + line.qty, 0);
      const pulledQty = pullouts
        .filter((record) => record.barcode === product.barcode && inRange(record.createdAt))
        .reduce((total, record) => total + record.qty, 0);
      const hasActivity = soldQty > 0 || receivedQty > 0 || pulledQty > 0;
      return {
        product,
        soldQty,
        receivedQty,
        pulledQty,
        grossCents,
        hasActivity
      };
    });

    // Sort items with activity first, then alphabetically
    computed.sort((a, b) => {
      if (a.hasActivity !== b.hasActivity) return a.hasActivity ? -1 : 1;
      return a.product.itemName.localeCompare(b.product.itemName);
    });

    return movementActiveOnly ? computed.filter((row) => row.hasActivity) : computed;
  }, [scopedProducts, ranking, receivings, pullouts, range.start, range.end, movementActiveOnly]);

  const movementTotals = useMemo(
    () =>
      movementRows.reduce(
        (acc, row) => ({
          sold: acc.sold + row.soldQty,
          received: acc.received + row.receivedQty,
          pulled: acc.pulled + row.pulledQty,
          grossCents: acc.grossCents + row.grossCents
        }),
        { sold: 0, received: 0, pulled: 0, grossCents: 0 }
      ),
    [movementRows]
  );

  // Supplier stock snapshot totals
  const stockTotals = useMemo(
    () =>
      scopedProducts.reduce(
        (acc, p) => {
          const bal = computeEndingBalance(p);
          return {
            units: acc.units + bal,
            costValue: acc.costValue + bal * p.unitCost,
            lowStock: acc.lowStock + (bal <= p.minStockAlert ? 1 : 0)
          };
        },
        { units: 0, costValue: 0, lowStock: 0 }
      ),
    [scopedProducts]
  );

  // Payables totals
  const payablesTotals = useMemo(
    () =>
      supplierBills.reduce(
        (acc, bill) => ({
          totalCents: acc.totalCents + cents(bill.total),
          paidCents: acc.paidCents + cents(bill.paid),
          outstandingCents: acc.outstandingCents + (cents(bill.total) - cents(bill.paid))
        }),
        { totalCents: 0, paidCents: 0, outstandingCents: 0 }
      ),
    [supplierBills]
  );

  const dateSubtitle = snapshot
    ? `As of ${todayDisplay}`
    : `${range.start} through ${range.end}${
        showCashierFilter ? ` · ${cashier === 'ALL' ? 'All cashiers' : cashier}` : ''
      }`;

  const hasFilterStrip =
    !snapshot || report === 'statistics' || showCatalogScopeToggle;

  return (
    <div className="h-full min-h-0 overflow-y-auto bg-background p-4 sm:p-6">
      <div className="mx-auto max-w-7xl space-y-4">
        {/* TOP HORIZONTAL REPORT PICKER (Matches Supplier Reports layout — zero double sidebar) */}
        <div className="print:hidden">
          {/* Mobile Selector */}
          <div className="flex sm:hidden items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2.5 shadow-2xs">
            <label
              htmlFor="admin-report-mobile-select"
              className="text-xs font-medium text-muted-foreground shrink-0"
            >
              Report
            </label>
            <select
              id="admin-report-mobile-select"
              aria-label="Report"
              value={report}
              onChange={(event) => selectReport(event.target.value)}
              className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-background px-2.5 text-xs font-semibold text-foreground"
            >
              {REPORT_GROUPS.map((group) => (
                <optgroup key={group.name} label={group.name}>
                  {group.reports.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          {/* Desktop / Tablet 2-Row Horizontal Bar: 4 Categories + 2–3 Sub-Report Pills */}
          <div className="hidden sm:block rounded-xl border border-border bg-card p-2 shadow-2xs space-y-2">
            <div
              role="tablist"
              aria-label="Report categories"
              className="flex flex-wrap items-center gap-1.5"
            >
              {REPORT_GROUPS.map((group) => {
                const GroupIcon = group.icon;
                const isActiveGroup = activeGroup.id === group.id;
                return (
                  <button
                    key={group.id}
                    type="button"
                    role="tab"
                    aria-selected={isActiveGroup}
                    onClick={() => {
                      if (!isActiveGroup) {
                        selectReport(group.reports[0].id);
                      }
                    }}
                    className={`inline-flex h-9 items-center gap-2 rounded-lg px-3 text-[13px] active:scale-[0.98] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                      isActiveGroup
                        ? 'bg-orange-700/10 dark:bg-orange-500/15 font-semibold text-orange-800 dark:text-orange-300 shadow-2xs ring-1 ring-orange-700/20 dark:ring-orange-400/25'
                        : 'font-medium text-muted-foreground hover:bg-accent hover:text-foreground'
                    }`}
                  >
                    <GroupIcon
                      className={`h-4 w-4 shrink-0 ${
                        isActiveGroup
                          ? 'text-orange-700 dark:text-orange-400'
                          : 'text-muted-foreground'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{group.name}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.2 font-mono text-[11px] font-semibold tabular-nums ${
                        isActiveGroup
                          ? 'bg-orange-700/15 text-orange-900 dark:bg-orange-500/25 dark:text-orange-200'
                          : 'bg-secondary text-muted-foreground'
                      }`}
                    >
                      {group.reports.length}
                    </span>
                  </button>
                );
              })}
            </div>

            <div
              role="tablist"
              aria-label={`${activeGroup.name} reports`}
              className="flex flex-wrap items-center gap-1.5 border-t border-border/70 pt-2"
            >
              {activeGroup.reports.map((item) => {
                const isActive = report === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => selectReport(item.id)}
                    className={`inline-flex h-8 items-center rounded-md px-2.5 text-xs active:scale-[0.98] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                      isActive
                        ? 'bg-secondary font-semibold text-foreground ring-1 ring-border'
                        : 'font-medium text-muted-foreground hover:bg-accent hover:text-foreground'
                    }`}
                  >
                    {item.tabLabel}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {report === 'transfers' && transferMessage && (
          <p
            role="status"
            className="rounded-xl border border-emerald-700/25 bg-emerald-50 dark:bg-emerald-500/15 px-4 py-2.5 text-xs font-medium text-emerald-900 dark:text-emerald-200"
          >
            {transferMessage}
          </p>
        )}

        {/* SINGLE UNIFIED REPORT SHEET (Full workspace width, zero duplicate header) */}
        <article
          id="admin-active-report"
          className="rounded-xl border border-border bg-card p-5 shadow-2xs space-y-5"
        >
          {/* Header Row: Title + Subtitle on left; Actions + Print / PDF · Short bond on right */}
          <div
            data-no-print="true"
            className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4"
          >
            <div className="min-w-0">
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                {currentMeta.title}
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {branch.name} · {dateSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 print:hidden">
              {snapshot && (
                <span className="inline-flex h-9 items-center gap-1.5 px-2 text-xs text-muted-foreground">
                  <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>As of {todayDisplay}</span>
                </span>
              )}
              {report === 'payables' && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setBillError('');
                    setShowBill(true);
                  }}
                  className="h-9"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Record supplier bill</span>
                </Button>
              )}
              {report === 'transfers' && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setShowTransfer(true)}
                  className="h-9"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Record stock transfer</span>
                </Button>
              )}
              <PrintReportButton
                targetId="admin-active-report"
                title={currentMeta.title}
                subtitle={dateSubtitle}
                branch={branch}
                thirdSignLabel="Approved by"
              />
            </div>
          </div>

          {/* Contextual Filter Strip (Only shows controls that actually apply to the active report) */}
          {hasFilterStrip && (
            <div
              data-no-print="true"
              className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-border/80 bg-secondary/35 px-3 py-2.5 print:hidden"
            >
              <div className="flex flex-wrap items-center gap-2">
                {snapshot && showCatalogScopeToggle && (
                  <span className="text-xs font-medium text-muted-foreground">
                    Inventory scope · {branch.name}
                  </span>
                )}
                {!snapshot && report !== 'z' && (
                  <label className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-input bg-background px-2.5 text-xs text-muted-foreground">
                    <span>Period</span>
                    <select
                      aria-label="Period"
                      value={period}
                      onChange={(event) => setPeriod(event.target.value as ReportPeriod)}
                      className="bg-transparent text-xs font-semibold text-foreground focus:outline-hidden cursor-pointer"
                    >
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                      <option value="yearly">Yearly</option>
                    </select>
                  </label>
                )}

                {!snapshot && (
                  <label className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-input bg-background px-2.5 text-xs text-muted-foreground">
                    <span>Date</span>
                    <input
                      aria-label="Business date"
                      type="date"
                      required
                      value={date}
                      onChange={(event) => {
                        if (event.target.value) setDate(event.target.value);
                      }}
                      className="bg-transparent font-mono text-xs font-semibold text-foreground focus:outline-hidden cursor-pointer"
                    />
                  </label>
                )}

                {showCashierFilter && (
                  <label className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-input bg-background px-2.5 text-xs text-muted-foreground">
                    <span>Cashier</span>
                    <select
                      aria-label="Cashier"
                      value={cashier}
                      onChange={(event) => setCashier(event.target.value)}
                      className="bg-transparent text-xs font-semibold text-foreground focus:outline-hidden cursor-pointer"
                    >
                      <option value="ALL">All cashiers</option>
                      {[...new Set(invoices.map((sale) => sale.cashierName))].sort().map((name) => (
                        <option key={name}>{name}</option>
                      ))}
                    </select>
                  </label>
                )}

                {showSalesTypeFilter && (
                  <label className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-input bg-background px-2.5 text-xs text-muted-foreground">
                    <span>Sales type</span>
                    <select
                      aria-label="Sales type"
                      value={scope}
                      onChange={(event) => setScope(event.target.value)}
                      className="bg-transparent text-xs font-semibold text-foreground focus:outline-hidden cursor-pointer"
                    >
                      <option value="ALL">All sales</option>
                      <option value="CONS">Consignment sales</option>
                      <option value="CHARGE">Charge sales</option>
                    </select>
                  </label>
                )}

                {report === 'statistics' && (
                  <label className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-input bg-background px-2.5 text-xs text-muted-foreground">
                    <span>Ranking</span>
                    <select
                      aria-label="Ranking"
                      value={sort}
                      onChange={(event) => setSort(event.target.value)}
                      className="bg-transparent text-xs font-semibold text-foreground focus:outline-hidden cursor-pointer"
                    >
                      <option value="BEST">Best to least</option>
                      <option value="LEAST">Least to best</option>
                    </select>
                  </label>
                )}
              </div>

              {showCatalogScopeToggle && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="inline-flex rounded-lg border border-border bg-background p-0.5">
                    <button
                      type="button"
                      onClick={() => setShowAllCatalog(false)}
                      className={`h-7 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                        !showAllCatalog
                          ? 'bg-orange-700/10 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300 font-semibold'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {branch.shortName} ({branchProducts.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAllCatalog(true)}
                      className={`h-7 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                        showAllCatalog
                          ? 'bg-orange-700/10 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300 font-semibold'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      All catalog ({products.length})
                    </button>
                  </div>

                  {report === 'movement' && (
                    <button
                      type="button"
                      onClick={() => setMovementActiveOnly((prev) => !prev)}
                      className={`h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                        movementActiveOnly
                          ? 'border-orange-700/30 bg-orange-50 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300 font-semibold'
                          : 'border-input bg-background text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {movementActiveOnly ? 'Active items only ✓' : 'Active items only'}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {scope !== 'ALL' && (
            <p className="rounded-lg border border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-900 dark:text-amber-300">
              {scope === 'CONS'
                ? 'Showing consignment line sales at gross prices before invoice discounts.'
                : 'Showing charge-account sales only.'}
            </p>
          )}

          {/* 1. SALES REPORT */}
          {report === 'sales' && (
            <div className="space-y-4">
              {scope !== 'CONS' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-border bg-background p-3">
                    <div className="text-xs text-muted-foreground">Completed gross sales</div>
                    <div className="mt-1 font-mono text-xl font-bold text-foreground tabular-nums">
                      {money(sum('grossAmount'))}
                    </div>
                  </div>
                  <div className="rounded-lg border border-amber-500/30 bg-amber-50/50 dark:bg-amber-500/10 p-3">
                    <div className="text-xs text-amber-900 dark:text-amber-300">
                      Discounts &amp; VAT relief
                    </div>
                    <div className="mt-1 font-mono text-xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                      {money(sum('discountAmount'))}
                    </div>
                  </div>
                  <div className="rounded-lg border border-emerald-700/30 bg-emerald-50/60 dark:bg-emerald-500/10 p-3">
                    <div className="text-xs text-emerald-800 dark:text-emerald-300">
                      Net completed sales
                    </div>
                    <div className="mt-1 font-mono text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {money(sum('netAmount'))}
                    </div>
                  </div>
                </div>
              )}
              <ReportTable
                headers={['Date', 'Invoice', 'Cashier', 'Customer', 'Pricing', 'Payment', 'Amount', 'Status']}
                numericColumns={[6]}
                rows={selected.map((sale) => [
                  sale.dateOnly,
                  sale.siNumber,
                  sale.cashierName,
                  sale.customerName,
                  sale.pricingTier,
                  sale.paymentMethod,
                  money(
                    scope === 'CONS'
                      ? sale.items.reduce((total, line) => total + cents(line.lineTotal), 0) / 100
                      : sale.netAmount
                  ),
                  sale.status
                ])}
                empty={`No sales recorded for ${range.start === range.end ? range.start : `${range.start} to ${range.end}`}. Try switching Period to Monthly.`}
              />
            </div>
          )}

          {/* 2. TOP 10 SALES STATISTICS */}
          {report === 'statistics' && (
            <div className="space-y-4">
              <p className="text-xs text-muted-foreground">
                Top 10 items ranked by quantity sold ({sort === 'BEST' ? 'best to least' : 'least to best'}). Revenue reflects gross line amounts before invoice discounts.
              </p>
              <div className="report-bars space-y-2.5">
                {topItems.map((item, idx) => {
                  const pct = Math.max(4, Math.round((item.qty / maxUnits) * 100));
                  return (
                    <div
                      key={item.barcode}
                      className="rounded-xl border border-border bg-background p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border bg-secondary font-mono text-xs font-semibold text-foreground tabular-nums">
                            #{idx + 1}
                          </span>
                          <span className="font-semibold text-foreground truncate">{item.name}</span>
                        </div>
                        <strong className="font-mono text-sm font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                          {item.qty} units · {money(item.grossCents / 100)}
                        </strong>
                      </div>
                      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-border">
                        <div
                          className="h-full rounded-full bg-orange-600 dark:bg-orange-500 transition-[width] duration-200"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <progress
                        className="sr-only"
                        aria-label={`${item.name} units sold`}
                        max={maxUnits}
                        value={item.qty}
                      />
                    </div>
                  );
                })}
              </div>
              {!topItems.length && (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No completed sales for this selection. Switch Period to Monthly to view broader activity.
                </p>
              )}
            </div>
          )}

          {/* 3. ACCOUNTS RECEIVABLE */}
          {report === 'receivables' && (
            <ReportTable
              headers={['Customer', 'Current–15 days', '30 days', '60 days', '90+ days', 'Outstanding']}
              numericColumns={[1, 2, 3, 4, 5]}
              rows={chargeAccounts.map((account) => [
                account.companyName,
                money(account.current0to15),
                money(account.days30),
                money(account.days60),
                money(account.days90Plus),
                money(
                  (cents(account.current0to15) +
                    cents(account.days30) +
                    cents(account.days60) +
                    cents(account.days90Plus)) /
                    100
                )
              ])}
            />
          )}

          {/* 4. INVENTORY SALES MOVEMENT */}
          {report === 'movement' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-lg border border-border bg-background p-3">
                  <div className="text-xs text-muted-foreground">Units sold</div>
                  <div className="mt-1 font-mono text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {movementTotals.sold}
                  </div>
                </div>
                <div className="rounded-lg border border-border bg-background p-3">
                  <div className="text-xs text-muted-foreground">Units received</div>
                  <div className="mt-1 font-mono text-xl font-bold text-foreground tabular-nums">
                    +{movementTotals.received}
                  </div>
                </div>
                <div className="rounded-lg border border-rose-500/30 bg-rose-50/40 dark:bg-rose-500/10 p-3">
                  <div className="text-xs text-rose-800 dark:text-rose-300">Pulled out</div>
                  <div className="mt-1 font-mono text-xl font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                    {movementTotals.pulled > 0 ? `-${movementTotals.pulled}` : '0'}
                  </div>
                </div>
                <div className="rounded-lg border border-emerald-700/30 bg-emerald-50/60 dark:bg-emerald-500/10 p-3">
                  <div className="text-xs text-emerald-800 dark:text-emerald-300">Gross sales</div>
                  <div className="mt-1 font-mono text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {money(movementTotals.grossCents / 100)}
                  </div>
                </div>
              </div>

              <ReportTable
                headers={['Item', 'Barcode', 'Sold', 'Received', 'Pulled out', 'On shelf', 'Gross sales']}
                numericColumns={[2, 3, 4, 5, 6]}
                rows={movementRows.map((row) => [
                  row.product.itemName,
                  <span key="bc" className="font-mono text-xs text-muted-foreground">
                    {row.product.barcode}
                  </span>,
                  row.soldQty,
                  row.receivedQty > 0 ? `+${row.receivedQty}` : 0,
                  row.pulledQty > 0 ? `-${row.pulledQty}` : 0,
                  `${computeEndingBalance(row.product)} ${row.product.uom}`,
                  money(row.grossCents / 100)
                ])}
                footer={[
                  'Totals',
                  `${movementRows.length} items`,
                  movementTotals.sold,
                  movementTotals.received > 0 ? `+${movementTotals.received}` : 0,
                  movementTotals.pulled > 0 ? `-${movementTotals.pulled}` : 0,
                  '—',
                  money(movementTotals.grossCents / 100)
                ]}
                empty={`No stock movement recorded for ${range.start === range.end ? range.start : `${range.start} to ${range.end}`}. Switch Period to Monthly to see all activity this month.`}
              />
            </div>
          )}

          {/* 5. PHYSICAL COUNT & ADJUSTMENTS */}
          {report === 'physical' && (
            <ReportTable
              headers={[
                'Item',
                'Unit',
                'System stock',
                'Adjustment',
                'Last physical count',
                'New count',
                'Action'
              ]}
              numericColumns={[2, 3]}
              rows={scopedProducts.map((product) => {
                const count = counts[product.id] ?? '';
                const valid =
                  count.trim() !== '' && Number.isFinite(Number(count)) && Number(count) >= 0;
                return [
                  product.itemName,
                  product.uom,
                  computeEndingBalance(product),
                  product.adjustmentQty,
                  product.lastPhysicalCount ?? 'Not recorded',
                  <input
                    key="count"
                    aria-label={`Physical count ${product.itemName}`}
                    type="number"
                    min="0"
                    step="1"
                    placeholder="0"
                    value={count}
                    onChange={(event) =>
                      setCounts((previous) => ({ ...previous, [product.id]: event.target.value }))
                    }
                  />,
                  <Button
                    key="post"
                    size="sm"
                    disabled={!valid}
                    onClick={() => {
                      onAdjustCount(product.id, Number(count));
                      setCounts((previous) => ({ ...previous, [product.id]: '' }));
                    }}
                  >
                    Post adjustment
                  </Button>
                ];
              })}
            />
          )}

          {/* 6. STOCK TRANSFERS */}
          {report === 'transfers' && (
            <ReportTable
              headers={['Date', 'Reference', 'From branch', 'To branch', 'Item', 'Quantity']}
              numericColumns={[5]}
              rows={transfers
                .filter((record) => record.date >= range.start && record.date <= range.end)
                .map((record) => [
                  record.date,
                  record.id.slice(0, 8).toUpperCase(),
                  branches.find((b) => b.id === record.from)?.shortName,
                  branches.find((b) => b.id === record.to)?.shortName,
                  record.itemName,
                  record.qty
                ])}
              empty="No stock transfers recorded for this period. Click Record stock transfer above to move stock between branches."
            />
          )}

          {/* 7. CURRENT SUPPLIER INVENTORY */}
          {report === 'supplier_stock' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-lg border border-border bg-background p-3">
                  <div className="text-xs text-muted-foreground">Items shown</div>
                  <div className="mt-1 font-mono text-xl font-bold text-foreground tabular-nums">
                    {scopedProducts.length}
                  </div>
                </div>
                <div className="rounded-lg border border-border bg-background p-3">
                  <div className="text-xs text-muted-foreground">Total units on shelf</div>
                  <div className="mt-1 font-mono text-xl font-bold text-foreground tabular-nums">
                    {stockTotals.units}
                  </div>
                </div>
                <div className="rounded-lg border border-amber-500/30 bg-amber-50/40 dark:bg-amber-500/10 p-3">
                  <div className="text-xs text-amber-900 dark:text-amber-300">Low-stock alerts</div>
                  <div className="mt-1 font-mono text-xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                    {stockTotals.lowStock}
                  </div>
                </div>
                <div className="rounded-lg border border-emerald-700/30 bg-emerald-50/60 dark:bg-emerald-500/10 p-3">
                  <div className="text-xs text-emerald-800 dark:text-emerald-300">
                    Stock value (at cost)
                  </div>
                  <div className="mt-1 font-mono text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {money(stockTotals.costValue)}
                  </div>
                </div>
              </div>

              <ReportTable
                headers={['Supplier', 'Item', 'Unit', 'Current stock', 'Stock cost', 'Status']}
                numericColumns={[3, 4]}
                rows={scopedProducts.map((product) => {
                  const bal = computeEndingBalance(product);
                  return [
                    product.supplierName,
                    product.itemName,
                    product.uom,
                    bal,
                    money(bal * product.unitCost),
                    bal <= product.minStockAlert ? 'Low stock' : 'In stock'
                  ];
                })}
                footer={[
                  'Totals',
                  `${scopedProducts.length} items`,
                  '—',
                  stockTotals.units,
                  money(stockTotals.costValue),
                  `${stockTotals.lowStock} low`
                ]}
              />
            </div>
          )}

          {/* 8. SUPPLIER STATISTICS */}
          {report === 'supplier_statistics' && (
            <ReportTable
              headers={['Supplier', 'Units sold', 'Gross line sales']}
              numericColumns={[1, 2]}
              rows={supplierStats.map(({ supplier, units, gross }) => [
                supplier.name,
                units,
                money(gross)
              ])}
              footer={[
                'Totals',
                supplierStats.reduce((sumUnits, row) => sumUnits + row.units, 0),
                money(supplierStats.reduce((sumGross, row) => sumGross + cents(row.gross), 0) / 100)
              ]}
            />
          )}

          {/* 9. ACCOUNTS PAYABLE */}
          {report === 'payables' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-border bg-background p-3">
                  <div className="text-xs text-muted-foreground">Total billed</div>
                  <div className="mt-1 font-mono text-xl font-bold text-foreground tabular-nums">
                    {money(payablesTotals.totalCents / 100)}
                  </div>
                </div>
                <div className="rounded-lg border border-emerald-700/30 bg-emerald-50/60 dark:bg-emerald-500/10 p-3">
                  <div className="text-xs text-emerald-800 dark:text-emerald-300">Total paid</div>
                  <div className="mt-1 font-mono text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {money(payablesTotals.paidCents / 100)}
                  </div>
                </div>
                <div className="rounded-lg border border-amber-500/30 bg-amber-50/40 dark:bg-amber-500/10 p-3">
                  <div className="text-xs text-amber-900 dark:text-amber-300">Outstanding</div>
                  <div className="mt-1 font-mono text-xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                    {money(payablesTotals.outstandingCents / 100)}
                  </div>
                </div>
              </div>

              <ReportTable
                headers={[
                  'Supplier',
                  'Bill',
                  'Date',
                  'Total',
                  'Paid',
                  'Outstanding',
                  'Status',
                  'Payments'
                ]}
                numericColumns={[3, 4, 5]}
                rows={supplierBills.map((bill) => [
                  suppliers.find((supplier) => supplier.code === bill.supplierCode)?.name ??
                    bill.supplierCode,
                  bill.reference,
                  bill.date,
                  money(bill.total),
                  money(bill.paid),
                  money((cents(bill.total) - cents(bill.paid)) / 100),
                  cents(bill.total) === cents(bill.paid) ? 'Settled' : 'Outstanding',
                  <div key="payments" className="space-y-1.5">
                    {bill.payments.map((payment) => (
                      <div key={payment.reference} className="text-xs">
                        {payment.date} · {payment.reference} · {money(payment.amount)}
                      </div>
                    ))}
                    {cents(bill.paid) < cents(bill.total) && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setPaymentError('');
                          setPaymentBillId(bill.id);
                        }}
                      >
                        Record payment
                      </Button>
                    )}
                  </div>
                ])}
                empty="No supplier bills recorded yet. Click Record supplier bill above to log an invoice or payment."
              />
            </div>
          )}

          {/* 10. Z-READING (BIR) */}
          {report === 'z' && <ZReadingReport id="admin-z-reading" invoices={selected} branch={branch} />}

          {/* 10b. VOID TRANSACTIONS SUMMARY REPORT */}
          {report === 'voids' && (
            <VoidSummaryReport
              id="admin-void-summary"
              invoices={selected}
              branch={branch}
              title="Void Transactions Summary Report"
            />
          )}

          {/* 10c. POS X-READING HISTORY (PER-CASHIER SHIFTS) */}
          {report === 'x_readings' && <XReadingHistoryReport branch={branch} />}

          {/* 10d. POS SALES DETAIL (LINE-BY-LINE) */}
          {report === 'sales_detail' && <SalesDetailReport invoices={selected} branch={branch} />}

          {/* 10e. MASTER PRICE LISTING */}
          {report === 'price_list' && (
            <MasterPriceListingReport products={branchProducts} suppliers={suppliers} branch={branch} />
          )}

          {/* 10f. INVENTORY VALUATION & REORDER PLAN */}
          {report === 'valuation' && (
            <InventoryValuationReorderReport products={branchProducts} branch={branch} />
          )}

          {/* 10g. PRINTABLE STOCK CHECK SHEET (WITH EXPIRATION) */}
          {report === 'stock_check' && (
            <StockCheckSheetReport
              products={branchProducts}
              expiringBatches={expiringBatches}
              branch={branch}
            />
          )}

          {/* 10h. AGED SUPPLIER ANALYSIS & PAYMENT VOUCHERS */}
          {report === 'aged_suppliers' && (
            <AgedSupplierAnalysisReport payables={payables} branch={branch} />
          )}

          {/* 11. TAX BOOKS & MALL EXPORTS */}
          {report === 'compliance' && (
            <ReportsComplianceTab
              products={branchProducts}
              invoices={selected}
              branchName={branch.name}
              branchTin={branch.tinNo}
              branchMin={branch.minNo}
              branchPermit={branch.permitNo}
            />
          )}
        </article>
      </div>

      {/* Modal: Record Stock Transfer */}
      {showTransfer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <form
            className="report-bill-form w-full max-w-md rounded-xl border border-border bg-card p-6 text-foreground shadow-2xl space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              const values = new FormData(event.currentTarget);
              const product = products.find((item) => item.id === values.get('product'))!;
              recordTransfer(
                {
                  id: crypto.randomUUID(),
                  date: String(values.get('date')),
                  from: branch.id,
                  to: String(values.get('destination')),
                  barcode: product.barcode,
                  itemName: product.itemName,
                  qty: Number(values.get('qty'))
                },
                product.id
              );
              setShowTransfer(false);
            }}
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h2 className="font-bold text-base text-foreground">Record stock transfer</h2>
                <p className="text-xs text-muted-foreground">
                  From {branch.shortName} · Both branch balances update together
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTransfer(false)}
                aria-label="Close"
                className="rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <label>
              Item
              <select name="product" required>
                {branchProducts.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.itemName} · Available {computeEndingBalance(product)} {product.uom}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Destination branch
              <select name="destination" required>
                {branches
                  .filter((destination) => destination.id !== branch.id)
                  .map((destination) => (
                    <option key={destination.id} value={destination.id}>
                      {destination.shortName}
                    </option>
                  ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label>
                Transfer date
                <input name="date" type="date" required defaultValue={date} />
              </label>
              <label>
                Quantity
                <input name="qty" type="number" min="1" step="1" required />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowTransfer(false)}>
                Cancel
              </Button>
              <Button type="submit">Post transfer</Button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Record Supplier Bill */}
      {showBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <form
            className="report-bill-form w-full max-w-md rounded-xl border border-border bg-card p-6 text-foreground shadow-2xl space-y-3.5"
            onSubmit={(event) => {
              event.preventDefault();
              const values = new FormData(event.currentTarget);
              const total = Number(values.get('total'));
              const paid = Number(values.get('paid'));
              const reference = String(values.get('reference')).trim();
              if (
                !reference ||
                !Number.isFinite(total) ||
                total <= 0 ||
                !Number.isFinite(paid) ||
                paid < 0 ||
                cents(paid) > cents(total)
              ) {
                setBillError(
                  'Enter a bill total above zero and a paid amount between zero and the bill total.'
                );
                return;
              }
              const supplierCode = String(values.get('supplier'));
              if (
                supplierBills.some(
                  (bill) =>
                    bill.supplierCode === supplierCode &&
                    bill.reference.toLowerCase() === reference.toLowerCase()
                )
              ) {
                setBillError('This supplier bill reference is already recorded.');
                return;
              }
              const paymentReference = String(values.get('paymentReference')).trim();
              if (paid > 0 && !paymentReference) {
                setBillError('Enter a reference for the completed payment.');
                return;
              }
              setSupplierBills((previous) => [
                ...previous,
                {
                  id: crypto.randomUUID(),
                  branchId: branch.id,
                  reference,
                  supplierCode,
                  date: String(values.get('date')),
                  total: cents(total) / 100,
                  paid: cents(paid) / 100,
                  payments:
                    paid > 0
                      ? [
                          {
                            reference: paymentReference,
                            date: String(values.get('paymentDate')),
                            amount: cents(paid) / 100
                          }
                        ]
                      : []
                }
              ]);
              setShowBill(false);
            }}
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="font-bold text-base text-foreground">Record supplier bill</h2>
              <button
                type="button"
                onClick={() => setShowBill(false)}
                aria-label="Close"
                className="rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <label>
              Supplier
              <select name="supplier" required>
                {suppliers.map((supplier) => (
                  <option key={supplier.code} value={supplier.code}>
                    {supplier.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label>
                Invoice reference
                <input name="reference" required maxLength={80} />
              </label>
              <label>
                Invoice date
                <input name="date" type="date" defaultValue={date} required />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label>
                Bill total (₱)
                <input name="total" type="number" min="0.01" step="0.01" required />
              </label>
              <label>
                Amount already paid (₱)
                <input name="paid" type="number" min="0" step="0.01" defaultValue="0" required />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label>
                Payment reference, if paid
                <input name="paymentReference" maxLength={80} />
              </label>
              <label>
                Payment date
                <input name="paymentDate" type="date" required defaultValue={date} />
              </label>
            </div>
            <p className="text-xs text-muted-foreground">
              Record a completed payment only. This form does not transfer money.
            </p>
            {billError && (
              <p
                role="alert"
                className="rounded-lg border border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-400"
              >
                {billError}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowBill(false)}>
                Cancel
              </Button>
              <Button type="submit">Save bill</Button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Record Completed Payment */}
      {paymentBillId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <form
            className="report-bill-form w-full max-w-md rounded-xl border border-border bg-card p-6 text-foreground shadow-2xl space-y-3.5"
            onSubmit={(event) => {
              event.preventDefault();
              const values = new FormData(event.currentTarget);
              const bill = supplierBills.find((item) => item.id === paymentBillId)!;
              const amount = Number(values.get('amount'));
              const reference = String(values.get('reference')).trim();
              if (
                !Number.isFinite(amount) ||
                amount <= 0 ||
                cents(amount) > cents(bill.total) - cents(bill.paid) ||
                !reference
              ) {
                setPaymentError(
                  'Enter a positive amount within the outstanding balance and a payment reference.'
                );
                return;
              }
              if (bill.payments.some((payment) => payment.reference === reference)) {
                setPaymentError('This payment reference is already recorded.');
                return;
              }
              setSupplierBills((previous) =>
                previous.map((item) =>
                  item.id === bill.id
                    ? {
                        ...item,
                        paid: (cents(item.paid) + cents(amount)) / 100,
                        payments: [
                          ...item.payments,
                          {
                            reference,
                            date: String(values.get('date')),
                            amount: cents(amount) / 100
                          }
                        ]
                      }
                    : item
                )
              );
              setPaymentBillId(null);
            }}
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="font-bold text-base text-foreground">Record completed payment</h2>
              <button
                type="button"
                onClick={() => setPaymentBillId(null)}
                aria-label="Close"
                className="rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <label>
              Amount paid (₱)
              <input name="amount" type="number" required min="0.01" step="0.01" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label>
                Payment reference
                <input name="reference" required maxLength={80} />
              </label>
              <label>
                Payment date
                <input name="date" type="date" required defaultValue={date} />
              </label>
            </div>
            {paymentError && (
              <p
                role="alert"
                className="rounded-lg border border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-400"
              >
                {paymentError}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" type="button" onClick={() => setPaymentBillId(null)}>
                Cancel
              </Button>
              <Button type="submit">Save payment</Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
