'use client';

import React, { useMemo, useState } from 'react';
import { Ban, CheckCircle2, Lock, Printer, Search, X, FileWarning, RotateCcw } from 'lucide-react';
import type { BranchInfo, SalesInvoiceRecord } from '../lib/pasarabu-data';
import { VoidSummaryReport } from '../components/reports/VoidSummaryReport';
import { printHtmlDocument } from '../lib/print-slip';

function fmt(n: number): string {
  return n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const PRESET_VOID_REASONS = [
  'Wrong product scanned',
  'Wrong quantity entered',
  'Customer changed mind',
  'Wrong payment method',
  'Duplicate transaction'
];

const PRESET_RETURN_REASONS = [
  'Damaged / Crushed packaging',
  'Spoiled / Near expiry',
  'Wrong flavor / Exchange',
  'Customer changed mind',
  'Defective item'
];

interface VoidSettledModalProps {
  invoices: SalesInvoiceRecord[];
  branch: BranchInfo;
  currentShiftId: string | null;
  cashierUsername: string;
  isAdminOrManager: boolean;
  initialTab?: 'void' | 'return' | 'summary';
  onVoidSuccess: () => Promise<void>;
  onClose: () => void;
}

export function VoidSettledModal({
  invoices,
  branch,
  currentShiftId,
  cashierUsername,
  isAdminOrManager,
  initialTab = 'void',
  onVoidSuccess,
  onClose
}: VoidSettledModalProps) {
  const [tab, setTab] = useState<'void' | 'return' | 'summary'>(initialTab);
  const [search, setSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<SalesInvoiceRecord | null>(null);
  const [reason, setReason] = useState('');
  const [returnCondition, setReturnCondition] = useState<'GOOD_RESTOCK' | 'DAMAGED_NO_RESTOCK'>('GOOD_RESTOCK');
  const [returnQtyMap, setReturnQtyMap] = useState<Record<string, number>>({});
  const [supervisorPassword, setSupervisorPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [completedSlip, setCompletedSlip] = useState<{
    kind: 'VOID' | 'RETURN';
    condition?: 'GOOD_RESTOCK' | 'DAMAGED_NO_RESTOCK';
    order: SalesInvoiceRecord;
    returnedItems?: { description: string; qty: number; lineTotal: number }[];
    refundAmount: number;
    reason: string;
    approvedBy: string;
    processedAt: string;
  } | null>(null);

  const todayManila = useMemo(
    () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }),
    []
  );

  // Eligible settled transactions:
  // - Void tab: same-day / current open shift for cashiers (BIR rule)
  // - Return tab: any COMPLETED receipt (today OR previous days, even after Z-Reading)
  const eligibleSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices
      .filter((inv) => inv.status === 'COMPLETED')
      .filter((inv) => {
        if (tab === 'return' || isAdminOrManager) return true;
        if (currentShiftId && inv.shiftId) return inv.shiftId === currentShiftId && inv.dateOnly === todayManila;
        return inv.dateOnly === todayManila;
      })
      .filter((inv) => {
        if (!q) return true;
        return (
          inv.siNumber.toLowerCase().includes(q) ||
          inv.customerName.toLowerCase().includes(q) ||
          inv.items.some((i) => i.itemName.toLowerCase().includes(q))
        );
      });
  }, [invoices, tab, isAdminOrManager, currentShiftId, todayManila, search]);

  const handleSwitchTab = (next: 'void' | 'return' | 'summary') => {
    setTab(next);
    setSelectedOrder(null);
    setReturnQtyMap({});
    setReason('');
    setSupervisorPassword('');
    setError('');
  };

  const handleSelectOrder = (inv: SalesInvoiceRecord) => {
    setSelectedOrder(inv);
    setError('');
    // Default return qty map: 0 for multi-item receipts so cashier picks exact items, or full qty if single-item
    const initial: Record<string, number> = {};
    for (const item of inv.items) {
      const key = item.productId || item.barcode;
      initial[key] = inv.items.length === 1 ? item.qty : 0;
    }
    setReturnQtyMap(initial);
  };

  const selectedReturnSummary = useMemo(() => {
    if (!selectedOrder) return { items: [], refundAmount: 0, totalSelectedQty: 0 };
    const items: { productId: string; description: string; qty: number; lineTotal: number }[] = [];
    let returnedGross = 0;
    let totalSelectedQty = 0;
    for (const item of selectedOrder.items) {
      const key = item.productId || item.barcode;
      const qty = Math.min(item.qty, Math.max(0, returnQtyMap[key] ?? 0));
      if (qty > 0) {
        const lineTotal = Math.round(item.unitPrice * qty * 100) / 100;
        items.push({ productId: key, description: item.itemName, qty, lineTotal });
        returnedGross += lineTotal;
        totalSelectedQty += qty;
      }
    }
    const isAll =
      items.length === selectedOrder.items.length &&
      selectedOrder.items.every((i) => (returnQtyMap[i.productId || i.barcode] ?? 0) >= i.qty);
    const refundAmount = isAll
      ? selectedOrder.netAmount
      : selectedOrder.grossAmount > 0
        ? Math.round((returnedGross / selectedOrder.grossAmount) * selectedOrder.netAmount * 100) / 100
        : Math.round(returnedGross * 100) / 100;
    return { items, refundAmount, totalSelectedQty };
  }, [selectedOrder, returnQtyMap]);

  const handleConfirmAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    const isReturn = tab === 'return';
    if (isReturn && selectedReturnSummary.items.length === 0) {
      setError('Select at least one item and quantity to return.');
      return;
    }
    if (!reason.trim()) {
      setError(`Please select or enter a ${isReturn ? 'return' : 'void'} reason.`);
      return;
    }
    if (!supervisorPassword) {
      setError('Supervisor password is required.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const endpoint = isReturn
        ? `/api/operations/orders/${encodeURIComponent(selectedOrder.id)}/return`
        : `/api/operations/orders/${encodeURIComponent(selectedOrder.id)}/void`;

      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          reason: reason.trim(),
          ...(isReturn
            ? {
                condition: returnCondition,
                returnItems: selectedReturnSummary.items.map((i) => ({
                  productId: i.productId,
                  qty: i.qty
                }))
              }
            : {}),
          supervisorPassword
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Failed to process ${isReturn ? 'return' : 'void'}.`);

      setCompletedSlip({
        kind: isReturn ? 'RETURN' : 'VOID',
        condition: isReturn ? returnCondition : undefined,
        order: selectedOrder,
        returnedItems: isReturn ? selectedReturnSummary.items : undefined,
        refundAmount: isReturn
          ? Number(data.refundAmount ?? selectedReturnSummary.refundAmount)
          : selectedOrder.netAmount,
        reason: reason.trim(),
        approvedBy: data.approvedBy || 'Branch Supervisor',
        processedAt: new Date(data.returnedAt || data.voidedAt || Date.now()).toLocaleString('en-PH', {
          timeZone: 'Asia/Manila'
        })
      });
      setSelectedOrder(null);
      setReturnQtyMap({});
      setReason('');
      setSupervisorPassword('');
      await onVoidSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process transaction.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrintSlip = () => {
    if (!completedSlip) return;
    const { order, kind, condition } = completedSlip;
    const isReturn = kind === 'RETURN';
    const stockLine =
      !isReturn || condition === 'GOOD_RESTOCK'
        ? 'Stock automatically restored to sellable branch inventory.'
        : 'Marked DAMAGED / SPOILED — NOT added back to sellable stock.';

    const slipItems =
      isReturn && completedSlip.returnedItems
        ? completedSlip.returnedItems
        : order.items.map((i) => ({ description: i.itemName, qty: i.qty, lineTotal: i.lineTotal }));

    printHtmlDocument(
      `${isReturn ? 'RETURN SLIP' : 'VOID SLIP'} ${order.siNumber}`,
      `
      <h2>${branch.name}</h2>
      <p class="small">TIN: ${branch.tinNo} · MIN: ${branch.minNo}</p>
      <hr class="dash"/>
      <p class="b">*** ${isReturn ? 'CUSTOMER RETURN / REFUND SLIP' : 'SETTLED TRANSACTION VOID SLIP'} ***</p>
      <p>Original SI#: ${order.siNumber}</p>
      <p>Sale Time: ${order.createdAt}</p>
      <p>${isReturn ? 'Returned At' : 'Voided At'}: ${completedSlip.processedAt}</p>
      <p>Cashier: ${order.cashierName}</p>
      <p>Approved By: ${completedSlip.approvedBy}</p>
      ${isReturn ? `<p class="b">Condition: ${condition === 'GOOD_RESTOCK' ? 'GOOD (RESTOCKED)' : 'DAMAGED (NO RESTOCK)'}</p>` : ''}
      <p>Reason: ${completedSlip.reason}</p>
      <hr class="dash"/>
      <table>
        ${slipItems
          .map(
            (i) =>
              `<tr><td>${i.qty}x ${i.description}</td><td class="r">-${fmt(i.lineTotal)}</td></tr>`
          )
          .join('')}
      </table>
      <hr class="solid"/>
      <table>
        <tr class="big"><td>${isReturn ? 'REFUNDED' : 'VOIDED'} TOTAL (${order.paymentMethod})</td><td class="r">-₱${fmt(completedSlip.refundAmount)}</td></tr>
      </table>
      <p class="small" style="margin-top:10px">${stockLine}</p>
      <hr class="dash"/>
      <p style="margin-top:14px">Cashier: _____________________</p>
      <p style="margin-top:14px">Supervisor: __________________</p>
      ${isReturn ? '<p style="margin-top:14px">Customer: ____________________</p>' : ''}
      `,
      'receipt'
    );
  };

  const isReturnTab = tab === 'return';
  const presets = isReturnTab ? PRESET_RETURN_REASONS : PRESET_VOID_REASONS;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-5xl rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-3.5 bg-slate-50 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            {isReturnTab ? (
              <RotateCcw className="h-5 w-5 text-amber-500" />
            ) : (
              <Ban className="h-5 w-5 text-rose-500" />
            )}
            <div>
              <h2 className="text-sm font-bold">Settled Transaction Void, Customer Return &amp; Summary</h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Void same-shift receipts, process customer returns (restock vs. damaged/bad order), or view void report
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Subtabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 px-5 py-2.5 bg-white dark:bg-slate-950">
          <button
            type="button"
            onClick={() => handleSwitchTab('void')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'void'
                ? 'bg-rose-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            Void Settled (Same Shift)
          </button>
          <button
            type="button"
            onClick={() => handleSwitchTab('return')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'return'
                ? 'bg-amber-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            Customer Return / Refund
          </button>
          <button
            type="button"
            onClick={() => handleSwitchTab('summary')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'summary'
                ? 'bg-orange-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            Cashier Void Summary Report
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'summary' ? (
            <VoidSummaryReport
              invoices={invoices}
              branch={branch}
              title="Cashier Void Transactions Summary Report"
              cashierFilter={isAdminOrManager ? null : cashierUsername}
            />
          ) : (
            <div className="space-y-4">
              {completedSlip && (
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
                    <div className="text-xs">
                      <div className="font-bold text-emerald-700 dark:text-emerald-300">
                        {completedSlip.kind === 'RETURN'
                          ? `Return processed for ${completedSlip.order.siNumber} (${
                              completedSlip.condition === 'GOOD_RESTOCK'
                                ? 'Restocked to shelf'
                                : 'Damaged — NOT restocked'
                            })`
                          : `Receipt ${completedSlip.order.siNumber} voided & stock restored`}
                      </div>
                      <div className="text-slate-600 dark:text-slate-300 mt-0.5">
                        Amount: ₱{fmt(completedSlip.refundAmount)} ({completedSlip.order.paymentMethod}) · Approved by {completedSlip.approvedBy} · Reason: {completedSlip.reason}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handlePrintSlip}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" />{' '}
                    {completedSlip.kind === 'RETURN' ? 'Print Return Slip' : 'Print Void Slip'}
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Left: Eligible settled receipts */}
                <div className="lg:col-span-7 space-y-3">
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={
                        isReturnTab
                          ? 'Search any past or today SI#, customer, or item...'
                          : 'Search today SI#, order #, customer, or item...'
                      }
                      className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                    />
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 max-h-[400px] overflow-y-auto">
                    {eligibleSales.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500">
                        {isReturnTab
                          ? 'No completed receipts found.'
                          : 'No eligible settled receipts found in the current shift today.'}
                      </div>
                    ) : (
                      eligibleSales.map((inv) => {
                        const isSel = selectedOrder?.id === inv.id;
                        return (
                          <button
                            key={inv.id}
                            type="button"
                            onClick={() => handleSelectOrder(inv)}
                            className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition ${
                              isSel
                                ? isReturnTab
                                  ? 'bg-amber-500/10 border-l-4 border-l-amber-500'
                                  : 'bg-rose-500/10 border-l-4 border-l-rose-500'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-900'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                                {inv.siNumber}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {inv.createdAt} · {inv.paymentMethod} · {inv.items.length} item(s)
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                                ₱{fmt(inv.netAmount)}
                              </div>
                              <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                                SETTLED
                              </div>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Right: Void or Return Confirmation Form */}
                <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-4">
                  {!selectedOrder ? (
                    <div className="h-full flex flex-col items-center justify-center text-center py-10 text-xs text-slate-500 gap-2">
                      <FileWarning className="h-8 w-8 text-slate-400" />
                      <p>
                        Select a settled receipt on the left to{' '}
                        {isReturnTab ? 'process a customer return/refund.' : 'void it.'}
                      </p>
                    </div>
                  ) : (
                    <form onSubmit={handleConfirmAction} className="space-y-3">
                      <div className="border-b border-slate-200 dark:border-slate-800 pb-2.5">
                        <div
                          className={`text-[11px] uppercase tracking-wider font-bold ${
                            isReturnTab ? 'text-amber-500' : 'text-rose-500'
                          }`}
                        >
                          {isReturnTab ? 'Selected Receipt to Return' : 'Selected Receipt to Void'}
                        </div>
                        <div className="font-mono text-sm font-bold mt-0.5">{selectedOrder.siNumber}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {selectedOrder.createdAt} · {selectedOrder.paymentMethod} · Total ₱{fmt(selectedOrder.netAmount)}
                        </div>
                        {!isReturnTab ? (
                          <ul className="mt-2 space-y-0.5 text-[11px] text-slate-600 dark:text-slate-300 max-h-24 overflow-y-auto">
                            {selectedOrder.items.map((item, idx) => (
                              <li key={`${item.barcode}-${idx}`} className="flex justify-between">
                                <span className="truncate pr-2">{item.qty}x {item.itemName}</span>
                                <span className="font-mono">₱{fmt(item.lineTotal)}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <div className="mt-2.5 space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                                Select Item(s) &amp; Qty to Return
                              </span>
                              <div className="flex items-center gap-2 text-[11px]">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const all: Record<string, number> = {};
                                    for (const it of selectedOrder.items) {
                                      all[it.productId || it.barcode] = it.qty;
                                    }
                                    setReturnQtyMap(all);
                                  }}
                                  className="text-amber-600 dark:text-amber-400 font-semibold hover:underline cursor-pointer"
                                >
                                  Return All
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setReturnQtyMap({})}
                                  className="text-slate-500 hover:underline cursor-pointer"
                                >
                                  Clear
                                </button>
                              </div>
                            </div>
                            <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
                              {selectedOrder.items.map((item, idx) => {
                                const key = item.productId || item.barcode;
                                const cur = returnQtyMap[key] ?? 0;
                                return (
                                  <div
                                    key={`${key}-${idx}`}
                                    className={`flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-[11px] ${
                                      cur > 0
                                        ? 'border-amber-500/50 bg-amber-500/10'
                                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950'
                                    }`}
                                  >
                                    <div className="min-w-0 flex-1">
                                      <div className="font-medium truncate">{item.itemName}</div>
                                      <div className="font-mono text-[10px] text-slate-500">
                                        Bought {item.qty} × ₱{fmt(item.unitPrice)}
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setReturnQtyMap((prev) => ({
                                            ...prev,
                                            [key]: Math.max(0, (prev[key] ?? 0) - 1)
                                          }))
                                        }
                                        className="h-6 w-6 rounded border border-slate-300 dark:border-slate-700 font-bold cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800"
                                      >
                                        −
                                      </button>
                                      <span className="w-7 text-center font-mono font-bold">
                                        {cur}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setReturnQtyMap((prev) => ({
                                            ...prev,
                                            [key]: Math.min(item.qty, (prev[key] ?? 0) + 1)
                                          }))
                                        }
                                        className="h-6 w-6 rounded border border-slate-300 dark:border-slate-700 font-bold cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800"
                                      >
                                        +
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                            <div className="flex items-center justify-between rounded-lg bg-amber-500/15 px-2.5 py-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                              <span>Refund Total ({selectedReturnSummary.totalSelectedQty} item/s)</span>
                              <span className="font-mono">₱{fmt(selectedReturnSummary.refundAmount)}</span>
                            </div>
                          </div>
                        )}
                      </div>

                      {isReturnTab && (
                        <div className="space-y-1.5">
                          <label className="block text-xs font-semibold">Returned Item Condition *</label>
                          <div className="grid grid-cols-1 gap-1.5">
                            <button
                              type="button"
                              onClick={() => setReturnCondition('GOOD_RESTOCK')}
                              className={`text-left px-3 py-2 rounded-lg border text-xs cursor-pointer ${
                                returnCondition === 'GOOD_RESTOCK'
                                  ? 'border-emerald-500 bg-emerald-500/15 font-semibold text-emerald-700 dark:text-emerald-300'
                                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950'
                              }`}
                            >
                              Good Condition — Restock back to sellable shelf
                            </button>
                            <button
                              type="button"
                              onClick={() => setReturnCondition('DAMAGED_NO_RESTOCK')}
                              className={`text-left px-3 py-2 rounded-lg border text-xs cursor-pointer ${
                                returnCondition === 'DAMAGED_NO_RESTOCK'
                                  ? 'border-rose-500 bg-rose-500/15 font-semibold text-rose-700 dark:text-rose-300'
                                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950'
                              }`}
                            >
                              Damaged / Spoiled — Do NOT add back to sellable stock
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold">
                          {isReturnTab ? 'Return Reason *' : 'Void Reason *'}
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          {presets.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setReason(preset)}
                              className={`px-2 py-1 rounded text-[11px] border cursor-pointer ${
                                reason === preset
                                  ? isReturnTab
                                    ? 'bg-amber-600 text-white border-amber-600'
                                    : 'bg-rose-600 text-white border-rose-600'
                                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950'
                              }`}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          required
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                          placeholder={
                            isReturnTab
                              ? 'Enter or customize return reason...'
                              : 'Enter or customize void reason...'
                          }
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="flex items-center gap-1.5 text-xs font-semibold">
                          <Lock className="h-3.5 w-3.5 text-amber-500" />
                          Supervisor Password *
                        </label>
                        <input
                          type="password"
                          required
                          autoComplete="off"
                          placeholder="Manager / Admin / Supervisor password"
                          value={supervisorPassword}
                          onChange={(e) => setSupervisorPassword(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                        />
                      </div>

                      {error && (
                        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
                          {error}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={submitting}
                        className={`w-full rounded-lg py-2.5 text-xs font-bold uppercase tracking-wider text-white disabled:opacity-60 cursor-pointer ${
                          isReturnTab
                            ? 'bg-amber-600 hover:bg-amber-500'
                            : 'bg-rose-600 hover:bg-rose-500'
                        }`}
                      >
                        {submitting
                          ? 'Processing...'
                          : isReturnTab
                            ? returnCondition === 'GOOD_RESTOCK'
                              ? 'Confirm Return & Restock'
                              : 'Confirm Return (Damaged · No Restock)'
                            : 'Confirm Void & Restore Stock'}
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
