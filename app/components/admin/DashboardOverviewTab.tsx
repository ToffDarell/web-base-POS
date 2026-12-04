'use client';

import React, { useMemo, useState } from 'react';
import { ArrowRight, AlertTriangle, Building2, Globe, TrendingUp, Package, Wallet, ShoppingBag } from 'lucide-react';
import { AreaChart } from '@/components/charts/area-chart';
import { Area } from '@/components/charts/area';
import { BarChart } from '@/components/charts/bar-chart';
import { Bar } from '@/components/charts/bar';
import { BarXAxis } from '@/components/charts/bar-x-axis';
import { BarYAxis } from '@/components/charts/bar-y-axis';
import { Grid } from '@/components/charts/grid';
import { XAxis } from '@/components/charts/x-axis';
import { ChartTooltip } from '@/components/charts/tooltip/chart-tooltip';
import { PieChart } from '@/components/charts/pie-chart';
import { PieSlice } from '@/components/charts/pie-slice';
import { PieCenter } from '@/components/charts/pie-center';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  computeEndingBalance,
  type BranchInfo,
  type ChargeAccountRecord,
  type ProductMasterRecord,
  type PulloutRecord,
  type RoleType,
  type SalesInvoiceRecord,
  type SupplierRecord
} from '../../lib/pasarabu-data';
import type { BranchInventory } from '../../lib/inventory';
import { productCarriedInBranch } from '../../lib/supplier-formatting';
import { cents, money, rankedItems } from '../../lib/reporting';
import { usePersistedState } from '../../lib/usePersistedState';
import type { AdminTabId } from '../UnifiedTopNav';

const OVERVIEW_SCOPES = ['all', 'branch'] as const;
const OVERVIEW_BREAKDOWNS = ['products', 'departments'] as const;

interface DashboardOverviewTabProps {
  activeRole: RoleType;
  branches: BranchInfo[];
  currentBranch: BranchInfo;
  suppliers?: SupplierRecord[];
  products: ProductMasterRecord[];
  invoices: SalesInvoiceRecord[];
  allInvoices: SalesInvoiceRecord[];
  allPullouts: PulloutRecord[];
  branchInventory: BranchInventory;
  chargeAccounts: ChargeAccountRecord[];
  pullouts: PulloutRecord[];
  onSelectBranch: (branchId: string) => void;
  onNavigateTab: (tab: AdminTabId) => void;
}

const PAYMENT_META: Record<
  SalesInvoiceRecord['paymentMethod'],
  { key: string; label: string; color: string }
> = {
  CASH: { key: 'cash', label: 'Cash', color: '#f97316' },
  GCASH: { key: 'gcash', label: 'GCash', color: '#1e293b' },
  MAYA: { key: 'maya', label: 'Maya', color: '#fb923c' },
  CREDIT_CARD: { key: 'card', label: 'Card', color: '#fbbf24' },
  CHARGE_ACCOUNT: { key: 'charge', label: 'Charge account', color: '#94a3b8' }
};

