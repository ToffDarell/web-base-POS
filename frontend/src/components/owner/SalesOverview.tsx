'use client';

import React, { useState } from 'react';
import { useAppState } from '../../context/AppStateContext';
import { NumberTicker } from '../ui/NumberTicker';
import { BklitRingMeter } from '../ui/BklitRingMeter';
import { SpotlightCard } from '../ui/SpotlightCard';

type TimeRange = 'today' | 'yesterday' | 'week' | 'month';

const TIMEFRAME_CONFIG: Record<
  TimeRange,
  { label: string; multiplier: number; growth: string; note: string }
> = {
  today: { label: 'Today (Live Shift)', multiplier: 1.0, growth: '+14% vs yesterday', note: 'Active shift' },
  yesterday: { label: 'Yesterday', multiplier: 0.88, growth: '+5% vs last week', note: 'Closed shift' },
  week: { label: 'This Week', multiplier: 6.4, growth: '+18% vs prev week', note: '7-day rolling' },
  month: { label: 'This Month', multiplier: 25.2, growth: '+22% vs last month', note: 'Current MTD' },
};

const HOURLY_DATA = [
  { time: '8 AM', pct: 25, val: '₱1,200', count: 4 },
  { time: '10 AM', pct: 45, val: '₱2,850', count: 11 },
  { time: '12 PM', pct: 75, val: '₱4,900', count: 18 },
  { time: '2 PM', pct: 55, val: '₱3,400', count: 13 },
  { time: '4 PM', pct: 95, val: '₱7,150', count: 26, isPeak: true },
  { time: '6 PM', pct: 85, val: '₱5,800', count: 22 },
  { time: '8 PM', pct: 40, val: '₱2,150', count: 9 },
];

