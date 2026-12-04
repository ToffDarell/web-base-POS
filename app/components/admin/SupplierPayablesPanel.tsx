'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  PackageCheck,
  Wallet,
  X
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import type {
  SupplierCatalogItemRecord,
  SupplierPayableRecord,
  SupplierPaymentMethod
} from '../../lib/restock-types';

const peso = (n: number) =>
  `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const PAYMENT_METHOD_LABELS: Record<SupplierPaymentMethod, string> = {
  CASH: 'Cash',
  BANK_TRANSFER: 'Bank transfer',
  GCASH: 'GCash',
  CHECK_PDC: 'Check / PDC'
};

function formatPaidDateTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
}

interface SupplierPayablesPanelProps {
  payables: SupplierPayableRecord[];
  onRecordPayment: (
    payableId: string,
    payload: {
      amount: number;
      method: SupplierPaymentMethod;
      referenceNo?: string;
      notes?: string;
    }
  ) => Promise<void>;
}

export function SupplierPayablesPanel({
  payables,
  onRecordPayment
}: SupplierPayablesPanelProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPEN' | 'OVERDUE' | 'PAID'>('ALL');
  const [payingBill, setPayingBill] = useState<SupplierPayableRecord | null>(null);
  const [payAmount, setPayAmount] = useState<string>('');
  const [payMethod, setPayMethod] = useState<SupplierPaymentMethod>('BANK_TRANSFER');
  const [payRef, setPayRef] = useState<string>('');
  const [payNotes, setPayNotes] = useState<string>('');
  const [payError, setPayError] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const summary = useMemo(() => {
    let unpaid = 0;
    let overdue = 0;
    let overdueCount = 0;
    let dueSoon = 0;
    let dueSoonCount = 0;
    let settled = 0;
    for (const p of payables) {
      if (p.status === 'PAID') {
        settled += p.amountPaid;
      } else {
        unpaid += p.balanceDue;
        if (p.isOverdue) {
          overdue += p.balanceDue;
          overdueCount++;
        } else if (p.daysUntilDue <= 7) {
          dueSoon += p.balanceDue;
          dueSoonCount++;
        }
      }
    }
    return { unpaid, overdue, overdueCount, dueSoon, dueSoonCount, settled };
  }, [payables]);

  const filtered = useMemo(() => {
    return payables.filter((p) => {
      if (statusFilter === 'OPEN') return p.status !== 'PAID';
      if (statusFilter === 'OVERDUE') return p.isOverdue;
      if (statusFilter === 'PAID') return p.status === 'PAID';
      return true;
    });
  }, [payables, statusFilter]);

  const paymentHistory = useMemo(
    () =>
      payables
        .flatMap((bill) =>
          bill.payments.map((pmt) => ({
            ...pmt,
            billNumber: bill.billNumber,
            drNumber: bill.drNumber,
            supplierName: bill.supplierName,
            branchName: bill.branchName,
            billStatus: bill.status
          }))
        )
        .sort((a, b) => b.paidAt.localeCompare(a.paidAt)),
    [payables]
  );

  const openCount = payables.filter((p) => p.status !== 'PAID').length;
  const paidCount = payables.filter((p) => p.status === 'PAID').length;

  const formatAmountInput = (raw: string): string => {
    const cleaned = raw.replace(/[^0-9.]/g, '');
    const parts = cleaned.split('.');
    const intPart = (parts[0] || '').replace(/^0+(?=\d)/, '');
    const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    if (parts.length > 1) {
      return `${withCommas || '0'}.${parts.slice(1).join('').slice(0, 2)}`;
    }
    return withCommas;
  };

  const openPayModal = (bill: SupplierPayableRecord) => {
    setPayingBill(bill);
    setPayAmount(
      bill.balanceDue.toLocaleString('en-PH', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })
    );
    setPayMethod('BANK_TRANSFER');
    setPayRef('');
    setPayNotes('');
    setPayError('');
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 bg-background text-foreground">
      {/* KPI Summary Strip (Clickable quick filters) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setStatusFilter('OPEN')}
          className={`text-left rounded-xl border bg-card p-4 transition-colors cursor-pointer ${
            statusFilter === 'OPEN' ? 'border-emerald-700 ring-2 ring-emerald-700/15' : 'border-border hover:border-slate-400 dark:hover:border-slate-600'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Total unpaid bills</span>
            <Wallet className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-foreground tabular-nums">
            {peso(summary.unpaid)}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {openCount} unpaid {openCount === 1 ? 'bill' : 'bills'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('OVERDUE')}
          className={`text-left rounded-xl border bg-card p-4 transition-colors cursor-pointer ${
            statusFilter === 'OVERDUE' ? 'border-rose-600 ring-2 ring-rose-600/15' : 'border-rose-500/30 hover:border-rose-500/60'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-rose-700 dark:text-rose-400">
            <span>Overdue</span>
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-rose-700 dark:text-rose-400 tabular-nums">
            {peso(summary.overdue)}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {summary.overdueCount} past due date
          </div>
        </button>

        <div className="rounded-xl border border-amber-500/30 bg-card p-4">
          <div className="flex items-center justify-between text-xs text-amber-800 dark:text-amber-300">
            <span>Due within 7 days</span>
            <Clock className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-amber-800 dark:text-amber-300 tabular-nums">
            {peso(summary.dueSoon)}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {summary.dueSoonCount} upcoming {summary.dueSoonCount === 1 ? 'bill' : 'bills'}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setStatusFilter('PAID')}
          className={`text-left rounded-xl border bg-card p-4 transition-colors cursor-pointer ${
            statusFilter === 'PAID' ? 'border-emerald-700 ring-2 ring-emerald-700/15' : 'border-border hover:border-emerald-700/50'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-400">
            <span>Paid &amp; settled</span>
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {peso(summary.settled)}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {paidCount} paid {paidCount === 1 ? 'bill' : 'bills'}
          </div>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-border bg-secondary p-0.5 text-xs">
          {(
            [
              ['ALL', `All bills (${payables.length})`],
              ['OPEN', `Unpaid (${openCount})`],
              ['OVERDUE', `Overdue (${summary.overdueCount})`],
              ['PAID', `Paid (${paidCount})`]
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setStatusFilter(id)}
              className={`h-8 rounded-md px-3 font-medium active:scale-[0.97] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                statusFilter === id
                  ? 'bg-card text-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Bills are created automatically whenever you receive a supplier delivery.
        </p>
      </div>

      {/* Payables Table */}
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead className="border-b border-border bg-secondary/60 text-xs font-semibold text-muted-foreground">
            <tr>
              <th className="px-3.5 py-2.5">Bill / Delivery #</th>
              <th className="px-3.5 py-2.5">Supplier</th>
              <th className="px-3.5 py-2.5">Terms</th>
              <th className="px-3.5 py-2.5">Due date</th>
              <th className="px-3.5 py-2.5 text-right">Total bill</th>
              <th className="px-3.5 py-2.5 text-right">Paid</th>
              <th className="px-3.5 py-2.5 text-right">Balance</th>
              <th className="px-3.5 py-2.5">Status</th>
              <th className="px-3.5 py-2.5 text-right">Action / Payment</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-xs text-muted-foreground">
                  No supplier bills match this filter.
                </td>
              </tr>
            ) : (
              filtered.map((bill) => (
                <tr key={bill.id} className="hover:bg-accent/40 transition-colors">
                  <td className="px-3.5 py-3 font-mono text-xs">
                    <div className="font-semibold text-foreground">{bill.billNumber}</div>
                    {bill.drNumber && (
                      <div className="text-xs text-muted-foreground">{bill.drNumber}</div>
                    )}
                  </td>
                  <td className="px-3.5 py-3">
                    <div className="font-medium text-foreground">{bill.supplierName}</div>
                    <div className="text-xs text-muted-foreground">{bill.branchName}</div>
                  </td>
                  <td className="px-3.5 py-3 text-xs text-muted-foreground">{bill.termsLabel}</td>
                  <td className="px-3.5 py-3 font-mono text-xs">
                    <div className="text-foreground">{bill.dueDate}</div>
                    {bill.status !== 'PAID' && (
                      <div
                        className={`text-xs font-sans font-medium ${
                          bill.isOverdue
                            ? 'text-rose-700 dark:text-rose-400'
                            : bill.daysUntilDue <= 7
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-muted-foreground'
                        }`}
                      >
                        {bill.isOverdue
                          ? `Overdue ${Math.abs(bill.daysUntilDue)}d`
                          : bill.daysUntilDue === 0
                            ? 'Due today'
                            : `In ${bill.daysUntilDue}d`}
                      </div>
                    )}
                  </td>
                  <td className="px-3.5 py-3 text-right font-mono tabular-nums text-foreground">
                    {peso(bill.amountDue)}
                  </td>
                  <td className="px-3.5 py-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {peso(bill.amountPaid)}
                  </td>
                  <td className="px-3.5 py-3 text-right font-mono font-semibold tabular-nums text-foreground">
                    {peso(bill.balanceDue)}
                  </td>
                  <td className="px-3.5 py-3">
                    <span
                      className={`rounded-md px-2 py-0.5 font-mono text-xs font-semibold ${
                        bill.status === 'PAID'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                          : bill.isOverdue
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                            : 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300'
                      }`}
                    >
                      {bill.isOverdue ? 'OVERDUE' : bill.status}
                    </span>
                  </td>
                  <td className="px-3.5 py-3 text-right">
                    {bill.status !== 'PAID' ? (
                      <Button type="button" size="sm" className="h-9" onClick={() => openPayModal(bill)}>
                        Record payment
                      </Button>
                    ) : (
                      <div className="text-right text-xs">
                        <div className="font-medium text-emerald-700 dark:text-emerald-400">
                          {bill.payments[0]
                            ? PAYMENT_METHOD_LABELS[bill.payments[0].method]
                            : 'Paid'}
                          {bill.payments[0]?.referenceNo ? ` · ${bill.payments[0].referenceNo}` : ''}
                        </div>
                        {bill.payments[0]?.paidAt && (
                          <div className="text-muted-foreground">
                            {formatPaidDateTime(bill.payments[0].paidAt)}
                          </div>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Payment History Ledger (Always visible so recorded payments never vanish) */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Payment history ({paymentHistory.length})
            </h3>
            <p className="text-xs text-muted-foreground">
              Every payment recorded by Admin or Branch Manager is kept here and shared with the supplier.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead className="border-b border-border bg-secondary/60 text-xs font-semibold text-muted-foreground">
              <tr>
                <th className="px-3.5 py-2.5">Date paid</th>
                <th className="px-3.5 py-2.5">Bill / Delivery #</th>
                <th className="px-3.5 py-2.5">Supplier</th>
                <th className="px-3.5 py-2.5">Method</th>
                <th className="px-3.5 py-2.5">Reference &amp; notes</th>
                <th className="px-3.5 py-2.5">Recorded by</th>
                <th className="px-3.5 py-2.5 text-right">Amount paid</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {paymentHistory.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-xs text-muted-foreground">
                    No payments recorded yet. Click Record payment on an unpaid bill above.
                  </td>
                </tr>
              ) : (
                paymentHistory.map((pmt) => (
                  <tr key={pmt.id} className="hover:bg-accent/40 transition-colors">
                    <td className="px-3.5 py-2.5 font-mono text-xs text-muted-foreground whitespace-nowrap">
                      {formatPaidDateTime(pmt.paidAt)}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-xs whitespace-nowrap">
                      <div className="font-semibold text-foreground">{pmt.billNumber}</div>
                      {pmt.drNumber && <div className="text-muted-foreground">{pmt.drNumber}</div>}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <div className="font-medium text-foreground">{pmt.supplierName}</div>
                      <div className="text-xs text-muted-foreground">{pmt.branchName}</div>
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <span className="rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-foreground">
                        {PAYMENT_METHOD_LABELS[pmt.method]}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 text-xs text-muted-foreground">
                      {pmt.referenceNo && (
                        <div className="font-mono text-foreground">Ref: {pmt.referenceNo}</div>
                      )}
                      {pmt.notes ? <div>{pmt.notes}</div> : !pmt.referenceNo ? '—' : null}
                    </td>
                    <td className="px-3.5 py-2.5 text-xs text-muted-foreground">{pmt.recordedBy}</td>
                    <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                      {peso(pmt.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Supplier Payment Modal */}
      {payingBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-5 text-card-foreground shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Record payment · {payingBill.billNumber}
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {payingBill.supplierName} · Balance due:{' '}
                  <strong className="font-mono text-foreground">{peso(payingBill.balanceDue)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayingBill(null)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-accent cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const amt = Number(payAmount.replace(/,/g, ''));
                if (!Number.isFinite(amt) || amt <= 0) {
                  setPayError('Enter a payment amount greater than 0.');
                  return;
                }
                if (amt > payingBill.balanceDue + 0.005) {
                  setPayError(
                    `Payment amount cannot exceed remaining balance (${peso(payingBill.balanceDue)}).`
                  );
                  return;
                }
                setPayError('');
                setSubmitting(true);
                try {
                  await onRecordPayment(payingBill.id, {
                    amount: amt,
                    method: payMethod,
                    referenceNo: payRef.trim() || undefined,
                    notes: payNotes.trim() || undefined
                  });
                  setPayingBill(null);
                } catch (err) {
                  setPayError(err instanceof Error ? err.message : 'Unable to record payment.');
                } finally {
                  setSubmitting(false);
                }
              }}
              className="space-y-3 text-xs"
            >
              {payError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-300 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/15 px-3 py-2 text-rose-800 dark:text-rose-200"
                >
                  {payError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-medium text-muted-foreground">Amount paid (₱)</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(formatAmountInput(e.target.value))}
                    onBlur={() => {
                      const n = Number(payAmount.replace(/,/g, ''));
                      if (Number.isFinite(n) && n > 0) {
                        setPayAmount(
                          n.toLocaleString('en-PH', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2
                          })
                        );
                      }
                    }}
                    className="h-9 w-full rounded-lg border border-input bg-background px-2.5 font-mono text-foreground focus:border-primary focus:outline-hidden"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-medium text-muted-foreground">Payment method</span>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as SupplierPaymentMethod)}
                    className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-foreground focus:border-primary focus:outline-hidden cursor-pointer"
                  >
                    <option value="BANK_TRANSFER">Bank transfer</option>
                    <option value="GCASH">GCash / Maya</option>
                    <option value="CHECK_PDC">Check / PDC</option>
                    <option value="CASH">Cash</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-medium text-muted-foreground">Reference / Check # (optional)</span>
                <input
                  type="text"
                  maxLength={80}
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="e.g. BDO-882910 or Check #004512"
                  className="h-9 w-full rounded-lg border border-input bg-background px-2.5 font-mono text-foreground focus:border-primary focus:outline-hidden"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-medium text-muted-foreground">Notes (optional)</span>
                <input
                  type="text"
                  maxLength={400}
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Optional remittance remarks"
                  className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-foreground focus:border-primary focus:outline-hidden"
                />
              </label>

              <div className="flex justify-end gap-2 border-t border-border pt-3">
                <Button type="button" variant="outline" size="sm" onClick={() => setPayingBill(null)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={submitting}>
                  {submitting ? 'Saving…' : 'Confirm payment'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function SupplierPaymentHistoryPanel({
  payables
}: {
  payables: SupplierPayableRecord[];
}) {
  const [search, setSearch] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('ALL');

  const allPayments = useMemo(
    () =>
      payables
        .flatMap((bill) =>
          bill.payments.map((pmt) => ({
            ...pmt,
            billNumber: bill.billNumber,
            drNumber: bill.drNumber,
            supplierName: bill.supplierName,
            branchName: bill.branchName,
            billStatus: bill.status
          }))
        )
        .sort((a, b) => b.paidAt.localeCompare(a.paidAt)),
    [payables]
  );

  const supplierNames = useMemo(
    () => [...new Set(allPayments.map((p) => p.supplierName))].sort(),
    [allPayments]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allPayments.filter((p) => {
      if (supplierFilter !== 'ALL' && p.supplierName !== supplierFilter) return false;
      if (!q) return true;
      return (
        p.supplierName.toLowerCase().includes(q) ||
        p.billNumber.toLowerCase().includes(q) ||
        (p.drNumber || '').toLowerCase().includes(q) ||
        (p.referenceNo || '').toLowerCase().includes(q) ||
        p.recordedBy.toLowerCase().includes(q) ||
        p.notes.toLowerCase().includes(q)
      );
    });
  }, [allPayments, supplierFilter, search]);

  const totalPaid = useMemo(
    () => filtered.reduce((sum, p) => sum + p.amount, 0),
    [filtered]
  );

  return (
    <div className="flex-1 overflow-auto p-4 sm:p-5 space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-emerald-700/25 bg-emerald-50/50 dark:bg-emerald-500/10 p-3.5">
          <div className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
            Total payments recorded
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {peso(totalPaid)}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3.5">
          <div className="text-xs font-medium text-muted-foreground">Payment transactions</div>
          <div className="mt-1 font-mono text-2xl font-bold text-foreground tabular-nums">
            {filtered.length}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3.5">
          <div className="text-xs font-medium text-muted-foreground">Suppliers paid</div>
          <div className="mt-1 font-mono text-2xl font-bold text-foreground tabular-nums">
            {supplierNames.length}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search supplier, bill #, DR #, ref..."
            className="h-9 w-64 rounded-lg border border-input bg-background px-3 text-xs text-foreground focus:border-primary focus:outline-hidden"
          />
          <select
            aria-label="Filter payment history by supplier"
            value={supplierFilter}
            onChange={(e) => setSupplierFilter(e.target.value)}
            className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs font-medium text-foreground focus:border-primary focus:outline-hidden cursor-pointer"
          >
            <option value="ALL">All suppliers</option>
            {supplierNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <span className="text-xs text-muted-foreground">
          Permanent ledger — paid bills and receipts never disappear
        </span>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-2xs">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted-foreground">
            No payments recorded yet. Payments logged under Bills to pay appear here permanently.
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-border bg-secondary/50 text-[11px] font-semibold text-muted-foreground">
              <tr>
                <th className="px-3.5 py-2.5">Date paid</th>
                <th className="px-3.5 py-2.5">Supplier</th>
                <th className="px-3.5 py-2.5">Bill / Delivery #</th>
                <th className="px-3.5 py-2.5">Method</th>
                <th className="px-3.5 py-2.5">Reference / Notes</th>
                <th className="px-3.5 py-2.5">Recorded by</th>
                <th className="px-3.5 py-2.5 text-right">Amount paid</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((pmt) => (
                <tr key={pmt.id} className="hover:bg-accent/40 transition-colors">
                  <td className="px-3.5 py-2.5 font-mono text-muted-foreground whitespace-nowrap">
                    {formatPaidDateTime(pmt.paidAt)}
                  </td>
                  <td className="px-3.5 py-2.5 font-semibold text-foreground">
                    {pmt.supplierName}
                  </td>
                  <td className="px-3.5 py-2.5 font-mono text-foreground whitespace-nowrap">
                    {pmt.drNumber ? `${pmt.billNumber} (${pmt.drNumber})` : pmt.billNumber}
                  </td>
                  <td className="px-3.5 py-2.5">
                    <span className="rounded-md bg-secondary px-2 py-0.5 font-medium text-foreground">
                      {PAYMENT_METHOD_LABELS[pmt.method] || pmt.method}
                    </span>
                  </td>
                  <td className="px-3.5 py-2.5 text-muted-foreground">
                    {[pmt.referenceNo ? `Ref: ${pmt.referenceNo}` : '', pmt.notes]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </td>
                  <td className="px-3.5 py-2.5 text-muted-foreground">{pmt.recordedBy}</td>
                  <td className="px-3.5 py-2.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                    {peso(pmt.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

interface SupplierCatalogReviewPanelProps {
  catalogItems: SupplierCatalogItemRecord[];
  isAdmin: boolean;
  onReviewItem: (
    catalogId: string,
    payload: {
      decision: 'APPROVE' | 'REJECT';
      retailPrice?: number;
      wholesalePrice?: number;
      barcode?: string;
      minStockAlert?: number;
      rejectionReason?: string;
    }
  ) => Promise<void>;
}

export function SupplierCatalogReviewPanel({
  catalogItems,
  isAdmin,
  onReviewItem
}: SupplierCatalogReviewPanelProps) {
  const [approving, setApproving] = useState<SupplierCatalogItemRecord | null>(null);
  const [retailPrice, setRetailPrice] = useState<string>('');
  const [wholesalePrice, setWholesalePrice] = useState<string>('');
  const [barcode, setBarcode] = useState<string>('');
  const [minAlert, setMinAlert] = useState<string>('10');
  const [rejecting, setRejecting] = useState<SupplierCatalogItemRecord | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);

  const openApprove = (item: SupplierCatalogItemRecord) => {
    setApproving(item);
    const suggestedRetail = Math.max(1, Math.round(item.supplierCost * 1.25 * 100) / 100);
    const suggestedWholesale = Math.max(1, Math.round(item.supplierCost * 1.15 * 100) / 100);
    setRetailPrice(suggestedRetail.toFixed(2));
    setWholesalePrice(suggestedWholesale.toFixed(2));
    setBarcode('');
    setMinAlert('10');
    setError('');
  };

  const marginPct = useMemo(() => {
    if (!approving || approving.supplierCost <= 0) return null;
    const r = Number(retailPrice);
    if (!Number.isFinite(r) || r <= 0) return null;
    return Math.round(((r - approving.supplierCost) / approving.supplierCost) * 1000) / 10;
  }, [approving, retailPrice]);

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-background text-foreground">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <PackageCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
          <h3 className="text-sm font-semibold">
            Supplier Catalog Offerings &amp; Warehouse Availability ({catalogItems.length})
          </h3>
        </div>
        <p className="text-xs text-muted-foreground">
          Suppliers manage their available stock; only Store Admins publish new items to the live POS catalog.
        </p>
      </div>

      {catalogItems.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center text-xs text-muted-foreground">
          No supplier catalog offerings submitted yet. Suppliers can add products and update available warehouse stock from their Supplier Portal.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {catalogItems.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-border bg-card p-4 space-y-2.5 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-foreground">{item.name}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {item.supplierName} · {item.category} · {item.uom}
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold ${
                    item.approvalStatus === 'PENDING'
                      ? 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300'
                      : item.approvalStatus === 'APPROVED'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                        : 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                  }`}
                >
                  {item.approvalStatus}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-secondary/40 p-2.5 font-mono">
                <div>
                  <div className="font-sans text-[10px] text-muted-foreground">Supplier cost</div>
                  <div className="font-semibold text-foreground">{peso(item.supplierCost)}</div>
                </div>
                <div>
                  <div className="font-sans text-[10px] text-muted-foreground">Available</div>
                  <div
                    className={`font-semibold ${
                      item.availability === 'OUT_OF_STOCK'
                        ? 'text-rose-700 dark:text-rose-400'
                        : item.availability === 'LOW_STOCK'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {item.availability === 'OUT_OF_STOCK'
                      ? 'Out'
                      : `${item.availableQty} ${item.uom}`}
                  </div>
                </div>
                <div>
                  <div className="font-sans text-[10px] text-muted-foreground">Min order</div>
                  <div className="font-semibold text-foreground">
                    {item.minOrderQty} {item.uom}
                  </div>
                </div>
              </div>

              {item.notes && <p className="text-[11px] text-muted-foreground">{item.notes}</p>}
              {item.rejectionReason && (
                <p className="text-[11px] text-rose-700 dark:text-rose-400">
                  Declined: {item.rejectionReason}
                </p>
              )}

              {isAdmin && item.approvalStatus === 'PENDING' && (
                <div className="flex justify-end gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setRejecting(item);
                      setRejectReason('');
                      setError('');
                    }}
                  >
                    Decline
                  </Button>
                  <Button type="button" size="sm" onClick={() => openApprove(item)}>
                    Approve &amp; set price
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Admin Approve & Set Selling Price Modal */}
      {approving && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-5 text-card-foreground shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Approve to POS Catalog · {approving.name}
                </h3>
                <p className="mt-0.5 text-muted-foreground">
                  {approving.supplierName} · Supplier cost:{' '}
                  <strong className="font-mono text-foreground">{peso(approving.supplierCost)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setApproving(null)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-accent cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setError('');
                setBusy(true);
                try {
                  await onReviewItem(approving.id, {
                    decision: 'APPROVE',
                    retailPrice: Number(retailPrice),
                    wholesalePrice: Number(wholesalePrice) || Number(retailPrice),
                    barcode: barcode.trim() || undefined,
                    minStockAlert: Number(minAlert) || 10
                  });
                  setApproving(null);
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Unable to approve offering.');
                } finally {
                  setBusy(false);
                }
              }}
              className="space-y-3"
            >
              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-300 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/15 px-3 py-2 text-rose-800 dark:text-rose-200"
                >
                  {error}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-medium text-muted-foreground">Store retail price (₱)</span>
                  <input
                    type="number"
                    min={0.01}
                    step="0.01"
                    required
                    value={retailPrice}
                    onChange={(e) => setRetailPrice(e.target.value)}
                    className="h-9 w-full rounded-lg border border-input bg-background px-2.5 font-mono text-foreground"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-medium text-muted-foreground">Wholesale price (₱)</span>
                  <input
                    type="number"
                    min={0.01}
                    step="0.01"
                    required
                    value={wholesalePrice}
                    onChange={(e) => setWholesalePrice(e.target.value)}
                    className="h-9 w-full rounded-lg border border-input bg-background px-2.5 font-mono text-foreground"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-medium text-muted-foreground">Barcode (auto if blank)</span>
                  <input
                    type="text"
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    placeholder="Auto-generated"
                    className="h-9 w-full rounded-lg border border-input bg-background px-2.5 font-mono text-foreground"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-medium text-muted-foreground">Min stock alert</span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={minAlert}
                    onChange={(e) => setMinAlert(e.target.value)}
                    className="h-9 w-full rounded-lg border border-input bg-background px-2.5 font-mono text-foreground"
                  />
                </label>
              </div>

              {marginPct !== null && (
                <div
                  className={`rounded-lg border px-3 py-2 font-mono text-[11px] ${
                    marginPct < 10
                      ? 'border-rose-400/40 bg-rose-50 dark:bg-rose-500/15 text-rose-800 dark:text-rose-200'
                      : 'border-emerald-600/30 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-200'
                  }`}
                >
                  Estimated retail markup: <strong>{marginPct}%</strong>
                  {marginPct < 10 ? ' (Warning: low margin)' : ''}
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-border pt-3">
                <Button type="button" variant="outline" size="sm" onClick={() => setApproving(null)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={busy}>
                  {busy ? 'Publishing…' : 'Approve & Publish to POS'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Offering Modal */}
      {rejecting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-5 text-card-foreground shadow-2xl space-y-4 text-xs">
            <h3 className="text-sm font-semibold">Decline offering · {rejecting.name}</h3>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Optional reason for the supplier (e.g. Already carried by another vendor or cost too high)"
              className="w-full rounded-lg border border-input bg-background p-3 text-foreground"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setRejecting(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onReviewItem(rejecting.id, {
                      decision: 'REJECT',
                      rejectionReason: rejectReason.trim() || undefined
                    });
                    setRejecting(null);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {busy ? 'Saving…' : 'Decline offering'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
