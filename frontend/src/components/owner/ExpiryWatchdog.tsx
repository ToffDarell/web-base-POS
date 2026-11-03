'use client';

import React from 'react';
import { useAppState } from '../../context/AppStateContext';

export const ExpiryWatchdog: React.FC = () => {
  const { products } = useAppState();
  const items = products.filter((p) => p.remaining > 0 && p.expiryDays <= 3);

  return (
    <section className="rounded-2xl border border-zinc-200/80 bg-white p-5 sm:p-6 shadow-2xs">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-200/80 bg-amber-50 text-amber-700">
            <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <div>
            <h2 className="text-base font-bold tracking-tight text-zinc-900">Expiry Watchdog (FEFO)</h2>
            <p className="text-xs text-zinc-500">First-Expired, First-Out: Prioritize near-shelf-life goods.</p>
          </div>
        </div>

        <span className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-semibold ${
          items.length > 0
            ? 'border-rose-200/80 bg-rose-50 text-rose-700'
            : 'border-zinc-200 bg-zinc-50 text-zinc-600'
        }`}>
          {items.length > 0 && <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />}
          {items.length} {items.length === 1 ? 'Alert' : 'Alerts'}
        </span>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-200 p-6 text-center text-xs text-zinc-500">
          All shelf stock has safe expiry horizons (&gt; 3 days).
        </div>
      ) : (
        <div className="divide-y divide-zinc-100">
          {items.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-zinc-900">{p.name}</div>
                <div className="mt-0.5 text-xs text-zinc-500">
                  <span className="font-mono font-medium text-zinc-700">{p.remaining} boxes</span> · ₱{(p.remaining * p.price).toLocaleString()} exposure
                </div>
              </div>
              <span
                className={`shrink-0 inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold ${
                  p.expiryDays <= 1
                    ? 'border-rose-300 bg-rose-50 text-rose-700'
                    : 'border-amber-300 bg-amber-50 text-amber-800'
                }`}
              >
                <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4m0 4h.01" />
                </svg>
                {p.expiryDays}d left
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

