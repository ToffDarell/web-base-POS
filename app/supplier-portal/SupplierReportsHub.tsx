'use client';

import React, { useMemo, useState } from 'react';
import {
  Boxes,
  Calendar,
  CheckCircle2,
  FileDown,
  Printer,
  RotateCcw,
  Truck,
  Wallet
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PrintReportButton } from '../components/reports/PrintReportButton';
import { ReportTable } from '../components/reports/ReportTable';
import { money } from '../lib/reporting';
import {
  computeEndingBalance,
  type BranchInfo,
  type ProductMasterRecord,
  type PulloutRecord,
  type ReceivingDeliveryRecord,
  type SupplierRecord
} from '../lib/pasarabu-data';
import type { SupplierPayableRecord, SupplierPaymentMethod } from '../lib/restock-types';
import { arrangementLabel, paymentTimingLabel } from '../lib/supplier-formatting';

export type SupplierReportKind =
  | 'inventory'
  | 'deliveries'
  | 'pullouts'
  | 'billing'
  | 'settlement';

type ReportPeriod = 'all' | 'this_month' | 'last_30';

export interface SupplierMetricsSummary {
  totalBeg: number;
  totalDel: number;
  totalSold: number;
  totalPullout: number;
  totalShelfStock: number;
  grossCostPayable: number;
  pulloutDeductionValue: number;
  netRemittanceDue: number;
}

interface SupplierReportsHubProps {
  selectedReport: SupplierReportKind;
  onSelectReport: (next: SupplierReportKind) => void;
  supplier: SupplierRecord;
  branch: BranchInfo;
  preparedBy: string;
  products: ProductMasterRecord[];
  deliveries: ReceivingDeliveryRecord[];
  pullouts: PulloutRecord[];
  openPayables: SupplierPayableRecord[];
  settledPayables: SupplierPayableRecord[];
  paymentHistory: (SupplierPayableRecord['payments'][number] & {
    billNumber: string;
    drNumber: string | null;
    branchName: string;
    billStatus: SupplierPayableRecord['status'];
  })[];
  metrics: SupplierMetricsSummary;
  onOpenSettlementVoucher: () => void;
}

const REPORT_TABS: {
  id: SupplierReportKind;
  tabLabel: string;
  title: string;
  subtitle: string;
  supportsPeriod: boolean;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'inventory',
    tabLabel: 'Live inventory',
    title: 'Live inventory report',
    subtitle: 'Starting, delivered, sold, returned, and current shelf stock',
    supportsPeriod: false,
    icon: Boxes
  },
  {
    id: 'deliveries',
    tabLabel: 'Deliveries',
    title: 'Verified deliveries',
    subtitle: 'All received DR# delivery batches for this branch',
    supportsPeriod: true,
    icon: Truck
  },
  {
    id: 'pullouts',
    tabLabel: 'Pullouts',
    title: 'Pullouts & returns',
    subtitle: 'Expired, damaged, or recalled items deducted from stock',
    supportsPeriod: true,
    icon: RotateCcw
  },
  {
    id: 'billing',
    tabLabel: 'Billing & payments',
    title: 'Billing & payment history',
    subtitle: 'Unpaid bills, paid bills, and recorded store payments',
    supportsPeriod: true,
    icon: Wallet
  },
  {
    id: 'settlement',
    tabLabel: 'Settlement',
    title: 'Settlement & payout slip',
    subtitle: 'Units sold × agreed cost minus pullout deductions',
    supportsPeriod: false,
    icon: FileDown
  }
];

const PERIOD_LABELS: Record<ReportPeriod, string> = {
  all: 'All time',
  this_month: 'This month',
  last_30: 'Last 30 days'
};

function formatMethod(method: SupplierPaymentMethod) {
  switch (method) {
    case 'BANK_TRANSFER':
      return 'Bank transfer';
    case 'GCASH':
      return 'GCash';
    case 'CHECK_PDC':
      return 'Check / PDC';
    default:
      return 'Cash';
  }
}

function formatDateTime(iso: string) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
}

function matchesPeriod(rawDate: string | null | undefined, period: ReportPeriod): boolean {
  if (period === 'all') return true;
  if (!rawDate) return false;
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return true;
  const now = new Date();
  if (period === 'this_month') {
    return parsed.getFullYear() === now.getFullYear() && parsed.getMonth() === now.getMonth();
  }
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  return parsed.getTime() >= thirtyDaysAgo.getTime();
}

