'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  History,
  PackagePlus,
  Search,
  Plus,
  Truck,
  X
} from 'lucide-react';
import {
  type BranchInfo,
  ProductMasterRecord,
  ReceivingDeliveryRecord,
  PulloutRecord,
  type SupplierRecord,
  computeEndingBalance,
  formatStockWithPacks,
  hasPackConversion
} from '../../lib/pasarabu-data';
import { productCarriedInBranch, productEligibleForBranch } from '../../lib/supplier-formatting';
import {
  SUPPLIER_REPLY_LABELS,
  type DeliveryPlanRecord,
  type ExpiringBatchRecord,
  type RestockRequestRecord
} from '../../lib/restock-types';
import { usePersistedState } from '../../lib/usePersistedState';
import { useOperations } from '../OperationsContext';
import { DeliveryAuditTrailPanel, RequestInlineTimeline } from '../DeliveryAuditTrailPanel';
import { NumericInput } from '../NumericInput';
import {
  InventoryValuationReorderReport,
  StockCheckSheetReport
} from '../reports/AdminExtraReports';

const INVENTORY_SUBTABS = [
  'receiving',
  'requests',
  'expiry',
  'pullout',
  'audit',
  'valuation',
  'stock-check',
  'audit-trail'
] as const;

interface InventoryLogisticsTabProps {
  currentBranch?: BranchInfo;
  suppliers?: SupplierRecord[];
  products: ProductMasterRecord[];
  categories?: string[];
  receivings: ReceivingDeliveryRecord[];
  pullouts: PulloutRecord[];
  restockRequests: RestockRequestRecord[];
  deliveryPlans: DeliveryPlanRecord[];
  expiringBatches?: ExpiringBatchRecord[];
  focusRequestsKey?: number;
  onOpenRequestStock?: () => void;
  onQuickCreateProduct?: (payload: {
    barcode: string;
    itemName: string;
    uom: string;
    department: string;
    unitCost: number;
    retailPrice: number;
    supplierId: string;
    supplierCode: string;
    beginningQty: number;
  }) => Promise<string>;
  onRecordDelivery: (
    drNumber: string,
    productId: string,
    qty: number,
    notes: string,
    expiryDate?: string | null,
    batchNo?: string | null,
    receiveUnit?: 'PACK' | 'UNIT'
  ) => void;
  onReceivePlannedDelivery: (payload: {
    deliveryPlanId: string;
    drNumber: string;
    notes?: string;
    items: {
      productId: string;
      qty: number;
      receiveUnit?: 'PACK' | 'UNIT';
      expiryDate?: string | null;
      batchNo?: string | null;
    }[];
  }) => Promise<void>;
  onCancelRestockRequest: (requestId: string) => Promise<void>;
  onCompleteRestockRequest?: (requestId: string) => Promise<void>;
  onCancelDeliveryPlan: (planId: string) => Promise<void>;
  onRecordPullout: (
    productId: string,
    qty: number,
    reason: 'EXPIRED' | 'BAD_ORDER' | 'STORE_RECALL',
    notes: string,
    options?: { requestReplacement?: boolean; replacementNeededBy?: string | null }
  ) => void;
  onRequestPulloutReplacement?: (pullout: PulloutRecord) => Promise<void>;
  onAdjustCount: (productId: string, actualPhysicalCount: number) => void;
}

