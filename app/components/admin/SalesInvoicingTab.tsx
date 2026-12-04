'use client';

import React, { useState, useMemo } from 'react';
import {
  Search,
  Printer,
  X
} from 'lucide-react';
import {
  SalesInvoiceRecord,
  ChargeAccountRecord
} from '../../lib/pasarabu-data';
import { usePersistedState } from '../../lib/usePersistedState';

const SALES_VIEWS = ['invoices', 'ar'] as const;

interface SalesInvoicingTabProps {
  invoices: SalesInvoiceRecord[];
  chargeAccounts?: ChargeAccountRecord[];
  onRecordPayment?: (accountId: string, amountPaid: number) => void;
  branchName: string;
  branchTin: string;
  branchMin: string;
}

export function SalesInvoicingTab({
  invoices,
  chargeAccounts = [],
  onRecordPayment,
  branchName,
  branchTin,
  branchMin
}: SalesInvoicingTabProps) {
  const [subView, setSubView] = usePersistedState<'invoices' | 'ar'>(
    'pasarabu-sales-subview',
    'invoices',
    SALES_VIEWS
  );
  const [siSearch, setSiSearch] = useState<string>('');
  const [paymentFilter, setPaymentFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'COMPLETED' | 'VOIDED'>('ALL');
  const [selectedInvoice, setSelectedInvoice] = useState<SalesInvoiceRecord | null>(null);

  // AR Payment modal
  const [payingAccount, setPayingAccount] = useState<ChargeAccountRecord | null>(null);
  const [paymentAmount, setPaymentAmount] = useState<string>('5000');

  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      if (paymentFilter !== 'ALL' && inv.paymentMethod !== paymentFilter) return false;
      if (statusFilter !== 'ALL' && inv.status !== statusFilter) return false;
      if (!siSearch.trim()) return true;
      const q = siSearch.toLowerCase();
      return (
        inv.siNumber.toLowerCase().includes(q) ||
        inv.customerName.toLowerCase().includes(q) ||
        inv.cashierName.toLowerCase().includes(q)
      );
    });
  }, [invoices, siSearch, paymentFilter, statusFilter]);

  const paymentSummary = useMemo(() => {
    let cashTotal = 0;
    let gcashTotal = 0;
    let mayaCardTotal = 0;
    let chargeTotal = 0;
    let netCompleted = 0;
    let voidCount = 0;

    for (let i = 0; i < invoices.length; i++) {
      const inv = invoices[i];
      if (inv.status === 'VOIDED') {
        voidCount += 1;
        continue;
      }
      netCompleted += inv.netAmount;
      if (inv.paymentMethod === 'CASH') cashTotal += inv.netAmount;
      if (inv.paymentMethod === 'GCASH') gcashTotal += inv.netAmount;
      if (inv.paymentMethod === 'MAYA' || inv.paymentMethod === 'CREDIT_CARD')
        mayaCardTotal += inv.netAmount;
      if (inv.paymentMethod === 'CHARGE_ACCOUNT') chargeTotal += inv.netAmount;
    }

    return { cashTotal, gcashTotal, mayaCardTotal, chargeTotal, netCompleted, voidCount };
  }, [invoices]);

  return (
    <div className="flex h-full flex-col bg-slate-950 text-slate-100">
      {/* 1. CLEAN TOP FILTER STRIP */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-800 bg-slate-900/70 px-4 py-2.5 shrink-0">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          {/* Sub-view Toggle */}
          <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-0.5">
            <button
              type="button"
              onClick={() => setSubView('invoices')}
              className={`h-8 rounded-md px-3 text-xs font-medium whitespace-nowrap active:scale-[0.97] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                subView === 'invoices'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Sales receipts
            </button>
            <button
              type="button"
              onClick={() => setSubView('ar')}
              className={`h-8 rounded-md px-3 text-xs font-medium whitespace-nowrap active:scale-[0.97] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                subView === 'ar'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Customer credit ({chargeAccounts.length})
            </button>
          </div>

          {subView === 'invoices' && (
            <>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={siSearch}
                  onChange={(e) => setSiSearch(e.target.value)}
                  placeholder="Search receipt #, customer, cashier..."
                  className="h-9 w-full rounded-lg border border-slate-800 bg-slate-950 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-hidden"
                />
              </div>

              <select
                aria-label="Filter by payment method"
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value)}
                className="h-9 rounded-lg border border-slate-800 bg-slate-950 px-3 text-xs font-medium text-slate-100 focus:border-amber-500 focus:outline-hidden cursor-pointer"
              >
                <option value="ALL">All payments</option>
                <option value="CASH">Cash</option>
                <option value="GCASH">GCash</option>
                <option value="MAYA">Maya</option>
                <option value="CREDIT_CARD">Card</option>
                <option value="CHARGE_ACCOUNT">Customer credit</option>
              </select>

              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'COMPLETED' | 'VOIDED')}
                className="h-9 rounded-lg border border-slate-800 bg-slate-950 px-3 text-xs font-medium text-slate-100 focus:border-amber-500 focus:outline-hidden cursor-pointer"
              >
                <option value="ALL">All statuses</option>
                <option value="COMPLETED">Completed</option>
                <option value="VOIDED">Voided</option>
              </select>
            </>
          )}
        </div>
      </div>

      {/* 2. FULL-HEIGHT TABLE AREA */}
      <div className="flex-1 overflow-auto bg-slate-950">
        {subView === 'invoices' ? (
          filteredInvoices.length === 0 ? (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-2 p-8 text-center">
              <h3 className="text-sm font-semibold text-white">No matching sales receipts</h3>
              <p className="max-w-sm text-xs text-slate-400">
                {siSearch.trim() || paymentFilter !== 'ALL' || statusFilter !== 'ALL'
                  ? 'Try resetting the search or payment filters above.'
                  : 'Completed sales from the Cashier Register will appear here automatically.'}
              </p>
            </div>
          ) : (
          <table className="w-full border-collapse text-left text-[13px]">
            <thead className="sticky top-0 z-10 border-b border-slate-800 bg-slate-900/95 text-xs font-semibold text-slate-400 backdrop-blur-xs">
              <tr>
                <th className="px-3 py-2.5">Receipt &amp; date</th>
                <th className="px-3 py-2.5">Customer</th>
                <th className="px-3 py-2.5">Cashier</th>
                <th className="px-3 py-2.5">Payment</th>
                <th className="hidden xl:table-cell px-3 py-2.5 text-right">Subtotal</th>
                <th className="px-3 py-2.5 text-right">Discount</th>
                <th className="hidden xl:table-cell px-3 py-2.5 text-right">12% VAT</th>
                <th className="px-3 py-2.5 text-right">Total</th>
                <th className="px-3 py-2.5 text-center">Status</th>
                <th className="px-3 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredInvoices.map((inv) => (
                <tr
                  key={inv.id}
                  onClick={() => setSelectedInvoice(inv)}
                  className="hover:bg-slate-900/80 transition-colors cursor-pointer"
                >
                  <td className="px-3 py-2.5 font-mono text-xs whitespace-nowrap">
                    <div className="font-semibold text-white">{inv.siNumber}</div>
                    <div className="text-xs text-slate-400">{inv.createdAt}</div>
                  </td>
                  <td className="px-3 py-2.5 min-w-[200px] max-w-[280px]">
                    <div className="font-medium text-white">{inv.customerName}</div>
                    {inv.scPwdId && (
                      <div className="mt-0.5 text-xs text-slate-400">
                        {inv.discountType} ID: <span className="font-mono">{inv.scPwdId}</span>
                      </div>
                    )}
                    {inv.voidReason && (() => {
                      const isReturnNote = /\[(PARTIAL )?RETURN/i.test(inv.voidReason);
                      const cleanNote = inv.voidReason.replace(/^\[(PARTIAL )?RETURN\s*·\s*[^\]]+\]\s*/i, '');
                      return (
                        <div
                          title={`${inv.voidReason}${inv.supervisorVoidBy ? ` · Approved by ${inv.supervisorVoidBy}` : ''}`}
                          className={`mt-1 text-[11px] leading-snug line-clamp-2 ${
                            isReturnNote ? 'text-amber-700 dark:text-amber-300' : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          <span className="font-semibold">{isReturnNote ? 'Return:' : 'Void:'}</span>{' '}
                          {cleanNote}
                          {inv.supervisorVoidBy ? ` · ${inv.supervisorVoidBy}` : ''}
                        </div>
                      );
                    })()}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-xs text-slate-300 whitespace-nowrap">{inv.cashierName}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <span className="rounded-md bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-300">
                      {inv.paymentMethod === 'CHARGE_ACCOUNT'
                        ? 'Credit'
                        : inv.paymentMethod === 'CREDIT_CARD'
                          ? 'Card'
                          : inv.paymentMethod === 'GCASH'
                            ? 'GCash'
                            : inv.paymentMethod === 'MAYA'
                              ? 'Maya'
                              : 'Cash'}
                    </span>
                    {inv.paymentRef && (
                      <span className="ml-1.5 font-mono text-xs text-slate-500">
                        {inv.paymentRef}
                      </span>
                    )}
                  </td>
                  <td className="hidden xl:table-cell px-3 py-2.5 text-right font-mono text-xs text-slate-300 whitespace-nowrap">
                    ₱{inv.grossAmount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-xs text-slate-400 whitespace-nowrap">
                    {inv.discountAmount > 0 ? `-₱${inv.discountAmount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'}
                  </td>
                  <td className="hidden xl:table-cell px-3 py-2.5 text-right font-mono text-xs text-slate-400 whitespace-nowrap">
                    ₱{inv.vatAmount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold text-white whitespace-nowrap">
                    ₱{inv.netAmount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="px-3 py-2.5 text-center whitespace-nowrap">
                    <span
                      className={`inline-flex rounded-md px-2 py-0.5 text-xs font-semibold ${
                        inv.status === 'COMPLETED'
                          ? inv.voidReason && /\[PARTIAL RETURN/i.test(inv.voidReason)
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'bg-emerald-500/10 text-emerald-400'
                          : inv.status === 'RETURNED'
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'bg-red-500/15 text-red-400'
                      }`}
                    >
                      {inv.status === 'COMPLETED'
                        ? inv.voidReason && /\[PARTIAL RETURN/i.test(inv.voidReason)
                          ? 'Partial return'
                          : 'Completed'
                        : inv.status === 'RETURNED'
                          ? 'Returned'
                          : 'Voided'}
                    </span>
                  </td>
                  <td
                    className="px-3 py-2.5 text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedInvoice(inv)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-800 bg-slate-900 px-2.5 text-xs font-medium text-slate-300 hover:border-slate-700 hover:text-white active:scale-[0.97] cursor-pointer whitespace-nowrap"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Receipt</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          )
        ) : chargeAccounts.length === 0 ? (
          <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-2 p-8 text-center">
            <h3 className="text-sm font-semibold text-white">No customer credit accounts yet</h3>
            <p className="max-w-sm text-xs text-slate-400">
              Wholesale buyers with unpaid credit balances will appear here so you can record payments.
            </p>
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-[13px]">
            <thead className="sticky top-0 z-10 border-b border-slate-800 bg-slate-900/95 text-xs font-semibold text-slate-400 backdrop-blur-xs">
              <tr>
                <th className="px-3 py-2.5">Account</th>
                <th className="px-3 py-2.5">Customer / Business</th>
                <th className="px-3 py-2.5">Contact</th>
                <th className="px-3 py-2.5 text-right">Credit limit</th>
                <th className="px-3 py-2.5 text-right">Current (0–15d)</th>
                <th className="px-3 py-2.5 text-right">30 days</th>
                <th className="px-3 py-2.5 text-right">60+ days</th>
                <th className="px-3 py-2.5 text-right">Total unpaid</th>
                <th className="px-3 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {chargeAccounts.map((acc) => {
                const totalBal =
                  acc.current0to15 + acc.days30 + acc.days60 + acc.days90Plus;
                return (
                  <tr key={acc.id} className="hover:bg-slate-900/80 transition-colors">
                    <td className="px-3 py-2.5 font-mono text-xs text-slate-300">{acc.accountCode}</td>
                    <td className="px-3 py-2.5 font-medium text-white">{acc.companyName}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-400">
                      {acc.contactPerson} ({acc.phone})
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-xs text-slate-400">
                      ₱{acc.creditLimit.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-xs text-slate-300">
                      ₱{acc.current0to15.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-xs text-slate-300">
                      ₱{acc.days30.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-xs text-amber-400">
                      ₱{(acc.days60 + acc.days90Plus).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold text-white">
                      ₱{totalBal.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setPayingAccount(acc)}
                        className="inline-flex h-8 items-center rounded-md border border-slate-700 bg-slate-800 px-3 text-xs font-medium text-slate-200 hover:bg-slate-700 active:scale-[0.97] cursor-pointer whitespace-nowrap"
                      >
                        Record payment
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* 3. STICKY BOTTOM SUMMARY STRIP */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-slate-800 bg-slate-900 px-4 py-2.5 text-xs shrink-0">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono">
          <span>
            Cash: <strong className="text-white">₱{paymentSummary.cashTotal.toLocaleString('en-PH', { minimumFractionDigits: 2 })}</strong>
          </span>
          <span className="hidden sm:inline text-slate-700">·</span>
          <span>
            GCash: <strong className="text-white">₱{paymentSummary.gcashTotal.toLocaleString('en-PH', { minimumFractionDigits: 2 })}</strong>
          </span>
          <span className="hidden sm:inline text-slate-700">·</span>
          <span>
            Maya/Card: <strong className="text-white">₱{paymentSummary.mayaCardTotal.toLocaleString('en-PH', { minimumFractionDigits: 2 })}</strong>
          </span>
          <span className="hidden sm:inline text-slate-700">·</span>
          <span>
            Credit: <strong className="text-white">₱{paymentSummary.chargeTotal.toLocaleString('en-PH', { minimumFractionDigits: 2 })}</strong>
          </span>
        </div>

        <div className="flex items-center gap-3 font-mono">
          <span className="text-slate-400">Voided: {paymentSummary.voidCount}</span>
          <span className="text-slate-700">|</span>
          <span>
            Net sales:{' '}
            <strong className="text-emerald-400">
              ₱{paymentSummary.netCompleted.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
            </strong>
          </span>
        </div>
      </div>

      {/* 4. MODAL: THERMAL RECEIPT REPRINT */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs print:static print:bg-white print:p-0">
          <div id="printable-receipt" className="w-full max-w-md overflow-hidden rounded-lg border border-slate-700 bg-white text-slate-900 shadow-2xl print:max-w-[76mm] print:border-none print:shadow-none print:p-0">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-slate-900 print:hidden">
              <span className="font-mono text-xs font-semibold">
                Official Receipt Reprint • SI#{selectedInvoice.siNumber}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                >
                  Print
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedInvoice(null)}
                  className="text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="p-5 font-mono text-xs space-y-2">
              <div className="text-center">
                <div className="font-bold text-sm">PASARABU RETAIL &amp; WHOLESALE</div>
                <div className="text-[11px] text-slate-600">{branchName}</div>
                <div className="text-[10px] text-slate-500">
                  TIN: {branchTin} • MIN: {branchMin}
                </div>
              </div>
              <div className="border-y border-dashed border-slate-400 py-1.5 text-[11px]">
                <div>SI #: {selectedInvoice.siNumber}</div>
                <div>DATE: {selectedInvoice.createdAt}</div>
                <div>CASHIER: {selectedInvoice.cashierName}</div>
                <div>CUSTOMER: {selectedInvoice.customerName}</div>
              </div>
              <div className="space-y-1 py-1">
                {selectedInvoice.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between text-[11px]">
                    <span>
                      {item.qty} {item.uom} {item.itemName}
                    </span>
                    <span className="font-semibold">
                      ₱{item.lineTotal.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                ))}
              </div>
              <div className="border-t border-dashed border-slate-400 pt-2 space-y-0.5 text-[11px]">
                <div className="flex justify-between">
                  <span>GROSS AMOUNT</span>
                  <span>₱{selectedInvoice.grossAmount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </div>
                {selectedInvoice.discountAmount > 0 && (
                  <div className="flex justify-between">
                    <span>DISCOUNT ({selectedInvoice.discountType})</span>
                    <span>-₱{selectedInvoice.discountAmount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-sm pt-1">
                  <span>TOTAL PAID ({selectedInvoice.paymentMethod})</span>
                  <span>₱{selectedInvoice.netAmount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. MODAL: POST AR PAYMENT */}
      {payingAccount && onRecordPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-lg border border-slate-800 bg-slate-900 p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-semibold text-white">Post AR Payment</h3>
              <button
                type="button"
                onClick={() => setPayingAccount(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const amt = Number(paymentAmount);
                if (amt > 0) {
                  onRecordPayment(payingAccount.id, amt);
                }
                setPayingAccount(null);
              }}
              className="space-y-3"
            >
              <div className="text-slate-300 font-medium">{payingAccount.companyName}</div>
              <div>
                <label className="mb-1 block text-slate-400">Payment Amount (₱)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayingAccount(null)}
                  className="rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-amber-600 px-3.5 py-1.5 font-semibold text-white hover:bg-amber-500"
                >
                  Apply Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