export function SupplierReportsHub({
  selectedReport,
  onSelectReport,
  supplier,
  branch,
  preparedBy,
  products,
  deliveries,
  pullouts,
  openPayables,
  settledPayables,
  paymentHistory,
  metrics,
  onOpenSettlementVoucher
}: SupplierReportsHubProps) {
  const [period, setPeriod] = useState<ReportPeriod>('all');

  const currentMeta = REPORT_TABS.find((item) => item.id === selectedReport) ?? REPORT_TABS[0];

  const todayLabel = useMemo(
    () =>
      new Date().toLocaleDateString('en-PH', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      }),
    []
  );

  // Period-filtered datasets for date-based reports
  const filteredDeliveries = useMemo(
    () => deliveries.filter((dr) => matchesPeriod(dr.receivedAt, period)),
    [deliveries, period]
  );

  const filteredPullouts = useMemo(
    () => pullouts.filter((po) => matchesPeriod(po.createdAt, period)),
    [pullouts, period]
  );

  const filteredOpenPayables = useMemo(
    () => openPayables.filter((p) => matchesPeriod(p.createdAt || p.dueDate, period)),
    [openPayables, period]
  );

  const filteredSettledPayables = useMemo(
    () =>
      settledPayables.filter((p) =>
        matchesPeriod(p.payments[0]?.paidAt || p.createdAt || p.dueDate, period)
      ),
    [settledPayables, period]
  );

  const filteredPaymentHistory = useMemo(
    () => paymentHistory.filter((pmt) => matchesPeriod(pmt.paidAt, period)),
    [paymentHistory, period]
  );

  const shelfValueAtCost = useMemo(
    () => products.reduce((sum, item) => sum + computeEndingBalance(item) * item.unitCost, 0),
    [products]
  );

  const unpaidTotal = filteredOpenPayables.reduce((sum, p) => sum + p.balanceDue, 0);
  const paidTotal = filteredSettledPayables.reduce((sum, p) => sum + p.amountPaid, 0);
  const totalPulloutDeductions = filteredPullouts.reduce((sum, po) => sum + po.totalCost, 0);
  const totalDeliveryCost = filteredDeliveries.reduce((sum, dr) => sum + dr.totalCost, 0);
  const totalDeliveryQty = filteredDeliveries.reduce((sum, dr) => sum + dr.totalQty, 0);

  const tabCounts: Partial<Record<SupplierReportKind, number>> = {
    inventory: products.length,
    deliveries: deliveries.length,
    pullouts: pullouts.length,
    billing: openPayables.length + settledPayables.length
  };

  const periodPrintTag = currentMeta.supportsPeriod
    ? `Period: ${PERIOD_LABELS[period]}`
    : `As of ${todayLabel}`;

  return (
    <div className="space-y-4">
      {/* REPORT PICKER BAR: Full-width horizontal tabs (sm+) + clean select on mobile */}
      <div className="print:hidden">
        {/* Mobile Report Picker */}
        <div className="flex sm:hidden items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2.5 shadow-2xs">
          <label
            htmlFor="supplier-report-select"
            className="text-xs font-medium text-muted-foreground shrink-0"
          >
            Report
          </label>
          <select
            id="supplier-report-select"
            aria-label="Choose supplier report"
            value={selectedReport}
            onChange={(e) => onSelectReport(e.target.value as SupplierReportKind)}
            className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-background px-2.5 text-xs font-semibold text-foreground"
          >
            {REPORT_TABS.map((item) => {
              const count = tabCounts[item.id];
              return (
                <option key={item.id} value={item.id}>
                  {count !== undefined ? `${item.tabLabel} (${count})` : item.tabLabel}
                </option>
              );
            })}
          </select>
        </div>

        {/* Desktop / Tablet 5-Tab Horizontal Bar */}
        <div
          role="tablist"
          aria-label="Supplier reports"
          className="hidden sm:flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-card p-1.5 shadow-2xs"
        >
          {REPORT_TABS.map((item) => {
            const Icon = item.icon;
            const isActive = selectedReport === item.id;
            const count = tabCounts[item.id];
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectReport(item.id)}
                className={`inline-flex h-9 items-center gap-2 rounded-lg px-3 text-[13px] active:scale-[0.98] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                  isActive
                    ? 'bg-orange-700/10 dark:bg-orange-500/15 font-semibold text-orange-800 dark:text-orange-300 shadow-2xs ring-1 ring-orange-700/20 dark:ring-orange-400/25'
                    : 'font-medium text-muted-foreground hover:bg-accent hover:text-foreground'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-orange-700 dark:text-orange-400' : 'text-muted-foreground'
                  }`}
                  aria-hidden="true"
                />
                <span>{item.tabLabel}</span>
                {count !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 font-mono text-[11px] font-semibold tabular-nums ${
                      isActive
                        ? 'bg-orange-700/15 text-orange-900 dark:bg-orange-500/25 dark:text-orange-200'
                        : 'bg-secondary text-muted-foreground'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* SINGLE UNIFIED REPORT SHEET (Full workspace width, zero duplicate header) */}
      <article
        id="supplier-report-sheet"
        className="rounded-xl border border-border bg-card p-5 shadow-2xs space-y-5"
      >
        {/* Single Header Row: Title + Subtitle on left; Period / Snapshot + Print actions on right */}
        <div
          data-no-print="true"
          className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4"
        >
          <div className="min-w-0">
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              {currentMeta.title}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {supplier.name} · {branch.name} · {arrangementLabel(supplier.terms)} ·{' '}
              {paymentTimingLabel(supplier)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {currentMeta.supportsPeriod ? (
              <label className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-input bg-background px-2.5 text-xs text-muted-foreground">
                <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="sr-only">Report period</span>
                <select
                  aria-label="Report period"
                  value={period}
                  onChange={(e) => setPeriod(e.target.value as ReportPeriod)}
                  className="bg-transparent text-xs font-semibold text-foreground focus:outline-hidden cursor-pointer"
                >
                  <option value="all">All time</option>
                  <option value="this_month">This month</option>
                  <option value="last_30">Last 30 days</option>
                </select>
              </label>
            ) : (
              <span className="inline-flex h-9 items-center gap-1.5 px-2 text-xs text-muted-foreground">
                <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>As of {todayLabel}</span>
              </span>
            )}

            {selectedReport === 'settlement' && (
              <Button
                type="button"
                size="sm"
                onClick={onOpenSettlementVoucher}
                className="h-9 active:scale-[0.97]"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Open settlement voucher</span>
              </Button>
            )}

            <PrintReportButton
              targetId="supplier-report-sheet"
              title={currentMeta.title}
              subtitle={`${supplier.name} · ${arrangementLabel(supplier.terms)} · ${paymentTimingLabel(supplier)} · ${periodPrintTag}`}
              branch={branch}
              preparedBy={preparedBy}
              thirdSignLabel="Supplier / Receiver"
            />
          </div>
        </div>

        {/* 1. LIVE INVENTORY REPORT */}
        {selectedReport === 'inventory' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-lg border border-border bg-background p-3">
                <div className="text-xs text-muted-foreground">Products carried</div>
                <div className="mt-1 font-mono text-xl font-bold text-foreground tabular-nums">
                  {products.length}
                </div>
              </div>
              <div className="rounded-lg border border-border bg-background p-3">
                <div className="text-xs text-muted-foreground">Units sold</div>
                <div className="mt-1 font-mono text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {metrics.totalSold}
                </div>
              </div>
              <div className="rounded-lg border border-border bg-background p-3">
                <div className="text-xs text-muted-foreground">Remaining on shelf</div>
                <div className="mt-1 font-mono text-xl font-bold text-foreground tabular-nums">
                  {metrics.totalShelfStock}
                </div>
              </div>
              <div className="rounded-lg border border-border bg-background p-3">
                <div className="text-xs text-muted-foreground">Shelf value (at cost)</div>
                <div className="mt-1 font-mono text-xl font-bold text-foreground tabular-nums">
                  {money(shelfValueAtCost)}
                </div>
              </div>
            </div>

            {products.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No products listed for {supplier.name} in {branch.shortName} yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-border bg-secondary/60 text-xs font-semibold text-muted-foreground">
                      <th className="py-2.5 px-3">Barcode</th>
                      <th className="py-2.5 px-3">Product</th>
                      <th className="py-2.5 px-2 text-center">Unit</th>
                      <th className="py-2.5 px-3 text-right">Your cost</th>
                      <th className="py-2.5 px-3 text-right">Store price</th>
                      <th className="py-2.5 px-2 text-right">Starting</th>
                      <th className="py-2.5 px-2 text-right">Delivered</th>
                      <th className="py-2.5 px-2 text-right">Sold</th>
                      <th className="py-2.5 px-2 text-right">Returned</th>
                      <th className="py-2.5 px-3 text-right">On shelf</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border text-xs">
                    {products.map((item) => {
                      const liveBal = computeEndingBalance(item);
                      return (
                        <tr key={item.id} className="hover:bg-accent/40 transition-colors">
                          <td className="py-2.5 px-3 font-mono text-muted-foreground">{item.barcode}</td>
                          <td className="py-2.5 px-3 font-semibold text-foreground">{item.itemName}</td>
                          <td className="py-2.5 px-2 text-center font-mono text-muted-foreground">{item.uom}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{money(item.unitCost)}</td>
                          <td className="py-2.5 px-3 text-right font-mono text-muted-foreground tabular-nums">
                            {money(item.retailPrice)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums">{item.beginningQty}</td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums">+{item.deliveriesQty}</td>
                          <td className="py-2.5 px-2 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {item.salesQty}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono text-rose-700 dark:text-rose-400 tabular-nums">
                            {item.pulloutQty > 0 ? `-${item.pulloutQty}` : '0'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums">
                            {liveBal} {item.uom}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-border bg-secondary/60 font-mono text-xs font-bold text-foreground">
                      <td colSpan={5} className="py-2.5 px-3 font-sans text-right text-muted-foreground">
                        Total units
                      </td>
                      <td className="py-2.5 px-2 text-right tabular-nums">{metrics.totalBeg}</td>
                      <td className="py-2.5 px-2 text-right tabular-nums">+{metrics.totalDel}</td>
                      <td className="py-2.5 px-2 text-right text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {metrics.totalSold}
                      </td>
                      <td className="py-2.5 px-2 text-right text-rose-700 dark:text-rose-400 tabular-nums">
                        {metrics.totalPullout > 0 ? `-${metrics.totalPullout}` : '0'}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{metrics.totalShelfStock}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        )}

        {/* 2. VERIFIED DELIVERIES REPORT */}
        {selectedReport === 'deliveries' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-border bg-background p-3">
                <div className="text-xs text-muted-foreground">Deliveries ({PERIOD_LABELS[period]})</div>
                <div className="mt-1 font-mono text-xl font-bold text-foreground tabular-nums">
                  {filteredDeliveries.length}
                </div>
              </div>
              <div className="rounded-lg border border-border bg-background p-3">
                <div className="text-xs text-muted-foreground">Total units received</div>
                <div className="mt-1 font-mono text-xl font-bold text-foreground tabular-nums">
                  +{totalDeliveryQty}
                </div>
              </div>
              <div className="rounded-lg border border-border bg-background p-3">
                <div className="text-xs text-muted-foreground">Total delivery value</div>
                <div className="mt-1 font-mono text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {money(totalDeliveryCost)}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <ReportTable
                headers={['Delivery #', 'Date received', 'Received by', 'Items', 'Qty', 'Total cost', 'Status']}
                rows={filteredDeliveries.map((dr) => [
                  dr.drNumber,
                  formatDateTime(dr.receivedAt),
                  dr.receivedBy,
                  dr.lines.map((l) => `+${l.qty} ${l.itemName}`).join(', ') || dr.notes || '—',
                  `+${dr.totalQty}`,
                  money(dr.totalCost),
                  dr.status
                ])}
                empty={
                  period === 'all'
                    ? `No verified deliveries recorded for ${branch.shortName} yet.`
                    : `No verified deliveries in ${PERIOD_LABELS[period].toLowerCase()}. Switch Period to All time to view older records.`
                }
              />
            </div>
          </div>
        )}

        {/* 3. PULLOUTS & DAMAGED STOCK REPORT */}
        {selectedReport === 'pullouts' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-border bg-background p-3">
                <div className="text-xs text-muted-foreground">Pullout records ({PERIOD_LABELS[period]})</div>
                <div className="mt-1 font-mono text-xl font-bold text-foreground tabular-nums">
                  {filteredPullouts.length}
                </div>
              </div>
              <div className="rounded-lg border border-rose-500/30 bg-rose-50/50 dark:bg-rose-500/10 p-3">
                <div className="text-xs text-rose-800 dark:text-rose-300">Total cost deducted</div>
                <div className="mt-1 font-mono text-xl font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                  {totalPulloutDeductions > 0 ? `-${money(totalPulloutDeductions)}` : money(0)}
                </div>
              </div>
            </div>

            {filteredPullouts.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                {period === 'all'
                  ? `No damaged or expired pullout records for ${branch.shortName}.`
                  : `No pullout records in ${PERIOD_LABELS[period].toLowerCase()}. Switch Period to All time to view older records.`}
              </p>
            ) : (
              <div className="space-y-2.5">
                {filteredPullouts.map((po) => (
                  <div
                    key={po.id}
                    className="rounded-xl border border-border bg-background p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-sm font-semibold text-foreground">
                        {po.pulloutNumber} · {po.itemName}
                      </span>
                      <span className="rounded-md border border-rose-300 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-rose-800 dark:text-rose-300">
                        {po.reason.replaceAll('_', ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">{po.notes}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2 font-mono text-xs">
                      <span className="text-muted-foreground">
                        {po.createdAt} · {po.qty} {po.uom} &times; {money(po.unitCost)}
                      </span>
                      <span className="font-bold text-rose-700 dark:text-rose-400">
                        -{money(po.totalCost)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 4. BILLING & PAYMENT HISTORY REPORT */}
        {selectedReport === 'billing' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-border bg-background p-3">
                <div className="text-xs text-muted-foreground">Unpaid balance</div>
                <div className="mt-1 font-mono text-xl font-bold text-foreground tabular-nums">
                  {money(unpaidTotal)}
                </div>
              </div>
              <div className="rounded-lg border border-emerald-700/25 bg-emerald-50/50 dark:bg-emerald-500/10 p-3">
                <div className="text-xs text-emerald-800 dark:text-emerald-300">
                  Total paid ({PERIOD_LABELS[period]})
                </div>
                <div className="mt-1 font-mono text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {money(paidTotal)}
                </div>
              </div>
              <div className="rounded-lg border border-border bg-background p-3">
                <div className="text-xs text-muted-foreground">Payments recorded</div>
                <div className="mt-1 font-mono text-xl font-bold text-foreground tabular-nums">
                  {filteredPaymentHistory.length}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Unpaid &amp; partial bills ({filteredOpenPayables.length})
              </h3>
              <div className="overflow-x-auto">
                <ReportTable
                  headers={['Bill / Delivery #', 'Terms', 'Due date', 'Total', 'Paid', 'Balance', 'Status']}
                  rows={filteredOpenPayables.map((p) => [
                    p.drNumber ? `${p.billNumber} (${p.drNumber})` : p.billNumber,
                    p.termsLabel,
                    p.dueDate,
                    money(p.amountDue),
                    money(p.amountPaid),
                    money(p.balanceDue),
                    p.isOverdue ? `OVERDUE (${Math.abs(p.daysUntilDue)}d)` : p.status
                  ])}
                  empty="All bills are paid — ₱0.00 balance due."
                />
              </div>
            </div>

            {filteredSettledPayables.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Paid bills ({filteredSettledPayables.length})
                </h3>
                <div className="overflow-x-auto">
                  <ReportTable
                    headers={['Bill / Delivery #', 'Terms', 'Due date', 'Total', 'Paid', 'Method', 'Status']}
                    rows={filteredSettledPayables.map((p) => {
                      const lastPmt = p.payments[0];
                      return [
                        p.drNumber ? `${p.billNumber} (${p.drNumber})` : p.billNumber,
                        p.termsLabel,
                        p.dueDate,
                        money(p.amountDue),
                        money(p.amountPaid),
                        lastPmt
                          ? lastPmt.referenceNo
                            ? `${formatMethod(lastPmt.method)} · ${lastPmt.referenceNo}`
                            : formatMethod(lastPmt.method)
                          : 'Paid',
                        'PAID'
                      ];
                    })}
                    empty="No paid bills in this period."
                  />
                </div>
              </div>
            )}

            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Payment history ({filteredPaymentHistory.length})
              </h3>
              <div className="overflow-x-auto">
                <ReportTable
                  headers={['Date paid', 'Bill / Delivery #', 'Method', 'Reference / Notes', 'Recorded by', 'Amount']}
                  rows={filteredPaymentHistory.map((pmt) => [
                    formatDateTime(pmt.paidAt),
                    pmt.drNumber ? `${pmt.billNumber} (${pmt.drNumber})` : pmt.billNumber,
                    formatMethod(pmt.method),
                    [pmt.referenceNo ? `Ref: ${pmt.referenceNo}` : '', pmt.notes].filter(Boolean).join(' · ') || '—',
                    pmt.recordedBy,
                    money(pmt.amount)
                  ])}
                  empty={
                    period === 'all'
                      ? 'No payments recorded yet.'
                      : `No payments recorded in ${PERIOD_LABELS[period].toLowerCase()}.`
                  }
                />
              </div>
            </div>
          </div>
        )}

        {/* 5. SETTLEMENT & PAYOUT SLIP */}
        {selectedReport === 'settlement' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-border bg-background p-3">
                <div className="text-xs text-muted-foreground">Gross sales at cost</div>
                <div className="mt-1 font-mono text-xl font-bold text-foreground tabular-nums">
                  {money(metrics.grossCostPayable)}
                </div>
              </div>
              <div className="rounded-lg border border-rose-500/30 bg-rose-50/40 dark:bg-rose-500/10 p-3">
                <div className="text-xs text-rose-800 dark:text-rose-300">Pullout deductions</div>
                <div className="mt-1 font-mono text-xl font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                  {metrics.pulloutDeductionValue > 0 ? `-${money(metrics.pulloutDeductionValue)}` : money(0)}
                </div>
              </div>
              <div className="rounded-lg border border-emerald-700/30 bg-emerald-50/60 dark:bg-emerald-500/10 p-3">
                <div className="text-xs text-emerald-800 dark:text-emerald-300">Net payout due</div>
                <div className="mt-1 font-mono text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {money(metrics.netRemittanceDue)}
                </div>
              </div>
            </div>

            {products.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No active products listed for {supplier.name} in {branch.shortName}.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-border bg-secondary/60 text-xs font-semibold text-muted-foreground">
                      <th className="py-2.5 px-3">Product</th>
                      <th className="py-2.5 px-3 text-right">Agreed cost</th>
                      <th className="py-2.5 px-3 text-right">Units sold</th>
                      <th className="py-2.5 px-3 text-right">Gross payable</th>
                      <th className="py-2.5 px-3 text-right">Pullouts</th>
                      <th className="py-2.5 px-3 text-right">Deducted</th>
                      <th className="py-2.5 px-3 text-right">Net payout</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border font-mono text-xs">
                    {products.map((item) => {
                      const grossLine = item.salesQty * item.unitCost;
                      const pulloutLine = item.pulloutQty * item.unitCost;
                      const netLine = Math.max(0, grossLine - pulloutLine);
                      return (
                        <tr key={item.id} className="hover:bg-accent/40 transition-colors">
                          <td className="py-2.5 px-3 font-sans font-semibold text-foreground">{item.itemName}</td>
                          <td className="py-2.5 px-3 text-right text-muted-foreground tabular-nums">{money(item.unitCost)}</td>
                          <td className="py-2.5 px-3 text-right font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {item.salesQty} {item.uom}
                          </td>
                          <td className="py-2.5 px-3 text-right text-foreground tabular-nums">{money(grossLine)}</td>
                          <td className="py-2.5 px-3 text-right text-rose-700 dark:text-rose-400 tabular-nums">
                            {item.pulloutQty} {item.uom}
                          </td>
                          <td className="py-2.5 px-3 text-right text-rose-700 dark:text-rose-400 tabular-nums">
                            {pulloutLine > 0 ? `-${money(pulloutLine)}` : money(0)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {money(netLine)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-border bg-secondary/60 font-mono text-xs font-bold text-foreground">
                      <td className="py-2.5 px-3 font-sans text-muted-foreground">Totals</td>
                      <td className="py-2.5 px-3 text-right">—</td>
                      <td className="py-2.5 px-3 text-right text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {metrics.totalSold}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{money(metrics.grossCostPayable)}</td>
                      <td className="py-2.5 px-3 text-right text-rose-700 dark:text-rose-400 tabular-nums">
                        {metrics.totalPullout}
                      </td>
                      <td className="py-2.5 px-3 text-right text-rose-700 dark:text-rose-400 tabular-nums">
                        {metrics.pulloutDeductionValue > 0 ? `-${money(metrics.pulloutDeductionValue)}` : money(0)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {money(metrics.netRemittanceDue)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}

            <div className="flex items-center gap-2 text-xs text-muted-foreground pt-1" data-no-print="true">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <span>Click Print / PDF · Short bond for an official signed report, or Open settlement voucher for the remittance slip.</span>
            </div>
          </div>
        )}
      </article>
    </div>
  );
}