export const SalesOverview: React.FC = () => {
  const { products, activeBranch } = useAppState();
  const [timeRange, setTimeRange] = useState<TimeRange>('today');

  const config = TIMEFRAME_CONFIG[timeRange];

  // Base sales from current inventory data
  const baseSold = products.reduce(
    (s, p) => s + Math.max(0, p.delivered - p.remaining - p.badOrder) * p.price,
    0
  );
  const baseUnits = products.reduce(
    (s, p) => s + Math.max(0, p.delivered - p.remaining - p.badOrder),
    0
  );

  const grossSales = Math.round(baseSold * config.multiplier);
  const totalUnits = Math.round(baseUnits * config.multiplier);

  // Cash vs Digital Tender split (58% Cash in physical drawer, 42% GCash/Digital)
  const cashSales = Math.round(grossSales * 0.58);
  const digitalSales = grossSales - cashSales;

  // Consignment Split: Store commission (20%) vs Consignment payable to suppliers (80%)
  const storeProfit = Math.round(grossSales * 0.2);
  const supplierPayable = grossSales - storeProfit;

  // Top revenue drivers for this branch
  const topProducts = [...products]
    .map((p) => {
      const soldUnits = Math.max(0, p.delivered - p.remaining - p.badOrder);
      const revenue = Math.round(soldUnits * p.price * config.multiplier);
      return { ...p, soldUnits: Math.round(soldUnits * config.multiplier), revenue };
    })
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  return (
    <div className="space-y-5">
      {/* 1. Branch Header Bar with Time Range Filter */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-2xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
            </span>
            <h2 className="text-base font-bold tracking-tight text-zinc-900">
              {activeBranch.name} Sales Overview
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-zinc-500">
            Cashier on duty: <strong className="text-zinc-700">{activeBranch.cashier}</strong> · Register status: <span className="text-emerald-700 font-semibold">Balanced</span>
          </p>
        </div>

        {/* Timeframe Filter Buttons */}
        <div className="flex items-center rounded-xl border border-zinc-200/80 bg-zinc-100/80 p-0.5 shadow-2xs">
          {(['today', 'yesterday', 'week', 'month'] as TimeRange[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTimeRange(t)}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-all active:scale-95 ${
                timeRange === t
                  ? 'bg-white text-zinc-900 shadow-2xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              {t === 'today' ? 'Today' : t === 'yesterday' ? 'Yesterday' : t === 'week' ? 'This Week' : 'This Month'}
            </button>
          ))}
        </div>
      </section>

      {/* 2. Primary Breakdown: Cash vs GCash & 20/80 Consignment Split */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Payment Tender Breakdown */}
        <SpotlightCard className="p-5 sm:p-6 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-zinc-900">Payment Breakdown</h3>
              <p className="text-xs text-zinc-500">Physical drawer cash vs. GCash transfers</p>
            </div>
            <span className="rounded-md border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
              {config.growth}
            </span>
          </div>

          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row items-center gap-4 rounded-xl border border-zinc-100 bg-zinc-50/70 p-4">
              <BklitRingMeter
                value={58}
                size={84}
                strokeWidth={8}
                color="#10b981"
                label="58%"
                sublabel="Cash"
              />
              <div className="grid grid-cols-2 gap-3 flex-1 w-full">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-600">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    Cash in Drawer
                  </div>
                  <div className="mt-1 font-mono text-xl font-bold text-zinc-900">
                    <NumberTicker value={cashSales} prefix="₱" />
                  </div>
                  <div className="mt-0.5 text-[11px] text-zinc-500">Physical register</div>
                </div>

                <div>
                  <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-600">
                    <span className="h-2 w-2 rounded-full bg-sky-500" />
                    GCash / Digital
                  </div>
                  <div className="mt-1 font-mono text-xl font-bold text-zinc-900">
                    <NumberTicker value={digitalSales} prefix="₱" />
                  </div>
                  <div className="mt-0.5 text-[11px] text-zinc-500">42% via QR</div>
                </div>
              </div>
            </div>

            {/* Visual ratio bar */}
            <div>
              <div className="mb-1.5 flex justify-between text-xs font-medium text-zinc-600">
                <span>Cash: ₱{cashSales.toLocaleString()}</span>
                <span>GCash: ₱{digitalSales.toLocaleString()}</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100 flex">
                <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: '58%' }} />
                <div className="h-full bg-sky-500 transition-all duration-300" style={{ width: '42%' }} />
              </div>
            </div>
          </div>
        </SpotlightCard>

        {/* Consignment 20/80 Profit Split */}
        <SpotlightCard className="p-5 sm:p-6 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-zinc-900">Profit & Consignment Split</h3>
              <p className="text-xs text-zinc-500">Store net earnings vs. supplier payout</p>
            </div>
            <span className="rounded-md border border-amber-200/80 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
              20% Margin
            </span>
          </div>

          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row items-center gap-4 rounded-xl border border-zinc-100 bg-zinc-50/70 p-4">
              <BklitRingMeter
                value={20}
                size={84}
                strokeWidth={8}
                color="#d97706"
                label="20%"
                sublabel="Store"
              />
              <div className="grid grid-cols-2 gap-3 flex-1 w-full">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-medium text-amber-800">
                    <span className="h-2 w-2 rounded-full bg-amber-600" />
                    Store Net Cut
                  </div>
                  <div className="mt-1 font-mono text-xl font-bold text-zinc-900">
                    <NumberTicker value={storeProfit} prefix="₱" />
                  </div>
                  <div className="mt-0.5 text-[11px] text-amber-800">Net retail margin</div>
                </div>

                <div>
                  <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-600">
                    <span className="h-2 w-2 rounded-full bg-zinc-400" />
                    Suppliers
                  </div>
                  <div className="mt-1 font-mono text-xl font-bold text-zinc-800">
                    <NumberTicker value={supplierPayable} prefix="₱" />
                  </div>
                  <div className="mt-0.5 text-[11px] text-zinc-500">80% bakery payout</div>
                </div>
              </div>
            </div>

            {/* Visual ratio bar */}
            <div>
              <div className="mb-1.5 flex justify-between text-xs font-medium text-zinc-600">
                <span>Store Profit (20%): ₱{storeProfit.toLocaleString()}</span>
                <span>Supplier Payables (80%): ₱{supplierPayable.toLocaleString()}</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100 flex">
                <div className="h-full bg-amber-600 transition-all duration-300" style={{ width: '20%' }} />
                <div className="h-full bg-zinc-300 transition-all duration-300" style={{ width: '80%' }} />
              </div>
            </div>
          </div>
        </SpotlightCard>
      </div>



      {/* 3. Hourly Sales Velocity & Top Money-Makers */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_420px]">
        {/* Hourly Sales Chart */}
        <section className="rounded-2xl border border-zinc-200/80 bg-white p-5 sm:p-6 shadow-2xs">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-zinc-900">Sales Velocity (Peak Hours)</h3>
              <p className="text-xs text-zinc-500">Traffic spikes during traveler return trips</p>
            </div>
            <div className="flex items-center gap-1.5 rounded-lg border border-amber-200/80 bg-amber-50/80 px-2.5 py-1 text-xs font-semibold text-amber-800">
              <svg className="h-3.5 w-3.5 text-amber-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
              <span>Peak: 4:00 PM – 6:00 PM</span>
            </div>
          </div>

          <div className="flex h-52 items-end justify-between gap-3 border-b border-dashed border-zinc-200 px-2 pb-2">
            {HOURLY_DATA.map((d) => (
              <div key={d.time} className="group relative flex flex-1 flex-col items-center">
                {/* Tooltip on hover */}
                <div className="pointer-events-none absolute -top-12 z-10 hidden rounded-xl bg-zinc-900 px-2.5 py-1.5 text-center text-[11px] font-bold text-white shadow-lg group-hover:block whitespace-nowrap">
                  <div>{d.val}</div>
                  <div className="text-zinc-400 font-normal">{d.count} orders</div>
                </div>

                {/* Bar */}
                <div className="relative w-full max-w-[42px] flex items-end justify-center">
                  <div
                    className={`w-full rounded-t-md transition-all duration-200 ${
                      d.isPeak
                        ? 'bg-zinc-900 hover:bg-zinc-800'
                        : 'bg-zinc-100 hover:bg-zinc-200'
                    }`}
                    style={{ height: `${d.pct}%`, minHeight: '18px' }}
                  />
                </div>
                <span className={`mt-2 font-mono text-[11px] ${d.isPeak ? 'font-bold text-zinc-900' : 'text-zinc-500'}`}>
                  {d.time}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-3 flex items-center justify-between text-xs text-zinc-500 px-2">
            <span>Morning commuters</span>
            <span>Lunch stopover</span>
            <span className="font-semibold text-zinc-800">Afternoon rush hour (Peak conversion)</span>
          </div>
        </section>

        {/* Top 5 Money Makers */}
        <section className="rounded-2xl border border-zinc-200/80 bg-white p-5 sm:p-6 shadow-2xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-zinc-900">Top Revenue Drivers</h3>
              <p className="text-xs text-zinc-500">Best-selling products at {activeBranch.name}</p>
            </div>
            <span className="text-xs font-semibold text-zinc-600">Volume</span>
          </div>

          <div className="divide-y divide-zinc-100">
            {topProducts.map((p, idx) => (
              <div key={p.id} className="flex items-center justify-between py-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-zinc-100 font-mono text-xs font-bold text-zinc-700">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-zinc-900">{p.name}</div>
                    <div className="text-xs text-zinc-500">{p.category}</div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="font-mono text-sm font-bold text-zinc-900">
                    ₱{p.revenue.toLocaleString()}
                  </div>
                  <div className="flex items-center justify-end gap-1.5 mt-0.5">
                    <span className="text-xs text-zinc-500">{p.soldUnits} sold</span>
                    <span className="text-zinc-300">·</span>
                    {p.remaining <= 10 ? (
                      <span className="rounded-md border border-amber-200/80 bg-amber-50 px-1.5 py-0.5 font-mono text-[11px] font-bold text-amber-700">
                        {p.remaining} left
                      </span>
                    ) : (
                      <span className="font-mono text-[11px] font-medium text-zinc-500">
                        {p.remaining} stock
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
