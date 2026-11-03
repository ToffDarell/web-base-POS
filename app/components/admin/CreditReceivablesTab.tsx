'use client';

import React, { useState, useMemo } from 'react';
import {
  CreditCard,
  Award,
  CheckCircle2,
  Building2,
  DollarSign,
  X
} from 'lucide-react';
import {
  ChargeAccountRecord,
  LoyaltyMemberRecord
} from '../../lib/pasarabu-data';

interface CreditReceivablesTabProps {
  accounts: ChargeAccountRecord[];
  loyaltyMembers: LoyaltyMemberRecord[];
  onRecordPayment: (accountId: string, amountPaid: number) => void;
}

export function CreditReceivablesTab({
  accounts,
  loyaltyMembers,
  onRecordPayment
}: CreditReceivablesTabProps) {
  const [payingAccount, setPayingAccount] = useState<ChargeAccountRecord | null>(null);
  const [paymentAmount, setPaymentAmount] = useState<string>('5000');
  const [paymentRef, setPaymentRef] = useState<string>('CHK-BDO-99104');
  const [notice, setNotice] = useState<string | null>(null);

  const arSummary = useMemo(() => {
    let totalCurrent = 0;
    let total30 = 0;
    let total60 = 0;
    let total90Plus = 0;

    accounts.forEach((a) => {
      totalCurrent += a.current0to15;
      total30 += a.days30;
      total60 += a.days60;
      total90Plus += a.days90Plus;
    });

    return {
      totalCurrent,
      total30,
      total60,
      total90Plus,
      grandTotalAr: totalCurrent + total30 + total60 + total90Plus
    };
  }, [accounts]);

  return (
    <div className="space-y-6">
      {notice && (
        <div className="flex items-center justify-between rounded-lg border border-emerald-500/40 bg-emerald-950/60 px-4 py-2.5 text-xs text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            <span>{notice}</span>
          </div>
          <button onClick={() => setNotice(null)} className="text-emerald-400">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* AR Aging KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5 font-mono">
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <div className="text-[11px] font-bold uppercase text-slate-400">CURRENT (0–15 DAYS)</div>
          <div className="mt-1 text-xl font-black text-emerald-400">
            ₱{arSummary.totalCurrent.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <div className="text-[11px] font-bold uppercase text-sky-400">30 DAYS AGING</div>
          <div className="mt-1 text-xl font-black text-sky-300">
            ₱{arSummary.total30.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <div className="text-[11px] font-bold uppercase text-amber-400">60 DAYS AGING</div>
          <div className="mt-1 text-xl font-black text-amber-300">
            ₱{arSummary.total60.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="rounded-xl border border-rose-800/50 bg-rose-950/30 p-4">
          <div className="text-[11px] font-bold uppercase text-rose-300">90+ DAYS OVERDUE</div>
          <div className="mt-1 text-xl font-black text-rose-400">
            ₱{arSummary.total90Plus.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="rounded-xl border border-orange-500/50 bg-orange-950/30 p-4">
          <div className="text-[11px] font-bold uppercase text-orange-300">
            TOTAL RECEIVABLES (AR)
          </div>
          <div className="mt-1 text-2xl font-black text-white">
            ₱{arSummary.grandTotalAr.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      {/* Charge Sales & Aging of Accounts Receivable Table (Screenshots 200008.png & 200335.png) */}
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
        <div className="border-b border-slate-800 bg-slate-950 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-orange-400" />
            <h3 className="text-xs font-black uppercase tracking-wider text-white">
              Tour Bus Operators & Corporate Buyers — Aging of Accounts Receivable (AR)
            </h3>
          </div>
          <span className="font-mono text-[11px] text-slate-400">
            Charge Sales Summary & Customer Ledger
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/70 font-mono text-[11px] font-bold uppercase text-slate-400">
                <th className="py-3 px-3">ACCOUNT CODE</th>
                <th className="py-3 px-4">TOUR / CORPORATE BUYER</th>
                <th className="py-3 px-3">CONTACT / TIN</th>
                <th className="py-3 px-3 text-right">CREDIT LIMIT</th>
                <th className="py-3 px-3 text-right text-emerald-400">CURRENT</th>
                <th className="py-3 px-3 text-right text-sky-400">30 DAYS</th>
                <th className="py-3 px-3 text-right text-amber-400">60 DAYS</th>
                <th className="py-3 px-3 text-right text-rose-400">90+ DAYS</th>
                <th className="py-3 px-3 text-right text-white">TOTAL AR BAL</th>
                <th className="py-3 px-3 text-right">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 font-mono">
              {accounts.map((acc) => {
                const totalBal = acc.current0to15 + acc.days30 + acc.days60 + acc.days90Plus;
                return (
                  <tr key={acc.id} className="hover:bg-slate-800/40">
                    <td className="py-3 px-3 font-bold text-amber-300">{acc.accountCode}</td>
                    <td className="py-3 px-4 font-sans">
                      <div className="font-bold text-white">{acc.companyName}</div>
                      <div className="text-[10px] font-mono text-slate-400">
                        {acc.accountType} • Last SI#{acc.lastInvoiceSi} ({acc.lastTransactionDate})
                      </div>
                    </td>
                    <td className="py-3 px-3 font-sans text-slate-300">
                      <div>{acc.contactPerson}</div>
                      <div className="font-mono text-[10px] text-slate-400">{acc.phone}</div>
                    </td>
                    <td className="py-3 px-3 text-right text-slate-400">
                      ₱{acc.creditLimit.toLocaleString('en-PH')}
                    </td>
                    <td className="py-3 px-3 text-right text-emerald-400">
                      ₱{acc.current0to15.toLocaleString('en-PH')}
                    </td>
                    <td className="py-3 px-3 text-right text-sky-300">
                      ₱{acc.days30.toLocaleString('en-PH')}
                    </td>
                    <td className="py-3 px-3 text-right text-amber-300">
                      ₱{acc.days60.toLocaleString('en-PH')}
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-rose-400">
                      ₱{acc.days90Plus.toLocaleString('en-PH')}
                    </td>
                    <td className="py-3 px-3 text-right font-black text-white">
                      ₱{totalBal.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={() => {
                          setPayingAccount(acc);
                          setPaymentAmount(String(Math.min(5000, totalBal)));
                        }}
                        className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 font-sans text-[11px] font-black text-white hover:bg-emerald-500"
                      >
                        <DollarSign className="h-3 w-3" />
                        <span>PAYMENT ENTRY</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Customer Loyalty Points Maintenance (Screenshot 200406.png) */}
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
        <div className="border-b border-slate-800 bg-slate-950 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-amber-400" />
            <h3 className="text-xs font-black uppercase tracking-wider text-white">
              Points Maintenance — Customer & Tour Driver Loyalty Ledger
            </h3>
          </div>
          <span className="font-mono text-[11px] text-amber-300">
            1 Point per ₱100 Pasalubong Spend
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/70 font-mono text-[11px] font-bold uppercase text-slate-400">
                <th className="py-2.5 px-4">CARD NUMBER</th>
                <th className="py-2.5 px-4">MEMBER / TOUR DRIVER NAME</th>
                <th className="py-2.5 px-3 text-center">MEMBERSHIP TIER</th>
                <th className="py-2.5 px-3">MOBILE NO</th>
                <th className="py-2.5 px-3 text-right">LIFETIME SPEND</th>
                <th className="py-2.5 px-3 text-right">EARNED PTS</th>
                <th className="py-2.5 px-3 text-right">REDEEMED</th>
                <th className="py-2.5 px-4 text-right text-amber-300">AVAILABLE POINTS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 font-mono">
              {loyaltyMembers.map((m) => (
                <tr key={m.id} className="hover:bg-slate-800/40">
                  <td className="py-2.5 px-4 font-bold text-sky-300">{m.cardNumber}</td>
                  <td className="py-2.5 px-4 font-sans font-bold text-white">{m.memberName}</td>
                  <td className="py-2.5 px-3 text-center">
                    <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300 border border-amber-500/30">
                      {m.tier}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-300">{m.phone}</td>
                  <td className="py-2.5 px-3 text-right text-slate-200">
                    ₱{m.totalLifetimeSpend.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-2.5 px-3 text-right text-emerald-400">{m.pointsEarned}</td>
                  <td className="py-2.5 px-3 text-right text-rose-400">-{m.pointsRedeemed}</td>
                  <td className="py-2.5 px-4 text-right text-sm font-black text-amber-300">
                    {m.pointsBalance} pts
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* AR PAYMENT ENTRY MODAL */}
      {payingAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-700 bg-slate-900 p-6 text-slate-100 shadow-2xl space-y-4">
            <h3 className="text-base font-black text-white">
              Post Accounts Receivable (AR) Payment Entry
            </h3>
            <p className="text-xs text-slate-400">
              Account: <strong className="text-white">{payingAccount.companyName}</strong>
            </p>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-300 mb-1">Amount Collected (₱):</label>
                <input
                  type="number"
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm font-bold text-emerald-400"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1">
                  Check / Bank / GCash Reference:
                </label>
                <input
                  type="text"
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-white"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setPayingAccount(null)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-bold text-slate-300"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  const amt = parseFloat(paymentAmount) || 0;
                  if (amt <= 0) return;
                  onRecordPayment(payingAccount.id, amt);
                  setNotice(
                    `Recorded AR Payment of ₱${amt.toLocaleString('en-PH', {
                      minimumFractionDigits: 2
                    })} (${paymentRef}) for ${payingAccount.companyName}.`
                  );
                  setPayingAccount(null);
                }}
                className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-black text-white hover:bg-emerald-500"
              >
                Post Official Collection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
