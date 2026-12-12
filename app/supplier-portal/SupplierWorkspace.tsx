'use client';

import { useOperations } from '../components/OperationsContext';
import { FormattedNumberInput } from '../components/NumericInput';
import { ReportTable } from '../components/reports/ReportTable';
import { money, cents } from '../lib/reporting';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { BarChart } from '@/components/charts/bar-chart';
import { Bar } from '@/components/charts/bar';
import { BarXAxis } from '@/components/charts/bar-x-axis';
import { Grid } from '@/components/charts/grid';
import { ChartTooltip } from '@/components/charts/tooltip/chart-tooltip';
import { PieChart } from '@/components/charts/pie-chart';
import { PieSlice } from '@/components/charts/pie-slice';
import { PieCenter } from '@/components/charts/pie-center';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  Package,
  PackageCheck,
  PackagePlus,
  AlertTriangle,
  TrendingUp,
  Wallet,
  Printer,
  BarChart3,
  Truck,
  RotateCcw,
  CheckCircle2,
  ArrowLeft,
  Building2,
  Send,
  Sun,
  Moon,
  X,
  ChevronDown,
  History,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  Eye,
  Download
} from 'lucide-react';
import { AccountMenu, useAccount } from '../components/AccountContext';
import { NotificationBell } from '../components/NotificationBell';
import { NotificationPopupStack } from '../components/NotificationPopupStack';
import { DeliveryAuditTrailPanel, RequestInlineTimeline } from '../components/DeliveryAuditTrailPanel';
import { SupplierCatalogPanel } from './SupplierCatalogPanel';
import { SupplierReportsHub, type SupplierReportKind } from './SupplierReportsHub';
import { usePersistedState } from '../lib/usePersistedState';
import {
  SUPPLIER_REPLY_LABELS,
  type RestockRequestRecord,
  type SupplierReplyCode
} from '../lib/restock-types';
import {
  computeEndingBalance,
  type BranchInfo,
  type SupplierRecord
} from '../lib/pasarabu-data';
import {
  arrangementLabel,
  branchCoverageLabel,
  paymentTimingLabel,
  supplierCoversBranch
} from '../lib/supplier-formatting';

type SupplierTabId =
  | 'shelf'
  | 'catalog'
  | 'requests'
  | 'logistics'
  | 'returns'
  | 'billing'
  | 'reports';

const VALID_SUPPLIER_TABS: readonly SupplierTabId[] = [
  'shelf',
  'catalog',
  'requests',
  'logistics',
  'returns',
  'billing',
  'reports'
];

const VALID_SUPPLIER_REPORTS: readonly SupplierReportKind[] = [
  'inventory',
  'deliveries',
  'pullouts',
  'billing',
  'settlement'
];

const EMPTY_SUPPLIER: SupplierRecord = {
  id: '',
  code: '',
  name: 'Loading supplier…',
  tinNo: '—',
  terms: 'CONS',
  contactPerson: '—',
  phone: '—',
  email: '—',
  address: '—',
  bankDetails: '—',
  cutoffSchedule: '—',
  isActive: true
};

const EMPTY_BRANCH: BranchInfo = {
  id: '',
  code: 'BRANCH',
  name: 'Loading branch…',
  shortName: 'Loading…',
  address: '',
  tinNo: '',
  minNo: '',
  permitNo: '',
  shiftNo: '',
  registerNo: ''
};

