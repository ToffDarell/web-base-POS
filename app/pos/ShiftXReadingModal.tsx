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
import { buildXReadThermalHtml } from '../lib/reading-slips';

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

function formatCommaAmount(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  const parts = cleaned.split('.');
  const intPart = (parts[0] || '').replace(/^0+(?=\d)/, '');
  const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  if (parts.length > 1) {
    return `${withCommas || '0'}.${parts.slice(1).join('').slice(0, 2)}`;
  }
  return withCommas;
}

function parseCommaAmount(val: string): number {
  return Number(val.replace(/,/g, ''));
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
  const [amountInput, setAmountInput] = useState('1,000');
  const [denoms, setDenoms] = useState<DenominationCounts>(emptyDenominations);
  const [activeKey, setActiveKey] = useState<DenominationKey>('b100');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const denomTotal = useMemo(() => computeDenominationTotal(denoms), [denoms]);
  const effectiveOpeningFund = mode === 'denom' ? denomTotal : parseCommaAmount(amountInput) || 0;

  const handlePad = (digit: string) => {
    if (mode === 'direct') {
      if (digit === 'C') setAmountInput('');
      else
        setAmountInput((prev) => {
          const raw = prev.replace(/,/g, '');
          return formatCommaAmount(raw === '0' ? digit : `${raw}${digit}`);
        });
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl rounded-xl border border-border bg-card text-card-foreground shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5 bg-secondary/50">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-500/15 text-orange-600 dark:text-orange-400">
              <Banknote className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2 className="text-sm font-bold tracking-wide uppercase text-foreground">
                Open Shift · Opening Fund ({cashierName})
              </h2>
              <p className="text-[11px] text-muted-foreground">
                {branch.name} · {branch.registerNo} — Count starting cash float before ringing sales
              </p>
            </div>
          </div>
          {canDismiss && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-secondary/50 p-1">
            <button
              type="button"
              onClick={() => setMode('direct')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'direct'
                  ? 'bg-orange-600 text-white shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Direct Amount
            </button>
            <button
              type="button"
              onClick={() => setMode('denom')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'denom'
                  ? 'bg-orange-600 text-white shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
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
                className={`h-10 rounded-lg border font-mono text-sm font-bold cursor-pointer active:scale-95 transition ${
                  k === 'C'
                    ? 'border-rose-600 bg-rose-600 text-white hover:bg-rose-500'
                    : 'border-input bg-background text-foreground hover:bg-accent'
                }`}
              >
                {k}
              </button>
            ))}
          </div>

          {mode === 'direct' ? (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-muted-foreground">
                Opening Fund (Starting Cash Drawer Float, ₱)
              </label>
              <input
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                value={amountInput}
                onChange={(e) => setAmountInput(formatCommaAmount(e.target.value))}
                className="w-full rounded-lg border border-input bg-background px-4 py-3 font-mono text-2xl font-bold text-orange-600 dark:text-orange-400 focus:outline-none focus:border-orange-500"
              />
              <div className="flex flex-wrap gap-2 pt-1">
                {lastClosingFund != null && lastClosingFund > 0 && (
                  <button
                    type="button"
                    onClick={() => setAmountInput(fmt(lastClosingFund))}
                    className="px-2.5 py-1 rounded-md border border-orange-500/40 bg-orange-500/10 text-xs font-mono font-semibold text-orange-700 dark:text-orange-300 hover:bg-orange-500/20 cursor-pointer"
                  >
                    Carry over last closing: ₱{fmt(lastClosingFund)}
                  </button>
                )}
                {[500, 1000, 2000, 3000, 5000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmountInput(preset.toLocaleString('en-PH'))}
                    className="px-2.5 py-1 rounded-md border border-input bg-background text-xs font-mono text-foreground hover:bg-accent cursor-pointer"
                  >
                    ₱{fmt(preset)}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-1">
              {DENOMINATION_SPECS.map((spec) => {
                const count = denoms[spec.key];
                const sub = count * spec.value;
                const isSelected = activeKey === spec.key;
                return (
                  <div
                    key={spec.key}
                    onClick={() => setActiveKey(spec.key)}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 cursor-pointer transition-colors ${
                      isSelected
                        ? 'border-orange-500 bg-orange-500/10'
                        : 'border-border bg-secondary/40 hover:border-orange-400/50'
                    }`}
                  >
                    <span className="font-mono text-xs font-bold w-14 text-foreground">{spec.label}</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={count ? count.toLocaleString('en-PH') : ''}
                      onFocus={() => setActiveKey(spec.key)}
                      onChange={(e) =>
                        setDenoms((prev) => ({
                          ...prev,
                          [spec.key]: Math.max(0, Math.floor(parseCommaAmount(e.target.value) || 0))
                        }))
                      }
                      className="w-16 rounded-md border border-input bg-background px-2 py-1 text-right font-mono text-xs font-semibold text-foreground"
                    />
                    <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 w-20 text-right tabular-nums">
                      {fmt(sub)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="flex items-center justify-between border-t border-border pt-3">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Opening Fund Total</div>
              <div className="font-mono text-xl font-bold text-orange-600 dark:text-orange-400 tabular-nums">
                ₱{fmt(effectiveOpeningFund)}
              </div>
            </div>
            <div className="flex items-center gap-2">
              {canDismiss && onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg border border-input bg-background text-xs font-semibold text-foreground hover:bg-accent active:scale-[0.97] cursor-pointer"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-lg bg-orange-600 text-xs font-bold uppercase tracking-wider text-white hover:bg-orange-700 disabled:opacity-60 active:scale-[0.97] cursor-pointer shadow-xs"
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
    const amt = parseCommaAmount(moveAmount);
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
    printHtmlDocument(
      'XREAD REPORT',
      buildXReadThermalHtml(branch, displayShift, {
        denominations: denoms,
        actualCashCount: totalCashCount
      }),
      'receipt'
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs">
      <div className="w-full max-w-5xl rounded-xl border border-border bg-card text-card-foreground shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
        {/* Header bar */}
        <div className="flex items-center justify-between border-b border-border bg-secondary/50 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-orange-500" />
            <h2 className="font-mono text-xs sm:text-sm font-bold tracking-wider uppercase text-foreground">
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
                  className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <ArrowDownCircle className="h-3.5 w-3.5" /> Cash In
                </button>
                <button
                  type="button"
                  onClick={() => setShowCashDrawerForm((prev) => (prev === 'CASH_OUT' ? null : 'CASH_OUT'))}
                  className="inline-flex items-center gap-1 rounded-md bg-orange-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-orange-700 cursor-pointer"
                >
                  <ArrowUpCircle className="h-3.5 w-3.5" /> Cash Out
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Touch Keypad Bar (1-9, 0, C) */}
        <div className="grid grid-cols-11 gap-1.5 border-b border-border bg-secondary/30 px-4 py-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'C'].map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => handlePad(k)}
              disabled={displayShift.status === 'CLOSED'}
              className={`h-10 sm:h-11 rounded-lg border font-mono text-base font-bold cursor-pointer active:scale-95 transition disabled:opacity-50 ${
                k === 'C'
                  ? 'border-rose-500 bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 hover:bg-rose-100'
                  : 'border-input bg-background text-foreground hover:bg-accent'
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
            className="border-b border-border bg-secondary/40 px-4 py-3 flex flex-wrap items-center gap-2.5"
          >
            <span className="text-xs font-bold uppercase text-orange-700 dark:text-orange-400">
              {showCashDrawerForm === 'CASH_IN' ? 'Record Cash In (+)' : 'Record Cash Out (-)'}:
            </span>
            <input
              type="text"
              inputMode="decimal"
              required
              placeholder="Amount (₱)"
              value={moveAmount}
              onChange={(e) => setMoveAmount(formatCommaAmount(e.target.value))}
              onBlur={() => {
                const n = parseCommaAmount(moveAmount);
                if (Number.isFinite(n) && n > 0) setMoveAmount(fmt(n));
              }}
              className="w-36 rounded-md border border-input bg-background px-2.5 py-1.5 font-mono text-xs text-foreground"
            />
            <input
              type="text"
              required
              placeholder="Reason (e.g. Change fund top-up / Safe drop / Petty cash)"
              value={moveReason}
              onChange={(e) => setMoveReason(e.target.value)}
              className="flex-1 min-w-[200px] rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground"
            />
            <button
              type="submit"
              disabled={savingMove}
              className="rounded-md bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-60 cursor-pointer"
            >
              {savingMove ? 'Saving...' : 'Save'}
            </button>
            <button
              type="button"
              onClick={() => setShowCashDrawerForm(null)}
              className="rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground hover:bg-accent cursor-pointer"
            >
              Cancel
            </button>
          </form>
        )}

        {/* Main 2-column body */}
        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* LEFT: Philippine Peso Coins & Bills Denomination Counter */}
          <div className="lg:col-span-7 flex flex-col justify-between space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Coins */}
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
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
                          ? 'border-orange-500 bg-orange-500/10'
                          : 'border-border bg-secondary/35 hover:border-orange-400/50'
                      }`}
                    >
                      <span
                        className="inline-flex h-8 w-12 items-center justify-center rounded-full border-2 bg-background font-mono text-[11px] font-bold text-foreground shrink-0"
                        style={{ borderColor: spec.accent }}
                      >
                        {spec.label}
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        disabled={displayShift.status === 'CLOSED'}
                        value={count ? count.toLocaleString('en-PH') : ''}
                        onFocus={() => setActiveKey(spec.key)}
                        onChange={(e) =>
                          setDenoms((prev) => ({
                            ...prev,
                            [spec.key]: Math.max(0, Math.floor(parseCommaAmount(e.target.value) || 0))
                          }))
                        }
                        className="w-16 rounded-md border border-input bg-background px-2 py-1 text-center font-mono text-xs font-bold text-foreground"
                      />
                      <span className="flex-1 text-right font-mono text-xs font-bold text-foreground tabular-nums">
                        {fmt(sub)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Bills */}
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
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
                          ? 'border-orange-500 bg-orange-500/10'
                          : 'border-border bg-secondary/35 hover:border-orange-400/50'
                      }`}
                    >
                      <span
                        className="inline-flex h-8 w-14 items-center justify-center rounded-md border-2 font-mono text-[11px] font-bold text-foreground shrink-0"
                        style={{ backgroundColor: `${spec.accent}22`, borderColor: spec.accent }}
                      >
                        {spec.label}
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        disabled={displayShift.status === 'CLOSED'}
                        value={count ? count.toLocaleString('en-PH') : ''}
                        onFocus={() => setActiveKey(spec.key)}
                        onChange={(e) =>
                          setDenoms((prev) => ({
                            ...prev,
                            [spec.key]: Math.max(0, Math.floor(parseCommaAmount(e.target.value) || 0))
                          }))
                        }
                        className="w-16 rounded-md border border-input bg-background px-2 py-1 text-center font-mono text-xs font-bold text-foreground"
                      />
                      <span className="flex-1 text-right font-mono text-xs font-bold text-foreground tabular-nums">
                        {fmt(sub)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Bottom of Left Panel: T. CASH COUNT + Non-Cash Tenders */}
            <div className="rounded-lg border border-border bg-secondary/40 p-3 space-y-1.5 font-mono text-xs">
              <div className="flex items-center justify-between text-sm font-bold text-orange-600 dark:text-orange-400">
                <span>T. CASH COUNT:</span>
                <span>₱{fmt(totalCashCount)}</span>
              </div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-1 pt-1 text-[11px] text-muted-foreground">
                <div className="flex justify-between">
                  <span>GCASH</span>
                  <span className="font-semibold text-foreground">{fmt(displayShift.paymentBreakdown.GCASH)}</span>
                </div>
                <div className="flex justify-between">
                  <span>MAYA</span>
                  <span className="font-semibold text-foreground">{fmt(displayShift.paymentBreakdown.MAYA)}</span>
                </div>
                <div className="flex justify-between">
                  <span>CREDIT CARD</span>
                  <span className="font-semibold text-foreground">{fmt(displayShift.paymentBreakdown.CREDIT_CARD)}</span>
                </div>
                <div className="flex justify-between">
                  <span>CHARGE ACCT</span>
                  <span className="font-semibold text-foreground">{fmt(displayShift.paymentBreakdown.CHARGE_ACCOUNT)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT: In-Between Transaction Summary & Cash Reconciliation */}
          <div className="lg:col-span-5 rounded-lg border border-border bg-secondary/30 p-4 font-mono text-xs space-y-1.5 flex flex-col justify-between">
            <div className="space-y-1.5">
              {[
                ['NET AMOUNT', displayShift.netSales, 'text-emerald-700 dark:text-emerald-400 font-bold text-sm'],
                ['OTHERS PAYMENT', displayShift.othersPayment, 'text-foreground'],
                ['TOTAL REFUND', displayShift.refundTotal, 'text-amber-700 dark:text-amber-400'],
                ['TOTAL RETURN', displayShift.returnTotal, 'text-amber-700 dark:text-amber-400'],
                [`TOTAL VOID (${displayShift.voidCount})`, displayShift.voidTotal, 'text-rose-600 dark:text-rose-400'],
                ['CHARGE AMOUNT', displayShift.chargeAmount, 'text-foreground'],
                ['REG DISC AMOUNT', displayShift.regDiscAmount, 'text-foreground']
              ].map(([label, val, cls]) => (
                <div key={String(label)} className="flex items-center justify-between">
                  <span className="text-muted-foreground">{label}</span>
                  <span className={`tabular-nums ${String(cls)}`}>{fmt(Number(val))}</span>
                </div>
              ))}

              <div className="border-t border-border my-2 pt-2 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">T. CASH IN</span>
                  <span className="text-foreground tabular-nums">{fmt(displayShift.cashInTotal)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">CASH SALES</span>
                  <span className="text-emerald-700 dark:text-emerald-400 font-bold tabular-nums">{fmt(displayShift.cashSales)}</span>
                </div>
              </div>

              <div className="border-t border-orange-500/40 my-2 pt-2 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">OPENING FUND</span>
                  <span className="text-foreground tabular-nums">{fmt(displayShift.openingFund)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">T. CASH OUT</span>
                  <span className="text-foreground tabular-nums">{fmt(displayShift.cashOutTotal)}</span>
                </div>
                <div className="flex items-center justify-between text-sm font-bold pt-1">
                  <span className="text-foreground">TOTAL CASH</span>
                  <span className="text-emerald-700 dark:text-emerald-400 tabular-nums">{fmt(displayShift.expectedCash)}</span>
                </div>
                <div className="flex items-center justify-between text-sm font-bold pt-1">
                  <span className="text-foreground">VARIANCE</span>
                  <span
                    className={`tabular-nums ${
                      variance === 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : variance < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-orange-600 dark:text-orange-400'
                    }`}
                  >
                    {variance > 0 ? `+${fmt(variance)}` : fmt(variance)}
                  </span>
                </div>
              </div>
            </div>

            <div className="border-t border-border pt-2 text-[11px] text-muted-foreground space-y-0.5">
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
          <div className="mx-4 mb-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {postedShift && (
          <div className="mx-4 mb-2 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              X-Reading #{String(postedShift.xReadingNo).padStart(4, '0')} posted and shift closed! Print the slip below if needed.
            </span>
          </div>
        )}

        {/* Bottom 3 Action Buttons */}
        <div className="grid grid-cols-3 gap-3 border-t border-border bg-secondary/40 px-4 py-3">
          <button
            type="button"
            onClick={handlePrintDenomination}
            className="h-11 rounded-lg border border-input bg-background hover:bg-accent text-foreground font-mono text-xs sm:text-sm font-bold tracking-wider uppercase flex items-center justify-center gap-2 active:scale-[0.98] cursor-pointer"
          >
            <Printer className="h-4 w-4 text-orange-600" />
            <span>Print X-Reading</span>
          </button>
          <button
            type="button"
            disabled={posting || displayShift.status === 'CLOSED'}
            onClick={handlePost}
            className="h-11 rounded-lg bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-mono text-xs sm:text-sm font-bold tracking-wider uppercase active:scale-[0.98] cursor-pointer shadow-xs"
          >
            {posting ? 'Posting...' : displayShift.status === 'CLOSED' ? 'Posted' : 'Post X-Reading'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-mono text-xs sm:text-sm font-bold tracking-wider uppercase active:scale-[0.98] cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
