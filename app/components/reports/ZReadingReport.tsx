'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Lock, Printer, AlertTriangle, RefreshCw } from 'lucide-react';
import type { BranchInfo, SalesInvoiceRecord } from '../../lib/pasarabu-data';
import type { ZReadingRecord, ZReadingsPayload } from '../../lib/shift-types';
import { cents, money } from '../../lib/reporting';
import { printHtmlDocument } from '../../lib/print-slip';
import { buildZReadThermalHtml } from '../../lib/reading-slips';

export function ZReadingReport({
  id,
  invoices,
  branch
}: {
  reading?: 'X' | 'Z';
  id: string;
  invoices: SalesInvoiceRecord[];
  branch: BranchInfo;
}) {
  const [ledger, setLedger] = useState<ZReadingsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [finalizing, setFinalizing] = useState(false);
  const [error, setError] = useState('');
  const [selectedZId, setSelectedZId] = useState<string>('LIVE');

  const fetchLedger = useCallback(async () => {
    if (!branch.id) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/operations/z-readings?branchId=${encodeURIComponent(branch.id)}`, {
        credentials: 'same-origin'
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load Z-Readings.');
      setLedger(data as ZReadingsPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Z-Readings.');
    } finally {
      setLoading(false);
    }
  }, [branch.id]);

  useEffect(() => {
    void fetchLedger();
  }, [fetchLedger]);

  const completed = useMemo(
    () => invoices.filter((sale) => sale.status === 'COMPLETED'),
    [invoices]
  );
  const voided = useMemo(
    () => invoices.filter((sale) => sale.status === 'VOIDED'),
    [invoices]
  );
  const returned = useMemo(
    () => invoices.filter((sale) => sale.status === 'RETURNED'),
    [invoices]
  );

  const liveTotal = (
    field: 'grossAmount' | 'discountAmount' | 'netAmount' | 'vatableSales' | 'vatExemptSales' | 'vatAmount'
  ) => completed.reduce((sum, sale) => sum + cents(sale[field]), 0) / 100;

  const activeZ: ZReadingRecord | null = useMemo(() => {
    if (!ledger || selectedZId === 'LIVE') return null;
    return ledger.zReadings.find((z) => z.id === selectedZId) ?? null;
  }, [ledger, selectedZId]);

  const handleFinalizeToday = async () => {
    if (!branch.id || !ledger) return;
    setError('');
    setFinalizing(true);
    try {
      const res = await fetch('/api/operations/z-readings', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          branchId: branch.id,
          businessDate: ledger.todayBusinessDate
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to finalize Z-Reading.');
      await fetchLedger();
      if (data.zReading?.id) setSelectedZId(data.zReading.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to finalize Z-Reading.');
    } finally {
      setFinalizing(false);
    }
  };

  const rows: [string, string][] = activeZ
    ? [
        ['BIR Z-Reading Counter', `Z-${String(activeZ.zReadingNo).padStart(6, '0')}`],
        ['Business Date', activeZ.businessDate],
        ['Cashier Shifts Included', `${activeZ.shiftCount} closed shift(s)`],
        ['Completed Transactions', String(activeZ.transactionCount)],
        ['Gross Completed Sales', money(activeZ.grossSales)],
        ['Less: Discounts & Relief', money(activeZ.discountTotal)],
        ['Net Completed Sales (Today)', money(activeZ.netSales)],
        ['VATable Sales', money(activeZ.vatableSales)],
        ['12% VAT Amount', money(activeZ.vatAmount)],
        ['VAT-Exempt / Non-VAT Sales', money(activeZ.vatExemptSales)],
        ['Voided Transactions', `${activeZ.voidCount} (${money(activeZ.voidTotal)})`],
        ['Returned Transactions', `${activeZ.returnCount} (${money(activeZ.returnTotal)})`],
        ['Beginning SI / Order #', activeZ.firstSiNumber ?? 'None'],
        ['Ending SI / Order #', activeZ.lastSiNumber ?? 'None'],
        ['Previous Accumulated Grand Total', money(activeZ.previousGrandTotal)],
        ['New Accumulated Grand Total', money(activeZ.newGrandTotal)],
        ['Total Shift Cash Variance', money(activeZ.cashVarianceTotal)],
        ['Finalized By', activeZ.generatedBy]
      ]
    : [
        ['Next BIR Z-Counter', ledger ? `Z-${String(ledger.nextZReadingNo).padStart(6, '0')} (Preview)` : 'Loading…'],
        ['Gross Completed Sales', money(liveTotal('grossAmount'))],
        ['Less: Discounts & Relief', money(liveTotal('discountAmount'))],
        ['Net Completed Sales', money(liveTotal('netAmount'))],
        ['VATable Sales', money(liveTotal('vatableSales'))],
        ['12% VAT Amount', money(liveTotal('vatAmount'))],
        ['VAT-Exempt / Non-VAT Sales', money(liveTotal('vatExemptSales'))],
        ['Void Count', String(voided.length)],
        ['Voided Amount', money(voided.reduce((sum, sale) => sum + cents(sale.netAmount), 0) / 100)],
        ['Return Count', String(returned.length)],
        ['Beginning SI / Order #', invoices.map((sale) => sale.siNumber).sort()[0] ?? 'None'],
        ['Ending SI / Order #', invoices.map((sale) => sale.siNumber).sort().at(-1) ?? 'None'],
        ['Previous Accumulated Grand Total', money(ledger?.lastGrandTotal ?? 0)],
        ['Projected New Grand Total', money((ledger?.lastGrandTotal ?? 0) + liveTotal('netAmount'))],
        ['Register', branch.registerNo]
      ];

  const paymentRows = (['CASH', 'GCASH', 'MAYA', 'CREDIT_CARD', 'CHARGE_ACCOUNT'] as const).map(
    (method) => [
      method,
      activeZ
        ? activeZ.paymentBreakdown[method] ?? 0
        : completed
            .filter((sale) => sale.paymentMethod === method)
            .reduce((sum, sale) => sum + cents(sale.netAmount), 0) / 100
    ] as const
  );

  const handlePrintBirZ = () => {
    const livePaymentBreakdown = {
      CASH: paymentRows.find(([m]) => m === 'CASH')?.[1] ?? 0,
      GCASH: paymentRows.find(([m]) => m === 'GCASH')?.[1] ?? 0,
      MAYA: paymentRows.find(([m]) => m === 'MAYA')?.[1] ?? 0,
      CREDIT_CARD: paymentRows.find(([m]) => m === 'CREDIT_CARD')?.[1] ?? 0,
      CHARGE_ACCOUNT: paymentRows.find(([m]) => m === 'CHARGE_ACCOUNT')?.[1] ?? 0
    };

    const liveItemsCount = completed.reduce(
      (sum, sale) => sum + sale.items.reduce((acc, item) => acc + item.qty, 0),
      0
    );
    const liveRegDisc =
      completed
        .filter((s) => s.discountType === 'REGULAR')
        .reduce((sum, s) => sum + cents(s.discountAmount), 0) / 100;
    const liveScPwdDisc =
      completed
        .filter((s) => s.discountType === 'SENIOR' || s.discountType === 'PWD')
        .reduce((sum, s) => sum + cents(s.discountAmount), 0) / 100;
    const liveScLessVat =
      completed
        .filter((s) => s.discountType === 'SENIOR' || s.discountType === 'PWD')
        .reduce(
          (sum, s) =>
            sum + Math.max(0, cents(s.grossAmount) - cents(s.vatExemptSales) - cents(s.discountAmount)),
          0
        ) / 100;

    const slipHtml = activeZ
      ? buildZReadThermalHtml(branch, {
          zCounterNo: activeZ.zReadingNo,
          resetCounter: 1,
          registerNo: activeZ.registerNo,
          beginBalance: activeZ.previousGrandTotal,
          endingBalance: activeZ.newGrandTotal,
          transactionCount: activeZ.transactionCount,
          firstSiNumber: activeZ.firstSiNumber,
          lastSiNumber: activeZ.lastSiNumber,
          netAmount: activeZ.netSales,
          totalRefund: activeZ.refundTotal ?? activeZ.returnTotal,
          totalReturns: activeZ.returnTotal,
          totalVoid: activeZ.voidTotal,
          totalItems: activeZ.totalItems ?? activeZ.transactionCount,
          regDiscount: activeZ.regDiscAmount ?? 0,
          chargeAmount: activeZ.paymentBreakdown.CHARGE_ACCOUNT ?? 0,
          cashSales: activeZ.paymentBreakdown.CASH ?? 0,
          paymentBreakdown: activeZ.paymentBreakdown,
          scLessVatAmount: activeZ.scLessVatAmount ?? 0,
          scDiscVatExempt: (activeZ.scDiscAmount ?? 0) + (activeZ.pwdDiscAmount ?? 0),
          grossAmount: activeZ.grossSales,
          preparedBy: activeZ.generatedBy,
          timestamp: new Date(activeZ.createdAt)
        })
      : buildZReadThermalHtml(branch, {
          zCounterNo: ledger?.nextZReadingNo ?? 1,
          resetCounter: 1,
          isPreview: true,
          registerNo: branch.registerNo,
          beginBalance: ledger?.lastGrandTotal ?? 0,
          endingBalance: (ledger?.lastGrandTotal ?? 0) + liveTotal('netAmount'),
          transactionCount: completed.length,
          firstSiNumber: invoices.map((sale) => sale.siNumber).sort()[0] ?? null,
          lastSiNumber: invoices.map((sale) => sale.siNumber).sort().at(-1) ?? null,
          netAmount: liveTotal('netAmount'),
          totalRefund: returned.reduce((sum, sale) => sum + cents(sale.netAmount), 0) / 100,
          totalReturns: returned.reduce((sum, sale) => sum + cents(sale.netAmount), 0) / 100,
          totalVoid: voided.reduce((sum, sale) => sum + cents(sale.netAmount), 0) / 100,
          totalItems: liveItemsCount,
          regDiscount: liveRegDisc,
          chargeAmount: livePaymentBreakdown.CHARGE_ACCOUNT,
          cashSales: livePaymentBreakdown.CASH,
          paymentBreakdown: livePaymentBreakdown,
          scLessVatAmount: liveScLessVat,
          scDiscVatExempt: liveScPwdDisc,
          grossAmount: liveTotal('grossAmount')
        });

    printHtmlDocument('ZREAD REPORT', slipHtml, 'receipt');
  };

  return (
    <section id={id} className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2">
            <span>End-of-Day BIR Z-Reading</span>
            {activeZ ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <Lock className="h-3 w-3" /> Finalized Z-{String(activeZ.zReadingNo).padStart(6, '0')}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                Live Preview
              </span>
            )}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {branch.name} · TIN {branch.tinNo} · MIN {branch.minNo} · Permit {branch.permitNo}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchLedger()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            type="button"
            onClick={handlePrintBirZ}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" /> Print BIR Z-Reading
          </button>
          {ledger && !ledger.todayAlreadyFinalized && (
            <button
              type="button"
              disabled={finalizing || ledger.openShiftCount > 0}
              onClick={() => void handleFinalizeToday()}
              title={
                ledger.openShiftCount > 0
                  ? 'All open cashier shifts must be closed with an X-Reading first'
                  : 'Post permanent BIR Z-Reading for today'
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>
                {finalizing
                  ? 'Finalizing...'
                  : `Finalize Today's Z-Reading (${ledger.todayBusinessDate})`}
              </span>
            </button>
          )}
        </div>
      </div>

      {ledger && ledger.openShiftCount > 0 && !ledger.todayAlreadyFinalized && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            <strong>{ledger.openShiftCount} cashier shift(s)</strong> are still OPEN on this branch. Have cashiers post their per-cashier <strong>X-Reading</strong> cut-off before finalizing today&apos;s BIR Z-Reading.
          </span>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-600 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Selector between Live Preview and Finalized Permanent Z-Readings */}
      {ledger && ledger.zReadings.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedZId('LIVE')}
            className={`px-3 py-1 rounded-full text-xs font-medium border cursor-pointer ${
              selectedZId === 'LIVE'
                ? 'bg-orange-600 text-white border-orange-600'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            Live Selection Preview
          </button>
          {ledger.zReadings.slice(0, 10).map((z) => (
            <button
              key={z.id}
              type="button"
              onClick={() => setSelectedZId(z.id)}
              className={`px-3 py-1 rounded-full text-xs font-mono font-medium border cursor-pointer ${
                selectedZId === z.id
                  ? 'bg-orange-600 text-white border-orange-600'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              Z-{String(z.zReadingNo).padStart(4, '0')} · {z.businessDate}
            </button>
          ))}
        </div>
      )}

      <table className="report-table">
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label}>
              <th>{label}</th>
              <td className="font-mono">{value}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 className="font-semibold">Payment Breakdown</h2>
      <table className="report-table">
        <thead>
          <tr>
            <th>Payment Method</th>
            <th>Net Sales</th>
          </tr>
        </thead>
        <tbody>
          {paymentRows.map(([method, amount]) => (
            <tr key={method}>
              <td>{method}</td>
              <td className="font-mono">{money(amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
