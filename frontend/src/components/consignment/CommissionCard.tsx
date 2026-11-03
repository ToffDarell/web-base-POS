'use client';

import React from 'react';
import { useAppState } from '../../context/AppStateContext';
import { SpotlightCard } from '../ui/SpotlightCard';
import { NumberTicker } from '../ui/NumberTicker';
import { BklitRingMeter } from '../ui/BklitRingMeter';

export const CommissionCard: React.FC = () => {
  const { products } = useAppState();

  const gross = products.reduce((s, p) => s + Math.max(0, p.delivered - p.remaining - p.badOrder) * p.price, 0);
  const store = Math.round(gross * 0.15);
  const supplier = gross - store;

  return (
    <SpotlightCard className="p-5 sm:p-6 shadow-2xs xl:sticky xl:top-20">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-200/80 bg-emerald-50 text-emerald-700">
            <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
          </div>
          <div>
            <h2 className="text-base font-bold tracking-tight text-zinc-900">Consignment Payout</h2>
            <p className="text-xs text-zinc-500">15% store cut · 85% supplier net</p>
          </div>
        </div>

        <BklitRingMeter
          value={15}
          size={46}
          strokeWidth={4.5}
          color="#10b981"
          label="15%"
          className="shrink-0"
        />
      </div>

      <div className="mt-5 space-y-3.5 text-sm">
        <div className="flex items-center justify-between py-1">
          <span className="text-xs font-medium text-zinc-500">Total Audited Gross</span>
          <span className="font-mono text-sm font-semibold text-zinc-900">
            <NumberTicker value={gross} prefix="₱" />
          </span>
        </div>

        <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3.5">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-900">
            <span>Store Net Cut (15%)</span>
            <span className="font-mono text-sm font-bold text-emerald-800">
              <NumberTicker value={store} prefix="₱" />
            </span>
          </div>
          <p className="mt-1 text-[11px] text-emerald-700/80">
            Retained by branch as retail margin.
          </p>
        </div>

        {/* Visual ratio bar */}
        <div>
          <div className="mb-1.5 flex justify-between text-[11px] font-medium text-zinc-500">
            <span>Store: 15%</span>
            <span>Suppliers: 85%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100 flex">
            <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: '15%' }} />
            <div className="h-full bg-zinc-300 transition-all duration-300" style={{ width: '85%' }} />
          </div>
        </div>

        <div className="border-t border-zinc-100 pt-3">
          <div className="flex items-baseline justify-between">
            <div>
              <span className="block text-xs font-bold uppercase tracking-wider text-zinc-500">
                Supplier Net Payable
              </span>
              <span className="text-[11px] text-zinc-400">85% due to bakeries</span>
            </div>
            <span className="font-mono text-2xl font-bold tracking-tight text-zinc-900">
              <NumberTicker value={supplier} prefix="₱" />
            </span>
          </div>
        </div>
      </div>
    </SpotlightCard>
  );
};

