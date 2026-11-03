'use client';

import React from 'react';
import { useAppState } from '../../context/AppStateContext';
import { ShimmerButton } from '../ui/ShimmerButton';
import { SpotlightCard } from '../ui/SpotlightCard';
import { BklitRingMeter } from '../ui/BklitRingMeter';

export const WorthTheDriveGrid: React.FC = () => {
  const { products, receiveStock } = useAppState();
  const total = products.reduce((s, p) => s + p.remaining, 0);

  const branches = [
    {
      name: 'Tagaytay Rotonda',
      status: 'Restock Urgent',
      level: 'critical' as const,
      desc: 'Low on Buko Pie & Espasol. Immediate delivery run advised.',
      pct: 24,
      color: '#f43f5e',
      badge: 'border-rose-200/80 bg-rose-50 text-rose-700',
      dot: 'bg-rose-500',
    },
    {
      name: 'SLEX Mamplasan',
      status: total < 80 ? 'Restock Needed' : 'Moderate Stock',
      level: (total < 80 ? 'warning' : 'neutral') as 'warning' | 'neutral',
      desc: `${total} boxes on shelf across all pasalubong items.`,
      pct: Math.min(100, Math.round((total / 280) * 100)),
      color: '#d97706',
      badge: 'border-amber-200/80 bg-amber-50 text-amber-700',
      dot: 'bg-amber-500',
    },
    {
      name: 'NLEX Pampanga',
      status: 'Healthy Stock',
      level: 'good' as const,
      desc: 'Shelves are stocked. Hold van to optimize fuel and toll.',
      pct: 86,
      color: '#10b981',
      badge: 'border-emerald-200/80 bg-emerald-50 text-emerald-700',
      dot: 'bg-emerald-500',
    },
  ];

  return (
    <section className="rounded-2xl border border-zinc-200/80 bg-white p-5 sm:p-6 shadow-2xs">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200/80 bg-zinc-50 text-zinc-700">
            <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 17a2 2 0 100-4 2 2 0 000 4zm10 0a2 2 0 100-4 2 2 0 000 4zM3 9h10l3 5h3a1 1 0 011 1v2a1 1 0 01-1 1h-1a3 3 0 01-6 0H9a3 3 0 01-6 0H2a1 1 0 01-1-1v-4a1 1 0 011-1h1zm10 0V5a1 1 0 00-1-1H3a1 1 0 00-1 1v4" />
            </svg>
          </div>
          <div>
            <h2 className="text-base font-bold tracking-tight text-zinc-900">
              Delivery Logistics & Branch Stock
            </h2>
            <p className="text-xs text-zinc-500">
              Evaluate real-time shelf levels before dispatching restocking vans.
            </p>
          </div>
        </div>

        <ShimmerButton
          variant="dark"
          onClick={() => receiveStock('p1', 25, 5)}
          className="shadow-2xs"
        >
          <svg className="h-3.5 w-3.5 text-zinc-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          <span>Dispatch Van (+25 Buko Pie)</span>
        </ShimmerButton>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {branches.map((b) => (
          <SpotlightCard
            key={b.name}
            className="flex flex-col justify-between p-4 transition hover:border-zinc-300"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${b.badge}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${b.dot}`} />
                  {b.status}
                </span>
                <span className="font-mono text-xs font-bold text-zinc-700">{b.pct}%</span>
              </div>
              
              <div className="mt-3 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">{b.name}</h3>
                  <p className="mt-1 text-xs text-zinc-500 leading-relaxed">{b.desc}</p>
                </div>
                <BklitRingMeter
                  value={b.pct}
                  size={52}
                  strokeWidth={5}
                  color={b.color}
                  label={`${b.pct}%`}
                  className="shrink-0"
                />
              </div>
            </div>

            <div className="mt-4">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${b.pct}%`, backgroundColor: b.color }}
                />
              </div>
            </div>
          </SpotlightCard>
        ))}
      </div>
    </section>
  );
};

