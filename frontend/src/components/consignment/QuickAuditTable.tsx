'use client';

import React from 'react';
import { useAppState } from '../../context/AppStateContext';
import { NumberTicker } from '../ui/NumberTicker';

export const QuickAuditTable: React.FC = () => {
  const { products, updateRemainingCount } = useAppState();

  const totalDelivered = products.reduce((s, p) => s + p.delivered, 0);
  const totalRemaining = products.reduce((s, p) => s + p.remaining, 0);
  const totalSold = products.reduce((s, p) => s + Math.max(0, p.delivered - p.remaining - p.badOrder), 0);

  return (
    <section className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200/80 bg-zinc-50 text-zinc-700">
            <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
            </svg>
          </div>
          <div>
            <h2 className="text-base font-bold tracking-tight text-zinc-900">60-Second Shelf Audit</h2>
            <p className="text-xs text-zinc-500">
              Audit physical count on shelf. Formula: Sold = Delivered − Remaining − Bad Orders.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-lg border border-zinc-200/80 bg-zinc-50 px-2.5 py-1 text-xs font-medium text-zinc-600">
            <span className="font-mono font-bold text-zinc-900">
              <NumberTicker value={totalRemaining} />
            </span> / {totalDelivered} in stock
          </span>
          <span className="rounded-lg border border-emerald-200/80 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
            <span className="font-mono font-bold">
              <NumberTicker value={totalSold} />
            </span> sold
          </span>
        </div>
      </div>

      <div className="overflow-x-auto no-scrollbar">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-zinc-200/80 bg-zinc-50/70 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              <th className="px-5 py-3">Pasalubong Item</th>
              <th className="px-3 py-3 text-right">Price</th>
              <th className="px-3 py-3 text-center">Delivered</th>
              <th className="px-3 py-3 text-center">BO</th>
              <th className="px-3 py-3 text-center">Remaining (Shelf)</th>
              <th className="px-3 py-3 text-center">Units Sold</th>
              <th className="px-5 py-3 text-right">Gross Sales</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {products.map((p) => {
              const sold = Math.max(0, p.delivered - p.remaining - p.badOrder);
              return (
                <tr key={p.id} className="transition-colors hover:bg-zinc-50/50">
                  <td className="px-5 py-3.5">
                    <div className="font-semibold text-zinc-900">{p.name}</div>
                    <div className="text-xs text-zinc-400">{p.supplier}</div>
                  </td>
                  <td className="px-3 py-3.5 text-right font-mono text-zinc-700">₱{p.price}</td>
                  <td className="px-3 py-3.5 text-center font-mono text-zinc-600">{p.delivered}</td>
                  <td className="px-3 py-3.5 text-center">
                    {p.badOrder > 0 ? (
                      <span className="rounded-md border border-rose-200/80 bg-rose-50 px-1.5 py-0.5 font-mono text-[11px] font-bold text-rose-700">
                        {p.badOrder}
                      </span>
                    ) : (
                      <span className="font-mono text-xs text-zinc-400">0</span>
                    )}
                  </td>
                  <td className="px-3 py-3.5">
                    <div className="mx-auto flex w-28 items-center justify-between rounded-lg border border-zinc-200/90 bg-zinc-50/80 p-0.5 shadow-2xs">
                      <button
                        type="button"
                        aria-label={`Decrease ${p.name}`}
                        onClick={() => updateRemainingCount(p.id, p.remaining - 1)}
                        className="cursor-pointer flex h-7 w-7 items-center justify-center rounded-md text-sm font-bold text-zinc-600 transition hover:bg-white hover:text-zinc-900 active:scale-90"
                      >
                        −
                      </button>
                      <span className="font-mono text-sm font-bold text-zinc-900">{p.remaining}</span>
                      <button
                        type="button"
                        aria-label={`Increase ${p.name}`}
                        onClick={() => updateRemainingCount(p.id, p.remaining + 1)}
                        className="cursor-pointer flex h-7 w-7 items-center justify-center rounded-md text-sm font-bold text-zinc-600 transition hover:bg-white hover:text-zinc-900 active:scale-90"
                      >
                        +
                      </button>
                    </div>
                  </td>
                  <td className="px-3 py-3.5 text-center">
                    <span className="font-mono text-sm font-bold text-zinc-900">{sold}</span>
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono font-bold text-zinc-900">
                    ₱{(sold * p.price).toLocaleString()}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
};

