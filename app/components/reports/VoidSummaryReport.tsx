'use client';

import React, { useMemo, useState } from 'react';
import { Printer, Search, Ban } from 'lucide-react';
import type { BranchInfo, SalesInvoiceRecord } from '../../lib/pasarabu-data';
import { cents, money } from '../../lib/reporting';
import { printHtmlDocument } from '../../lib/print-slip';

interface VoidSummaryReportProps {
  id?: string;
  invoices: SalesInvoiceRecord[];
  branch: BranchInfo;
  title?: string;
  cashierFilter?: string | null;
}

export function VoidSummaryReport({
  id = 'report-void-summary',
  invoices,
  branch,
  title = 'Void Transactions Summary Report',
  cashierFilter = null
}: VoidSummaryReportProps) {
  const [search, setSearch] = useState('');

  const scopedInvoices = useMemo(() => {
    if (!cashierFilter) return invoices;
    return invoices.filter((inv) => inv.cashierName.toLowerCase() === cashierFilter.toLowerCase());
  }, [invoices, cashierFilter]);

  const voided = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedInvoices
      .filter((inv) => inv.status === 'VOIDED')
      .filter((inv) => {
        if (!q) return true;
        return (
          inv.siNumber.toLowerCase().includes(q) ||
          inv.cashierName.toLowerCase().includes(q) ||
          (inv.supervisorVoidBy || '').toLowerCase().includes(q) ||
          (inv.voidReason || '').toLowerCase().includes(q) ||
          inv.items.some((i) => i.itemName.toLowerCase().includes(q))
        );
      });
  }, [scopedInvoices, search]);

  const totalVoidedAmount = useMemo(
    () => voided.reduce((sum, inv) => sum + cents(inv.netAmount), 0) / 100,
    [voided]
  );

  const completedGross = useMemo(
    () =>
      scopedInvoices
        .filter((inv) => inv.status === 'COMPLETED')
        .reduce((sum, inv) => sum + cents(inv.netAmount), 0) / 100,
    [scopedInvoices]
  );

  const voidRatePct =
    completedGross + totalVoidedAmount > 0
      ? (totalVoidedAmount / (completedGross + totalVoidedAmount)) * 100
      : 0;

  const handlePrint = () => {
    const rowsHtml = voided
      .map(
        (v) => `<tr>
          <td>${v.siNumber}</td>
          <td>${v.createdAt}</td>
          <td>${v.voidedAt || '—'}</td>
          <td>${v.cashierName}</td>
          <td>${v.supervisorVoidBy || 'Supervisor'}</td>
          <td>${v.paymentMethod}</td>
          <td>${v.voidReason || '—'}</td>
          <td class="r">${money(v.netAmount)}</td>
        </tr>`
      )
      .join('');

    printHtmlDocument(
      title,
      `
      <h1>${title}</h1>
      <p>${branch.name} · TIN ${branch.tinNo} · Register ${branch.registerNo}</p>
      <p>Void Count: <strong>${voided.length}</strong> · Total Voided Amount: <strong>${money(totalVoidedAmount)}</strong> · Void Rate: <strong>${voidRatePct.toFixed(2)}%</strong></p>
      <table>
        <thead><tr>
          <th>SI / Order #</th><th>Original Time</th><th>Voided Time</th><th>Cashier</th><th>Approved By</th><th>Method</th><th>Reason</th><th class="r">Amount</th>
        </tr></thead>
        <tbody>${rowsHtml || '<tr><td colspan="8" style="text-align:center">No voided transactions in this period.</td></tr>'}</tbody>
      </table>
      `,
      'report'
    );
  };

  return (
    <section id={id} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Ban className="h-4 w-4 text-rose-500" />
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">{title}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {branch.name} · Settled transactions voided with supervisor approval and automatic stock restoration
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SI#, cashier, reason..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 w-56"
            />
          </div>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" /> Print Report
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Total Voided Transactions
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-rose-600 dark:text-rose-400">
            {voided.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Total Voided Amount
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-slate-100">
            {money(totalVoidedAmount)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Void Rate (% of Gross)
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-amber-600 dark:text-amber-400">
            {voidRatePct.toFixed(2)}%
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-[11px] uppercase text-slate-500 dark:text-slate-400">
            <tr>
              <th className="px-3 py-2.5">SI / Order #</th>
              <th className="px-3 py-2.5">Original / Voided Time</th>
              <th className="px-3 py-2.5">Cashier</th>
              <th className="px-3 py-2.5">Approved By</th>
              <th className="px-3 py-2.5">Method</th>
              <th className="px-3 py-2.5">Items</th>
              <th className="px-3 py-2.5">Void Reason</th>
              <th className="px-3 py-2.5 text-right">Voided Amt</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {voided.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                  No voided settled transactions found.
                </td>
              </tr>
            ) : (
              voided.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-3 py-2.5 font-mono font-semibold text-rose-600 dark:text-rose-400">
                    {inv.siNumber}
                  </td>
                  <td className="px-3 py-2.5 text-[11px] text-slate-600 dark:text-slate-300">
                    <div>Sale: {inv.createdAt}</div>
                    {inv.voidedAt && <div className="text-rose-500">Void: {inv.voidedAt}</div>}
                  </td>
                  <td className="px-3 py-2.5 font-medium text-slate-800 dark:text-slate-200">
                    {inv.cashierName}
                  </td>
                  <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">
                    {inv.supervisorVoidBy || 'Branch Supervisor'}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px]">{inv.paymentMethod}</td>
                  <td className="px-3 py-2.5 text-[11px] text-slate-600 dark:text-slate-300 max-w-[200px]">
                    {inv.items.map((i) => `${i.qty}x ${i.itemName}`).join(', ')}
                  </td>
                  <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">
                    {inv.voidReason || '—'}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-bold text-rose-600 dark:text-rose-400">
                    {money(inv.netAmount)}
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
