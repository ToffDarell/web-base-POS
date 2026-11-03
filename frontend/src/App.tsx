'use client';

import React, { useState, useEffect } from 'react';
import { AppStateProvider, useAppState } from './context/AppStateContext';
import { Navbar } from './components/Navbar';
import { ProductCatalog } from './components/cashier/ProductCatalog';
import { CartSummary } from './components/cashier/CartSummary';
import { ReceiveStockModal } from './components/cashier/ReceiveStockModal';
import { BadOrderModal } from './components/cashier/BadOrderModal';
import { RemittanceModal } from './components/cashier/RemittanceModal';
import { QuickAuditTable } from './components/consignment/QuickAuditTable';
import { CommissionCard } from './components/consignment/CommissionCard';
import { ExpiryWatchdog } from './components/owner/ExpiryWatchdog';
import { WorthTheDriveGrid } from './components/owner/WorthTheDriveGrid';
import { ApprovalQueue } from './components/owner/ApprovalQueue';
import { SalesOverview } from './components/owner/SalesOverview';
import { SpotlightCard } from './components/ui/SpotlightCard';
import { NumberTicker } from './components/ui/NumberTicker';
import { BklitSparkline } from './components/ui/BklitSparkline';
import { CommandPalette } from './components/ui/CommandPalette';

const TITLES = {
  cashier: 'Point of Sale',
  consignment: 'Consignment Audit',
  owner: 'Executive Dashboard',
} as const;

const KPI_ICONS = {
  sales: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  stock: 'M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z',
  sold: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z',
  alert: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z',
};

const Kpi: React.FC<{
  label: string;
  value: number;
  prefix?: string;
  suffix?: string;
  hint: string;
  icon: string;
  tile: string;
  chip: string;
  sparkData?: number[];
  sparkColor?: string;
  sparkFill?: string;
}> = ({
  label, value, prefix = '', suffix = '', hint, icon, tile, chip, sparkData, sparkColor, sparkFill
}) => (
  <SpotlightCard className="p-4 shadow-2xs hover:border-zinc-300">
    <div className="flex items-center justify-between">
      <span className="text-xs font-semibold text-zinc-700">{label}</span>
      <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${tile}`}>
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d={icon} />
        </svg>
      </span>
    </div>
    <div className="mt-2 flex items-baseline justify-between gap-2">
      <div className="text-2xl font-bold tracking-tight text-zinc-900">
        <NumberTicker value={value} prefix={prefix} suffix={suffix} />
      </div>
      {sparkData && (
        <BklitSparkline
          data={sparkData}
          color={sparkColor}
          fillColor={sparkFill}
          width={84}
          height={28}
        />
      )}
    </div>
    <div className="mt-2 flex items-center gap-1.5 text-xs">
      <span className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-medium ${chip}`}>{hint}</span>
    </div>
  </SpotlightCard>
);