export default function SupplierPortalPage() {
  const account = useAccount();
  const isAdmin = account.role === 'ADMIN';
  const {
    branches,
    selectedBranchId,
    setSelectedBranchId,
    products,
    suppliers,
    categories,
    receivings,
    pullouts,
    supplierBills,
    restockRequests,
    deliveryPlans,
    auditEvents,
    catalogItems,
    payables,
    notifications,
    unreadNotificationCount,
    createDeliveryPlan,
    cancelDeliveryPlan,
    updateRestockRequest,
    upsertSupplierCatalogItem,
    markNotificationRead,
    markAllNotificationsRead
  } = useOperations();
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [collapsed, setCollapsed] = useState(false);
  const [viewingPaymentProof, setViewingPaymentProof] = useState<{
    billNumber: string;
    amount: number;
    proofImageUrl: string;
    proofFileName?: string | null;
  } | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setTheme(localStorage.getItem('pasarabu-theme') === 'dark' ? 'dark' : 'light');
  }, []);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    localStorage.setItem('pasarabu-theme', next);
  };

  const [selectedSupplierCode, setSelectedSupplierCode] = usePersistedState<string>(
    'pasarabu-portal-supplier-code',
    ''
  );
  const [activeTab, setActiveTab] = usePersistedState<SupplierTabId>(
    'pasarabu-portal-tab',
    'shelf',
    VALID_SUPPLIER_TABS,
    'tab'
  );
  const [selectedReport, setSelectedReport] = usePersistedState<SupplierReportKind>(
    'pasarabu-portal-report',
    'inventory',
    VALID_SUPPLIER_REPORTS,
    'report'
  );
  const [hoveredPayout, setHoveredPayout] = useState<number | null>(null);
  const [expandedAuditReqId, setExpandedAuditReqId] = useState<string | null>(null);
  const [deliveriesSubTab, setDeliveriesSubTab] = useState<'planned' | 'receipts' | 'audit'>('planned');
  const [showVoucherModal, setShowVoucherModal] = useState<boolean>(false);
  const [showRestockModal, setShowRestockModal] = useState<boolean>(false);
  const [restockSentBanner, setRestockSentBanner] = useState<string | null>(null);
  const [restockNotes, setRestockNotes] = useState<string>(
    'Restocking low-inventory SKUs tomorrow morning at 8:30 AM.'
  );
  const [planExpectedDate, setPlanExpectedDate] = useState<string>(() => {
    const tomorrow = new Date(Date.now() + 86_400_000);
    return tomorrow.toISOString().slice(0, 10);
  });
  const [planLinkedRequest, setPlanLinkedRequest] = useState<RestockRequestRecord | null>(null);
  const [planSelectedQtys, setPlanSelectedQtys] = useState<Record<string, string>>({});
  const [planError, setPlanError] = useState<string>('');
  const [submittingPlan, setSubmittingPlan] = useState<boolean>(false);
  const [decliningRequest, setDecliningRequest] = useState<RestockRequestRecord | null>(null);
  const [declineReply, setDeclineReply] = useState<string>('');
  const [replyCode, setReplyCode] = useState<SupplierReplyCode>('OUT_OF_STOCK');
  const [replyBackInStockDate, setReplyBackInStockDate] = useState<string>('');
  const [submittingDecline, setSubmittingDecline] = useState<boolean>(false);

  const consignmentSuppliers = useMemo(
    () => suppliers.filter((s) => s.isActive),
    [suppliers]
  );

  const currentSupplier = useMemo(
    () =>
      consignmentSuppliers.find((s) => s.code === selectedSupplierCode) ||
      consignmentSuppliers[0] ||
      EMPTY_SUPPLIER,
    [consignmentSuppliers, selectedSupplierCode]
  );

  const supplierProducts = useMemo(
    () => products.filter((p) => p.supplierCode === currentSupplier.code),
    [currentSupplier.code, products]
  );

  const supplierDeliveries = useMemo(
    () => receivings.filter((r) => r.supplierCode === currentSupplier.code),
    [currentSupplier.code, receivings]
  );

  const supplierPullouts = useMemo(
    () => pullouts.filter((po) => po.supplierCode === currentSupplier.code),
    [currentSupplier.code, pullouts]
  );

  const supplierAuditEvents = useMemo(
    () =>
      auditEvents.filter(
        (ev) =>
          ev.supplierId === currentSupplier.id &&
          (!selectedBranchId || ev.branchId === selectedBranchId)
      ),
    [auditEvents, currentSupplier.id, selectedBranchId]
  );

  const metrics = useMemo(() => {
    let totalBeg = 0;
    let totalDel = 0;
    let totalSold = 0;
    let totalPullout = 0;
    let totalShelfStock = 0;
    let grossSalesAtRetail = 0;
    let grossCostPayable = 0;
    let pulloutDeductionValue = 0;
    let lowStockCount = 0;

    supplierProducts.forEach((p) => {
      const endingBal = computeEndingBalance(p);
      totalBeg += p.beginningQty;
      totalDel += p.deliveriesQty;
      totalSold += p.salesQty;
      totalPullout += p.pulloutQty;
      totalShelfStock += endingBal;

      grossSalesAtRetail += p.salesQty * p.retailPrice;
      grossCostPayable += p.salesQty * p.unitCost;
      pulloutDeductionValue += p.pulloutQty * p.unitCost;

      if (endingBal <= p.minStockAlert) {
        lowStockCount += 1;
      }
    });

    const netRemittanceDue = Math.max(0, grossCostPayable - pulloutDeductionValue);
    const shelfValuationAtCost = supplierProducts.reduce(
      (acc, p) => acc + computeEndingBalance(p) * p.unitCost,
      0
    );

    return {
      totalBeg,
      totalDel,
      totalSold,
      totalPullout,
      totalShelfStock,
      grossSalesAtRetail,
      grossCostPayable,
      pulloutDeductionValue,
      netRemittanceDue,
      shelfValuationAtCost,
      lowStockCount
    };
  }, [supplierProducts]);

  const supplierPayables = useMemo(
    () => payables.filter((p) => p.supplierCode === currentSupplier.code),
    [payables, currentSupplier.code]
  );

  const openSupplierPayables = useMemo(
    () => supplierPayables.filter((p) => p.status !== 'PAID'),
    [supplierPayables]
  );

  const settledSupplierPayables = useMemo(
    () => supplierPayables.filter((p) => p.status === 'PAID'),
    [supplierPayables]
  );

  const supplierPaymentHistory = useMemo(
    () =>
      supplierPayables
        .flatMap((bill) =>
          bill.payments.map((pmt) => ({
            ...pmt,
            billNumber: bill.billNumber,
            drNumber: bill.drNumber,
            branchName: bill.branchName,
            billStatus: bill.status
          }))
        )
        .sort((a, b) => b.paidAt.localeCompare(a.paidAt)),
    [supplierPayables]
  );

  const receivablesTotal = useMemo(() => {
    if (supplierPayables.length > 0) {
      return (
        openSupplierPayables.reduce((total, bill) => total + cents(bill.balanceDue), 0) / 100
      );
    }
    return (
      supplierBills
        .filter((bill) => bill.supplierCode === currentSupplier.code)
        .reduce((total, bill) => total + cents(bill.total) - cents(bill.paid), 0) / 100
    );
  }, [openSupplierPayables, supplierPayables.length, supplierBills, currentSupplier.code]);

  const supplierStockChartData = useMemo(() => {
    return [...supplierProducts]
      .sort((a, b) => b.salesQty - a.salesQty)
      .slice(0, 6)
      .map((p) => {
        const cleanName = p.itemName.replace(new RegExp(`^${currentSupplier.name}\\s*`, 'i'), '').trim() || p.itemName;
        const shortName = cleanName.length > 14 ? `${cleanName.slice(0, 13)}…` : cleanName;
        return {
          sku: shortName,
          fullName: p.itemName,
          sold: p.salesQty,
          onShelf: computeEndingBalance(p),
          delivered: p.deliveriesQty,
          minAlert: p.minStockAlert,
          uom: p.uom
        };
      });
  }, [supplierProducts, currentSupplier.name]);

  const supplierPayoutChartData = useMemo(() => {
    const bills = supplierBills.filter((bill) => bill.supplierCode === currentSupplier.code);
    const settledCents = bills.reduce((sum, bill) => sum + cents(bill.paid), 0);
    const pendingCents = bills.reduce((sum, bill) => sum + Math.max(0, cents(bill.total) - cents(bill.paid)), 0);

    const settled = settledCents / 100;
    const pending = pendingCents > 0 || settledCents > 0 ? pendingCents / 100 : metrics.netRemittanceDue;
    const total = settled + pending;

    const slices = [
      { key: 'settled', label: 'Settled', value: settled, color: '#047857' },
      { key: 'pending', label: 'Pending receivable', value: pending, color: '#b45309' }
    ].filter((s) => s.value > 0);

    return {
      total,
      slices: slices.map((s) => ({
        ...s,
        pct: total > 0 ? Math.round((s.value / total) * 100) : 0
      }))
    };
  }, [supplierBills, currentSupplier.code, metrics.netRemittanceDue]);

  const shortPeso = (val: number) => {
    if (val >= 1_000_000) return `₱${(val / 1_000_000).toFixed(1)}M`;
    if (val >= 1_000) return `₱${(val / 1_000).toFixed(1)}k`;
    return `₱${Math.round(val).toLocaleString()}`;
  };

  const supplierRestockRequests = useMemo(
    () => restockRequests.filter((r) => r.supplierId === currentSupplier.id),
    [restockRequests, currentSupplier.id]
  );

  const openRestockRequestsCount = useMemo(
    () =>
      supplierRestockRequests.filter((r) => r.status === 'REQUESTED' || r.status === 'PARTIAL')
        .length,
    [supplierRestockRequests]
  );

  const supplierDeliveryPlans = useMemo(
    () => deliveryPlans.filter((p) => p.supplierId === currentSupplier.id),
    [deliveryPlans, currentSupplier.id]
  );

  const openPlanDelivery = (linkedReq?: RestockRequestRecord | null) => {
    setPlanLinkedRequest(linkedReq ?? null);
    setPlanError('');
    const nextQtys: Record<string, string> = {};
    if (linkedReq) {
      for (const item of linkedReq.items) {
        if (linkedReq.status === 'PARTIAL' && item.remainingQty <= 0) continue;
        const qtyToPlan = item.remainingQty > 0 ? item.remainingQty : item.requestedQty;
        nextQtys[item.productId] = String(qtyToPlan);
      }
      const scopeTag =
        linkedReq.mode === 'CUSTOM' && linkedReq.customItemName
          ? ` (Custom: ${linkedReq.customQty} ${linkedReq.customUom || 'pcs'} ${linkedReq.customItemName})`
          : linkedReq.mode === 'CATEGORY' && linkedReq.categoryName
            ? ` (${linkedReq.categoryName})`
            : '';
      setRestockNotes(
        linkedReq.notes
          ? `Fulfilling ${linkedReq.requestNumber}${scopeTag}: ${linkedReq.notes}`
          : `Fulfilling store restock request ${linkedReq.requestNumber}${scopeTag}.`
      );
      if (linkedReq.neededByDate) {
        setPlanExpectedDate(linkedReq.neededByDate);
      } else {
        setPlanExpectedDate(new Date(Date.now() + 86_400_000).toISOString().slice(0, 10));
      }
    } else {
      for (const p of supplierProducts) {
        const bal = computeEndingBalance(p);
        if (bal <= p.minStockAlert) {
          nextQtys[p.id] = String(Math.max(10, p.minStockAlert * 2 - bal));
        }
      }
      setPlanExpectedDate(new Date(Date.now() + 86_400_000).toISOString().slice(0, 10));
      setRestockNotes('Restocking low-inventory SKUs on scheduled delivery run.');
    }
    setPlanSelectedQtys(nextQtys);
    setShowRestockModal(true);
  };

  const navGroups: {
    label: string;
    items: {
      id: SupplierTabId;
      domId?: string;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      count?: number;
      alert?: boolean;
    }[];
  }[] = [
    {
      label: 'Daily work',
      items: [
        { id: 'shelf', domId: 'shelf-tab', label: 'Stock alerts', icon: Package, count: metrics.lowStockCount, alert: metrics.lowStockCount > 0 },
        { id: 'catalog', label: 'My catalog & stock', icon: PackageCheck, count: supplierProducts.length },
        { id: 'requests', label: 'Restock requests', icon: PackagePlus, count: openRestockRequestsCount, alert: openRestockRequestsCount > 0 },
        { id: 'logistics', label: 'Deliveries', icon: Truck, count: supplierDeliveries.length + supplierDeliveryPlans.filter((p) => p.status === 'PLANNED').length },
        { id: 'returns', label: 'Returns & pullouts', icon: RotateCcw, count: supplierPullouts.length, alert: supplierPullouts.length > 0 }
      ]
    },
    {
      label: 'Money & reports',
      items: [
        { id: 'billing', label: 'Billing & payments', icon: Wallet, count: openSupplierPayables.length, alert: openSupplierPayables.some((p) => p.isOverdue) },
        { id: 'reports', domId: 'reports-tab', label: 'Reports', icon: BarChart3 }
      ]
    }
  ];

  const allNavItems = navGroups.flatMap((g) => g.items);

  function selectTab(tab: SupplierTabId) {
    setActiveTab(tab);
    setMobileOpen(false);
    mainRef.current?.scrollTo({ top: 0 });
  }

  function openReport(kind: SupplierReportKind) {
    setSelectedReport(kind);
    setActiveTab('reports');
    setMobileOpen(false);
    mainRef.current?.scrollTo({ top: 0 });
  }

  const currentBranch =
    branches.find((b) => b.id === selectedBranchId) || branches[0] || EMPTY_BRANCH;
  const isCurrentBranchActiveCoverage =
    !currentSupplier.id || !currentBranch.id || supplierCoversBranch(currentSupplier, currentBranch.id);

  const activeTitle =
    activeTab === 'shelf'
      ? 'Stock alerts'
      : activeTab === 'catalog'
      ? 'My catalog & warehouse stock'
      : activeTab === 'requests'
      ? 'Store restock requests'
      : activeTab === 'logistics'
      ? 'Deliveries & planned dispatches'
      : activeTab === 'returns'
      ? 'Returns & bad order pullouts'
      : activeTab === 'billing'
      ? 'Billing & payments'
      : 'Reports';

  const renderSidebarContent = (isCompact: boolean) => (
    <div className="flex h-full flex-col">
      {/* Brand Row */}
      <div className={`flex h-13 items-center border-b border-sidebar-border px-3 ${isCompact ? 'justify-center' : 'justify-between'}`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-orange-500 to-orange-600 text-sm font-bold text-white shadow-sm shadow-orange-500/25">
            P
          </span>
          {!isCompact && (
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight text-sidebar-foreground leading-none">
                PASARABU
              </div>
              <div className="mt-0.5 text-[11px] font-medium text-muted-foreground truncate">
                Supplier portal
              </div>
            </div>
          )}
        </div>

        {!isCompact && (
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="hidden lg:flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground transition-colors cursor-pointer"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Expand button when collapsed */}
      {isCompact && (
        <div className="hidden lg:flex justify-center pt-2.5">
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground transition-colors cursor-pointer"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Primary Action: Plan a delivery (active coverage branches only) */}
      <div className={`px-3 pt-2.5 ${isCompact ? 'flex justify-center' : ''}`}>
        <Button
          type="button"
          size={isCompact ? 'icon' : 'default'}
          disabled={!isCurrentBranchActiveCoverage}
          onClick={() => {
            setMobileOpen(false);
            openPlanDelivery(null);
          }}
          title={
            isCurrentBranchActiveCoverage
              ? 'Plan a delivery'
              : 'Historical branch — deliveries are paused for this branch'
          }
          className={isCompact ? 'h-9 w-9 rounded-lg' : 'h-9 w-full justify-start gap-2 rounded-lg px-3 font-semibold shadow-2xs'}
        >
          <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
          {!isCompact && <span>Plan a delivery</span>}
        </Button>
      </div>

      {/* Active Branch Selector */}
      {!isCompact && (
        <div className="px-3 pt-2">
          <label htmlFor="supplier-branch-select" className="block px-1 pb-1 text-[11px] font-medium text-muted-foreground">
            Store branch
          </label>
          <div className="relative flex items-center">
            <Building2 className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            <select
              id="supplier-branch-select"
              aria-label="Branch"
              value={selectedBranchId}
              onChange={(event) => setSelectedBranchId(event.target.value)}
              className="h-8 w-full appearance-none rounded-lg border border-input bg-secondary/70 pl-8 pr-7 text-xs font-medium text-foreground hover:border-slate-400 dark:hover:border-slate-500 focus:border-primary focus:outline-hidden transition-colors cursor-pointer"
            >
              {branches.map((branch) => {
                const activeCov = supplierCoversBranch(currentSupplier, branch.id);
                return (
                  <option key={branch.id} value={branch.id}>
                    {branch.shortName}
                    {!activeCov ? ' (Historical · read-only)' : ''}
                  </option>
                );
              })}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
          </div>
        </div>
      )}

      {/* 2-Group Navigation */}
      <nav aria-label="Supplier portal navigation" className="flex-1 overflow-y-auto px-3 pt-2 pb-1.5 space-y-2">
        {navGroups.map((group) => (
          <div key={group.label} className="space-y-0.5">
            {!isCompact && (
              <div className="px-2 pb-0.5 text-[11px] font-semibold text-muted-foreground">
                {group.label}
              </div>
            )}
            <div role="tablist" aria-label={group.label} className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isSelected = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    id={item.domId}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    title={item.label}
                    onClick={() => selectTab(item.id)}
                    className={`group relative flex h-8.5 w-full items-center rounded-lg text-[13px] active:scale-[0.97] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                      isCompact ? 'justify-center px-0' : 'justify-between px-2.5'
                    } ${
                      isSelected
                        ? 'bg-gradient-to-r from-orange-500 to-orange-600 font-semibold text-white shadow-sm shadow-orange-500/25'
                        : 'font-medium text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground'
                    }`}
                  >
                    <span className={`flex items-center min-w-0 ${isCompact ? '' : 'gap-2.5'}`}>
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          isSelected
                            ? 'text-white'
                            : 'text-muted-foreground group-hover:text-sidebar-foreground'
                        }`}
                      />
                      {!isCompact && <span className="truncate">{item.label}</span>}
                    </span>

                    {!isCompact && item.count !== undefined && (
                      <span
                        className={`ml-2 rounded-full px-1.5 py-0.2 font-mono text-[11px] font-semibold tabular-nums ${
                          item.alert
                            ? isSelected
                              ? 'bg-white/25 text-white'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                            : isSelected
                            ? 'bg-white/20 text-white'
                            : 'bg-secondary text-muted-foreground'
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Account and supplier controls */}
      <div className="border-t border-sidebar-border p-2.5 space-y-2">
        {isAdmin && !isCompact && consignmentSuppliers.length > 0 && (
          <div className="rounded-lg border border-border bg-secondary/40 p-2 space-y-1.5">
            <label htmlFor="vendor-account-select" className="block text-[11px] font-medium text-muted-foreground">
              Inspect supplier
            </label>
            <select
              id="vendor-account-select"
              value={currentSupplier.code}
              onChange={(e) => setSelectedSupplierCode(e.target.value)}
              className="h-8 w-full rounded-md border border-input bg-card px-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 focus:border-primary focus:outline-hidden cursor-pointer"
            >
              {consignmentSuppliers.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name} ({s.terms})
                </option>
              ))}
            </select>
            <Link
              href="/"
              className="flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-input bg-card text-xs font-semibold text-foreground hover:bg-accent transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to store</span>
            </Link>
          </div>
        )}

        <AccountMenu compact={isCompact} />

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === 'light' ? 'Dark' : 'Light'} Mode`}
          title={`Switch to ${theme === 'light' ? 'Dark' : 'Light'} Mode`}
          className={`flex h-8 w-full items-center rounded-lg border border-input bg-background px-2.5 text-xs font-medium text-foreground hover:bg-accent transition-colors cursor-pointer ${
            isCompact ? 'justify-center px-0' : 'justify-between'
          }`}
        >
          <span className="flex items-center gap-2">
            {theme === 'light' ? (
              <Sun className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
            ) : (
              <Moon className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
            )}
            {!isCompact && <span>{theme === 'light' ? 'Daylight mode' : 'Dark mode'}</span>}
          </span>
          {!isCompact && <span className="text-[11px] text-muted-foreground">Switch</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div
      className={`supplier-portal flex h-screen flex-col lg:flex-row overflow-hidden bg-background text-foreground ${
        theme === 'dark' ? 'supplier-dark dark' : 'supplier-light'
      }`}
    >
      {/* 1. DESKTOP LEFT SIDEBAR */}
      <aside
        aria-label="Supplier Sidebar"
        className={`hidden lg:flex shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 print:hidden ${
          collapsed ? 'w-[72px]' : 'w-60'
        }`}
      >
        {renderSidebarContent(collapsed)}
      </aside>

      {/* 2. MOBILE & TABLET STICKY HEADER + QUICK PICKER */}
      <header className="lg:hidden sticky top-0 z-40 shrink-0 border-b border-border bg-card text-card-foreground print:hidden">
        <div className="flex h-14 items-center justify-between gap-2 px-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open supplier menu"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-input bg-background text-foreground hover:bg-accent cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-orange-700 text-xs font-bold text-white">
              P
            </span>
            <div className="min-w-0 leading-none">
              <div className="text-sm font-bold tracking-tight truncate">{currentSupplier.name}</div>
              <div className="mt-0.5 text-[11px] text-muted-foreground">Supplier portal</div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <NotificationBell
              notifications={notifications}
              unreadCount={unreadNotificationCount}
              onMarkRead={markNotificationRead}
              onMarkAllRead={markAllNotificationsRead}
              onSelectNotification={(notif) => {
                if (notif.branchId && notif.branchId !== selectedBranchId) {
                  setSelectedBranchId(notif.branchId);
                }
                if (notif.kind === 'RESTOCK_REQUEST') {
                  setActiveTab('requests');
                } else if (notif.kind === 'CATALOG_REVIEWED') {
                  setActiveTab('catalog');
                } else if (notif.kind === 'PAYABLE_PAID') {
                  setActiveTab('billing');
                } else if (notif.kind === 'PULLOUT_LOGGED') {
                  setActiveTab('returns');
                } else {
                  setActiveTab('logistics');
                }
              }}
            />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'Dark' : 'Light'} Mode`}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-input bg-background text-foreground hover:bg-accent active:scale-[0.97] cursor-pointer"
            >
              {theme === 'light' ? (
                <Sun className="h-4 w-4 text-amber-700" />
              ) : (
                <Moon className="h-4 w-4 text-slate-300" />
              )}
            </button>
            <Button
              type="button"
              size="sm"
              disabled={!isCurrentBranchActiveCoverage || isAdmin}
              title={
                isAdmin
                  ? 'Admin preview mode — sign in as Supplier to schedule deliveries'
                  : !isCurrentBranchActiveCoverage
                    ? 'Deliveries are paused for historical branches'
                    : undefined
              }
              onClick={() => openPlanDelivery(null)}
              className="h-9 rounded-lg px-3 font-semibold active:scale-[0.97]"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Deliver</span>
            </Button>
          </div>
        </div>

        {/* Mobile Quick Section + Branch Strip */}
        <div className="flex flex-wrap items-center gap-2 border-t border-border bg-secondary/50 px-3 py-2">
          <label className="flex flex-1 min-w-[140px] items-center gap-2 text-xs font-medium text-muted-foreground">
            <span>Page</span>
            <select
              aria-label="Supplier section"
              value={activeTab}
              onChange={(e) => selectTab(e.target.value as SupplierTabId)}
              className="h-9 flex-1 rounded-md border border-input bg-card px-2.5 text-xs font-semibold text-foreground"
            >
              {allNavItems.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <select
            aria-label="Mobile Branch Selector"
            value={selectedBranchId}
            onChange={(e) => setSelectedBranchId(e.target.value)}
            className="h-9 max-w-[160px] rounded-md border border-input bg-card px-2.5 text-xs font-medium text-foreground"
          >
            {branches.map((branch) => {
              const activeCov = supplierCoversBranch(currentSupplier, branch.id);
              return (
                <option key={branch.id} value={branch.id}>
                  {branch.shortName}
                  {!activeCov ? ' (Historical · read-only)' : ''}
                </option>
              );
            })}
          </select>
        </div>
      </header>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex print:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-sidebar text-sidebar-foreground shadow-2xl border-r border-sidebar-border">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close supplier menu"
              className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            {renderSidebarContent(false)}
          </div>
        </div>
      )}

      {/* 3. RIGHT WORKSPACE COLUMN */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Quiet Context Top Bar (Desktop — Mobile uses unified top bar above) */}
        <div className="hidden lg:flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-6 py-2.5 print:hidden">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <h1 className="text-lg font-semibold tracking-tight text-foreground">
              {currentSupplier.name}
            </h1>
            <span className="rounded-md border border-emerald-700/25 bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              {arrangementLabel(currentSupplier.terms)} · {paymentTimingLabel(currentSupplier)}
            </span>
            <span className="hidden md:inline text-xs text-muted-foreground">
              · {currentBranch.shortName} · {branchCoverageLabel(currentSupplier, branches)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <NotificationBell
              notifications={notifications}
              unreadCount={unreadNotificationCount}
              onMarkRead={markNotificationRead}
              onMarkAllRead={markAllNotificationsRead}
              onSelectNotification={(notif) => {
                if (notif.branchId && notif.branchId !== selectedBranchId) {
                  setSelectedBranchId(notif.branchId);
                }
                if (notif.kind === 'RESTOCK_REQUEST') {
                  setActiveTab('requests');
                } else if (notif.kind === 'CATALOG_REVIEWED') {
                  setActiveTab('catalog');
                } else if (notif.kind === 'PAYABLE_PAID') {
                  setActiveTab('billing');
                } else if (notif.kind === 'PULLOUT_LOGGED') {
                  setActiveTab('returns');
                } else {
                  setActiveTab('logistics');
                }
              }}
            />
          </div>
        </div>

        {/* Scrollable Workspace Content */}
        <main ref={mainRef} className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Historical-only branch notice */}
          {!isCurrentBranchActiveCoverage && (
            <div
              role="status"
              className="flex items-center gap-2.5 rounded-xl border border-amber-600/30 bg-amber-50 dark:bg-amber-500/15 px-4 py-3 text-xs font-medium text-amber-900 dark:text-amber-200 print:hidden"
            >
              <AlertTriangle className="h-4 w-4 text-amber-700 dark:text-amber-400 shrink-0" aria-hidden="true" />
              <span>
                <strong>Historical branch ({currentBranch.shortName})</strong> — past stock, sales, and payout records remain readable, while new deliveries are paused for this branch.
              </span>
            </div>
          )}

          {/* Restock Notice Sent Banner */}
          {restockSentBanner && (
            <div
              role="status"
              className="flex items-center justify-between gap-3 rounded-xl border border-emerald-700/30 bg-emerald-50 dark:bg-emerald-500/15 px-4 py-3 text-xs font-medium text-emerald-900 dark:text-emerald-200"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                <span>{restockSentBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setRestockSentBanner(null)}
                aria-label="Dismiss alert"
                className="rounded p-0.5 hover:bg-emerald-200/60 dark:hover:bg-emerald-500/20 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* 4 Clickable Summary KPI Tiles + Charts (Home Stock Alerts overview only so focused tabs appear immediately at top) */}
          {activeTab === 'shelf' && (
            <>
          <section aria-label="Vendor Performance Summary" className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
            <button
              type="button"
              onClick={() => selectTab('shelf')}
              className={`text-left rounded-xl border bg-card p-4 transition-colors cursor-pointer ${
                activeTab === 'shelf'
                  ? 'border-emerald-700 ring-2 ring-emerald-700/15'
                  : 'border-border hover:border-slate-400 dark:hover:border-slate-600'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground">Stock alerts →</span>
                <Package className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-mono text-3xl font-bold text-foreground tabular-nums">{metrics.lowStockCount}</span>
                <span className="text-xs text-muted-foreground">items need restock</span>
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className="truncate font-mono">Shelf value {money(metrics.shelfValuationAtCost)}</span>
                {metrics.lowStockCount > 0 ? (
                  <span className="shrink-0 rounded-md border border-rose-300 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-rose-800 dark:text-rose-300">
                    {metrics.lowStockCount} low
                  </span>
                ) : (
                  <span className="shrink-0 font-semibold text-emerald-700 dark:text-emerald-400">Healthy</span>
                )}
              </div>
            </button>

            <button
              type="button"
              onClick={() => openReport('inventory')}
              className="text-left rounded-xl border border-border bg-card p-4 transition-colors hover:border-slate-400 dark:hover:border-slate-600 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground">Inventory report →</span>
                <TrendingUp className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-mono text-3xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">{metrics.totalSold}</span>
                <span className="text-xs text-muted-foreground">units sold</span>
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>Gross payable</span>
                <span className="font-mono font-semibold text-foreground tabular-nums">
                  {money(metrics.grossCostPayable)}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => selectTab('returns')}
              className="text-left rounded-xl border border-border bg-card p-4 transition-colors hover:border-rose-400/70 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground">Returns &amp; pullouts →</span>
                <RotateCcw className="h-4 w-4 text-rose-700 dark:text-rose-400" aria-hidden="true" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-mono text-3xl font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                  -{money(metrics.pulloutDeductionValue)}
                </span>
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>Returned / damaged</span>
                <span className="font-mono font-semibold text-rose-700 dark:text-rose-300 tabular-nums">
                  {metrics.totalPullout} pcs
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => selectTab('billing')}
              className="text-left rounded-xl border border-emerald-700/35 bg-emerald-50/40 dark:bg-emerald-500/10 p-4 transition-colors hover:border-emerald-700/70 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">Billing &amp; payments →</span>
                <Wallet className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-mono text-3xl font-bold text-foreground tabular-nums">
                  {money(receivablesTotal)}
                </span>
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-emerald-900 dark:text-emerald-300">
                <span>Unpaid balance</span>
                <span className="font-semibold">View bills →</span>
              </div>
            </button>
          </section>

          {/* 2 Calm Supplier Charts: Only render when supplier has data (avoid giant blank boxes) */}
          {(supplierStockChartData.length > 0 || supplierPayoutChartData.slices.length > 0) && (
          <section
            aria-label="Supplier inventory and payout overview"
            className="grid grid-cols-1 gap-4 xl:grid-cols-12 print:hidden"
          >
            <Card className="xl:col-span-8 shadow-2xs">
              <CardHeader className="border-b border-border pb-3">
                <CardTitle className="text-base font-semibold">Stock movement by product</CardTitle>
                <CardDescription className="text-xs">
                  Units sold vs. remaining on shelf · {currentBranch.shortName}
                </CardDescription>
                <CardAction>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-xs bg-[var(--chart-1)]" aria-hidden="true" />
                      Sold
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-xs bg-[var(--chart-2)]" aria-hidden="true" />
                      On shelf
                    </span>
                  </div>
                </CardAction>
              </CardHeader>
              <CardContent className="pt-3">
                {supplierStockChartData.length === 0 ? (
                  <div className="flex h-[220px] items-center justify-center text-sm text-muted-foreground">
                    No active products listed for this supplier.
                  </div>
                ) : (
                  <BarChart
                    data={supplierStockChartData}
                    xDataKey="sku"
                    aspectRatio="16 / 6.5"
                    margin={{ top: 14, right: 16, bottom: 38, left: 16 }}
                    barGap={0.32}
                    animationDuration={500}
                  >
                    <Grid horizontal fadeHorizontal={false} numTicksRows={4} strokeDasharray="3,3" />
                    <Bar dataKey="sold" fill="var(--chart-1)" lineCap={6} groupGap={5} fadedOpacity={0.35} />
                    <Bar dataKey="onShelf" fill="var(--chart-2)" lineCap={6} groupGap={5} fadedOpacity={0.35} />
                    <BarXAxis showAllLabels />
                    <ChartTooltip
                      showDatePill={false}
                      rows={(point) => [
                        { color: 'var(--chart-1)', label: 'Sold', value: `${Number(point.sold ?? 0).toLocaleString()} ${String(point.uom ?? 'pcs')}` },
                        { color: 'var(--chart-2)', label: 'On shelf', value: `${Number(point.onShelf ?? 0).toLocaleString()} ${String(point.uom ?? 'pcs')}` },
                        { color: 'var(--muted-foreground)', label: 'Reorder alert', value: `${Number(point.minAlert ?? 0)} ${String(point.uom ?? 'pcs')}` }
                      ]}
                    />
                  </BarChart>
                )}
              </CardContent>
            </Card>

            <Card className="xl:col-span-4 shadow-2xs flex flex-col">
              <CardHeader className="border-b border-border pb-3">
                <CardTitle className="text-base font-semibold">Payout status</CardTitle>
                <CardDescription className="text-xs">Settled vs. pending balance</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-3">
                {supplierPayoutChartData.slices.length === 0 ? (
                  <div className="flex h-[200px] items-center justify-center text-sm text-muted-foreground">
                    No billing balances recorded yet.
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-center">
                      <PieChart
                        data={supplierPayoutChartData.slices}
                        size={196}
                        innerRadius={60}
                        padAngle={0.03}
                        cornerRadius={4}
                        hoverOffset={6}
                        hoveredIndex={hoveredPayout}
                        onHoverChange={setHoveredPayout}
                      >
                        {supplierPayoutChartData.slices.map((slice, index) => (
                          <PieSlice
                            key={slice.key}
                            index={index}
                            color={slice.color}
                            hoverEffect="translate"
                          />
                        ))}
                        <PieCenter defaultLabel="Total billed">
                          {({ value, label, isHovered }) => (
                            <div className="flex flex-col items-center justify-center text-center leading-tight">
                              <span className="font-mono text-base font-bold text-foreground tabular-nums">
                                {shortPeso(isHovered ? value : supplierPayoutChartData.total)}
                              </span>
                              <span className="mt-0.5 text-[11px] font-medium text-muted-foreground truncate max-w-[96px]">
                                {label}
                              </span>
                            </div>
                          )}
                        </PieCenter>
                      </PieChart>
                    </div>

                    <div className="space-y-1.5 border-t border-border pt-3">
                      {supplierPayoutChartData.slices.map((slice, idx) => (
                        <div
                          key={slice.key}
                          onMouseEnter={() => setHoveredPayout(idx)}
                          onMouseLeave={() => setHoveredPayout(null)}
                          className={`flex items-center justify-between gap-2 rounded-md px-2 py-1 text-xs transition-colors ${
                            hoveredPayout === idx ? 'bg-secondary' : ''
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-xs"
                              style={{ backgroundColor: slice.color }}
                              aria-hidden="true"
                            />
                            <span className="truncate font-medium text-foreground">{slice.label}</span>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0 font-mono tabular-nums">
                            <span className="text-muted-foreground">{slice.pct}%</span>
                            <span className="font-semibold text-foreground">{money(slice.value)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </section>
          )}
            </>
          )}

          {/* Dedicated Reports Hub (mirrors Admin Reports & BIR) OR Operational Workspace Card */}
          {activeTab === 'reports' ? (
            <SupplierReportsHub
              selectedReport={selectedReport}
              onSelectReport={setSelectedReport}
              supplier={currentSupplier}
              branch={currentBranch}
              preparedBy={account.fullName || account.username}
              products={supplierProducts}
              deliveries={supplierDeliveries}
              pullouts={supplierPullouts}
              openPayables={openSupplierPayables}
              settledPayables={settledSupplierPayables}
              paymentHistory={supplierPaymentHistory}
              metrics={metrics}
              onOpenSettlementVoucher={() => setShowVoucherModal(true)}
            />
          ) : (
          <section id="supplier-active-report" className="rounded-xl border border-border bg-card p-5 shadow-2xs space-y-4">
            <div data-no-print="true" className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-3.5">
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-foreground">
                  {activeTitle}
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {currentSupplier.name} · {currentBranch.name} · Payout: <span className="font-mono">{currentSupplier.bankDetails}</span>
                </p>
              </div>
              {activeTab === 'billing' && (
                <Button type="button" size="sm" variant="outline" onClick={() => openReport('billing')}>
                  <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Print billing report</span>
                </Button>
              )}
              {activeTab === 'returns' && (
                <Button type="button" size="sm" variant="outline" onClick={() => openReport('pullouts')}>
                  <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Print pullouts report</span>
                </Button>
              )}
            </div>

            {/* MY CATALOG & WAREHOUSE AVAILABILITY */}
            {activeTab === 'catalog' && (
              <SupplierCatalogPanel
                supplierId={currentSupplier.id}
                supplierName={currentSupplier.name}
                products={supplierProducts}
                categories={categories}
                catalogItems={catalogItems}
                isAdminPreview={isAdmin}
                onUpsertCatalogItem={upsertSupplierCatalogItem}
              />
            )}

            {/* BILLING & PAYMENT HISTORY (BACKED BY LIVE AP PAYABLES) */}
            {activeTab === 'billing' && (
              <div className="space-y-6">
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Unpaid &amp; partial bills ({openSupplierPayables.length})
                    </h3>
                    {openSupplierPayables.length === 0 && settledSupplierPayables.length > 0 && (
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-700/25 bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>All bills paid · ₱0.00 balance due</span>
                      </span>
                    )}
                  </div>
                  <div className="overflow-x-auto">
                    <ReportTable
                      headers={['Bill / Delivery #', 'Terms', 'Due date', 'Total', 'Paid', 'Balance', 'Status']}
                      rows={openSupplierPayables.map((p) => [
                        p.drNumber ? `${p.billNumber} (${p.drNumber})` : p.billNumber,
                        p.termsLabel,
                        p.dueDate,
                        money(p.amountDue),
                        money(p.amountPaid),
                        money(p.balanceDue),
                        p.isOverdue ? `OVERDUE (${Math.abs(p.daysUntilDue)}d)` : p.status
                      ])}
                      empty="No unpaid bills for this branch right now."
                    />
                  </div>
                </div>

                {/* Paid & Settled Bills (always visible so paid bills never vanish) */}
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Paid bills ({settledSupplierPayables.length})
                  </h3>
                  <div className="overflow-x-auto">
                    <ReportTable
                      headers={['Bill / Delivery #', 'Terms', 'Due date', 'Total', 'Paid', 'Method', 'Status']}
                      rows={settledSupplierPayables.map((p) => {
                        const lastPayment = p.payments[0];
                        const methodText = lastPayment
                          ? lastPayment.method === 'BANK_TRANSFER'
                            ? 'Bank transfer'
                            : lastPayment.method === 'GCASH'
                              ? 'GCash'
                              : lastPayment.method === 'CHECK_PDC'
                                ? 'Check / PDC'
                                : 'Cash'
                          : 'Paid';
                        return [
                          p.drNumber ? `${p.billNumber} (${p.drNumber})` : p.billNumber,
                          p.termsLabel,
                          p.dueDate,
                          money(p.amountDue),
                          money(p.amountPaid),
                          lastPayment?.referenceNo ? `${methodText} · ${lastPayment.referenceNo}` : methodText,
                          'PAID'
                        ];
                      })}
                      empty="No paid bills recorded for this branch yet."
                    />
                  </div>
                </div>

                {/* Detailed Payment History Log */}
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Payment history ({supplierPaymentHistory.length})
                  </h3>
                  <div className="overflow-x-auto">
                    <ReportTable
                      headers={['Date paid', 'Bill / Delivery #', 'Method', 'Reference / Notes', 'Proof', 'Recorded by', 'Amount paid']}
                      rows={supplierPaymentHistory.map((pmt) => {
                        const dt = new Date(pmt.paidAt);
                        const dateLabel = Number.isNaN(dt.getTime())
                          ? pmt.paidAt
                          : dt.toLocaleString('en-PH', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                              hour: 'numeric',
                              minute: '2-digit'
                            });
                        const methodText =
                          pmt.method === 'BANK_TRANSFER'
                            ? 'Bank transfer'
                            : pmt.method === 'GCASH'
                              ? 'GCash'
                              : pmt.method === 'CHECK_PDC'
                                ? 'Check / PDC'
                                : 'Cash';
                        const refNotes = [pmt.referenceNo ? `Ref: ${pmt.referenceNo}` : '', pmt.notes]
                          .filter(Boolean)
                          .join(' · ') || '—';
                        return [
                          dateLabel,
                          pmt.drNumber ? `${pmt.billNumber} (${pmt.drNumber})` : pmt.billNumber,
                          methodText,
                          refNotes,
                          pmt.proofImageUrl ? (
                            <button
                              key={`proof-${pmt.id}`}
                              type="button"
                              onClick={() =>
                                setViewingPaymentProof({
                                  billNumber: pmt.billNumber,
                                  amount: pmt.amount,
                                  proofImageUrl: pmt.proofImageUrl!,
                                  proofFileName: pmt.proofFileName
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 active:scale-[0.97] transition-[background-color,transform] duration-150 cursor-pointer whitespace-nowrap"
                            >
                              <Eye className="h-3 w-3" aria-hidden="true" />
                              <span>View proof</span>
                            </button>
                          ) : (
                            '—'
                          ),
                          pmt.recordedBy,
                          money(pmt.amount)
                        ];
                      })}
                      empty="No payments recorded by the store yet."
                    />
                  </div>
                </div>
              </div>
            )}

            {/* STOCK ALERTS */}
            {activeTab === 'shelf' && (
              <div className="space-y-4">
                {metrics.lowStockCount > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-600/30 bg-amber-50 dark:bg-amber-500/15 p-4">
                    <div className="flex items-center gap-3">
                      <AlertTriangle className="h-5 w-5 text-amber-700 dark:text-amber-400 shrink-0" aria-hidden="true" />
                      <div>
                        <h3 className="text-sm font-semibold text-amber-950 dark:text-amber-200">
                          Restock alert: {metrics.lowStockCount} item(s) at or below minimum shelf threshold
                        </h3>
                        <p className="text-xs text-amber-900 dark:text-amber-200">
                          Deliver fresh batches to {currentBranch.shortName} to replenish low stock.
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!isCurrentBranchActiveCoverage || isAdmin}
                      onClick={() => openPlanDelivery(null)}
                    >
                      Schedule delivery
                    </Button>
                  </div>
                )}

                {supplierProducts.filter((item) => computeEndingBalance(item) <= item.minStockAlert).length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border bg-background/60 p-8 text-center space-y-1.5">
                    <h3 className="text-sm font-semibold text-foreground">
                      {supplierProducts.length === 0
                        ? `No products listed in ${currentBranch.shortName} yet`
                        : 'All your products are well stocked'}
                    </h3>
                    <p className="text-xs text-muted-foreground max-w-md mx-auto">
                      {supplierProducts.length === 0
                        ? 'Open "My catalog & stock" to submit products for the store to approve, or check Restock requests.'
                        : 'None of your items are below the store’s low-stock alert level right now.'}
                    </p>
                  </div>
                ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-border bg-secondary/60 text-xs font-semibold text-muted-foreground">
                        <th className="py-3 px-3">Barcode</th>
                        <th className="py-3 px-3">Product</th>
                        <th className="py-3 px-2 text-center">Unit</th>
                        <th className="py-3 px-3 text-right">Your cost</th>
                        <th className="py-3 px-3 text-right">Store price</th>
                        <th className="py-3 px-2 text-right">Starting</th>
                        <th className="py-3 px-2 text-right">Delivered</th>
                        <th className="py-3 px-2 text-right">Sold</th>
                        <th className="py-3 px-2 text-right">Returned</th>
                        <th className="py-3 px-3 text-right">On shelf</th>
                        <th className="py-3 px-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border text-xs">
                      {supplierProducts
                        .filter((item) => computeEndingBalance(item) <= item.minStockAlert)
                        .map((item) => {
                        const liveBal = computeEndingBalance(item);
                        const needsRestock = liveBal <= item.minStockAlert;
                        return (
                          <tr key={item.id} className="hover:bg-accent/50 transition-colors">
                            <td className="py-3 px-3 font-mono text-muted-foreground">{item.barcode}</td>
                            <td className="py-3 px-3">
                              <div className="font-semibold text-foreground">{item.itemName}</div>
                              <div className="text-xs text-muted-foreground">
                                Rack: {item.section} · Min: {item.minStockAlert} {item.uom}
                              </div>
                            </td>
                            <td className="py-3 px-2 text-center font-mono text-muted-foreground">{item.uom}</td>
                            <td className="py-3 px-3 text-right font-mono font-medium text-foreground tabular-nums">
                              {money(item.unitCost)}
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-muted-foreground tabular-nums">
                              {money(item.retailPrice)}
                            </td>
                            <td className="py-3 px-2 text-right font-mono text-muted-foreground tabular-nums">{item.beginningQty}</td>
                            <td className="py-3 px-2 text-right font-mono text-foreground tabular-nums">+{item.deliveriesQty}</td>
                            <td className="py-3 px-2 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                              {item.salesQty}
                            </td>
                            <td className="py-3 px-2 text-right font-mono text-rose-700 dark:text-rose-400 tabular-nums">
                              {item.pulloutQty > 0 ? `-${item.pulloutQty}` : '0'}
                            </td>
                            <td className="py-3 px-3 text-right font-mono font-bold text-foreground tabular-nums">
                              {liveBal} {item.uom}
                            </td>
                            <td className="py-3 px-3 text-center">
                              {needsRestock ? (
                                <span className="inline-flex items-center rounded-md border border-rose-300 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-500/15 px-2 py-0.5 text-xs font-semibold text-rose-800 dark:text-rose-300">
                                  Restock
                                </span>
                              ) : (
                                <span className="inline-flex items-center rounded-md border border-emerald-700/25 bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                                  In stock
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                )}
              </div>
            )}

            {/* STORE RESTOCK REQUESTS */}
            {activeTab === 'requests' && (
              <div className="space-y-3">
                {supplierRestockRequests.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    No restock requests from {currentBranch.shortName} yet.
                  </p>
                ) : (
                  supplierRestockRequests.map((req) => (
                    <div
                      key={req.id}
                      className="rounded-xl border border-border bg-background p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-semibold text-foreground">
                              {req.requestNumber}
                            </span>
                            <span
                              className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${
                                req.status === 'REQUESTED'
                                  ? 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300'
                                  : req.status === 'PARTIAL'
                                    ? 'bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-300'
                                    : req.status === 'PLANNED'
                                      ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-300'
                                      : req.status === 'RECEIVED'
                                        ? 'bg-secondary text-muted-foreground'
                                        : 'bg-rose-100 text-rose-900 dark:bg-rose-500/20 dark:text-rose-300'
                              }`}
                            >
                              {req.status}
                            </span>
                            <span className="rounded bg-secondary px-2 py-0.5 text-[11px] font-medium text-foreground">
                              {req.branchName}
                            </span>
                            {req.notes.startsWith('Replacement for ') && (
                              <span className="rounded-md border border-rose-300 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-rose-800 dark:text-rose-300">
                                REPLACEMENT
                              </span>
                            )}
                            {req.mode === 'CATEGORY' && req.categoryName && (
                              <span className="rounded bg-secondary px-2 py-0.5 text-[11px] font-medium text-foreground">
                                Category: {req.categoryName}
                              </span>
                            )}
                            {req.mode === 'CUSTOM' && req.customItemName && (
                              <span className="rounded bg-sky-100 dark:bg-sky-500/20 px-2 py-0.5 text-[11px] font-semibold text-sky-900 dark:text-sky-300">
                                Custom request: {req.customQty} {req.customUom || 'pcs'} {req.customItemName}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            Requested by <strong className="text-foreground">{req.requestedBy}</strong>
                            {req.neededByDate ? ` · Needed by ${req.neededByDate}` : ''}
                          </p>
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {new Date(req.createdAt).toLocaleDateString('en-PH', {
                            month: 'short',
                            day: 'numeric'
                          })}
                        </span>
                      </div>

                      {req.items.length > 0 && (
                        <div className="rounded-lg border border-border bg-card p-3 space-y-1.5">
                          {req.items.map((item) => (
                            <div
                              key={item.id}
                              className="flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <span className="font-medium text-foreground">{item.itemName}</span>
                              <div className="flex items-center gap-2 font-mono">
                                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                  {item.requestedQty} {item.uom}
                                </span>
                                {item.remainingQty > 0 && (item.deliveredQty > 0 || item.plannedQty > 0) && (
                                  <span className="rounded bg-amber-100 dark:bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900 dark:text-amber-300">
                                    {item.deliveredQty > 0
                                      ? `Delivered ${item.deliveredQty} · ${item.remainingQty} remaining`
                                      : `Planned ${item.plannedQty} · ${item.remainingQty} remaining`}
                                  </span>
                                )}
                                {req.status === 'PARTIAL' && item.remainingQty === 0 && (
                                  <span className="rounded bg-emerald-100 dark:bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                                    {item.deliveredQty >= item.requestedQty ? 'Delivered' : 'Scheduled'}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {req.notes && (
                        <p className="text-xs text-muted-foreground">
                          Store note: <span className="text-foreground">{req.notes}</span>
                        </p>
                      )}

                      {(req.supplierReplyCode || req.supplierReply) && (
                        <div className="rounded-lg border border-amber-500/30 bg-amber-50 dark:bg-amber-500/15 px-3 py-2 text-xs text-amber-950 dark:text-amber-200">
                          <strong>
                            {req.supplierReplyCode
                              ? SUPPLIER_REPLY_LABELS[req.supplierReplyCode]
                              : 'Your reply'}
                          </strong>
                          {req.supplierReply ? `: ${req.supplierReply}` : ''}
                          {req.backInStockDate ? ` · Back in stock: ${req.backInStockDate}` : ''}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          aria-expanded={expandedAuditReqId === req.id}
                          onClick={() =>
                            setExpandedAuditReqId((prev) => (prev === req.id ? null : req.id))
                          }
                        >
                          <History className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            Timeline (
                            {
                              supplierAuditEvents.filter((ev) => ev.restockRequestId === req.id)
                                .length
                            }
                            )
                          </span>
                        </Button>

                        {(req.status === 'REQUESTED' || req.status === 'PARTIAL') && (
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isAdmin}
                              title={isAdmin ? 'Sign in as a Supplier account to respond' : undefined}
                              onClick={() => {
                                setDecliningRequest(req);
                                setReplyCode('OUT_OF_STOCK');
                                setDeclineReply(req.supplierReply || '');
                                setReplyBackInStockDate(req.backInStockDate || '');
                              }}
                            >
                              Reply / Status
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              disabled={!isCurrentBranchActiveCoverage || isAdmin}
                              title={
                                isAdmin
                                  ? 'Admin preview mode — sign in as Supplier to schedule deliveries'
                                  : !isCurrentBranchActiveCoverage
                                    ? 'Deliveries are paused for historical branches'
                                    : undefined
                              }
                              onClick={() => openPlanDelivery(req)}
                            >
                              <Send className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                {req.status === 'PARTIAL'
                                  ? 'Plan remaining delivery'
                                  : 'Plan delivery for request'}
                              </span>
                            </Button>
                          </div>
                        )}
                      </div>

                      {expandedAuditReqId === req.id && (
                        <RequestInlineTimeline
                          events={supplierAuditEvents.filter(
                            (ev) => ev.restockRequestId === req.id
                          )}
                        />
                      )}
                    </div>
                  ))
                )}

                <div className="pt-2">
                  <DeliveryAuditTrailPanel
                    events={supplierAuditEvents}
                    title="Request & Delivery Transaction Audit Trail"
                    subtitle={`Chronological record of store requests, your replies, planned deliveries, and verified branch receipts for ${currentBranch.shortName}.`}
                  />
                </div>
              </div>
            )}

            {/* DELIVERY REPORTS & PLANNED DISPATCHES */}
            {activeTab === 'logistics' && (
              <div className="space-y-4">
                {/* 3 Clean Horizontal Sub-Tabs inside Deliveries */}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div
                    role="tablist"
                    aria-label="Deliveries sections"
                    className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border bg-secondary/50 p-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={deliveriesSubTab === 'planned'}
                      onClick={() => setDeliveriesSubTab('planned')}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs transition-colors cursor-pointer ${
                        deliveriesSubTab === 'planned'
                          ? 'bg-card font-semibold text-foreground shadow-2xs ring-1 ring-border'
                          : 'font-medium text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Planned dispatches ({supplierDeliveryPlans.length})</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={deliveriesSubTab === 'receipts'}
                      onClick={() => setDeliveriesSubTab('receipts')}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs transition-colors cursor-pointer ${
                        deliveriesSubTab === 'receipts'
                          ? 'bg-card font-semibold text-foreground shadow-2xs ring-1 ring-border'
                          : 'font-medium text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Verified receipts ({supplierDeliveries.length})</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={deliveriesSubTab === 'audit'}
                      onClick={() => setDeliveriesSubTab('audit')}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs transition-colors cursor-pointer ${
                        deliveriesSubTab === 'audit'
                          ? 'bg-card font-semibold text-foreground shadow-2xs ring-1 ring-border'
                          : 'font-medium text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <History className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Audit trail ({supplierAuditEvents.length})</span>
                    </button>
                  </div>

                  {deliveriesSubTab === 'planned' && (
                    <Button
                      type="button"
                      size="sm"
                      disabled={!isCurrentBranchActiveCoverage || isAdmin}
                      title={
                        isAdmin
                          ? 'Admin preview mode — sign in as Supplier to plan deliveries'
                          : !isCurrentBranchActiveCoverage
                            ? 'Deliveries are paused for historical branches'
                            : undefined
                      }
                      onClick={() => openPlanDelivery(null)}
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Plan a delivery</span>
                    </Button>
                  )}
                </div>

                {/* Sub-tab 1: Planned Deliveries */}
                {deliveriesSubTab === 'planned' && (
                <div className="space-y-2.5">

                  {supplierDeliveryPlans.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-border bg-background/60 p-4 text-center text-xs text-muted-foreground">
                      No planned deliveries scheduled for {currentBranch.shortName} yet.
                    </p>
                  ) : (
                    supplierDeliveryPlans.map((plan) => {
                      const linkedReq = plan.restockRequestId
                        ? supplierRestockRequests.find((r) => r.id === plan.restockRequestId)
                        : undefined;
                      const reqItemByProduct = new Map(
                        (linkedReq?.items ?? []).map((ri) => [ri.productId, ri])
                      );
                      const isRequestIncomplete =
                        plan.status !== 'CANCELLED' &&
                        Boolean(
                          linkedReq &&
                            (linkedReq.status === 'PARTIAL' ||
                              ((linkedReq.status === 'REQUESTED' || linkedReq.status === 'PLANNED') &&
                                linkedReq.items.some((ri) => ri.remainingQty > 0)))
                        );
                      const isPartialPlan =
                        plan.status !== 'CANCELLED' &&
                        (isRequestIncomplete ||
                          plan.items.some((item) => {
                            const ri = reqItemByProduct.get(item.productId);
                            return ri ? item.plannedQty < ri.requestedQty : false;
                          }));

                      return (
                        <div
                          key={plan.id}
                          className="rounded-xl border border-border bg-background p-4 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-sm font-semibold text-foreground">
                                {plan.planNumber}
                              </span>
                              <span
                                className={`rounded-md px-2 py-0.5 font-mono text-xs font-semibold ${
                                  plan.status === 'PLANNED'
                                    ? 'border border-amber-600/30 bg-amber-50 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300'
                                    : plan.status === 'RECEIVED'
                                      ? 'border border-emerald-700/25 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                                      : 'bg-secondary text-muted-foreground'
                                }`}
                              >
                                {plan.status}
                              </span>
                              {isPartialPlan && (
                                <span
                                  className={`rounded-md px-2 py-0.5 font-mono text-xs font-semibold ${
                                    isRequestIncomplete
                                      ? 'border border-amber-600/30 bg-amber-50 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300'
                                      : 'border border-sky-600/30 bg-sky-50 text-sky-900 dark:bg-sky-500/15 dark:text-sky-300'
                                  }`}
                                >
                                  {isRequestIncomplete ? 'PARTIAL · INCOMPLETE' : 'PARTIAL'}
                                </span>
                              )}
                              {plan.restockRequestNumber && (
                                <span className="font-mono text-xs text-muted-foreground">
                                  For {plan.restockRequestNumber}
                                </span>
                              )}
                            </div>
                            {plan.expectedDate && (
                              <span className="font-mono text-xs text-muted-foreground">
                                ETA: {plan.expectedDate}
                              </span>
                            )}
                          </div>
                          {plan.items.length > 0 && (
                            <div className="space-y-1 text-xs">
                              {plan.items.map((item) => {
                                const reqItem = reqItemByProduct.get(item.productId);
                                const hasRemaining = Boolean(
                                  isRequestIncomplete &&
                                    reqItem &&
                                    reqItem.remainingQty > 0 &&
                                    plan.status !== 'CANCELLED'
                                );
                                const isShortShipment = Boolean(
                                  reqItem &&
                                    item.plannedQty < reqItem.requestedQty &&
                                    plan.status !== 'CANCELLED'
                                );
                                return (
                                  <div
                                    key={item.id}
                                    className="flex flex-wrap items-center justify-between gap-2"
                                  >
                                    <span className="text-foreground">{item.itemName}</span>
                                    <div className="flex items-center gap-2 font-mono">
                                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                        +{item.plannedQty} {item.uom}
                                      </span>
                                      {reqItem && (hasRemaining || isShortShipment) && (
                                        <span className="rounded bg-amber-100 dark:bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900 dark:text-amber-300">
                                          {hasRemaining
                                            ? `of ${reqItem.requestedQty} · ${reqItem.remainingQty} remaining`
                                            : `of ${reqItem.requestedQty} requested`}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                          {plan.notes && (
                            <p className="text-xs text-muted-foreground">{plan.notes}</p>
                          )}
                          {(isRequestIncomplete || (plan.status === 'PLANNED' && !isAdmin)) && (
                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2">
                              {isRequestIncomplete && linkedReq ? (
                                <span className="text-xs font-medium text-amber-800 dark:text-amber-300">
                                  Remaining balance still open on {linkedReq.requestNumber}
                                </span>
                              ) : (
                                <span />
                              )}
                              <div className="flex flex-wrap items-center gap-2">
                                {plan.status === 'PLANNED' && !isAdmin && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => void cancelDeliveryPlan(plan.id)}
                                  >
                                    Cancel plan
                                  </Button>
                                )}
                                {isRequestIncomplete && linkedReq && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={!isCurrentBranchActiveCoverage || isAdmin}
                                    title={
                                      isAdmin
                                        ? 'Admin preview mode — sign in as Supplier to schedule deliveries'
                                        : !isCurrentBranchActiveCoverage
                                          ? 'Deliveries are paused for historical branches'
                                          : undefined
                                    }
                                    onClick={() => openPlanDelivery(linkedReq)}
                                  >
                                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Plan remaining delivery</span>
                                  </Button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
                )}

                {/* Sub-tab 3: Delivery & Request Transaction Audit Trail */}
                {deliveriesSubTab === 'audit' && (
                <div className="space-y-2.5">
                  <DeliveryAuditTrailPanel
                    events={supplierAuditEvents}
                    title="Delivery & Request Transaction Audit Trail"
                    subtitle={`Every request, supplier reply, scheduled delivery, and verified store receiving logged chronologically for ${currentBranch.shortName}.`}
                  />
                </div>
                )}

                {/* Sub-tab 2: Verified DR# Receipts */}
                {deliveriesSubTab === 'receipts' && (
                <div className="space-y-2.5">
                  {supplierDeliveries.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted-foreground">No deliveries logged for this branch yet.</p>
                  ) : (
                    supplierDeliveries.map((dr) => (
                      <div key={dr.id} className="rounded-xl border border-border bg-background p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-sm font-semibold text-foreground">{dr.drNumber}</span>
                          <span className="rounded-md border border-emerald-700/25 bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                            {dr.status}
                          </span>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          Received: <strong className="text-foreground">{dr.receivedAt}</strong> · Clerk:{' '}
                          <strong className="text-foreground">{dr.receivedBy}</strong>
                        </div>
                        <p className="text-xs text-muted-foreground">{dr.notes}</p>
                        <div className="flex justify-between border-t border-border pt-2 font-mono text-xs text-foreground">
                          <span>Total delivered: {dr.totalQty} pcs</span>
                          <span className="font-bold">Batch value: {money(dr.totalCost)}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
                )}
              </div>
            )}

            {/* RETURNS & BAD ORDER PULLOUTS */}
            {activeTab === 'returns' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-border bg-background p-3">
                    <div className="text-xs text-muted-foreground">Pullout records</div>
                    <div className="mt-1 font-mono text-xl font-bold text-foreground tabular-nums">
                      {supplierPullouts.length}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-background p-3">
                    <div className="text-xs text-muted-foreground">Total units returned</div>
                    <div className="mt-1 font-mono text-xl font-bold text-foreground tabular-nums">
                      {supplierPullouts.reduce((sum, po) => sum + po.qty, 0)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-rose-500/30 bg-rose-50/40 dark:bg-rose-500/10 p-3">
                    <div className="text-xs text-rose-800 dark:text-rose-300">Total cost deducted</div>
                    <div className="mt-1 font-mono text-xl font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                      {supplierPullouts.length > 0
                        ? `-${money(supplierPullouts.reduce((sum, po) => sum + po.totalCost, 0))}`
                        : money(0)}
                    </div>
                  </div>
                </div>

                {supplierPullouts.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border bg-background/60 p-8 text-center space-y-1.5">
                    <h3 className="text-sm font-semibold text-foreground">
                      No bad orders or pullouts recorded in {currentBranch.shortName}
                    </h3>
                    <p className="text-xs text-muted-foreground max-w-md mx-auto">
                      When the store logs an expired, damaged, or recalled item, it will appear here and send you a notification.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {supplierPullouts.map((po) => {
                      const linkedReq = supplierRestockRequests.find(
                        (req) =>
                          req.status !== 'CANCELLED' &&
                          req.notes.includes(po.pulloutNumber)
                      );
                      const canActOnReplacement = Boolean(
                        linkedReq &&
                          (linkedReq.status === 'REQUESTED' || linkedReq.status === 'PARTIAL')
                      );
                      return (
                      <div
                        key={po.id}
                        className="rounded-xl border border-border bg-background p-4 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-sm font-semibold text-foreground">
                            {po.pulloutNumber} · {po.itemName}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {linkedReq && (
                              <span
                                className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${
                                  linkedReq.status === 'RECEIVED'
                                    ? 'border border-emerald-700/25 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                                    : linkedReq.status === 'PLANNED'
                                      ? 'border border-sky-600/30 bg-sky-50 text-sky-900 dark:bg-sky-500/15 dark:text-sky-300'
                                      : 'border border-amber-600/30 bg-amber-50 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300'
                                }`}
                              >
                                Replacement {linkedReq.status}
                              </span>
                            )}
                            <span className="rounded-md border border-rose-300 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-rose-800 dark:text-rose-300">
                              {po.reason.replaceAll('_', ' ')}
                            </span>
                          </div>
                        </div>
                        {po.notes && <p className="text-xs text-muted-foreground">{po.notes}</p>}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2 font-mono text-xs">
                          <span className="text-muted-foreground">
                            {po.createdAt} · {po.qty} {po.uom} &times; {money(po.unitCost)}
                          </span>
                          <span className="font-bold text-rose-700 dark:text-rose-400">
                            -{money(po.totalCost)}
                          </span>
                        </div>
                        {linkedReq && (
                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2">
                            <span className="text-xs text-muted-foreground">
                              Replacement request{' '}
                              <strong className="font-mono text-foreground">{linkedReq.requestNumber}</strong>
                              {linkedReq.supplierReply ? ` · Reply: "${linkedReq.supplierReply}"` : ''}
                            </span>
                            {canActOnReplacement && (
                              <div className="flex flex-wrap items-center gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => selectTab('requests')}
                                >
                                  <span>Reply</span>
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={!isCurrentBranchActiveCoverage || isAdmin}
                                  title={
                                    isAdmin
                                      ? 'Admin preview mode — sign in as Supplier to schedule replacement deliveries'
                                      : !isCurrentBranchActiveCoverage
                                        ? 'Deliveries are paused for historical branches'
                                        : undefined
                                  }
                                  onClick={() => openPlanDelivery(linkedReq)}
                                >
                                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Plan replacement</span>
                                </Button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>
          )}
        </main>
      </div>

      {/* PRINTABLE SETTLEMENT VOUCHER MODAL */}
      {showVoucherModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs print:static print:bg-white print:p-0">
          <div
            id="printable-voucher"
            className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-border bg-white text-slate-900 shadow-2xl print:max-h-none print:overflow-visible print:border-none print:shadow-none print:max-w-full print:p-0"
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-3.5 text-slate-900 print:hidden">
              <div className="flex items-center gap-2">
                <Printer className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                <span className="text-sm font-semibold">Consignment remittance &amp; stock card voucher</span>
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" size="sm" onClick={() => window.print()}>
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Print / Save PDF</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setShowVoucherModal(false)}
                >
                  Close
                </Button>
              </div>
            </div>

            <div className="p-8 font-mono text-xs space-y-6">
              <div className="flex flex-wrap justify-between gap-4 border-b-2 border-slate-900 pb-4">
                <div>
                  <div className="text-lg font-bold tracking-tight text-slate-900">
                    PASARABU RETAIL &amp; WHOLESALE STORE
                  </div>
                  <div className="text-xs font-semibold text-emerald-800">
                    GENERAL STOCKS INVENTORY &amp; CONSIGNMENT REMITTANCE VOUCHER
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    Branch: {currentBranch.name} · TIN: {currentBranch.tinNo}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-bold">VOUCHER #: SETTLE-202610-{currentSupplier.code}</div>
                  <div>DATE PRINTED: 10/28/2026</div>
                  <div className="mt-1 inline-block rounded border border-orange-600/25 bg-orange-50 px-2 py-0.5 text-orange-900 font-bold">
                    SUPPLIER: {currentSupplier.name} ({currentSupplier.terms})
                  </div>
                </div>
              </div>

              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-y-2 border-slate-900 bg-slate-100 text-[11px] font-bold">
                    <th className="py-2 px-2">Barcode</th>
                    <th className="py-2 px-2">Item</th>
                    <th className="py-2 px-1 text-center">Unit</th>
                    <th className="py-2 px-2 text-right">Cost</th>
                    <th className="py-2 px-2 text-right">Retail</th>
                    <th className="py-2 px-2 text-right">Beg</th>
                    <th className="py-2 px-2 text-right">Del</th>
                    <th className="py-2 px-2 text-right">Sold</th>
                    <th className="py-2 px-2 text-right">Pullout</th>
                    <th className="py-2 px-2 text-right">Bal</th>
                    <th className="py-2 px-2 text-right">Net payout</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {supplierProducts.map((p) => {
                    const bal = computeEndingBalance(p);
                    const netDue = p.salesQty * p.unitCost - p.pulloutQty * p.unitCost;
                    return (
                      <tr key={p.id}>
                        <td className="py-2 px-2">{p.barcode}</td>
                        <td className="py-2 px-2 font-bold">{p.itemName}</td>
                        <td className="py-2 px-1 text-center">{p.uom}</td>
                        <td className="py-2 px-2 text-right">{money(p.unitCost)}</td>
                        <td className="py-2 px-2 text-right">{money(p.retailPrice)}</td>
                        <td className="py-2 px-2 text-right">{p.beginningQty}</td>
                        <td className="py-2 px-2 text-right">{p.deliveriesQty}</td>
                        <td className="py-2 px-2 text-right font-bold">{p.salesQty}</td>
                        <td className="py-2 px-2 text-right">{p.pulloutQty}</td>
                        <td className="py-2 px-2 text-right font-bold">{bal}</td>
                        <td className="py-2 px-2 text-right font-bold">{money(netDue)}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-y-2 border-slate-900 bg-slate-100 font-bold text-xs">
                    <td colSpan={5} className="py-2.5 px-2 text-right">Totals</td>
                    <td className="py-2.5 px-2 text-right">{metrics.totalBeg}</td>
                    <td className="py-2.5 px-2 text-right">{metrics.totalDel}</td>
                    <td className="py-2.5 px-2 text-right">{metrics.totalSold}</td>
                    <td className="py-2.5 px-2 text-right">{metrics.totalPullout}</td>
                    <td className="py-2.5 px-2 text-right">{metrics.totalShelfStock}</td>
                    <td className="py-2.5 px-2 text-right text-emerald-800">{money(metrics.netRemittanceDue)}</td>
                  </tr>
                </tfoot>
              </table>

              <div className="grid grid-cols-1 gap-4 rounded-lg border border-slate-300 bg-slate-50 p-4 sm:grid-cols-3">
                <div>
                  <div className="text-xs text-slate-600">Gross cost of sold units ({metrics.totalSold} pcs)</div>
                  <div className="mt-0.5 text-base font-bold text-slate-900">{money(metrics.grossCostPayable)}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-600">Less pullout / bad order ({metrics.totalPullout} pcs)</div>
                  <div className="mt-0.5 text-base font-bold text-rose-700">-{money(metrics.pulloutDeductionValue)}</div>
                </div>
                <div className="sm:border-l border-slate-300 sm:pl-4">
                  <div className="text-xs font-semibold text-emerald-800">Net consignment remittance due</div>
                  <div className="mt-0.5 text-xl font-bold text-emerald-800">{money(metrics.netRemittanceDue)}</div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-8 pt-10 text-center">
                <div>
                  <div className="border-t border-slate-900 pt-2 font-bold">Received by</div>
                  <div className="text-xs text-slate-600">{currentSupplier.contactPerson} ({currentSupplier.name})</div>
                </div>
                <div>
                  <div className="border-t border-slate-900 pt-2 font-bold">Verified by</div>
                  <div className="text-xs text-slate-600">Inventory audit clerk</div>
                </div>
                <div>
                  <div className="border-t border-slate-900 pt-2 font-bold">Approved by</div>
                  <div className="text-xs text-slate-600">Store owner</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* RESTOCK PRE-ADVICE / PLAN DELIVERY MODAL */}
      {showRestockModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-base font-semibold">
                  Plan a delivery (DR pre-advice)
                </h3>
                <p className="text-xs text-muted-foreground">
                  Notifies <strong className="text-foreground">{currentBranch.name}</strong> Branch Manager &amp; Store Admin
                  {planLinkedRequest ? ` · Linked to ${planLinkedRequest.requestNumber}` : ''}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRestockModal(false)}
                aria-label="Close"
                className="rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isAdmin && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-50 dark:bg-amber-500/15 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                Admin preview mode — sign in with a Supplier account to submit live delivery plans.
              </div>
            )}

            {planError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-300 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/15 px-3 py-2 text-xs text-rose-800 dark:text-rose-200"
              >
                {planError}
              </div>
            )}

            <div className="space-y-3 max-h-[65vh] overflow-y-auto pr-0.5">
              <label className="block space-y-1 text-xs font-medium text-muted-foreground">
                <span>Expected delivery date</span>
                <input
                  type="date"
                  value={planExpectedDate}
                  onChange={(e) => setPlanExpectedDate(e.target.value)}
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-xs text-foreground focus:border-primary focus:outline-hidden"
                />
              </label>

              {supplierProducts.length > 0 ? (
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-muted-foreground">
                    Planned items &amp; quantities ({Object.keys(planSelectedQtys).length} selected)
                  </span>
                  <div className="max-h-48 overflow-y-auto divide-y divide-border rounded-lg border border-border bg-background">
                    {supplierProducts.map((p) => {
                      const checked = p.id in planSelectedQtys;
                      const bal = computeEndingBalance(p);
                      return (
                        <div
                          key={p.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                        >
                          <label className="flex min-w-0 flex-1 items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                setPlanSelectedQtys((prev) => {
                                  const next = { ...prev };
                                  if (e.target.checked) {
                                    next[p.id] = String(Math.max(10, p.minStockAlert * 2 - bal));
                                  } else {
                                    delete next[p.id];
                                  }
                                  return next;
                                });
                              }}
                              className="h-3.5 w-3.5 shrink-0 rounded border-input accent-emerald-700"
                            />
                            <div className="min-w-0">
                              <div className="truncate font-medium text-foreground">{p.itemName}</div>
                              <div className="text-[11px] text-muted-foreground">
                                Current branch stock: {bal} {p.uom}
                              </div>
                            </div>
                          </label>
                          {checked && (
                            <div className="flex items-center gap-1 shrink-0">
                              <FormattedNumberInput
                                allowDecimal={false}
                                value={planSelectedQtys[p.id] ?? ''}
                                onValueChange={(next) =>
                                  setPlanSelectedQtys((prev) => ({
                                    ...prev,
                                    [p.id]: next
                                  }))
                                }
                                className="h-7 w-18 rounded border border-input bg-card px-2 text-right font-mono text-xs text-foreground"
                              />
                              <span className="text-[11px] text-muted-foreground">{p.uom}</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-border bg-secondary/50 px-3 py-2.5 text-xs text-muted-foreground">
                  No products are registered under <strong className="text-foreground">{currentSupplier.name}</strong> yet.
                  You can still send this delivery notice — the receiving desk will register or link the delivered products on arrival.
                </div>
              )}

              <label className="block space-y-1 text-xs font-medium text-muted-foreground">
                <span>Delivery note &amp; driver / ETA remarks</span>
                <textarea
                  rows={3}
                  value={restockNotes}
                  onChange={(e) => setRestockNotes(e.target.value)}
                  className="w-full rounded-lg border border-input bg-background p-3 text-xs text-foreground focus:border-primary focus:outline-hidden"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 border-t border-border pt-3">
              <Button
                type="button"
                variant="outline"
                disabled={submittingPlan}
                onClick={() => setShowRestockModal(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={submittingPlan || isAdmin || !isCurrentBranchActiveCoverage}
                onClick={async () => {
                  const items = Object.entries(planSelectedQtys)
                    .map(([productId, rawQty]) => ({ productId, plannedQty: Number(rawQty) }))
                    .filter((i) => Number.isFinite(i.plannedQty) && i.plannedQty > 0);
                  if (items.length === 0 && !restockNotes.trim()) {
                    setPlanError('Select at least one product or enter a delivery note.');
                    return;
                  }
                  setPlanError('');
                  setSubmittingPlan(true);
                  try {
                    const res = await createDeliveryPlan({
                      branchId: currentBranch.id,
                      restockRequestId: planLinkedRequest?.id ?? null,
                      expectedDate: planExpectedDate || null,
                      notes: restockNotes.trim(),
                      items
                    });
                    setShowRestockModal(false);
                    setPlanLinkedRequest(null);
                    setRestockSentBanner(
                      `Delivery plan ${res.planNumber} sent to ${currentBranch.name} Manager & Store Admin.`
                    );
                  } catch (err) {
                    setPlanError(
                      err instanceof Error ? err.message : 'Unable to send delivery plan.'
                    );
                  } finally {
                    setSubmittingPlan(false);
                  }
                }}
              >
                {submittingPlan ? 'Sending…' : 'Send delivery notice'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* STRUCTURED REPLY / DECLINE RESTOCK REQUEST MODAL */}
      {decliningRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-base font-semibold">
                  Reply to {decliningRequest.requestNumber}
                </h3>
                <p className="text-xs text-muted-foreground">
                  Notify {decliningRequest.branchName} Branch Manager &amp; Admin of availability, price changes, or restock ETA.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDecliningRequest(null)}
                aria-label="Close"
                className="rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-muted-foreground">Quick status</span>
              <div className="flex flex-wrap gap-1.5">
                {(Object.entries(SUPPLIER_REPLY_LABELS) as [SupplierReplyCode, string][]).map(
                  ([code, label]) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setReplyCode(code)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                        replyCode === code
                          ? 'border-orange-600 bg-orange-600 text-white'
                          : 'border-border bg-secondary/60 text-foreground hover:bg-accent'
                      }`}
                    >
                      {label}
                    </button>
                  )
                )}
              </div>
            </div>

            {(replyCode === 'OUT_OF_STOCK' || replyCode === 'PARTIAL_AVAILABLE') && (
              <label className="block space-y-1 text-xs font-medium text-muted-foreground">
                <span>Expected back-in-stock date (optional)</span>
                <input
                  type="date"
                  value={replyBackInStockDate}
                  onChange={(e) => setReplyBackInStockDate(e.target.value)}
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-xs text-foreground focus:border-primary focus:outline-hidden"
                />
              </label>
            )}

            <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
              <span>Message to store (optional)</span>
              <textarea
                rows={3}
                value={declineReply}
                onChange={(e) => setDeclineReply(e.target.value)}
                placeholder="e.g. Out of stock until Monday — or new cost is ₱52/pack starting Dec 1"
                className="w-full rounded-lg border border-input bg-background p-3 text-xs text-foreground focus:border-primary focus:outline-hidden"
              />
            </label>

            <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
              <Button
                type="button"
                variant="outline"
                disabled={submittingDecline}
                onClick={() => setDecliningRequest(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={submittingDecline}
                onClick={async () => {
                  setSubmittingDecline(true);
                  try {
                    await updateRestockRequest(decliningRequest.id, {
                      status: 'REPLY',
                      supplierReplyCode: replyCode,
                      supplierReply: declineReply.trim() || undefined,
                      backInStockDate: replyBackInStockDate || null
                    });
                    setDecliningRequest(null);
                    setRestockSentBanner(
                      `Sent status update (${SUPPLIER_REPLY_LABELS[replyCode]}) on ${decliningRequest.requestNumber} to ${decliningRequest.branchName}.`
                    );
                  } finally {
                    setSubmittingDecline(false);
                  }
                }}
              >
                {submittingDecline ? 'Sending…' : 'Send reply (keep open)'}
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={submittingDecline}
                onClick={async () => {
                  setSubmittingDecline(true);
                  try {
                    await updateRestockRequest(decliningRequest.id, {
                      status: 'DECLINED',
                      supplierReplyCode: replyCode,
                      supplierReply: declineReply.trim() || undefined,
                      backInStockDate: replyBackInStockDate || null
                    });
                    setDecliningRequest(null);
                    setRestockSentBanner(
                      `Declined ${decliningRequest.requestNumber} (${SUPPLIER_REPLY_LABELS[replyCode]}) and notified ${decliningRequest.branchName}.`
                    );
                  } finally {
                    setSubmittingDecline(false);
                  }
                }}
              >
                {submittingDecline ? 'Sending…' : 'Decline request'}
              </Button>
            </div>
          </div>
        </div>
      )}
      {viewingPaymentProof && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          onClick={() => setViewingPaymentProof(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Proof of Payment · {viewingPaymentProof.billNumber}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {money(viewingPaymentProof.amount)} · {viewingPaymentProof.proofFileName || 'Receipt attachment'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={viewingPaymentProof.proofImageUrl}
                  download={viewingPaymentProof.proofFileName || `proof-${viewingPaymentProof.billNumber}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-input bg-background px-2.5 text-xs font-medium text-foreground hover:bg-accent"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download</span>
                </a>
                <button
                  type="button"
                  onClick={() => setViewingPaymentProof(null)}
                  className="rounded-lg p-1 text-muted-foreground hover:bg-accent cursor-pointer"
                  aria-label="Close proof viewer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-secondary/40 p-4 flex items-center justify-center">
              {viewingPaymentProof.proofImageUrl.startsWith('data:application/pdf') ? (
                <iframe
                  src={viewingPaymentProof.proofImageUrl}
                  title="Proof of payment PDF"
                  className="h-[68vh] w-full rounded-lg border border-border bg-white"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={viewingPaymentProof.proofImageUrl}
                  alt={`Proof of payment for ${viewingPaymentProof.billNumber}`}
                  className="max-h-[70vh] max-w-full rounded-lg border border-border object-contain shadow-sm"
                />
              )}
            </div>
          </div>
        </div>
      )}

      <NotificationPopupStack
        onSelectNotification={(notif) => {
          if (notif.branchId && notif.branchId !== selectedBranchId) {
            setSelectedBranchId(notif.branchId);
          }
          if (notif.kind === 'RESTOCK_REQUEST') {
            setActiveTab('requests');
          } else if (notif.kind === 'CATALOG_REVIEWED') {
            setActiveTab('catalog');
          } else if (notif.kind === 'PAYABLE_PAID') {
            setActiveTab('billing');
          } else if (notif.kind === 'PULLOUT_LOGGED') {
            setActiveTab('returns');
          } else {
            setActiveTab('logistics');
          }
        }}
      />
    </div>
  );
}