const shortPeso = (val: number) => {
  if (val >= 1_000_000) return `₱${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `₱${(val / 1_000).toFixed(1)}k`;
  return `₱${Math.round(val).toLocaleString()}`;
};

function parseIsoDay(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

function formatIsoDay(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function DashboardOverviewTab({
  activeRole,
  branches,
  currentBranch,
  suppliers = [],
  products,
  invoices,
  allInvoices,
  allPullouts,
  branchInventory,
  chargeAccounts,
  pullouts,
  onSelectBranch,
  onNavigateTab
}: DashboardOverviewTabProps) {
  const canViewAllBranches = activeRole === 'ADMIN' && branches.length > 1;
  const [scopeMode, setScopeMode] = usePersistedState<'all' | 'branch'>(
    'pasarabu-overview-scope',
    activeRole === 'ADMIN' ? 'all' : 'branch',
    OVERVIEW_SCOPES
  );
  const [breakdownView, setBreakdownView] = usePersistedState<'products' | 'departments'>(
    'pasarabu-overview-breakdown',
    'products',
    OVERVIEW_BREAKDOWNS
  );
  const [hoveredPayment, setHoveredPayment] = useState<number | null>(null);

  const isAllBranches = canViewAllBranches && scopeMode === 'all';
  const scopeLabel = isAllBranches ? `All ${branches.length} branches` : currentBranch.name;

  // Scoped datasets (consolidated across all branches vs single selected branch)
  const scopedInvoices = useMemo(
    () => (isAllBranches ? allInvoices : invoices),
    [isAllBranches, allInvoices, invoices]
  );

  const scopedPullouts = useMemo(
    () => (isAllBranches ? allPullouts : pullouts),
    [isAllBranches, allPullouts, pullouts]
  );

  const scopedProducts = useMemo(() => {
    if (!isAllBranches) return products;
    return branches.flatMap((b) => branchInventory[b.id] ?? []);
  }, [isAllBranches, products, branches, branchInventory]);

  const completedInvoices = useMemo(
    () => scopedInvoices.filter((inv) => inv.status === 'COMPLETED'),
    [scopedInvoices]
  );

  // 1. Top KPI Calculations
  const kpis = useMemo(() => {
    const netSalesCents = completedInvoices.reduce((sum, inv) => sum + cents(inv.netAmount), 0);
    const retailCount = completedInvoices.filter((inv) => inv.pricingTier === 'RETAIL').length;
    const wholesaleCount = completedInvoices.filter((inv) => inv.pricingTier !== 'RETAIL').length;

    const activeProducts = scopedProducts.filter((p) => p.isActive);
    const inventoryRetailValue = activeProducts.reduce(
      (sum, p) => sum + computeEndingBalance(p) * p.retailPrice,
      0
    );

    const supplierById = new Map(suppliers.map((s) => [s.id, s]));
    const supplierByCode = new Map(suppliers.map((s) => [s.code, s]));
    const findSup = (p: ProductMasterRecord) =>
      (p.supplierId ? supplierById.get(p.supplierId) : undefined) ??
      supplierByCode.get(p.supplierCode);

    const lowStockEntries: { id: string; branchName: string; product: ProductMasterRecord; balance: number }[] = [];
    if (isAllBranches) {
      branches.forEach((b) => {
        (branchInventory[b.id] ?? [])
          .filter((p) => p.isActive && productCarriedInBranch(p, findSup(p), b.id))
          .forEach((p) => {
            const bal = computeEndingBalance(p);
            if (bal <= p.minStockAlert) {
              lowStockEntries.push({ id: `${b.id}-${p.id}`, branchName: b.shortName, product: p, balance: bal });
            }
          });
      });
    } else {
      products
        .filter((p) => p.isActive && productCarriedInBranch(p, findSup(p), currentBranch.id))
        .forEach((p) => {
          const bal = computeEndingBalance(p);
          if (bal <= p.minStockAlert) {
            lowStockEntries.push({ id: p.id, branchName: currentBranch.shortName, product: p, balance: bal });
          }
        });
    }
    lowStockEntries.sort((a, b) => a.balance - b.balance);

    const carriedSkuCount = isAllBranches
      ? products.filter((p) => p.isActive).length
      : products.filter((p) => p.isActive && productCarriedInBranch(p, findSup(p), currentBranch.id)).length;

    const receivablesCents = chargeAccounts.reduce(
      (sum, acc) =>
        sum +
        cents(acc.current0to15) +
        cents(acc.days30) +
        cents(acc.days60) +
        cents(acc.days90Plus),
      0
    );

    const unitsSold = completedInvoices.reduce(
      (sum, inv) => sum + inv.items.reduce((s, line) => s + line.qty, 0),
      0
    );
    const pulloutCostCents = scopedPullouts.reduce((sum, po) => sum + cents(po.totalCost), 0);

    return {
      netSales: netSalesCents / 100,
      invoiceCount: completedInvoices.length,
      retailCount,
      wholesaleCount,
      activeSkuCount: carriedSkuCount,
      inventoryRetailValue,
      lowStockItems: lowStockEntries,
      receivables: receivablesCents / 100,
      chargeBuyersCount: chargeAccounts.length,
      unitsSold,
      pulloutCost: pulloutCostCents / 100
    };
  }, [
    completedInvoices,
    scopedProducts,
    products,
    suppliers,
    branches,
    branchInventory,
    isAllBranches,
    currentBranch.id,
    currentBranch.shortName,
    chargeAccounts,
    scopedPullouts
  ]);

  // 2. Branch-by-Branch Sales Comparison (Admin All Branches mode)
  const branchComparisonData = useMemo(() => {
    return branches.map((branch) => {
      const branchSales = allInvoices.filter(
        (sale) => sale.status === 'COMPLETED' && sale.branchId === branch.id
      );
      const retailCents = branchSales
        .filter((s) => s.pricingTier === 'RETAIL')
        .reduce((sum, s) => sum + cents(s.netAmount), 0);
      const wholesaleCents = branchSales
        .filter((s) => s.pricingTier !== 'RETAIL')
        .reduce((sum, s) => sum + cents(s.netAmount), 0);
      const total = (retailCents + wholesaleCents) / 100;
      return {
        id: branch.id,
        branch: branch.shortName.replace(' Branch', ''),
        fullName: branch.name,
        code: branch.code,
        retail: retailCents / 100,
        wholesale: wholesaleCents / 100,
        total,
        invoices: branchSales.length
      };
    });
  }, [branches, allInvoices]);

  // 3. Area Chart Data: 7-Day Daily Sales Trend (Retail vs Wholesale)
  const salesTrendData = useMemo(() => {
    const byDate = new Map<string, { retailCents: number; wholesaleCents: number; count: number }>();
    completedInvoices.forEach((inv) => {
      const dayKey = inv.dateOnly || '2026-10-27';
      const current = byDate.get(dayKey) ?? { retailCents: 0, wholesaleCents: 0, count: 0 };
      if (inv.pricingTier === 'RETAIL') {
        current.retailCents += cents(inv.netAmount);
      } else {
        current.wholesaleCents += cents(inv.netAmount);
      }
      current.count += 1;
      byDate.set(dayKey, current);
    });

    const sortedKeys = [...byDate.keys()].sort();
    const latestDate = sortedKeys.length > 0 ? parseIsoDay(sortedKeys[sortedKeys.length - 1]) : parseIsoDay('2026-10-27');

    // Build a calm 8-day window (7 days ago through latest business date)
    const points: { date: Date; iso: string; retail: number; wholesale: number; total: number; invoices: number }[] = [];
    for (let offset = 7; offset >= 0; offset -= 1) {
      const d = new Date(latestDate);
      d.setDate(latestDate.getDate() - offset);
      const iso = formatIsoDay(d);
      const bucket = byDate.get(iso) ?? { retailCents: 0, wholesaleCents: 0, count: 0 };
      const retail = bucket.retailCents / 100;
      const wholesale = bucket.wholesaleCents / 100;
      points.push({
        date: d,
        iso,
        retail,
        wholesale,
        total: retail + wholesale,
        invoices: bucket.count
      });
    }
    return points;
  }, [completedInvoices]);

  // 4. Donut Chart Data: Payment Method Mix
  const paymentMixData = useMemo(() => {
    const totals = new Map<SalesInvoiceRecord['paymentMethod'], number>();
    completedInvoices.forEach((inv) => {
      totals.set(inv.paymentMethod, (totals.get(inv.paymentMethod) ?? 0) + cents(inv.netAmount));
    });

    const rows = [...totals.entries()]
      .filter(([, amtCents]) => amtCents > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([method, amtCents]) => {
        const meta = PAYMENT_META[method];
        return {
          method: meta.key,
          label: meta.label,
          value: amtCents / 100,
          color: meta.color
        };
      });

    const grandTotal = rows.reduce((s, r) => s + r.value, 0);
    return rows.map((r) => ({
      ...r,
      pct: grandTotal > 0 ? Math.round((r.value / grandTotal) * 100) : 0
    }));
  }, [completedInvoices]);

  const paymentGrandTotal = useMemo(
    () => paymentMixData.reduce((s, r) => s + r.value, 0),
    [paymentMixData]
  );

  // 5. Horizontal Bar Chart Data: Top 6 Selling Products
  const topProductsData = useMemo(() => {
    const fromInvoices = rankedItems(completedInvoices).slice(0, 6);
    if (fromInvoices.length > 0) {
      return fromInvoices.map((item) => ({
        name: item.name.length > 22 ? `${item.name.slice(0, 21)}…` : item.name,
        fullName: item.name,
        units: item.qty,
        revenue: item.grossCents / 100
      }));
    }
    return [...products]
      .filter((p) => p.salesQty > 0)
      .sort((a, b) => b.salesQty - a.salesQty)
      .slice(0, 6)
      .map((p) => ({
        name: p.itemName.length > 22 ? `${p.itemName.slice(0, 21)}…` : p.itemName,
        fullName: p.itemName,
        units: p.salesQty,
        revenue: p.salesQty * p.retailPrice
      }));
  }, [completedInvoices, products]);

  // 6. Department Breakdown Data (toggleable inside the bottom-left Bar card)
  const departmentBarData = useMemo(() => {
    const map = new Map<string, { department: string; retailRev: number; wholesaleRev: number }>();

    completedInvoices.forEach((inv) => {
      const isWholesale = inv.pricingTier !== 'RETAIL';
      inv.items.forEach((line) => {
        const dept = line.department || 'General';
        const row = map.get(dept) ?? { department: dept, retailRev: 0, wholesaleRev: 0 };
        if (isWholesale) row.wholesaleRev += line.lineTotal;
        else row.retailRev += line.lineTotal;
        map.set(dept, row);
      });
    });

    const totalFromInvoices = [...map.values()].reduce((s, r) => s + r.retailRev + r.wholesaleRev, 0);
    if (totalFromInvoices === 0) {
      scopedProducts.forEach((p) => {
        if (p.salesQty <= 0) return;
        const dept = p.department || 'General';
        const row = map.get(dept) ?? { department: dept, retailRev: 0, wholesaleRev: 0 };
        const retailShare = Math.round(p.salesQty * 0.7);
        const wsShare = Math.max(0, p.salesQty - retailShare);
        row.retailRev += retailShare * p.retailPrice;
        row.wholesaleRev += wsShare * p.wholesalePrice;
        map.set(dept, row);
      });
    }

    return [...map.values()]
      .filter((r) => r.retailRev + r.wholesaleRev > 0)
      .sort((a, b) => b.retailRev + b.wholesaleRev - (a.retailRev + a.wholesaleRev))
      .slice(0, 6)
      .map((r) => ({
        department: r.department.length > 15 ? `${r.department.slice(0, 14)}…` : r.department,
        fullDepartment: r.department,
        retail: Math.round(r.retailRev),
        wholesale: Math.round(r.wholesaleRev)
      }));
  }, [completedInvoices, scopedProducts]);

  return (
    <div className="h-full overflow-y-auto bg-background p-4 sm:p-6">
      <div className="mx-auto max-w-[1440px] space-y-5">
        {/* SCOPE SWITCHER BAR — Admin can toggle All Branches vs Single Branch; Manager stays scoped */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-muted-foreground">
            Showing live figures for <strong className="text-foreground">{scopeLabel}</strong>
          </div>

          {canViewAllBranches && (
            <div
              role="group"
              aria-label="Dashboard branch scope"
              className="inline-flex rounded-lg border border-border bg-secondary p-0.5 text-xs"
            >
              <button
                type="button"
                aria-pressed={isAllBranches}
                onClick={() => setScopeMode('all')}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 font-semibold active:scale-[0.97] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                  isAllBranches
                    ? 'bg-card text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Globe className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                <span>All branches ({branches.length})</span>
              </button>
              <button
                type="button"
                aria-pressed={!isAllBranches}
                onClick={() => setScopeMode('branch')}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 font-semibold active:scale-[0.97] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                  !isAllBranches
                    ? 'bg-card text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Building2 className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                <span>{currentBranch.shortName}</span>
              </button>
            </div>
          )}
        </div>

        {/* ROW 1: 4 Warm Orange-Accented KPI Cards */}
        <section aria-label="Key performance indicators" className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          <Card size="sm" className="shadow-2xs">
            <CardHeader>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <CardDescription className="text-xs font-medium">
                    {isAllBranches ? 'Total completed sales' : 'Branch completed sales'}
                  </CardDescription>
                  <CardTitle className="mt-1 font-mono text-2xl font-bold tracking-tight tabular-nums text-foreground">
                    {money(kpis.netSales)}
                  </CardTitle>
                </div>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 dark:bg-orange-500/15 text-orange-500">
                  <TrendingUp className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {kpis.invoiceCount} receipts · {kpis.retailCount} retail, {kpis.wholesaleCount} wholesale
            </CardContent>
          </Card>

          <Card size="sm" className="shadow-2xs">
            <CardHeader>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <CardDescription className="text-xs font-medium">
                    {isAllBranches ? 'Total stock value' : 'Branch stock value'}
                  </CardDescription>
                  <CardTitle className="mt-1 font-mono text-2xl font-bold tracking-tight tabular-nums text-foreground">
                    {money(kpis.inventoryRetailValue)}
                  </CardTitle>
                </div>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 dark:bg-orange-500/15 text-orange-500">
                  <Package className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {kpis.activeSkuCount} products ·{' '}
              <span className={kpis.lowStockItems.length > 0 ? 'font-semibold text-orange-700 dark:text-orange-300' : 'font-semibold text-emerald-600 dark:text-emerald-400'}>
                {kpis.lowStockItems.length === 0
                  ? 'All stocked'
                  : isAllBranches
                    ? `${kpis.lowStockItems.length} low-stock branch alerts`
                    : `${kpis.lowStockItems.length} low on stock`}
              </span>
            </CardContent>
          </Card>

          <Card size="sm" className="shadow-2xs">
            <CardHeader>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <CardDescription className="text-xs font-medium">Customer credit</CardDescription>
                  <CardTitle className="mt-1 font-mono text-2xl font-bold tracking-tight tabular-nums text-foreground">
                    {money(kpis.receivables)}
                  </CardTitle>
                </div>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 dark:bg-orange-500/15 text-orange-500">
                  <Wallet className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {kpis.chargeBuyersCount} unpaid charge accounts
            </CardContent>
          </Card>

          <Card size="sm" className="shadow-2xs">
            <CardHeader>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <CardDescription className="text-xs font-medium">Units sold &amp; returns</CardDescription>
                  <CardTitle className="mt-1 font-mono text-2xl font-bold tracking-tight tabular-nums text-foreground">
                    {kpis.unitsSold.toLocaleString()} units
                  </CardTitle>
                </div>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 dark:bg-orange-500/15 text-orange-500">
                  <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Returned / damaged:{' '}
              <span className="font-mono font-semibold text-rose-700 dark:text-rose-400">
                -{money(kpis.pulloutCost)}
              </span>
            </CardContent>
          </Card>
        </section>

        {/* ROW 2 (Admin All Branches only): Sales by Branch — Bklit BarChart + Clickable Branch Cards */}
        {isAllBranches && (
          <Card className="shadow-2xs">
            <CardHeader className="border-b border-border pb-3">
              <CardTitle className="text-base font-semibold">Sales by branch</CardTitle>
              <CardDescription className="text-xs">
                Consolidated retail &amp; wholesale sales across all {branches.length} stores — click a branch card to drill in
              </CardDescription>
              <CardAction>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[var(--chart-1)]" aria-hidden="true" />
                    Retail
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[var(--chart-2)]" aria-hidden="true" />
                    Wholesale
                  </span>
                </div>
              </CardAction>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-5 pt-3 lg:grid-cols-12 items-center">
              <div className="lg:col-span-7">
                <BarChart
                  data={branchComparisonData}
                  xDataKey="branch"
                  aspectRatio="16 / 7"
                  margin={{ top: 16, right: 16, bottom: 38, left: 16 }}
                  barGap={0.34}
                  animationDuration={550}
                >
                  <Grid horizontal fadeHorizontal={false} numTicksRows={4} strokeDasharray="3,3" />
                  <Bar dataKey="retail" fill="var(--chart-1)" lineCap={6} groupGap={6} fadedOpacity={0.35} />
                  <Bar dataKey="wholesale" fill="var(--chart-2)" lineCap={6} groupGap={6} fadedOpacity={0.35} />
                  <BarXAxis showAllLabels />
                  <ChartTooltip
                    showDatePill={false}
                    rows={(point) => [
                      { color: 'var(--chart-1)', label: 'Retail', value: money(Number(point.retail ?? 0)) },
                      { color: 'var(--chart-2)', label: 'Wholesale', value: money(Number(point.wholesale ?? 0)) },
                      { color: 'var(--foreground)', label: 'Total', value: money(Number(point.total ?? 0)) }
                    ]}
                  />
                </BarChart>
              </div>

              <div className="lg:col-span-5 space-y-2.5">
                {branchComparisonData.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      onSelectBranch(b.id);
                      setScopeMode('branch');
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-background p-3.5 text-left hover:border-emerald-700/50 hover:bg-accent/50 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-foreground truncate">{b.branch}</span>
                        <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                          {b.code}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {b.invoices} {b.invoices === 1 ? 'invoice' : 'invoices'} · Retail {money(b.retail)} · WS {money(b.wholesale)}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="font-mono text-sm font-bold text-foreground tabular-nums">{money(b.total)}</div>
                      <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">Inspect →</div>
                    </div>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* ROW 3: Sales Trend AreaChart (8 cols) + Payment Method Mix Donut PieChart (4 cols) */}
        <section aria-label="Sales trend and payment mix" className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <Card className="xl:col-span-8 shadow-2xs">
            <CardHeader className="border-b border-border pb-3">
              <CardTitle className="text-base font-semibold">Sales trend</CardTitle>
              <CardDescription className="text-xs">
                Last 7 days retail vs. wholesale net sales · {scopeLabel}
              </CardDescription>
              <CardAction>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[var(--chart-1)]" aria-hidden="true" />
                    Retail
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[var(--chart-2)]" aria-hidden="true" />
                    Wholesale
                  </span>
                </div>
              </CardAction>
            </CardHeader>

            <CardContent className="pt-3">
              <AreaChart
                data={salesTrendData}
                xDataKey="date"
                aspectRatio="16 / 7"
                margin={{ top: 20, right: 18, bottom: 38, left: 18 }}
                animationDuration={550}
              >
                <Grid horizontal fadeHorizontal={false} numTicksRows={4} strokeDasharray="3,3" />
                <Area
                  dataKey="retail"
                  fill="var(--chart-1)"
                  stroke="var(--chart-1)"
                  strokeWidth={2}
                  fillOpacity={0.18}
                  fadeBottom={95}
                  showMarkers
                />
                <Area
                  dataKey="wholesale"
                  fill="var(--chart-2)"
                  stroke="var(--chart-2)"
                  strokeWidth={2}
                  fillOpacity={0.16}
                  fadeBottom={95}
                  showMarkers
                />
                <XAxis numTicks={7} />
                <ChartTooltip
                  rows={(point) => [
                    { color: 'var(--chart-1)', label: 'Retail', value: money(Number(point.retail ?? 0)) },
                    { color: 'var(--chart-2)', label: 'Wholesale', value: money(Number(point.wholesale ?? 0)) },
                    { color: 'var(--foreground)', label: 'Day total', value: money(Number(point.total ?? 0)) }
                  ]}
                />
              </AreaChart>
            </CardContent>
          </Card>

          <Card className="xl:col-span-4 shadow-2xs flex flex-col">
            <CardHeader className="border-b border-border pb-3">
              <CardTitle className="text-base font-semibold">Payment method mix</CardTitle>
              <CardDescription className="text-xs">Share of completed net sales</CardDescription>
            </CardHeader>

            <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-3">
              {paymentMixData.length === 0 ? (
                <div className="flex h-[240px] items-center justify-center text-sm text-muted-foreground">
                  No completed payments yet.
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-center">
                    <PieChart
                      data={paymentMixData}
                      size={208}
                      innerRadius={64}
                      padAngle={0.03}
                      cornerRadius={4}
                      hoverOffset={6}
                      hoveredIndex={hoveredPayment}
                      onHoverChange={setHoveredPayment}
                    >
                      {paymentMixData.map((slice, index) => (
                        <PieSlice
                          key={slice.method}
                          index={index}
                          color={slice.color}
                          hoverEffect="translate"
                        />
                      ))}
                      <PieCenter defaultLabel="Total sales">
                        {({ value, label, isHovered }) => (
                          <div className="flex flex-col items-center justify-center text-center leading-tight">
                            <span className="font-mono text-base font-bold text-foreground tabular-nums">
                              {shortPeso(isHovered ? value : paymentGrandTotal)}
                            </span>
                            <span className="mt-0.5 text-[11px] font-medium text-muted-foreground truncate max-w-[100px]">
                              {label}
                            </span>
                          </div>
                        )}
                      </PieCenter>
                    </PieChart>
                  </div>

                  {/* Interactive accessible breakdown — readable without hovering */}
                  <div className="space-y-1.5 border-t border-border pt-3">
                    {paymentMixData.map((entry, idx) => (
                      <div
                        key={entry.method}
                        onMouseEnter={() => setHoveredPayment(idx)}
                        onMouseLeave={() => setHoveredPayment(null)}
                        className={`flex items-center justify-between gap-2 rounded-md px-2 py-1 text-xs transition-colors ${
                          hoveredPayment === idx ? 'bg-secondary' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-xs"
                            style={{ backgroundColor: entry.color }}
                            aria-hidden="true"
                          />
                          <span className="truncate font-medium text-foreground">{entry.label}</span>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0 font-mono tabular-nums">
                          <span className="text-muted-foreground">{entry.pct}%</span>
                          <span className="font-semibold text-foreground">{money(entry.value)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </section>

        {/* ROW 4: Top Selling Products / Departments BarChart (7 cols) + Low Stock Watchlist (5 cols) */}
        <section aria-label="Top products and stock attention" className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <Card className="xl:col-span-7 shadow-2xs">
            <CardHeader className="border-b border-border pb-3">
              <CardTitle className="text-base font-semibold">
                {breakdownView === 'products' ? 'Top selling products' : 'Sales by department'}
              </CardTitle>
              <CardDescription className="text-xs">
                {breakdownView === 'products'
                  ? `Ranked by units sold · ${scopeLabel}`
                  : `Retail vs. wholesale revenue · ${scopeLabel}`}
              </CardDescription>
              <CardAction>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg border border-border bg-secondary p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setBreakdownView('products')}
                      className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                        breakdownView === 'products'
                          ? 'bg-card text-foreground shadow-2xs'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Top products
                    </button>
                    <button
                      type="button"
                      onClick={() => setBreakdownView('departments')}
                      className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                        breakdownView === 'departments'
                          ? 'bg-card text-foreground shadow-2xs'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Departments
                    </button>
                  </div>
                  <Button type="button" variant="outline" size="sm" onClick={() => onNavigateTab('reports')}>
                    <span>Top 10</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </CardAction>
            </CardHeader>

            <CardContent className="pt-3">
              {breakdownView === 'products' ? (
                topProductsData.length === 0 ? (
                  <div className="flex h-[240px] items-center justify-center text-sm text-muted-foreground">
                    No product sales recorded yet.
                  </div>
                ) : (
                  <BarChart
                    data={topProductsData}
                    xDataKey="name"
                    orientation="horizontal"
                    aspectRatio="16 / 8"
                    margin={{ top: 10, right: 24, bottom: 14, left: 158 }}
                    barGap={0.28}
                    animationDuration={500}
                  >
                    <Grid horizontal={false} vertical fadeVertical={false} numTicksColumns={4} strokeDasharray="3,3" />
                    <Bar
                      dataKey="units"
                      fill="var(--chart-1)"
                      lineCap={6}
                      fadedOpacity={0.35}
                      showValue
                      valueLabelPosition="top"
                      valueLabelFormatter={(v) => `${v} pcs`}
                    />
                    <BarYAxis showAllLabels />
                    <ChartTooltip
                      showDatePill={false}
                      rows={(point) => [
                        { color: 'var(--chart-1)', label: 'Units sold', value: `${Number(point.units ?? 0).toLocaleString()} pcs` },
                        { color: 'var(--chart-2)', label: 'Gross revenue', value: money(Number(point.revenue ?? 0)) }
                      ]}
                    />
                  </BarChart>
                )
              ) : departmentBarData.length === 0 ? (
                <div className="flex h-[240px] items-center justify-center text-sm text-muted-foreground">
                  No department sales recorded yet.
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-end gap-3 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-xs bg-[var(--chart-1)]" aria-hidden="true" />
                      Retail
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-xs bg-[var(--chart-2)]" aria-hidden="true" />
                      Wholesale
                    </span>
                  </div>
                  <BarChart
                    data={departmentBarData}
                    xDataKey="department"
                    aspectRatio="16 / 7"
                    margin={{ top: 12, right: 16, bottom: 38, left: 16 }}
                    barGap={0.32}
                    animationDuration={500}
                  >
                    <Grid horizontal fadeHorizontal={false} numTicksRows={4} strokeDasharray="3,3" />
                    <Bar dataKey="retail" fill="var(--chart-1)" lineCap={6} groupGap={5} fadedOpacity={0.35} />
                    <Bar dataKey="wholesale" fill="var(--chart-2)" lineCap={6} groupGap={5} fadedOpacity={0.35} />
                    <BarXAxis showAllLabels />
                    <ChartTooltip
                      showDatePill={false}
                      rows={(point) => [
                        { color: 'var(--chart-1)', label: 'Retail', value: money(Number(point.retail ?? 0)) },
                        { color: 'var(--chart-2)', label: 'Wholesale', value: money(Number(point.wholesale ?? 0)) }
                      ]}
                    />
                  </BarChart>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="xl:col-span-5 shadow-2xs flex flex-col">
            <CardHeader className="border-b border-border pb-3">
              <CardTitle className="text-base font-semibold">Low stock watchlist</CardTitle>
              <CardDescription className="text-xs">
                Items at or below reorder threshold
              </CardDescription>
              <CardAction>
                <Button type="button" variant="outline" size="sm" onClick={() => onNavigateTab('inventory')}>
                  <span>Open inventory</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="flex-1 pt-1">
              {kpis.lowStockItems.length === 0 ? (
                <div className="flex h-[220px] items-center justify-center text-sm text-muted-foreground">
                  All products are comfortably above reorder levels.
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {kpis.lowStockItems.slice(0, 6).map(({ id, branchName, product, balance }) => (
                    <div key={id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-foreground">{product.itemName}</div>
                        <div className="mt-0.5 text-muted-foreground truncate">
                          {isAllBranches ? `${branchName} · ` : ''}
                          {product.supplierName} · Min {product.minStockAlert} {product.uom}
                        </div>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-600/30 bg-amber-50 dark:bg-amber-500/15 px-2 py-0.5 font-mono font-semibold text-amber-900 dark:text-amber-300 tabular-nums">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        {balance} {product.uom}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  );
}