const MainContent: React.FC = () => {
  const { role, notice, activeBranch, products, badOrders, remittances } = useAppState();
  const [showReceive, setShowReceive] = useState(false);
  const [showBadOrder, setShowBadOrder] = useState(false);
  const [showRemittance, setShowRemittance] = useState(false);
  const [showCommand, setShowCommand] = useState(false);
  const [cartCollapsed, setCartCollapsed] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setShowCommand((prev) => !prev);
      } else if (e.key === '/' && (e.target as HTMLElement)?.tagName !== 'INPUT') {
        e.preventDefault();
        setShowCommand(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const sold = (p: (typeof products)[number]) => Math.max(0, p.delivered - p.remaining - p.badOrder);
  const gross = products.reduce((s, p) => s + sold(p) * p.price, 0);
  const units = products.reduce((s, p) => s + sold(p), 0);
  const expiring = products.filter((p) => p.remaining > 0 && p.expiryDays <= 3).length;
  const pending =
    badOrders.filter((b) => b.status === 'PENDING').length +
    remittances.filter((r) => r.status === 'PENDING').length;

  return (
    <div className="flex min-h-screen flex-col bg-[#f8fafc] text-zinc-900 lg:flex-row">
      <Navbar
        onOpenReceive={() => setShowReceive(true)}
        onOpenBadOrder={() => setShowBadOrder(true)}
        onOpenRemittance={() => setShowRemittance(true)}
        pendingApprovals={pending}
      />

      <div className="min-w-0 flex-1 flex flex-col">
        {/* Workspace Clean Header */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-zinc-200/80 bg-white/95 backdrop-blur-xs px-5 py-3 sm:px-6 shadow-2xs">
          <div className="flex items-center gap-3">
            <h1 className="text-base sm:text-lg font-bold text-zinc-900 tracking-tight">{TITLES[role]}</h1>
            <span className="hidden sm:inline-block h-3.5 w-px bg-zinc-200" />
            <span className="hidden sm:inline text-xs text-zinc-500 font-medium">
              {role === 'cashier' ? 'Active Counter Register' : role === 'consignment' ? 'Physical Inventory Audit' : 'Executive Branch Overview'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCommand(true)}
              className="cursor-pointer hidden sm:inline-flex items-center gap-2 rounded-lg border border-zinc-200/80 bg-zinc-50/80 px-2.5 py-1 text-xs text-zinc-600 hover:border-zinc-300 hover:text-zinc-900 transition shadow-2xs"
            >
              <svg className="h-3.5 w-3.5 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <span>Command Menu</span>
              <kbd className="rounded border border-zinc-200 bg-white px-1.5 py-0.2 font-mono text-[11px] font-semibold text-zinc-700">
                /
              </kbd>
            </button>

            <div className="flex items-center gap-2 rounded-lg border border-zinc-200/80 bg-zinc-50/80 px-2.5 py-1 text-xs">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              <span className="font-semibold text-zinc-800">{activeBranch.name}</span>
              <span className="text-zinc-300">·</span>
              <span className="text-zinc-600">{activeBranch.cashier}</span>
            </div>
          </div>
        </header>

        <div className="space-y-5 p-4 sm:p-6 flex-1">
          {notice && (
            <div role="status" aria-live="polite" className="rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3 text-xs font-medium text-white shadow-md">
              {notice}
            </div>
          )}

          {role === 'cashier' && (
            <div
              className={`grid grid-cols-1 items-start gap-4 transition-all duration-300 ${
                cartCollapsed ? 'grid-cols-1' : 'xl:grid-cols-[380px_1fr]'
              }`}
            >
              <CartSummary
                isCollapsed={cartCollapsed}
                onToggleCollapse={() => setCartCollapsed((prev) => !prev)}
                onExpand={() => setCartCollapsed(false)}
              />
              <ProductCatalog />
            </div>
          )}

          {role === 'consignment' && (
            <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[1fr_340px]">
              <QuickAuditTable />
              <CommissionCard />
            </div>
          )}

          {role === 'owner' && (
            <>
              {/* Executive KPI Cards with Bklit Sparklines & Number Tickers */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
                <Kpi
                  label="Branch Gross Sales"
                  value={gross}
                  prefix="₱"
                  hint={`${units} boxes sold today`}
                  icon={KPI_ICONS.sales}
                  tile="bg-emerald-50 text-emerald-700 border border-emerald-200/60"
                  chip="bg-emerald-50 text-emerald-700"
                  sparkData={[12000, 18500, 24000, 31000, gross]}
                  sparkColor="#10b981"
                  sparkFill="rgba(16, 185, 129, 0.15)"
                />
                <Kpi
                  label="Cash in Register"
                  value={Math.round(gross * 0.58)}
                  prefix="₱"
                  hint={`58% tender · ${activeBranch.cashier}`}
                  icon={KPI_ICONS.stock}
                  tile="bg-sky-50 text-sky-700 border border-sky-200/60"
                  chip="bg-sky-50 text-sky-700"
                  sparkData={[8000, 12500, 16000, 19500, Math.round(gross * 0.58)]}
                  sparkColor="#0284c7"
                  sparkFill="rgba(2, 132, 199, 0.15)"
                />
                <Kpi
                  label="Store Net Cut (20%)"
                  value={Math.round(gross * 0.2)}
                  prefix="₱"
                  hint={`₱${Math.round(gross * 0.8).toLocaleString()} to suppliers`}
                  icon={KPI_ICONS.sold}
                  tile="bg-amber-50 text-amber-800 border border-amber-200/60"
                  chip="bg-amber-50 text-amber-800"
                  sparkData={[2400, 3700, 4800, 6200, Math.round(gross * 0.2)]}
                  sparkColor="#d97706"
                  sparkFill="rgba(217, 119, 6, 0.15)"
                />
                <Kpi
                  label="Action Required"
                  value={pending}
                  suffix=" Pending"
                  hint={`${expiring} expiring in ≤ 3d`}
                  icon={KPI_ICONS.alert}
                  tile={pending > 0 ? 'bg-rose-50 text-rose-700 border border-rose-200/60' : 'bg-zinc-100 text-zinc-700'}
                  chip={pending > 0 ? 'bg-rose-50 text-rose-700 font-semibold' : 'bg-zinc-100 text-zinc-600'}
                  sparkData={[1, 2, 3, 5, pending]}
                  sparkColor="#f43f5e"
                  sparkFill="rgba(244, 63, 94, 0.15)"
                />
              </div>
              <SalesOverview />
              <WorthTheDriveGrid />
              <ExpiryWatchdog />
              <ApprovalQueue />
            </>
          )}
        </div>
      </div>

      <ReceiveStockModal isOpen={showReceive} onClose={() => setShowReceive(false)} />
      <BadOrderModal isOpen={showBadOrder} onClose={() => setShowBadOrder(false)} />
      <RemittanceModal isOpen={showRemittance} onClose={() => setShowRemittance(false)} />
      <CommandPalette isOpen={showCommand} onClose={() => setShowCommand(false)} />
    </div>
  );
};

export const App: React.FC = () => (
  <AppStateProvider>
    <MainContent />
  </AppStateProvider>
);

export default App;