export function InventoryLogisticsTab({
  currentBranch,
  suppliers = [],
  products,
  categories = [],
  receivings,
  pullouts,
  restockRequests,
  deliveryPlans,
  expiringBatches = [],
  focusRequestsKey = 0,
  onOpenRequestStock,
  onQuickCreateProduct,
  onRecordDelivery,
  onReceivePlannedDelivery,
  onCancelRestockRequest,
  onCompleteRestockRequest,
  onCancelDeliveryPlan,
  onRecordPullout,
  onRequestPulloutReplacement,
  onAdjustCount
}: InventoryLogisticsTabProps) {
  const { auditEvents, branches } = useOperations();
  const resolvedBranch: BranchInfo = currentBranch ?? branches[0] ?? {
    id: '',
    code: 'BRANCH',
    name: 'Branch',
    shortName: 'Branch',
    address: '',
    tinNo: '',
    minNo: '',
    permitNo: '',
    shiftNo: '',
    registerNo: 'COUNTER-01'
  };
  const [subTab, setSubTab] = usePersistedState<
    'receiving' | 'requests' | 'expiry' | 'pullout' | 'audit' | 'valuation' | 'stock-check' | 'audit-trail'
  >(
    'pasarabu-inventory-subtab',
    'receiving',
    INVENTORY_SUBTABS
  );

  useEffect(() => {
    if (focusRequestsKey > 0) {
      setSubTab('requests');
    }
  }, [focusRequestsKey, setSubTab]);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Delivery Modal State
  const [showDeliveryModal, setShowDeliveryModal] = useState<boolean>(false);
  const [drNumber, setDrNumber] = useState<string>('DR-2026-1094');
  const [delProductId, setDelProductId] = useState<string>(products[0]?.id || 'prod-1');
  const [delQty, setDelQty] = useState<number>(20);
  const [delReceiveUnit, setDelReceiveUnit] = useState<'PACK' | 'UNIT'>('PACK');
  const [delExpiryDate, setDelExpiryDate] = useState<string>('');
  const [delBatchNo, setDelBatchNo] = useState<string>('');
  const [delNotes, setDelNotes] = useState<string>('Fresh morning highway van drop-off; seals intact.');
  const [planLineUnits, setPlanLineUnits] = useState<Record<string, 'PACK' | 'UNIT'>>({});

  // Pullout Modal State
  const [showPulloutModal, setShowPulloutModal] = useState<boolean>(false);
  const [poProductId, setPoProductId] = useState<string>(products[0]?.id || 'prod-1');
  const [poQty, setPoQty] = useState<number>(2);
  const [poReason, setPoReason] = useState<'EXPIRED' | 'BAD_ORDER' | 'STORE_RECALL'>('BAD_ORDER');
  const [poNotes, setPoNotes] = useState<string>('Damaged packaging on display shelf.');
  const [poRequestReplacement, setPoRequestReplacement] = useState<boolean>(true);
  const [poReplacementNeededBy, setPoReplacementNeededBy] = useState<string>('');
  const [requestingPulloutId, setRequestingPulloutId] = useState<string | null>(null);
  const [expandedAuditReqId, setExpandedAuditReqId] = useState<string | null>(null);

  // Physical Count Audit State
  const [auditCounts, setAuditCounts] = useState<Record<string, string>>({});

  // Receive Planned Delivery Modal State
  const [receivingPlan, setReceivingPlan] = useState<DeliveryPlanRecord | null>(null);
  const [planDrNumber, setPlanDrNumber] = useState<string>('');
  const [planNotes, setPlanNotes] = useState<string>('');
  const [planLineQtys, setPlanLineQtys] = useState<Record<string, string>>({});
  const [planFallbackProductId, setPlanFallbackProductId] = useState<string>('');
  const [planFallbackQty, setPlanFallbackQty] = useState<string>('10');
  const [useQuickProduct, setUseQuickProduct] = useState<boolean>(false);
  const [quickProdName, setQuickProdName] = useState<string>('');
  const [quickProdBarcode, setQuickProdBarcode] = useState<string>('');
  const [quickProdCategory, setQuickProdCategory] = useState<string>('Grocery');
  const [quickProdUom, setQuickProdUom] = useState<string>('pcs');
  const [quickProdCost, setQuickProdCost] = useState<string>('');
  const [quickProdRetail, setQuickProdRetail] = useState<string>('');
  const [planReceiveError, setPlanReceiveError] = useState<string>('');
  const [planExpiryDate, setPlanExpiryDate] = useState<string>('');
  const [planBatchNo, setPlanBatchNo] = useState<string>('');
  const [submittingPlanReceive, setSubmittingPlanReceive] = useState<boolean>(false);

  const openReceivePlan = (plan: DeliveryPlanRecord) => {
    setReceivingPlan(plan);
    setPlanReceiveError('');
    setPlanExpiryDate('');
    setPlanBatchNo('');
    setPlanDrNumber(`DR-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${plan.planNumber.slice(-3)}`);
    setPlanNotes(plan.notes || `Received per supplier plan ${plan.planNumber}`);
    const nextQtys: Record<string, string> = {};
    for (const item of plan.items) {
      nextQtys[item.productId] = String(item.plannedQty);
    }
    setPlanLineQtys(nextQtys);
    const matchingProducts = products.filter((p) => p.supplierCode === plan.supplierCode);
    setPlanFallbackProductId(matchingProducts[0]?.id || '');
    setPlanFallbackQty('10');
    setUseQuickProduct(plan.items.length === 0 && matchingProducts.length === 0);
    setQuickProdName('');
    setQuickProdBarcode('');
    setQuickProdCategory(categories[0] || 'Grocery');
    setQuickProdUom('pcs');
    setQuickProdCost('');
    setQuickProdRetail('');
  };

  const activePlannedCount = useMemo(
    () => deliveryPlans.filter((p) => p.status === 'PLANNED').length,
    [deliveryPlans]
  );
  const openRequestCount = useMemo(
    () =>
      restockRequests.filter(
        (r) => r.status === 'REQUESTED' || r.status === 'PARTIAL' || r.status === 'PLANNED'
      ).length,
    [restockRequests]
  );

  const urgentExpiryCount = useMemo(
    () => expiringBatches.filter((b) => b.urgency === 'EXPIRED' || b.urgency === 'EXPIRING_7D').length,
    [expiringBatches]
  );

  const filteredReceivings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return receivings;
    return receivings.filter(
      (r) =>
        r.drNumber.toLowerCase().includes(q) ||
        r.supplierName.toLowerCase().includes(q) ||
        r.lines.some((l) => l.itemName.toLowerCase().includes(q))
    );
  }, [receivings, searchQuery]);

  const filteredPullouts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return pullouts;
    return pullouts.filter(
      (po) =>
        po.pulloutNumber.toLowerCase().includes(q) ||
        po.supplierName.toLowerCase().includes(q) ||
        po.itemName.toLowerCase().includes(q)
    );
  }, [pullouts, searchQuery]);

  const branchCarriedProducts = useMemo(() => {
    if (!currentBranch?.id || suppliers.length === 0) return products;
    const byId = new Map(suppliers.map((s) => [s.id, s]));
    const byCode = new Map(suppliers.map((s) => [s.code, s]));
    return products.filter((p) => {
      const sup = (p.supplierId ? byId.get(p.supplierId) : undefined) ?? byCode.get(p.supplierCode);
      return productCarriedInBranch(p, sup, currentBranch.id);
    });
  }, [products, suppliers, currentBranch?.id]);

  // Products currently on shelf in this branch (valid targets for Bad Order / Expiry Pullout)
  const pulloutProducts = useMemo(
    () => branchCarriedProducts.filter((p) => computeEndingBalance(p) > 0),
    [branchCarriedProducts]
  );

  // Products eligible to be received into this branch (excludes dedicated local suppliers of other branches; carried items first)
  const deliveryEligibleProducts = useMemo(() => {
    if (!currentBranch?.id || suppliers.length === 0) return products;
    const byId = new Map(suppliers.map((s) => [s.id, s]));
    const byCode = new Map(suppliers.map((s) => [s.code, s]));
    const carriedIds = new Set(branchCarriedProducts.map((p) => p.id));
    return products
      .filter((p) => {
        const sup = (p.supplierId ? byId.get(p.supplierId) : undefined) ?? byCode.get(p.supplierCode);
        return productEligibleForBranch(p, sup, currentBranch.id);
      })
      .sort((a, b) => {
        const aCarried = carriedIds.has(a.id) ? 0 : 1;
        const bCarried = carriedIds.has(b.id) ? 0 : 1;
        if (aCarried !== bCarried) return aCarried - bCarried;
        return a.itemName.localeCompare(b.itemName);
      });
  }, [products, suppliers, currentBranch?.id, branchCarriedProducts]);

  // Keep selected delivery & pullout product IDs valid whenever branch or stock changes
  useEffect(() => {
    if (pulloutProducts.length > 0 && !pulloutProducts.some((p) => p.id === poProductId)) {
      setPoProductId(pulloutProducts[0].id);
    } else if (pulloutProducts.length === 0 && poProductId !== '') {
      setPoProductId('');
    }
  }, [pulloutProducts, poProductId]);

  useEffect(() => {
    if (
      deliveryEligibleProducts.length > 0 &&
      !deliveryEligibleProducts.some((p) => p.id === delProductId)
    ) {
      setDelProductId(deliveryEligibleProducts[0].id);
    }
  }, [deliveryEligibleProducts, delProductId]);

  const selectedPulloutProduct = useMemo(
    () => pulloutProducts.find((p) => p.id === poProductId) ?? pulloutProducts[0] ?? null,
    [pulloutProducts, poProductId]
  );
  const selectedPulloutBalance = selectedPulloutProduct
    ? computeEndingBalance(selectedPulloutProduct)
    : 0;

  const lowStockCount = useMemo(
    () => branchCarriedProducts.filter((p) => computeEndingBalance(p) <= p.minStockAlert).length,
    [branchCarriedProducts]
  );

  return (
    <div className="flex h-full flex-col bg-slate-950 text-slate-100">
      {/* 1. CLEAN TOP ACTION & TOGGLE STRIP */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-800 bg-slate-900/70 px-4 py-2.5 shrink-0">
        {/* Left: Horizontally scrollable plain-English tabs + Search */}
        <div className="flex flex-wrap items-center gap-2.5 min-w-0 max-w-full">
          <div className="inline-flex max-w-full overflow-x-auto no-scrollbar rounded-lg border border-slate-800 bg-slate-950 p-0.5">
            <button
              type="button"
              onClick={() => setSubTab('receiving')}
              className={`h-8 rounded-md px-3 text-xs font-medium whitespace-nowrap active:scale-[0.97] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                subTab === 'receiving'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Deliveries ({receivings.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('requests')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap active:scale-[0.97] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                subTab === 'requests'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>Restock</span>
              {(activePlannedCount > 0 || openRequestCount > 0) && (
                <span className="rounded-full bg-orange-600 px-1.5 py-0.5 text-[11px] font-bold text-white tabular-nums leading-none">
                  {activePlannedCount + openRequestCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setSubTab('expiry')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap active:scale-[0.97] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                subTab === 'expiry'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>Expiring soon</span>
              {urgentExpiryCount > 0 && (
                <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[11px] font-bold text-white tabular-nums leading-none">
                  {urgentExpiryCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setSubTab('pullout')}
              className={`h-8 rounded-md px-3 text-xs font-medium whitespace-nowrap active:scale-[0.97] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                subTab === 'pullout'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Returns ({pullouts.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('audit')}
              className={`h-8 rounded-md px-3 text-xs font-medium whitespace-nowrap active:scale-[0.97] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                subTab === 'audit'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Stock count
            </button>
            <button
              type="button"
              onClick={() => setSubTab('valuation')}
              className={`h-8 rounded-md px-3 text-xs font-medium whitespace-nowrap active:scale-[0.97] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                subTab === 'valuation'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Valuation &amp; reorder
            </button>
            <button
              type="button"
              onClick={() => setSubTab('stock-check')}
              className={`h-8 rounded-md px-3 text-xs font-medium whitespace-nowrap active:scale-[0.97] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                subTab === 'stock-check'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Stock check sheet
            </button>
            <button
              type="button"
              onClick={() => setSubTab('audit-trail')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap active:scale-[0.97] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                subTab === 'audit-trail'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Audit trail ({auditEvents.length})</span>
            </button>
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search delivery, supplier, or item..."
              className="h-9 w-full rounded-lg border border-slate-800 bg-slate-950 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-hidden"
            />
          </div>
        </div>

        {/* Right: Quick Action Buttons (Request Stock, Log Return, Receive Delivery) */}
        <div className="flex flex-wrap items-center gap-2">
          {onOpenRequestStock && (
            <button
              type="button"
              onClick={onOpenRequestStock}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-orange-600/40 bg-orange-50 dark:bg-orange-600/15 px-3 text-xs font-semibold text-orange-800 dark:text-orange-300 hover:bg-orange-100 dark:hover:bg-orange-600/25 active:scale-[0.97] transition-[background-color,transform] duration-150 whitespace-nowrap cursor-pointer"
            >
              <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Request stock</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowPulloutModal(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 px-3 text-xs font-medium text-slate-200 hover:bg-slate-800 active:scale-[0.97] transition-[background-color,transform] duration-150 whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <span>Log return</span>
          </button>

          <button
            type="button"
            onClick={() => setShowDeliveryModal(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-orange-700 px-3.5 text-xs font-semibold text-white hover:bg-orange-800 active:scale-[0.97] transition-[background-color,transform] duration-150 whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Receive delivery</span>
          </button>
        </div>
      </div>

      {/* 2. FULL-HEIGHT TABLE AREA */}
      <div className="flex-1 overflow-auto bg-slate-950">
        {subTab === 'receiving' && (
          filteredReceivings.length === 0 ? (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-3 p-8 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/70 text-emerald-400">
                <Truck className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-1 max-w-sm">
                <h3 className="text-sm font-semibold text-white">
                  {searchQuery.trim() ? 'No matching deliveries' : 'No deliveries recorded yet'}
                </h3>
                <p className="text-xs text-slate-400">
                  {searchQuery.trim()
                    ? 'Try clearing your search box to see all deliveries for this branch.'
                    : 'When stock arrives from a supplier, click Receive delivery to add it to shelf stock.'}
                </p>
              </div>
              {!searchQuery.trim() && (
                <button
                  type="button"
                  onClick={() => setShowDeliveryModal(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-orange-600 px-4 text-xs font-semibold text-white hover:bg-orange-700 active:scale-[0.97] cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Receive delivery</span>
                </button>
              )}
            </div>
          ) : (
          <table className="w-full border-collapse text-left text-[13px]">
            <thead className="sticky top-0 z-10 border-b border-slate-800 bg-slate-900/95 text-xs font-semibold text-slate-400 backdrop-blur-xs">
              <tr>
                <th className="px-3 py-2.5">Delivery #</th>
                <th className="px-3 py-2.5">Order ref</th>
                <th className="px-3 py-2.5">Date received</th>
                <th className="px-3 py-2.5">Supplier</th>
                <th className="px-3 py-2.5">Terms</th>
                <th className="px-3 py-2.5">Items</th>
                <th className="px-3 py-2.5 text-right">Qty</th>
                <th className="px-3 py-2.5 text-right">Total cost</th>
                <th className="px-3 py-2.5">Received by</th>
                <th className="px-3 py-2.5 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredReceivings.map((rec) => (
                <tr key={rec.id} className="hover:bg-slate-900/80 transition-colors">
                  <td className="px-3 py-2.5 font-mono text-xs font-semibold text-white whitespace-nowrap">
                    {rec.drNumber}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-xs text-slate-400 whitespace-nowrap">{rec.poNumber}</td>
                  <td className="px-3 py-2.5 font-mono text-xs text-slate-400 whitespace-nowrap">{rec.receivedAt}</td>
                  <td className="px-3 py-2.5 font-medium text-slate-200">{rec.supplierName}</td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                        rec.supplierTerms === 'CONS'
                          ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {rec.supplierTerms === 'CONS' ? 'Consignment' : 'Outright'}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="space-y-0.5">
                      {rec.lines.map((line, idx) => (
                        <div key={idx} className="text-xs text-slate-300">
                          <span className="font-mono text-emerald-400">+{line.qty}</span>{' '}
                          {line.itemName}
                        </div>
                      ))}
                      {rec.notes && <div className="text-xs text-slate-500">{rec.notes}</div>}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold text-emerald-400">
                    +{rec.totalQty}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold text-white whitespace-nowrap">
                    ₱{rec.totalCost.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="px-3 py-2.5 text-xs text-slate-400">{rec.receivedBy}</td>
                  <td className="px-3 py-2.5 text-center">
                    <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-400">
                      {rec.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          )
        )}

        {subTab === 'requests' && (
          <div className="p-4 sm:p-5 space-y-6 max-w-6xl">
            {/* INCOMING PLANNED DELIVERIES FROM SUPPLIERS */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Truck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-white">
                    Incoming Planned Deliveries ({activePlannedCount} awaiting receipt)
                  </h3>
                </div>
                <span className="text-[11px] text-slate-400">
                  Submitted by suppliers via Plan a Delivery · Click Receive to post stock and close the loop
                </span>
              </div>

              {deliveryPlans.length === 0 ? (
                <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-5 text-center text-slate-400">
                  No planned supplier deliveries for this branch yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {deliveryPlans.map((plan) => {
                    const linkedReq = plan.restockRequestId
                      ? restockRequests.find((r) => r.id === plan.restockRequestId)
                      : undefined;
                    const reqItemByProduct = new Map(
                      (linkedReq?.items ?? []).map((ri) => [ri.productId, ri])
                    );
                    const isPartialPlan =
                      linkedReq?.status === 'PARTIAL' ||
                      plan.items.some((pi) => {
                        const ri = reqItemByProduct.get(pi.productId);
                        return ri ? pi.plannedQty < ri.requestedQty : false;
                      });
                    return (
                    <div
                      key={plan.id}
                      className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-white">
                              {plan.planNumber}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                plan.status === 'PLANNED'
                                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                  : plan.status === 'RECEIVED'
                                    ? 'bg-slate-800 text-slate-300'
                                    : 'bg-rose-500/15 text-rose-300'
                              }`}
                            >
                              {plan.status}
                            </span>
                            {isPartialPlan && (
                              <span className="rounded border border-sky-500/30 bg-sky-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-900 dark:bg-sky-500/20 dark:text-sky-300">
                                PARTIAL
                              </span>
                            )}
                            {plan.restockRequestNumber && (
                              <span className="font-mono text-[10px] text-amber-300">
                                Ref {plan.restockRequestNumber}
                              </span>
                            )}
                          </div>
                          <div className="mt-1 text-xs font-medium text-slate-200">
                            {plan.supplierName}
                            {plan.expectedDate ? ` · ETA ${plan.expectedDate}` : ''}
                          </div>
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {new Date(plan.createdAt).toLocaleDateString('en-PH', {
                            month: 'short',
                            day: 'numeric'
                          })}
                        </span>
                      </div>

                      {plan.items.length > 0 && (
                        <div className="rounded border border-slate-800 bg-slate-950/70 p-2.5 space-y-1">
                          {plan.items.map((item) => {
                            const ri = reqItemByProduct.get(item.productId);
                            const isShort = ri && item.plannedQty < ri.requestedQty;
                            return (
                              <div
                                key={item.id}
                                className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                              >
                                <span className="truncate text-slate-200">{item.itemName}</span>
                                <div className="flex items-center gap-2 shrink-0 font-mono">
                                  <span className="font-semibold text-emerald-400">
                                    +{item.plannedQty} {item.uom}
                                  </span>
                                  {isShort && ri && (
                                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900 dark:bg-amber-500/20 dark:text-amber-300">
                                      {linkedReq &&
                                      (linkedReq.status === 'RECEIVED' ||
                                        linkedReq.status === 'DECLINED' ||
                                        linkedReq.status === 'CANCELLED')
                                        ? `of ${ri.requestedQty} requested`
                                        : `of ${ri.requestedQty} · ${ri.remainingQty} remaining`}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {plan.notes && (
                        <p className="text-[11px] text-slate-400">Note: {plan.notes}</p>
                      )}

                      {plan.status === 'PLANNED' && (
                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => void onCancelDeliveryPlan(plan.id)}
                            className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:bg-slate-700 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => openReceivePlan(plan)}
                            className="inline-flex items-center gap-1 rounded bg-emerald-700 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Receive delivery</span>
                          </button>
                        </div>
                      )}
                    </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* STORE RESTOCK REQUESTS */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <PackagePlus className="h-4 w-4 text-amber-400" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-white">
                    Store Restock Requests ({restockRequests.length})
                  </h3>
                </div>
                {onOpenRequestStock && (
                  <button
                    type="button"
                    onClick={onOpenRequestStock}
                    className="inline-flex h-7 items-center gap-1 rounded bg-emerald-700 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    <span>New restock request</span>
                  </button>
                )}
              </div>

              {restockRequests.length === 0 ? (
                <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-5 text-center text-slate-400">
                  No restock requests sent for this branch yet.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-slate-800">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="border-b border-slate-800 bg-slate-900/95 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      <tr>
                        <th className="px-3 py-2">Request #</th>
                        <th className="px-3 py-2">Supplier</th>
                        <th className="px-3 py-2">Requested Scope</th>
                        <th className="px-3 py-2">Needed By</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {restockRequests.map((req) => {
                        const reqEvents = auditEvents.filter(
                          (ev) => ev.restockRequestId === req.id
                        );
                        const isExpanded = expandedAuditReqId === req.id;
                        return (
                        <React.Fragment key={req.id}>
                        <tr className="hover:bg-slate-900/60">
                          <td className="px-3 py-2.5 font-mono font-semibold text-white">
                            <div>{req.requestNumber}</div>
                            <div className="text-[10px] font-normal text-slate-400">
                              by {req.requestedBy}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 font-medium text-slate-200">
                            {req.supplierName}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="space-y-0.5">
                              {req.mode === 'CATEGORY' && req.categoryName && (
                                <span className="inline-block rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                  Category: {req.categoryName}
                                </span>
                              )}
                              {req.mode === 'CUSTOM' && req.customItemName && (
                                <div className="text-[11px] text-slate-200">
                                  <span className="mr-1.5 inline-block rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                                    Custom
                                  </span>
                                  <span className="font-mono text-emerald-400">
                                    {req.customQty} {req.customUom || 'pcs'}
                                  </span>{' '}
                                  {req.customItemName}
                                </div>
                              )}
                              {req.items.map((item) => (
                                <div key={item.id} className="text-[11px] text-slate-300">
                                  <span className="font-mono text-emerald-400">
                                    {item.requestedQty} {item.uom}
                                  </span>{' '}
                                  {item.itemName}
                                  {(req.status === 'PARTIAL' || req.status === 'PLANNED' || req.status === 'REQUESTED') &&
                                    (item.deliveredQty > 0 || item.plannedQty > 0) &&
                                    item.remainingQty > 0 && (
                                    <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-900 dark:bg-amber-500/15 dark:text-amber-300">
                                      {item.deliveredQty > 0
                                        ? `Delivered ${item.deliveredQty} · ${item.remainingQty} remaining`
                                        : `Planned ${item.plannedQty} · ${item.remainingQty} remaining`}
                                    </span>
                                  )}
                                </div>
                              ))}
                              {req.notes && (
                                <div className="text-[11px] text-slate-400">{req.notes}</div>
                              )}
                              {(req.supplierReplyCode || req.supplierReply) && (
                                <div className="mt-1 rounded border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[11px] text-amber-200">
                                  <span className="font-semibold">
                                    {req.supplierReplyCode
                                      ? SUPPLIER_REPLY_LABELS[req.supplierReplyCode]
                                      : 'Supplier reply'}
                                  </span>
                                  {req.supplierReply ? `: ${req.supplierReply}` : ''}
                                  {req.backInStockDate ? ` · Restock ETA: ${req.backInStockDate}` : ''}
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 font-mono text-slate-400">
                            {req.neededByDate || '—'}
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                req.status === 'REQUESTED'
                                  ? 'bg-amber-500/15 text-amber-300'
                                  : req.status === 'PARTIAL'
                                    ? 'bg-sky-500/15 text-sky-300'
                                    : req.status === 'PLANNED'
                                      ? 'bg-emerald-500/15 text-emerald-300'
                                      : req.status === 'RECEIVED'
                                        ? 'bg-slate-800 text-slate-300'
                                        : 'bg-rose-500/15 text-rose-300'
                              }`}
                            >
                              {req.status}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                aria-expanded={isExpanded}
                                onClick={() =>
                                  setExpandedAuditReqId((prev) => (prev === req.id ? null : req.id))
                                }
                                className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                                  isExpanded
                                    ? 'border-emerald-600/40 bg-emerald-600/15 text-emerald-300'
                                    : 'border-slate-700 bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                                }`}
                              >
                                <History className="h-3 w-3" aria-hidden="true" />
                                <span>Timeline ({reqEvents.length})</span>
                              </button>
                              {req.status === 'PARTIAL' && onCompleteRestockRequest && (
                                <button
                                  type="button"
                                  onClick={() => void onCompleteRestockRequest(req.id)}
                                  className="rounded border border-emerald-700/40 bg-emerald-700/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-700/25 cursor-pointer"
                                >
                                  Close remaining
                                </button>
                              )}
                              {(req.status === 'REQUESTED' ||
                                req.status === 'PARTIAL' ||
                                req.status === 'PLANNED') && (
                                <button
                                  type="button"
                                  onClick={() => void onCancelRestockRequest(req.id)}
                                  className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] text-slate-300 hover:bg-slate-700 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr className="bg-slate-900/40">
                            <td colSpan={6} className="px-3 py-3">
                              <RequestInlineTimeline events={reqEvents} />
                            </td>
                          </tr>
                        )}
                        </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {subTab === 'audit-trail' && (
          <div className="p-4 sm:p-5 max-w-6xl">
            <DeliveryAuditTrailPanel
              events={auditEvents}
              title="Delivery & Request Transaction Audit Trail"
              subtitle="Full chronological history of restock requests, supplier replies, planned deliveries, and verified store receivings."
            />
          </div>
        )}

        {subTab === 'expiry' && (
          <div className="p-4 sm:p-5 space-y-4 max-w-6xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-amber-400" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-white">
                  Expiry Watch (FEFO — First Expired, First Out)
                </h3>
              </div>
              <span className="text-[11px] text-slate-400">
                Batches with expiry dates logged during receiving · Sorted soonest-expiring first
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-rose-500/30 bg-slate-900/70 p-3.5">
                <div className="flex items-center justify-between text-[11px] text-rose-300">
                  <span>Expired</span>
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
                <div className="mt-1 font-mono text-2xl font-bold text-rose-300 tabular-nums">
                  {expiringBatches.filter((b) => b.urgency === 'EXPIRED').length}
                </div>
              </div>
              <div className="rounded-lg border border-amber-500/30 bg-slate-900/70 p-3.5">
                <div className="text-[11px] text-amber-300">Expiring within 7 days</div>
                <div className="mt-1 font-mono text-2xl font-bold text-amber-300 tabular-nums">
                  {expiringBatches.filter((b) => b.urgency === 'EXPIRING_7D').length}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3.5">
                <div className="text-[11px] text-slate-400">Expiring within 30 days</div>
                <div className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
                  {expiringBatches.filter((b) => b.urgency === 'EXPIRING_30D').length}
                </div>
              </div>
            </div>

            {expiringBatches.length === 0 ? (
              <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-6 text-center text-slate-400">
                No expiry-tracked batches logged for this branch yet. Enter an optional <strong>Expiry Date</strong> when receiving a delivery to track shelf life automatically.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-800">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-slate-800 bg-slate-900/95 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-3 py-2">Expiry Date</th>
                      <th className="px-3 py-2">Product</th>
                      <th className="px-3 py-2">Batch / DR#</th>
                      <th className="px-3 py-2">Supplier</th>
                      <th className="px-3 py-2 text-right">Batch Qty</th>
                      <th className="px-3 py-2 text-right">Shelf Stock</th>
                      <th className="px-3 py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {expiringBatches.map((batch) => (
                      <tr key={batch.id} className="hover:bg-slate-900/60">
                        <td className="px-3 py-2.5 font-mono">
                          <div className="font-semibold text-white">{batch.expiryDate}</div>
                          <span
                            className={`mt-0.5 inline-block rounded px-1.5 py-0.5 font-sans text-[10px] font-semibold ${
                              batch.urgency === 'EXPIRED'
                                ? 'bg-rose-500/20 text-rose-300'
                                : batch.urgency === 'EXPIRING_7D'
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : batch.urgency === 'EXPIRING_30D'
                                    ? 'bg-sky-500/20 text-sky-300'
                                    : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {batch.daysUntilExpiry < 0
                              ? `Expired ${Math.abs(batch.daysUntilExpiry)}d ago`
                              : batch.daysUntilExpiry === 0
                                ? 'Expires today'
                                : `${batch.daysUntilExpiry}d left`}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-medium text-white">{batch.itemName}</div>
                          <div className="font-mono text-[10px] text-slate-400">{batch.barcode}</div>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-300">
                          <div>{batch.drNumber}</div>
                          {batch.batchNo && (
                            <div className="text-[10px] text-slate-400">Batch: {batch.batchNo}</div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-slate-300">{batch.supplierName}</td>
                        <td className="px-3 py-2.5 text-right font-mono text-slate-300">
                          {batch.qtyReceived} {batch.uom}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-semibold text-white">
                          {batch.currentBranchStock} {batch.uom}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            disabled={batch.currentBranchStock <= 0}
                            onClick={() => {
                              setPoProductId(batch.productId);
                              setPoQty(Math.min(batch.qtyReceived, Math.max(1, batch.currentBranchStock)));
                              setPoReason('EXPIRED');
                              setPoNotes(
                                `Expiry pullout · DR ${batch.drNumber}${batch.batchNo ? ` (Batch ${batch.batchNo})` : ''} · Exp ${batch.expiryDate}`
                              );
                              setShowPulloutModal(true);
                            }}
                            className="rounded border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/25 disabled:opacity-40 cursor-pointer"
                          >
                            Log pullout
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {subTab === 'pullout' && (
          filteredPullouts.length === 0 ? (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-3 p-8 text-center">
              <div className="space-y-1 max-w-sm">
                <h3 className="text-sm font-semibold text-white">No returns or damaged items logged</h3>
                <p className="text-xs text-slate-400">
                  Use Log return whenever expired or damaged stock is pulled off the shelf for a supplier.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPulloutModal(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 active:scale-[0.97] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Log return</span>
              </button>
            </div>
          ) : (
          <table className="w-full border-collapse text-left text-[13px]">
            <thead className="sticky top-0 z-10 border-b border-slate-800 bg-slate-900/95 text-xs font-semibold text-slate-400 backdrop-blur-xs">
              <tr>
                <th className="px-3 py-2.5">Return # &amp; Date</th>
                <th className="px-3 py-2.5">Product</th>
                <th className="px-3 py-2.5">Supplier</th>
                <th className="px-3 py-2.5 text-right">Qty</th>
                <th className="px-3 py-2.5 text-right">Deducted</th>
                <th className="px-3 py-2.5">Reason &amp; Notes</th>
                <th className="px-3 py-2.5 text-right">Replacement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredPullouts.map((po) => {
                const linkedReplacement = restockRequests.find(
                  (req) =>
                    req.status !== 'CANCELLED' &&
                    req.notes.includes(po.pulloutNumber)
                );
                return (
                <tr key={po.id} className="hover:bg-slate-900/80 transition-colors">
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <div className="font-mono text-xs font-semibold text-white">{po.pulloutNumber}</div>
                    <div className="font-mono text-[11px] text-slate-400">{po.createdAt}</div>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-medium text-white">{po.itemName}</div>
                    <div className="font-mono text-[11px] text-slate-400">{po.barcode}</div>
                  </td>
                  <td className="px-3 py-2.5 font-medium text-slate-200">{po.supplierName}</td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold text-amber-400 whitespace-nowrap">
                    -{po.qty} {po.uom}
                  </td>
                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
                    <div className="font-mono font-semibold text-white">
                      -₱{po.totalCost.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div className="font-mono text-[11px] text-slate-400">
                      @ ₱{po.unitCost.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} · {po.status}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 max-w-[240px]">
                    <span className="inline-block rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300 whitespace-nowrap">
                      {po.reason.replaceAll('_', ' ')}
                    </span>
                    {po.notes && (
                      <div className="mt-1 text-xs text-slate-400 line-clamp-2">{po.notes}</div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
                    {linkedReplacement ? (
                      <button
                        type="button"
                        onClick={() => setSubTab('requests')}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-600/35 bg-emerald-600/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-emerald-300 hover:bg-emerald-600/25 cursor-pointer"
                        title={`View ${linkedReplacement.requestNumber} in Restock tab`}
                      >
                        <span>{linkedReplacement.status}</span>
                        <span>→</span>
                      </button>
                    ) : onRequestPulloutReplacement ? (
                      <button
                        type="button"
                        disabled={requestingPulloutId === po.id}
                        onClick={() => {
                          setRequestingPulloutId(po.id);
                          void onRequestPulloutReplacement(po).finally(() =>
                            setRequestingPulloutId((prev) => (prev === po.id ? null : prev))
                          );
                        }}
                        className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
                      >
                        {requestingPulloutId === po.id ? 'Sending…' : 'Request replacement'}
                      </button>
                    ) : (
                      <span className="text-xs text-slate-500">—</span>
                    )}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
          )
        )}

        {subTab === 'audit' && (
          <table className="w-full border-collapse text-left text-[13px]">
            <thead className="sticky top-0 z-10 border-b border-slate-800 bg-slate-900/95 text-xs font-semibold text-slate-400 backdrop-blur-xs">
              <tr>
                <th className="px-3 py-2.5">Barcode</th>
                <th className="px-3 py-2.5">Product</th>
                <th className="px-3 py-2.5">Supplier</th>
                <th className="px-3 py-2.5 text-right">In system</th>
                <th className="px-3 py-2.5 text-right">Adjusted</th>
                <th className="px-3 py-2.5 text-right">Counted on shelf</th>
                <th className="px-3 py-2.5 text-right">Save</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {branchCarriedProducts.map((p) => {
                const sysBal = computeEndingBalance(p);
                const val = auditCounts[p.id] ?? String(sysBal);
                const diff = Number(val) - sysBal;
                return (
                  <tr key={p.id} className="hover:bg-slate-900/80 transition-colors">
                    <td className="px-3 py-2.5 font-mono text-slate-400">{p.barcode}</td>
                    <td className="px-3 py-2.5 font-medium text-white">{p.itemName}</td>
                    <td className="px-3 py-2.5 text-slate-400">{p.supplierName}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold text-white">
                      {sysBal} {p.uom}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-400">
                      {p.adjustmentQty > 0 ? `+${p.adjustmentQty}` : p.adjustmentQty}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <input
                        type="number"
                        min="0"
                        step="1"
                        aria-label={`Actual count for ${p.itemName}`}
                        value={val}
                        onChange={(e) =>
                          setAuditCounts({ ...auditCounts, [p.id]: e.target.value })
                        }
                        className="w-20 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-right font-mono text-xs text-white focus:border-amber-500 focus:outline-hidden"
                      />
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        disabled={diff === 0 || val.trim() === '' || !Number.isFinite(Number(val)) || Number(val) < 0}
                        onClick={() => onAdjustCount(p.id, Number(val))}
                        className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                      >
                        Post ({diff >= 0 ? `+${diff}` : diff})
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {subTab === 'valuation' && (
          <div className="p-4 sm:p-5">
            <InventoryValuationReorderReport products={branchCarriedProducts} branch={resolvedBranch} />
          </div>
        )}

        {subTab === 'stock-check' && (
          <div className="p-4 sm:p-5">
            <StockCheckSheetReport
              products={branchCarriedProducts}
              expiringBatches={expiringBatches}
              branch={resolvedBranch}
            />
          </div>
        )}
      </div>

      {/* 3. STICKY BOTTOM SUMMARY STRIP */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-slate-800 bg-slate-900 px-4 py-2.5 text-xs shrink-0">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>
            Deliveries: <strong className="font-mono text-white">{receivings.length}</strong>
          </span>
          <span className="hidden sm:inline text-slate-700">·</span>
          <span>
            Returns: <strong className="font-mono text-white">{pullouts.length}</strong>
          </span>
          <span className="hidden sm:inline text-slate-700">·</span>
          <span>
            Low stock:{' '}
            <strong className="font-mono text-amber-400">
              {lowStockCount} {lowStockCount === 1 ? 'product' : 'products'}
            </strong>
          </span>
        </div>
        <span className="hidden md:inline text-slate-400">Updates branch &amp; supplier stock automatically</span>
      </div>

      {/* 4. MODAL: RECEIVE DELIVERY */}
      {showDeliveryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-lg border border-slate-800 bg-slate-900 p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-semibold text-white">Receive Supplier Delivery (DR#)</h3>
              <button
                type="button"
                onClick={() => setShowDeliveryModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const selectedDelProd = deliveryEligibleProducts.find((p) => p.id === delProductId);
                const usePack =
                  selectedDelProd && hasPackConversion(selectedDelProd) ? delReceiveUnit : 'UNIT';
                onRecordDelivery(
                  drNumber,
                  delProductId,
                  delQty,
                  delNotes,
                  delExpiryDate || null,
                  delBatchNo.trim() || null,
                  usePack
                );
                setDelExpiryDate('');
                setDelBatchNo('');
                setShowDeliveryModal(false);
              }}
              className="space-y-3"
            >
              <div>
                <label className="mb-1 block text-slate-400">DR Number</label>
                <input
                  type="text"
                  required
                  value={drNumber}
                  onChange={(e) => setDrNumber(e.target.value)}
                  className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-slate-400">
                  Product ({currentBranch?.shortName || 'Active branch'})
                </label>
                <select
                  value={delProductId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setDelProductId(nextId);
                    const nextProd = deliveryEligibleProducts.find((p) => p.id === nextId);
                    setDelReceiveUnit(nextProd && hasPackConversion(nextProd) ? 'PACK' : 'UNIT');
                  }}
                  className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                >
                  {deliveryEligibleProducts.map((p) => {
                    const bal = computeEndingBalance(p);
                    return (
                      <option key={p.id} value={p.id}>
                        {p.itemName} ({p.supplierName}) — {formatStockWithPacks(bal, p.uom, p.restockUom, p.qtyPerBox)} on shelf
                      </option>
                    );
                  })}
                </select>
              </div>
              {(() => {
                const selectedDelProd = deliveryEligibleProducts.find((p) => p.id === delProductId);
                const supportsPack = selectedDelProd ? hasPackConversion(selectedDelProd) : false;
                const effectiveUnit = supportsPack ? delReceiveUnit : 'UNIT';
                const stockAdded =
                  supportsPack && effectiveUnit === 'PACK' && selectedDelProd
                    ? delQty * selectedDelProd.qtyPerBox
                    : delQty;
                return (
                  <>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-slate-400">
                          Quantity Delivered{supportsPack && selectedDelProd ? ` (${effectiveUnit === 'PACK' ? selectedDelProd.restockUom : selectedDelProd.uom})` : ''}
                        </label>
                        <div className="flex items-center gap-1.5">
                          <NumericInput
                            min={1}
                            required
                            value={delQty}
                            emptyValue={1}
                            onValueChange={(val) => setDelQty(val)}
                            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-white"
                          />
                          {supportsPack && selectedDelProd && (
                            <select
                              value={delReceiveUnit}
                              onChange={(e) => setDelReceiveUnit(e.target.value as 'PACK' | 'UNIT')}
                              className="shrink-0 rounded-md border border-slate-700 bg-slate-950 px-2 py-2 text-xs text-white"
                            >
                              <option value="PACK">
                                {selectedDelProd.restockUom} (×{selectedDelProd.qtyPerBox})
                              </option>
                              <option value="UNIT">{selectedDelProd.uom}</option>
                            </select>
                          )}
                        </div>
                      </div>
                      <div>
                        <label className="mb-1 block text-slate-400">Expiry Date (optional)</label>
                        <input
                          type="date"
                          value={delExpiryDate}
                          onChange={(e) => setDelExpiryDate(e.target.value)}
                          className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-slate-400">Batch # (optional)</label>
                        <input
                          type="text"
                          placeholder="e.g. LOT-26A"
                          value={delBatchNo}
                          onChange={(e) => setDelBatchNo(e.target.value)}
                          className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-white"
                        />
                      </div>
                    </div>
                    {supportsPack && selectedDelProd && effectiveUnit === 'PACK' && (
                      <div className="rounded-lg border border-orange-500/30 bg-orange-500/10 px-3 py-2 text-[11px] text-orange-700 dark:text-orange-300">
                        Receiving <strong>{delQty} {selectedDelProd.restockUom}</strong> × {selectedDelProd.qtyPerBox} {selectedDelProd.uom}/{selectedDelProd.restockUom} ={' '}
                        <strong>+{stockAdded.toLocaleString('en-PH')} {selectedDelProd.uom}</strong> added to shelf stock.
                      </div>
                    )}
                  </>
                );
              })()}
              <div>
                <label className="mb-1 block text-slate-400">Receiving Notes</label>
                <input
                  type="text"
                  value={delNotes}
                  onChange={(e) => setDelNotes(e.target.value)}
                  className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDeliveryModal(false)}
                  className="rounded-md border border-slate-700 bg-slate-800 px-3.5 py-2 text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-amber-600 px-4 py-2 font-semibold text-white hover:bg-amber-500"
                >
                  Post Delivery
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. MODAL: LOG PULLOUT */}
      {showPulloutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-lg border border-slate-800 bg-slate-900 p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-semibold text-white">Log Bad Order / Expiry Pullout</h3>
              <button
                type="button"
                onClick={() => setShowPulloutModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!selectedPulloutProduct) return;
                const safeQty = Math.min(Math.max(1, poQty), selectedPulloutBalance);
                onRecordPullout(selectedPulloutProduct.id, safeQty, poReason, poNotes, {
                  requestReplacement: poRequestReplacement,
                  replacementNeededBy: poReplacementNeededBy || null
                });
                setPoReplacementNeededBy('');
                setShowPulloutModal(false);
              }}
              className="space-y-3"
            >
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="block text-slate-400">
                    Product in {currentBranch?.shortName || 'this branch'}
                  </label>
                  <span className="text-[11px] text-slate-400">
                    {pulloutProducts.length} in-stock {pulloutProducts.length === 1 ? 'item' : 'items'}
                  </span>
                </div>
                {pulloutProducts.length === 0 ? (
                  <p className="rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-slate-400">
                    No in-stock products in {currentBranch?.shortName || 'this branch'} available to pull out.
                  </p>
                ) : (
                  <select
                    value={selectedPulloutProduct?.id || ''}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setPoProductId(nextId);
                      const nextProd = pulloutProducts.find((p) => p.id === nextId);
                      if (nextProd) {
                        const maxBal = computeEndingBalance(nextProd);
                        if (poQty > maxBal) setPoQty(Math.max(1, maxBal));
                      }
                    }}
                    className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    {pulloutProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.itemName} ({p.supplierName}) — {computeEndingBalance(p)} {p.uom} on shelf
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-slate-400">
                    Pullout Qty {selectedPulloutProduct ? `(max ${selectedPulloutBalance})` : ''}
                  </label>
                  <NumericInput
                    min={1}
                    max={Math.max(1, selectedPulloutBalance)}
                    required
                    disabled={!selectedPulloutProduct}
                    value={poQty}
                    emptyValue={1}
                    onValueChange={(val) => setPoQty(val)}
                    className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-white disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-400">Reason</label>
                  <select
                    value={poReason}
                    onChange={(e) =>
                      setPoReason(e.target.value as 'EXPIRED' | 'BAD_ORDER' | 'STORE_RECALL')
                    }
                    className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    <option value="BAD_ORDER">BAD_ORDER</option>
                    <option value="EXPIRED">EXPIRED</option>
                    <option value="STORE_RECALL">STORE_RECALL</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-slate-400">Remarks</label>
                <input
                  type="text"
                  value={poNotes}
                  onChange={(e) => setPoNotes(e.target.value)}
                  className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                />
              </div>
              <div className="rounded-lg border border-slate-700/80 bg-slate-950/70 p-3 space-y-2">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={poRequestReplacement}
                    onChange={(e) => setPoRequestReplacement(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-600 accent-emerald-600 cursor-pointer"
                  />
                  <span className="space-y-0.5">
                    <span className="block font-semibold text-white">
                      Request replacement from supplier (same qty)
                    </span>
                    <span className="block text-[11px] text-slate-400">
                      Sends a linked replacement request so the supplier can reply or plan a replacement delivery.
                    </span>
                  </span>
                </label>
                {poRequestReplacement && (
                  <div className="pl-6">
                    <label className="mb-1 block text-[11px] text-slate-400">
                      Replacement needed by (optional)
                    </label>
                    <input
                      type="date"
                      value={poReplacementNeededBy}
                      onChange={(e) => setPoReplacementNeededBy(e.target.value)}
                      className="w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPulloutModal(false)}
                  className="rounded-md border border-slate-700 bg-slate-800 px-3.5 py-2 text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!selectedPulloutProduct}
                  className="rounded-md bg-amber-600 px-4 py-2 font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
                >
                  {poRequestReplacement ? 'Confirm & Request Replacement' : 'Confirm Pullout'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* 6. MODAL: RECEIVE PLANNED DELIVERY */}
      {receivingPlan && (() => {
        const matchingSupplierProducts = products.filter(
          (p) => p.supplierCode === receivingPlan.supplierCode
        );
        const showQuickAddForm =
          receivingPlan.items.length === 0 &&
          (matchingSupplierProducts.length === 0 || useQuickProduct);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
            <div className="w-full max-w-lg rounded-lg border border-slate-800 bg-slate-900 p-5 shadow-2xl space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Receive Planned Delivery · {receivingPlan.planNumber}
                  </h3>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {receivingPlan.supplierName}
                    {receivingPlan.expectedDate ? ` · ETA ${receivingPlan.expectedDate}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReceivingPlan(null)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setPlanReceiveError('');
                  setSubmittingPlanReceive(true);
                  try {
                    let items: { productId: string; qty: number }[] = [];
                    if (receivingPlan.items.length > 0) {
                      items = receivingPlan.items
                        .map((item) => ({
                          productId: item.productId,
                          qty: Number(planLineQtys[item.productId] ?? item.plannedQty)
                        }))
                        .filter((l) => Number.isFinite(l.qty) && l.qty > 0);
                      if (items.length === 0) {
                        setPlanReceiveError('Enter a positive received quantity for at least one item.');
                        return;
                      }
                    } else if (showQuickAddForm) {
                      if (!onQuickCreateProduct) {
                        setPlanReceiveError(
                          `Register a product for ${receivingPlan.supplierName} under Products first.`
                        );
                        return;
                      }
                      const qty = Number(planFallbackQty);
                      const unitCost = Number(quickProdCost);
                      const retailPrice = Number(quickProdRetail);
                      if (!quickProdName.trim()) {
                        setPlanReceiveError('Enter the delivered product name.');
                        return;
                      }
                      if (!Number.isFinite(unitCost) || unitCost < 0 || !Number.isFinite(retailPrice) || retailPrice <= 0) {
                        setPlanReceiveError('Enter valid unit cost and retail price.');
                        return;
                      }
                      if (!Number.isFinite(qty) || qty <= 0) {
                        setPlanReceiveError('Enter a positive delivered quantity.');
                        return;
                      }
                      const barcode =
                        quickProdBarcode.trim() ||
                        `${receivingPlan.supplierCode.replace(/[^A-Z0-9]/gi, '').slice(0, 6)}-${Date.now().toString().slice(-6)}`;
                      const newProductId = await onQuickCreateProduct({
                        barcode,
                        itemName: quickProdName.trim(),
                        uom: quickProdUom.trim() || 'pcs',
                        department: quickProdCategory.trim() || 'Grocery',
                        unitCost,
                        retailPrice,
                        supplierId: receivingPlan.supplierId,
                        supplierCode: receivingPlan.supplierCode,
                        beginningQty: 0
                      });
                      items = [{ productId: newProductId, qty }];
                    } else {
                      const qty = Number(planFallbackQty);
                      if (!planFallbackProductId) {
                        setPlanReceiveError(`Select a product belonging to ${receivingPlan.supplierName}.`);
                        return;
                      }
                      if (!Number.isFinite(qty) || qty <= 0) {
                        setPlanReceiveError('Enter a positive delivered quantity.');
                        return;
                      }
                      items = [{ productId: planFallbackProductId, qty }];
                    }

                    await onReceivePlannedDelivery({
                      deliveryPlanId: receivingPlan.id,
                      drNumber: planDrNumber,
                      notes: planNotes,
                      items: items.map((line) => {
                        const prod = products.find((p) => p.id === line.productId);
                        const defaultUnit = prod && hasPackConversion(prod) ? 'PACK' : 'UNIT';
                        return {
                          ...line,
                          receiveUnit: planLineUnits[line.productId] ?? defaultUnit,
                          expiryDate: planExpiryDate || null,
                          batchNo: planBatchNo.trim() || null
                        };
                      })
                    });
                    setReceivingPlan(null);
                  } catch (err) {
                    setPlanReceiveError(
                      err instanceof Error ? err.message : 'Unable to receive planned delivery.'
                    );
                  } finally {
                    setSubmittingPlanReceive(false);
                  }
                }}
                className="space-y-3 max-h-[75vh] overflow-y-auto pr-0.5"
              >
                {planReceiveError && (
                  <div
                    role="alert"
                    className="rounded-md border border-rose-300 bg-rose-50 dark:border-rose-500/40 dark:bg-rose-500/15 px-3 py-2 text-xs text-rose-800 dark:text-rose-200"
                  >
                    {planReceiveError}
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-slate-400">DR Number</label>
                  <input
                    type="text"
                    required
                    value={planDrNumber}
                    onChange={(e) => setPlanDrNumber(e.target.value)}
                    className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-white"
                  />
                </div>

                {receivingPlan.items.length > 0 ? (
                  <div className="space-y-2">
                    <div className="text-slate-400">Verify actual quantities received</div>
                    <div className="max-h-56 overflow-y-auto divide-y divide-slate-800 rounded-md border border-slate-800 bg-slate-950">
                      {receivingPlan.items.map((item) => {
                        const prod = products.find((p) => p.id === item.productId);
                        const supportsPack = prod ? hasPackConversion(prod) : false;
                        const selectedUnit = planLineUnits[item.productId] ?? (supportsPack ? 'PACK' : 'UNIT');
                        const rawQty = Number(planLineQtys[item.productId] ?? item.plannedQty) || 0;
                        const convertedQty =
                          supportsPack && selectedUnit === 'PACK' && prod
                            ? rawQty * prod.qtyPerBox
                            : rawQty;
                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-3 px-3 py-2"
                          >
                            <div className="min-w-0">
                              <div className="truncate font-medium text-white">{item.itemName}</div>
                              <div className="text-[10px] text-slate-400">
                                Planned: {item.plannedQty} {supportsPack && prod ? prod.restockUom : item.uom}
                                {supportsPack && selectedUnit === 'PACK' && prod && (
                                  <span className="ml-1.5 text-orange-400 font-semibold">
                                    → +{convertedQty.toLocaleString('en-PH')} {prod.uom}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <input
                                type="number"
                                min={1}
                                step={1}
                                required
                                value={planLineQtys[item.productId] ?? String(item.plannedQty)}
                                onChange={(e) =>
                                  setPlanLineQtys((prev) => ({
                                    ...prev,
                                    [item.productId]: e.target.value
                                  }))
                                }
                                className="w-20 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-right font-mono text-white"
                              />
                              {supportsPack && prod ? (
                                <select
                                  value={selectedUnit}
                                  onChange={(e) =>
                                    setPlanLineUnits((prev) => ({
                                      ...prev,
                                      [item.productId]: e.target.value as 'PACK' | 'UNIT'
                                    }))
                                  }
                                  className="rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-[11px] text-white"
                                >
                                  <option value="PACK">
                                    {prod.restockUom} (×{prod.qtyPerBox})
                                  </option>
                                  <option value="UNIT">{prod.uom}</option>
                                </select>
                              ) : (
                                <span className="text-[11px] text-slate-400">{item.uom}</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : showQuickAddForm ? (
                  <div className="space-y-3 rounded-lg border border-amber-600/30 bg-secondary/50 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-amber-800 dark:text-amber-300">
                          {matchingSupplierProducts.length === 0
                            ? `${receivingPlan.supplierName} has no products registered yet`
                            : `Add new product for ${receivingPlan.supplierName}`}
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          Register the delivered item below to add it to Products and receive this DR# in one step.
                        </p>
                      </div>
                      {matchingSupplierProducts.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setUseQuickProduct(false)}
                          className="text-[11px] text-muted-foreground hover:text-foreground underline cursor-pointer shrink-0"
                        >
                          Pick existing
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-muted-foreground">Item name</label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Pandesal Pack (12pcs)"
                          value={quickProdName}
                          onChange={(e) => setQuickProdName(e.target.value)}
                          className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-foreground focus:border-primary focus:outline-hidden"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-muted-foreground">Quantity</label>
                        <input
                          type="number"
                          min={1}
                          step={1}
                          required
                          value={planFallbackQty}
                          onChange={(e) => setPlanFallbackQty(e.target.value)}
                          className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 font-mono text-foreground focus:border-primary focus:outline-hidden"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-muted-foreground">Barcode (auto if blank)</label>
                        <input
                          type="text"
                          placeholder="Auto"
                          value={quickProdBarcode}
                          onChange={(e) => setQuickProdBarcode(e.target.value)}
                          className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 font-mono text-foreground focus:border-primary focus:outline-hidden"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-muted-foreground">Category</label>
                        <input
                          type="text"
                          list="quick-prod-categories"
                          value={quickProdCategory}
                          onChange={(e) => setQuickProdCategory(e.target.value)}
                          className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-foreground focus:border-primary focus:outline-hidden"
                        />
                        <datalist id="quick-prod-categories">
                          {(categories.length > 0 ? categories : ['Grocery', 'Snacks', 'Beverages']).map((cat) => (
                            <option key={cat} value={cat} />
                          ))}
                        </datalist>
                      </div>
                      <div>
                        <label htmlFor="quick-prod-uom" className="mb-1 block text-muted-foreground">
                          UOM
                        </label>
                        <select
                          id="quick-prod-uom"
                          value={quickProdUom}
                          onChange={(e) => setQuickProdUom(e.target.value)}
                          className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-foreground focus:border-primary focus:outline-hidden cursor-pointer"
                        >
                          <option value="pcs">pcs</option>
                          <option value="pack">pack</option>
                          <option value="box">box</option>
                          <option value="kg">kg</option>
                          <option value="can">can</option>
                          <option value="pouch">pouch</option>
                          <option value="jar">jar</option>
                          <option value="bottle">bottle</option>
                          <option value="tray">tray</option>
                          <option value="sack">sack</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-muted-foreground">Unit cost (₱)</label>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          required
                          placeholder="0.00"
                          value={quickProdCost}
                          onChange={(e) => setQuickProdCost(e.target.value)}
                          className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 font-mono text-foreground focus:border-primary focus:outline-hidden"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-muted-foreground">Retail price (₱)</label>
                        <input
                          type="number"
                          min={0.01}
                          step="0.01"
                          required
                          placeholder="0.00"
                          value={quickProdRetail}
                          onChange={(e) => setQuickProdRetail(e.target.value)}
                          className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 font-mono text-foreground focus:border-primary focus:outline-hidden"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-slate-400">Product delivered</label>
                      {onQuickCreateProduct && (
                        <button
                          type="button"
                          onClick={() => setUseQuickProduct(true)}
                          className="text-[11px] font-semibold text-emerald-400 hover:underline cursor-pointer"
                        >
                          + Add new product
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <select
                          value={planFallbackProductId}
                          onChange={(e) => setPlanFallbackProductId(e.target.value)}
                          className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                        >
                          {matchingSupplierProducts.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.itemName}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <input
                          type="number"
                          min={1}
                          required
                          aria-label="Quantity"
                          value={planFallbackQty}
                          onChange={(e) => setPlanFallbackQty(e.target.value)}
                          className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-white"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-slate-400">Batch expiry date (optional)</label>
                    <input
                      type="date"
                      value={planExpiryDate}
                      onChange={(e) => setPlanExpiryDate(e.target.value)}
                      className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-slate-400">Batch / Lot # (optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. LOT-26B"
                      value={planBatchNo}
                      onChange={(e) => setPlanBatchNo(e.target.value)}
                      className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-slate-400">Receiving notes</label>
                  <input
                    type="text"
                    value={planNotes}
                    onChange={(e) => setPlanNotes(e.target.value)}
                    className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setReceivingPlan(null)}
                    className="rounded-md border border-slate-700 bg-slate-800 px-3.5 py-2 text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingPlanReceive}
                    className="rounded-md bg-orange-600 px-4 py-2 font-semibold text-white hover:bg-orange-700 disabled:opacity-50 cursor-pointer"
                  >
                    {submittingPlanReceive
                      ? 'Posting…'
                      : showQuickAddForm
                        ? 'Add Product & Post Delivery'
                        : 'Verify & Post Delivery'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
