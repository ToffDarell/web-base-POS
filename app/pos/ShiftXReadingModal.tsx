'use client';

import React, { useMemo, useState } from 'react';
import { Printer, CheckCircle2, X, ArrowDownCircle, ArrowUpCircle, Banknote } from 'lucide-react';
import {
  computeDenominationTotal,
  DENOMINATION_SPECS,
  emptyDenominations,
  type DenominationCounts,
  type DenominationKey,
  type ShiftSummaryRecord
} from '../lib/shift-types';
import type { BranchInfo } from '../lib/pasarabu-data';
import { printHtmlDocument } from '../lib/print-slip';

function fmt(n: number): string {
  return n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

interface OpeningFundModalProps {
  branch: BranchInfo;
  cashierName: string;
  lastClosingFund?: number | null;
  onOpenShift: (payload: { openingFund: number; denominations?: DenominationCounts }) => Promise<void>;
  onClose?: () => void;
  canDismiss?: boolean;
}

export function OpeningFundModal({
  branch,
  cashierName,
  lastClosingFund = null,
  onOpenShift,
  onClose,
  canDismiss = false
}: OpeningFundModalProps) {
  const [mode, setMode] = useState<'direct' | 'denom'>('direct');
  const [amountInput, setAmountInput] = useState('1000');
  const [denoms, setDenoms] = useState<DenominationCounts>(emptyDenominations);
  const [activeKey, setActiveKey] = useState<DenominationKey>('b100');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const denomTotal = useMemo(() => computeDenominationTotal(denoms), [denoms]);
  const effectiveOpeningFund = mode === 'denom' ? denomTotal : Number(amountInput) || 0;

  const handlePad = (digit: string) => {
    if (mode === 'direct') {
      if (digit === 'C') setAmountInput('');
      else setAmountInput((prev) => (prev === '0' ? digit : `${prev}${digit}`));
    } else {
      setDenoms((prev) => {
        if (digit === 'C') return { ...prev, [activeKey]: 0 };
        const nextStr = `${prev[activeKey] || ''}${digit}`.slice(0, 5);
        return { ...prev, [activeKey]: Number(nextStr) || 0 };
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(effectiveOpeningFund) || effectiveOpeningFund < 0) {
      setError('Enter a valid non-negative Opening Fund.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onOpenShift({
        openingFund: effectiveOpeningFund,
        denominations: mode === 'denom' ? denoms : undefined
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open shift.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl rounded-xl border border-slate-700 bg-slate-950 text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5 bg-slate-900">
          <div className="flex items-center gap-2.5">
            <Banknote className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-sm font-bold tracking-wide uppercase">
                Open Shift · Opening Fund ({cashierName})
              </h2>
              <p className="text-[11px] text-slate-400">
                {branch.name} · {branch.registerNo} — Count starting cash float before ringing sales
              </p>
            </div>
          </div>
          {canDismiss && onClose && (
            <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMode('direct')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                mode === 'direct'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              Direct Amount
            </button>
            <button
              type="button"
              onClick={() => setMode('denom')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                mode === 'denom'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              Count by Denomination
            </button>
          </div>

          {/* Touch Keypad */}
          <div className="grid grid-cols-11 gap-1.5">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'C'].map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => handlePad(k)}
                className={`h-10 rounded-md font-mono text-sm font-bold cursor-pointer active:scale-95 transition ${
                  k === 'C'
                    ? 'bg-rose-600 text-white hover:bg-rose-500'
                    : 'bg-slate-100 text-slate-900 hover:bg-white'
                }`}
              >
                {k}
              </button>
            ))}
          </div>

          {mode === 'direct' ? (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-300">
                Opening Fund (Starting Cash Drawer Float, ₱)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 font-mono text-2xl font-bold text-emerald-400 focus:outline-none focus:border-emerald-500"
              />
              <div className="flex flex-wrap gap-2 pt-1">
                {lastClosingFund != null && lastClosingFund > 0 && (
                  <button
                    type="button"
                    onClick={() => setAmountInput(String(lastClosingFund))}
                    className="px-2.5 py-1 rounded border border-emerald-500/40 bg-emerald-500/15 text-xs font-mono font-semibold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                  >
                    Carry over last closing: ₱{fmt(lastClosingFund)}
                  </button>
                )}
                {[500, 1000, 2000, 3000, 5000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmountInput(String(preset))}
                    className="px-2.5 py-1 rounded border border-slate-700 bg-slate-900 text-xs font-mono text-slate-300 hover:bg-slate-800 cursor-pointer"
                  >
                    ₱{fmt(preset)}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 max-h-64 overflow-y-auto pr-1">
              {DENOMINATION_SPECS.map((spec) => {
                const count = denoms[spec.key];
                const sub = count * spec.value;
                const isSelected = activeKey === spec.key;
                return (
                  <div
                    key={spec.key}
                    onClick={() => setActiveKey(spec.key)}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 cursor-pointer ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-500/10'
                        : 'border-slate-800 bg-slate-900'
                    }`}
                  >
                    <span className="font-mono text-xs font-bold w-14 text-slate-200">{spec.label}</span>
                    <input
                      type="number"
                      min="0"
                      value={count || ''}
                      onFocus={() => setActiveKey(spec.key)}
                      onChange={(e) =>
                        setDenoms((prev) => ({
                          ...prev,
                          [spec.key]: Math.max(0, Math.floor(Number(e.target.value) || 0))
                        }))
                      }
                      className="w-16 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-right font-mono text-xs text-white"
                    />
                    <span className="font-mono text-xs text-emerald-400 w-20 text-right">
                      {fmt(sub)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div className="flex items-center justify-between border-t border-slate-800 pt-3">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Opening Fund Total</div>
              <div className="font-mono text-xl font-bold text-emerald-400">₱{fmt(effectiveOpeningFund)}</div>
            </div>
            <div className="flex items-center gap-2">
              {canDismiss && onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg border border-slate-700 bg-slate-800 text-xs font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-lg bg-emerald-600 text-xs font-bold uppercase tracking-wider text-white hover:bg-emerald-500 disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Opening Shift...' : 'Start Shift & Unlock Register'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ShiftXReadingModalProps {
  shift: ShiftSummaryRecord;
  branch: BranchInfo;
  onRecordCashMovement: (payload: { type: 'CASH_IN' | 'CASH_OUT'; amount: number; reason: string }) => Promise<void>;
  onPostXReading: (payload: { denominations: DenominationCounts; actualCashCount: number; notes?: string }) => Promise<ShiftSummaryRecord>;
  onClose: () => void;
}

export function ShiftXReadingModal({
  shift,
  branch,
  onRecordCashMovement,
  onPostXReading,
  onClose
}: ShiftXReadingModalProps) {
  const [denoms, setDenoms] = useState<DenominationCounts>(() =>
    shift.denominations ? { ...shift.denominations } : emptyDenominations()
  );
  const [activeKey, setActiveKey] = useState<DenominationKey>('b100');
  const [showCashDrawerForm, setShowCashDrawerForm] = useState<'CASH_IN' | 'CASH_OUT' | null>(null);
  const [moveAmount, setMoveAmount] = useState('');
  const [moveReason, setMoveReason] = useState('');
  const [savingMove, setSavingMove] = useState(false);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState('');
  const [postedShift, setPostedShift] = useState<ShiftSummaryRecord | null>(null);

  const displayShift = postedShift ?? shift;
  const totalCashCount = useMemo(() => computeDenominationTotal(denoms), [denoms]);
  const variance = useMemo(
    () => Math.round((totalCashCount - displayShift.expectedCash) * 100) / 100,
    [totalCashCount, displayShift.expectedCash]
  );

  const coins = DENOMINATION_SPECS.filter((d) => d.kind === 'COIN');
  const bills = DENOMINATION_SPECS.filter((d) => d.kind === 'BILL');

  const handlePad = (digit: string) => {
    setDenoms((prev) => {
      if (digit === 'C') return { ...prev, [activeKey]: 0 };
      const nextStr = `${prev[activeKey] || ''}${digit}`.slice(0, 6);
      return { ...prev, [activeKey]: Number(nextStr) || 0 };
    });
  };

  const handleCashMovementSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showCashDrawerForm) return;
    const amt = Number(moveAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError('Enter a valid amount greater than zero.');
      return;
    }
    if (!moveReason.trim()) {
      setError('Enter a reason for the cash movement.');
      return;
    }
    setError('');
    setSavingMove(true);
    try {
      await onRecordCashMovement({
        type: showCashDrawerForm,
        amount: amt,
        reason: moveReason.trim()
      });
      setMoveAmount('');
      setMoveReason('');
      setShowCashDrawerForm(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record cash movement.');
    } finally {
      setSavingMove(false);
    }
  };

  const handlePost = async () => {
    setError('');
    setPosting(true);
    try {
      const closed = await onPostXReading({
        denominations: denoms,
        actualCashCount: totalCashCount
      });
      setPostedShift(closed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to post X-Reading.');
    } finally {
      setPosting(false);
    }
  };

  const handlePrintDenomination = () => {
    const printedAt = new Date().toLocaleString('en-PH', {
      timeZone: 'Asia/Manila',
      month: 'short',
      day: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });

    const slipDenomLabel = (v: number) =>
      v < 1 ? `.${String(Math.round(v * 100)).padStart(2, '0')}` : String(v);

    const denomRows = DENOMINATION_SPECS.map((s) => {
      const qty = denoms[s.key] || 0;
      const sub = qty * s.value;
      return `<tr>
        <td class="qty">${qty.toLocaleString('en-PH')}</td>
        <td class="x">X ${slipDenomLabel(s.value)}</td>
        <td class="r">${fmt(sub)}</td>
      </tr>`;
    }).join('');

    printHtmlDocument(
      'DENOMINATION & X-READING',
      `
      <h2>${branch.name}</h2>
      <h3>DENOMINATION</h3>
      <p>${printedAt}</p>
      <p class="small">Cashier: ${displayShift.cashierName} · ${displayShift.registerNo}</p>
      <hr class="dash"/>
      <table>${denomRows}</table>
      <hr class="solid"/>
      <table>
        <tr class="big"><td>TOTAL:</td><td class="r">${fmt(totalCashCount)}</td></tr>
        <tr class="bold"><td>GCASH:</td><td class="r">${fmt(displayShift.paymentBreakdown.GCASH)}</td></tr>
        <tr class="bold"><td>MAYA:</td><td class="r">${fmt(displayShift.paymentBreakdown.MAYA)}</td></tr>
        <tr class="bold"><td>CARD:</td><td class="r">${fmt(displayShift.paymentBreakdown.CREDIT_CARD)}</td></tr>
        <tr class="bold"><td>CHARGE:</td><td class="r">${fmt(displayShift.paymentBreakdown.CHARGE_ACCOUNT)}</td></tr>
      </table>
      <hr class="dash"/>
      <p class="bold">X-READING CUT-OFF SUMMARY</p>
      <p class="small">X-Reading #: ${displayShift.xReadingNo ? String(displayShift.xReadingNo).padStart(4, '0') : 'INTERIM'}</p>
      <table>
        <tr><td>GROSS AMOUNT:</td><td class="r">${fmt(displayShift.grossSales)}</td></tr>
        <tr><td>DISCOUNTS:</td><td class="r">-${fmt(displayShift.discountTotal)}</td></tr>
        <tr><td class="bold">NET AMOUNT:</td><td class="r bold">${fmt(displayShift.netSales)}</td></tr>
        <tr><td>VATABLE SALES:</td><td class="r">${fmt(displayShift.vatableSales)}</td></tr>
        <tr><td>12% VAT AMOUNT:</td><td class="r">${fmt(displayShift.vatAmount)}</td></tr>
        <tr><td>VAT-EXEMPT SALES:</td><td class="r">${fmt(displayShift.vatExemptSales)}</td></tr>
        <tr><td>TOTAL VOID (${displayShift.voidCount}):</td><td class="r">${fmt(displayShift.voidTotal)}</td></tr>
        <tr><td>TOTAL RETURN (${displayShift.returnCount}):</td><td class="r">${fmt(displayShift.returnTotal)}</td></tr>
      </table>
      <hr class="dash"/>
      <table>
        <tr><td>OPENING FUND:</td><td class="r">${fmt(displayShift.openingFund)}</td></tr>
        <tr><td>CASH SALES:</td><td class="r">${fmt(displayShift.cashSales)}</td></tr>
        <tr><td>T. CASH IN:</td><td class="r">${fmt(displayShift.cashInTotal)}</td></tr>
        <tr><td>T. CASH OUT:</td><td class="r">${fmt(displayShift.cashOutTotal)}</td></tr>
        <tr class="bold"><td>EXPECTED CASH:</td><td class="r">${fmt(displayShift.expectedCash)}</td></tr>
        <tr class="bold"><td>ACTUAL CASH COUNT:</td><td class="r">${fmt(totalCashCount)}</td></tr>
        <tr class="big"><td>VARIANCE:</td><td class="r">${variance > 0 ? `+${fmt(variance)}` : fmt(variance)}</td></tr>
      </table>
      <hr class="solid"/>
      <p class="small">TIN: ${branch.tinNo} · MIN: ${branch.minNo}</p>
      <p class="small">PTU / Permit: ${branch.permitNo}</p>
      <p class="small">PRINTED: ${printedAt}</p>
      <p style="margin-top:14px">Cashier: ______________________</p>
      <p style="margin-top:14px">Supervisor: ___________________</p>
      `,
      'receipt'
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-xs">
      <div className="w-full max-w-5xl rounded-xl border border-slate-700 bg-[#0a0a0c] text-slate-100 shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
        {/* Header bar */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-400" />
            <h2 className="font-mono text-xs sm:text-sm font-bold tracking-wider uppercase text-white">
              XREADING REPORT BY CASHIER ({displayShift.cashierUsername.toUpperCase()})
              {displayShift.xReadingNo ? ` · X#${String(displayShift.xReadingNo).padStart(4, '0')}` : ' · OPEN SHIFT'}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {displayShift.status === 'OPEN' && (
              <>
                <button
                  type="button"
                  onClick={() => setShowCashDrawerForm((prev) => (prev === 'CASH_IN' ? null : 'CASH_IN'))}
                  className="inline-flex items-center gap-1 rounded bg-emerald-700/80 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-600 cursor-pointer"
                >
                  <ArrowDownCircle className="h-3.5 w-3.5" /> Cash In
                </button>
                <button
                  type="button"
                  onClick={() => setShowCashDrawerForm((prev) => (prev === 'CASH_OUT' ? null : 'CASH_OUT'))}
                  className="inline-flex items-center gap-1 rounded bg-amber-700/80 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-600 cursor-pointer"
                >
                  <ArrowUpCircle className="h-3.5 w-3.5" /> Cash Out
                </button>
              </>
            )}
            <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Touch Keypad Bar (1-9, 0, C) */}
        <div className="grid grid-cols-11 gap-1.5 border-b border-slate-800 bg-slate-950 px-4 py-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'C'].map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => handlePad(k)}
              disabled={displayShift.status === 'CLOSED'}
              className={`h-10 sm:h-11 rounded font-mono text-base font-bold cursor-pointer active:scale-95 transition disabled:opacity-50 ${
                k === 'C'
                  ? 'bg-white text-rose-600 border-2 border-rose-500 hover:bg-rose-50'
                  : 'bg-white text-slate-900 hover:bg-slate-200'
              }`}
            >
              {k}
            </button>
          ))}
        </div>

        {/* Inline Cash In / Cash Out form if toggled */}
        {showCashDrawerForm && displayShift.status === 'OPEN' && (
          <form
            onSubmit={handleCashMovementSubmit}
            className="border-b border-slate-800 bg-slate-900/90 px-4 py-3 flex flex-wrap items-center gap-2.5"
          >
            <span className="text-xs font-bold uppercase text-amber-300">
              {showCashDrawerForm === 'CASH_IN' ? 'Record Cash In (+)' : 'Record Cash Out (-)'}:
            </span>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              placeholder="Amount (₱)"
              value={moveAmount}
              onChange={(e) => setMoveAmount(e.target.value)}
              className="w-32 rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
            />
            <input
              type="text"
              required
              placeholder="Reason (e.g. Change fund top-up / Safe drop / Petty cash)"
              value={moveReason}
              onChange={(e) => setMoveReason(e.target.value)}
              className="flex-1 min-w-[200px] rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
            />
            <button
              type="submit"
              disabled={savingMove}
              className="rounded bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60 cursor-pointer"
            >
              {savingMove ? 'Saving...' : 'Save'}
            </button>
            <button
              type="button"
              onClick={() => setShowCashDrawerForm(null)}
              className="rounded bg-slate-800 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-700 cursor-pointer"
            >
              Cancel
            </button>
          </form>
        )}

        {/* Main 2-column body matching partner reference */}
        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* LEFT: Philippine Peso Coins & Bills Denomination Counter */}
          <div className="lg:col-span-7 flex flex-col justify-between space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Coins */}
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Coins
                </div>
                {coins.map((spec) => {
                  const count = denoms[spec.key];
                  const sub = count * spec.value;
                  const isActive = activeKey === spec.key;
                  return (
                    <div
                      key={spec.key}
                      onClick={() => setActiveKey(spec.key)}
                      className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 cursor-pointer transition ${
                        isActive
                          ? 'border-blue-400 bg-blue-500/15'
                          : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
                      }`}
                    >
                      <span
                        className="inline-flex h-8 w-12 items-center justify-center rounded-full border border-slate-500/50 bg-slate-800 font-mono text-[11px] font-bold text-slate-100 shrink-0"
                        style={{ borderColor: spec.accent }}
                      >
                        {spec.label}
                      </span>
                      <input
                        type="number"
                        min="0"
                        disabled={displayShift.status === 'CLOSED'}
                        value={count || ''}
                        onFocus={() => setActiveKey(spec.key)}
                        onChange={(e) =>
                          setDenoms((prev) => ({
                            ...prev,
                            [spec.key]: Math.max(0, Math.floor(Number(e.target.value) || 0))
                          }))
                        }
                        className="w-16 rounded bg-white px-2 py-1 text-center font-mono text-xs font-bold text-slate-900"
                      />
                      <span className="flex-1 text-right font-mono text-xs font-bold text-amber-300">
                        {fmt(sub)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Bills */}
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Bills
                </div>
                {bills.map((spec) => {
                  const count = denoms[spec.key];
                  const sub = count * spec.value;
                  const isActive = activeKey === spec.key;
                  return (
                    <div
                      key={spec.key}
                      onClick={() => setActiveKey(spec.key)}
                      className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 cursor-pointer transition ${
                        isActive
                          ? 'border-blue-400 bg-blue-500/15'
                          : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
                      }`}
                    >
                      <span
                        className="inline-flex h-8 w-14 items-center justify-center rounded border font-mono text-[11px] font-bold text-white shrink-0"
                        style={{ backgroundColor: `${spec.accent}33`, borderColor: spec.accent }}
                      >
                        {spec.label}
                      </span>
                      <input
                        type="number"
                        min="0"
                        disabled={displayShift.status === 'CLOSED'}
                        value={count || ''}
                        onFocus={() => setActiveKey(spec.key)}
                        onChange={(e) =>
                          setDenoms((prev) => ({
                            ...prev,
                            [spec.key]: Math.max(0, Math.floor(Number(e.target.value) || 0))
                          }))
                        }
                        className="w-16 rounded bg-white px-2 py-1 text-center font-mono text-xs font-bold text-slate-900"
                      />
                      <span className="flex-1 text-right font-mono text-xs font-bold text-amber-300">
                        {fmt(sub)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Bottom of Left Panel: T. CASH COUNT + Non-Cash Tenders */}
            <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-3 space-y-1.5 font-mono text-xs">
              <div className="flex items-center justify-between text-sm font-bold text-cyan-300">
                <span>T. CASH COUNT:</span>
                <span>₱{fmt(totalCashCount)}</span>
              </div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-1 pt-1 text-[11px] text-amber-300/90">
                <div className="flex justify-between">
                  <span>GCASH</span>
                  <span>{fmt(displayShift.paymentBreakdown.GCASH)}</span>
                </div>
                <div className="flex justify-between">
                  <span>MAYA</span>
                  <span>{fmt(displayShift.paymentBreakdown.MAYA)}</span>
                </div>
                <div className="flex justify-between">
                  <span>CREDIT CARD</span>
                  <span>{fmt(displayShift.paymentBreakdown.CREDIT_CARD)}</span>
                </div>
                <div className="flex justify-between">
                  <span>CHARGE ACCT</span>
                  <span>{fmt(displayShift.paymentBreakdown.CHARGE_ACCOUNT)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT: In-Between Transaction Summary & Cash Reconciliation */}
          <div className="lg:col-span-5 rounded-lg border border-slate-800 bg-black p-4 font-mono text-xs space-y-1.5 flex flex-col justify-between">
            <div className="space-y-1.5">
              {[
                ['NET AMOUNT', displayShift.netSales, 'text-emerald-400 font-bold text-sm'],
                ['OTHERS PAYMENT', displayShift.othersPayment, 'text-amber-300'],
                ['TOTAL REFUND', displayShift.refundTotal, 'text-amber-300'],
                ['TOTAL RETURN', displayShift.returnTotal, 'text-amber-300'],
                [`TOTAL VOID (${displayShift.voidCount})`, displayShift.voidTotal, 'text-rose-400'],
                ['CHARGE AMOUNT', displayShift.chargeAmount, 'text-amber-300'],
                ['REG DISC AMOUNT', displayShift.regDiscAmount, 'text-amber-300']
              ].map(([label, val, cls]) => (
                <div key={String(label)} className="flex items-center justify-between">
                  <span className="text-sky-300">{label}</span>
                  <span className={String(cls)}>{fmt(Number(val))}</span>
                </div>
              ))}

              <div className="border-t border-slate-800 my-2 pt-2 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-sky-300">T. CASH IN</span>
                  <span className="text-amber-300">{fmt(displayShift.cashInTotal)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sky-300">CASH SALES</span>
                  <span className="text-emerald-400 font-bold">{fmt(displayShift.cashSales)}</span>
                </div>
              </div>

              <div className="border-t border-amber-500/40 my-2 pt-2 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-sky-300">OPENING FUND</span>
                  <span className="text-emerald-400">{fmt(displayShift.openingFund)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sky-300">T. CASH OUT</span>
                  <span className="text-amber-300">{fmt(displayShift.cashOutTotal)}</span>
                </div>
                <div className="flex items-center justify-between text-sm font-bold pt-1">
                  <span className="text-sky-300">TOTAL CASH</span>
                  <span className="text-emerald-400">{fmt(displayShift.expectedCash)}</span>
                </div>
                <div className="flex items-center justify-between text-sm font-bold pt-1">
                  <span className="text-sky-300">VARIANCE</span>
                  <span
                    className={
                      variance === 0
                        ? 'text-fuchsia-400'
                        : variance < 0
                          ? 'text-rose-400'
                          : 'text-amber-300'
                    }
                  >
                    {variance > 0 ? `+${fmt(variance)}` : fmt(variance)}
                  </span>
                </div>
              </div>
            </div>

            <div className="border-t border-slate-800 pt-2 text-[11px] text-slate-400 space-y-0.5">
              <div className="flex justify-between">
                <span>Transactions</span>
                <span>{displayShift.transactionCount} completed</span>
              </div>
              <div className="flex justify-between">
                <span>VATable / 12% VAT</span>
                <span>
                  {fmt(displayShift.vatableSales)} / {fmt(displayShift.vatAmount)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>VAT-Exempt</span>
                <span>{fmt(displayShift.vatExemptSales)}</span>
              </div>
            </div>
          </div>
        </div>

        {error && (
          <div className="mx-4 mb-2 rounded border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {error}
          </div>
        )}

        {postedShift && (
          <div className="mx-4 mb-2 rounded border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              X-Reading #{String(postedShift.xReadingNo).padStart(4, '0')} posted and shift closed! Print the denomination slip below if needed.
            </span>
          </div>
        )}

        {/* Bottom 3 Action Buttons matching partner photo */}
        <div className="grid grid-cols-3 gap-3 border-t border-slate-800 bg-slate-950 px-4 py-3">
          <button
            type="button"
            onClick={handlePrintDenomination}
            className="h-11 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-mono text-xs sm:text-sm font-bold tracking-wider uppercase flex items-center justify-center gap-2 cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            <span>Print Denomination</span>
          </button>
          <button
            type="button"
            disabled={posting || displayShift.status === 'CLOSED'}
            onClick={handlePost}
            className="h-11 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-mono text-xs sm:text-sm font-bold tracking-wider uppercase cursor-pointer"
          >
            {posting ? 'Posting...' : displayShift.status === 'CLOSED' ? 'Posted' : 'Post X-Reading'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-mono text-xs sm:text-sm font-bold tracking-wider uppercase cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
