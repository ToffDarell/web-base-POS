'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Printer,
  FileSpreadsheet,
  Building2,
  Plus,
  ExternalLink,
  Settings2,
  PackagePlus,
  MoreHorizontal,
  RotateCcw,
  Trash2,
  X
} from 'lucide-react';
import {
  type BranchInfo,
  ProductMasterRecord,
  type RoleType,
  SupplierRecord,
  computeEndingBalance
} from '../../lib/pasarabu-data';
import type {
  SupplierCatalogItemRecord,
  SupplierPayableRecord,
  SupplierPaymentMethod
} from '../../lib/restock-types';
import {
  SupplierCatalogReviewPanel,
  SupplierPayablesPanel,
  SupplierPaymentHistoryPanel
} from './SupplierPayablesPanel';
import {
  arrangementLabel,
  branchCoverageLabel,
  defaultTimingForTerms,
  paymentTimingLabel,
  supplierCoversBranch,
  type SupplierPatchPayload
} from '../../lib/supplier-formatting';
import {
  SupplierCoverageTermsFields,
  validateSupplierCoverageTerms,
  type SupplierCoverageTermsValue
} from './SupplierCoverageTermsFields';
import { usePersistedState } from '../../lib/usePersistedState';
import { AgedSupplierAnalysisReport } from '../reports/AdminExtraReports';

interface SuppliersConsignmentTabProps {
  activeRole: RoleType;
  branches: BranchInfo[];
  currentBranch: BranchInfo;
  suppliers: SupplierRecord[];
  products: ProductMasterRecord[];
  onAddSupplier: (
    supplier: Partial<SupplierRecord> & { name: string; terms: 'COD' | 'CONS' }
  ) => Promise<SupplierRecord>;
  onUpdateSupplier: (supplierId: string, patch: SupplierPatchPayload) => Promise<SupplierRecord>;
  onDeleteSupplier?: (supplierId: string, supplierName: string) => Promise<void>;
  onRestoreSupplier?: (supplierId: string, supplierName: string) => Promise<void>;
  onOpenRequestStock?: (supplierId?: string) => void;
  payables?: SupplierPayableRecord[];
  catalogItems?: SupplierCatalogItemRecord[];
  onRecordPayablePayment?: (
    payableId: string,
    payload: {
      amount: number;
      method: SupplierPaymentMethod;
      referenceNo?: string;
      notes?: string;
      proofImageUrl?: string | null;
      proofFileName?: string | null;
    }
  ) => Promise<void>;
  onUpdatePayablePayment?: (
    paymentId: string,
    payload: {
      amount?: number;
      method?: SupplierPaymentMethod;
      referenceNo?: string;
      notes?: string;
      proofImageUrl?: string | null;
      proofFileName?: string | null;
    }
  ) => Promise<void>;
  onDeletePayablePayment?: (paymentId: string) => Promise<void>;
  onReviewCatalogItem?: (
    catalogId: string,
    payload: {
      decision: 'APPROVE' | 'REJECT';
      retailPrice?: number;
      wholesalePrice?: number;
      barcode?: string;
      minStockAlert?: number;
      rejectionReason?: string;
    }
  ) => Promise<void>;
  focusCatalogKey?: number;
  branchName: string;
  branchTin: string;
}

const SUPPLIER_VIEWS = ['stock-card', 'payables', 'aged', 'payments', 'catalog'] as const;

export function SuppliersConsignmentTab({
  activeRole,
  branches,
  currentBranch,
  suppliers,
  products,
  onAddSupplier,
  onUpdateSupplier,
  onDeleteSupplier,
  onRestoreSupplier,
  onOpenRequestStock,
  payables = [],
  catalogItems = [],
  onRecordPayablePayment,
  onUpdatePayablePayment,
  onDeletePayablePayment,
  onReviewCatalogItem,
  focusCatalogKey = 0,
  branchName,
  branchTin
}: SuppliersConsignmentTabProps) {
  const isAdmin = activeRole === 'ADMIN';
  const [viewMode, setViewMode] = usePersistedState<
    'stock-card' | 'payables' | 'aged' | 'payments' | 'catalog'
  >(
    'pasarabu-suppliers-view',
    'stock-card',
    SUPPLIER_VIEWS
  );
  useEffect(() => {
    if (focusCatalogKey > 0) setViewMode('catalog');
  }, [focusCatalogKey, setViewMode]);

  const openPayablesCount = useMemo(
    () => payables.filter((p) => p.status !== 'PAID').length,
    [payables]
  );
  const overduePayablesCount = useMemo(
    () => payables.filter((p) => p.isOverdue).length,
    [payables]
  );
  const paymentHistoryCount = useMemo(
    () => payables.reduce((sum, p) => sum + p.payments.length, 0),
    [payables]
  );
  const pendingCatalogCount = useMemo(
    () => catalogItems.filter((c) => c.approvalStatus === 'PENDING').length,
    [catalogItems]
  );
  const [selectedSupplierCode, setSelectedSupplierCode] = usePersistedState<string>(
    'pasarabu-admin-supplier-code',
    ''
  );
  const [withBalanceOnly, setWithBalanceOnly] = useState<boolean>(false);
  const [showVoucherModal, setShowVoucherModal] = useState<boolean>(false);
  const [showDirectoryModal, setShowDirectoryModal] = useState<boolean>(false);
  const [showMoreMenu, setShowMoreMenu] = useState<boolean>(false);

  // New Supplier Form State
  const [newSupCode, setNewSupCode] = useState<string>('');
  const [newSupName, setNewSupName] = useState<string>('');
  const [newSupTin, setNewSupTin] = useState<string>('');
  const [newSupAddress, setNewSupAddress] = useState<string>('');
  const [newSupContact, setNewSupContact] = useState<string>('');
  const [newSupPhone, setNewSupPhone] = useState<string>('');
  const [newSupConfig, setNewSupConfig] = useState<SupplierCoverageTermsValue>({
    terms: 'CONS',
    branchScope: isAdmin ? 'ALL_BRANCHES' : 'SELECTED_BRANCHES',
    branchIds: isAdmin ? [] : currentBranch.id ? [currentBranch.id] : [],
    paymentTiming: 'BI_MONTHLY',
    paymentNetDays: '',
    paymentTermsNote: ''
  });
  const [createError, setCreateError] = useState<string>('');
  const [savingCreate, setSavingCreate] = useState<boolean>(false);

  // Admin Edit Coverage, Profile & Terms Modal State
  const [editingSupplier, setEditingSupplier] = useState<SupplierRecord | null>(null);
  const [editSupName, setEditSupName] = useState<string>('');
  const [editSupTin, setEditSupTin] = useState<string>('');
  const [editSupAddress, setEditSupAddress] = useState<string>('');
  const [editSupContact, setEditSupContact] = useState<string>('');
  const [editSupPhone, setEditSupPhone] = useState<string>('');
  const [editConfig, setEditConfig] = useState<SupplierCoverageTermsValue>({
    terms: 'CONS',
    branchScope: 'ALL_BRANCHES',
    branchIds: [],
    paymentTiming: 'BI_MONTHLY',
    paymentNetDays: '',
    paymentTermsNote: ''
  });
  const [editError, setEditError] = useState<string>('');
  const [savingEdit, setSavingEdit] = useState<boolean>(false);

  // Admin Delete Supplier Confirmation Modal State
  const [deletingSupplier, setDeletingSupplier] = useState<SupplierRecord | null>(null);
  const [deleteSupError, setDeleteSupError] = useState<string>('');
  const [deletingSupBusy, setDeletingSupBusy] = useState<boolean>(false);

  // Archived Suppliers State (loaded when Directory modal opens)
  const [directoryTab, setDirectoryTab] = useState<'ACTIVE' | 'ARCHIVED'>('ACTIVE');
  const [archivedSuppliers, setArchivedSuppliers] = useState<
    {
      id: string;
      code: string;
      name: string;
      terms: 'COD' | 'CONS';
      contactPerson: string;
      phone: string;
      archivedAt: string;
    }[]
  >([]);
  const [loadingArchived, setLoadingArchived] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const loadArchivedList = React.useCallback(async () => {
    if (!isAdmin) return;
    setLoadingArchived(true);
    try {
      const res = await fetch('/api/operations/suppliers/archived');
      if (res.ok) {
        const data = (await res.json()) as {
          suppliers?: {
            id: string;
            code: string;
            name: string;
            terms: 'COD' | 'CONS';
            contactPerson: string;
            phone: string;
            archivedAt: string;
          }[];
        };
        setArchivedSuppliers(data.suppliers || []);
      }
    } catch {
      // Ignore silent fetch errors
    } finally {
      setLoadingArchived(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (showDirectoryModal && isAdmin) {
      void loadArchivedList();
    }
  }, [showDirectoryModal, isAdmin, loadArchivedList]);

  const openEditCoverage = (sup: SupplierRecord) => {
    setEditingSupplier(sup);
    setEditSupName(sup.name || '');
    setEditSupTin(sup.tinNo && sup.tinNo !== '—' ? sup.tinNo : '');
    setEditSupAddress(sup.address && sup.address !== '—' ? sup.address : '');
    setEditSupContact(sup.contactPerson && sup.contactPerson !== '—' ? sup.contactPerson : '');
    setEditSupPhone(sup.phone && sup.phone !== '—' ? sup.phone : '');
    setEditConfig({
      terms: sup.terms,
      branchScope: sup.branchScope ?? 'ALL_BRANCHES',
      branchIds: sup.branchIds ?? [],
      paymentTiming: sup.paymentTiming ?? defaultTimingForTerms(sup.terms),
      paymentNetDays: sup.paymentNetDays != null ? String(sup.paymentNetDays) : '',
      paymentTermsNote: sup.paymentTermsNote ?? ''
    });
    setEditError('');
  };

  const activeSupplier = useMemo(
    () => suppliers.find((s) => s.code === selectedSupplierCode) || suppliers[0],
    [suppliers, selectedSupplierCode]
  );

  const activeSupplierCoversCurrent = activeSupplier
    ? supplierCoversBranch(activeSupplier, currentBranch.id)
    : true;

  const effectiveSupplierCode = selectedSupplierCode || activeSupplier?.code || '';

  // Stock Card Rows (Screenshot 200200.png)
  const stockCardProducts = useMemo(() => {
    return products.filter((p) => {
      if (effectiveSupplierCode !== 'ALL' && p.supplierCode !== effectiveSupplierCode) {
        return false;
      }
      if (withBalanceOnly && computeEndingBalance(p) <= 0) {
        return false;
      }
      return true;
    });
  }, [products, effectiveSupplierCode, withBalanceOnly]);

  // Stock Card Totals & Automated Consignment Settlement Calculation
  const stockCardSummary = useMemo(() => {
    let sumUnitCost = 0;
    let sumBeg = 0;
    let sumDel = 0;
    let sumSales = 0;
    let sumPullout = 0;
    let sumReturn = 0;
    let sumAdj = 0;
    let sumBal = 0;
    let sumEndingCostValue = 0;

    let grossSalesAtCost = 0;
    let pulloutDeductionsAtCost = 0;
    let grossSalesAtRetail = 0;

    for (let i = 0; i < stockCardProducts.length; i++) {
      const p = stockCardProducts[i];
      const bal = computeEndingBalance(p);
      sumUnitCost += p.unitCost;
      sumBeg += p.beginningQty;
      sumDel += p.deliveriesQty;
      sumSales += p.salesQty;
      sumPullout += p.pulloutQty;
      sumReturn += p.returnQty;
      sumAdj += p.adjustmentQty;
      sumBal += bal;
      sumEndingCostValue += bal * p.unitCost;

      grossSalesAtCost += p.salesQty * p.unitCost;
      pulloutDeductionsAtCost += p.pulloutQty * p.unitCost;
      grossSalesAtRetail += p.salesQty * p.retailPrice;
    }

    const netRemittanceDue = Math.max(0, grossSalesAtCost - pulloutDeductionsAtCost);

    return {
      sumUnitCost,
      sumBeg,
      sumDel,
      sumSales,
      sumPullout,
      sumReturn,
      sumAdj,
      sumBal,
      sumEndingCostValue,
      grossSalesAtCost,
      pulloutDeductionsAtCost,
      grossSalesAtRetail,
      netRemittanceDue
    };
  }, [stockCardProducts]);

  const handleExportCsv = () => {
    const headers = [
      'ITEMCODE',
      'ITEMNAME',
      'UOM',
      'U.COST',
      'S.PRICE',
      'BEGINNING',
      'DELIVERED',
      'SALES',
      'PULLOUT',
      'RETURN',
      'ADJ',
      'ENDING_BALANCE'
    ];
    const rows = stockCardProducts.map((p) => {
      const bal = computeEndingBalance(p);
      return [
        p.barcode,
        `"${p.itemName}"`,
        p.uom,
        p.unitCost.toFixed(2),
        p.retailPrice.toFixed(2),
        p.beginningQty.toFixed(2),
        p.deliveriesQty.toFixed(2),
        p.salesQty.toFixed(2),
        p.pulloutQty,
        p.returnQty.toFixed(2),
        p.adjustmentQty,
        bal.toFixed(2)
      ].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `general-stocks-${(activeSupplier?.name || 'suppliers').toLowerCase().replace(/\s+/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex h-full flex-col bg-slate-950 text-slate-100">
      {/* 1. CLEAN TOP FILTER & ACTION STRIP */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-800 bg-slate-900/70 px-4 py-2.5 shrink-0">
        {/* Left: View Switcher + Supplier Picker */}
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <div className="inline-flex max-w-full overflow-x-auto no-scrollbar rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('stock-card')}
              className={`h-8 rounded-md px-3 font-medium whitespace-nowrap active:scale-[0.97] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                viewMode === 'stock-card'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Supplier stock
            </button>
            <button
              type="button"
              onClick={() => setViewMode('payables')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 font-medium whitespace-nowrap active:scale-[0.97] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                viewMode === 'payables'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>Bills to pay</span>
              {openPayablesCount > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold text-white tabular-nums leading-none ${
                    overduePayablesCount > 0 ? 'bg-rose-600' : 'bg-amber-600'
                  }`}
                >
                  {openPayablesCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('aged')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 font-medium whitespace-nowrap active:scale-[0.97] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                viewMode === 'aged'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>Aged payables</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('payments')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 font-medium whitespace-nowrap active:scale-[0.97] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                viewMode === 'payments'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>Payment history</span>
              {paymentHistoryCount > 0 && (
                <span className="rounded-full bg-slate-200 dark:bg-slate-700 px-1.5 py-0.5 text-[11px] font-bold text-slate-700 dark:text-slate-100 tabular-nums leading-none">
                  {paymentHistoryCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('catalog')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 font-medium whitespace-nowrap active:scale-[0.97] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                viewMode === 'catalog'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>Product offers</span>
              {pendingCatalogCount > 0 && (
                <span className="rounded-full bg-orange-600 px-1.5 py-0.5 text-[11px] font-bold text-white tabular-nums leading-none">
                  {pendingCatalogCount}
                </span>
              )}
            </button>
          </div>

          {viewMode === 'stock-card' && (
            <>
              <div className="flex items-center gap-2 min-w-0">
                <label
                  htmlFor="supplier-stock-card-select"
                  className="hidden sm:inline text-xs font-medium text-slate-400"
                >
                  Supplier
                </label>
                <select
                  id="supplier-stock-card-select"
                  aria-label="Supplier Stock Filter"
                  value={selectedSupplierCode || activeSupplier?.code || ''}
                  onChange={(e) => setSelectedSupplierCode(e.target.value)}
                  className="h-9 max-w-[260px] sm:max-w-xs rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs font-semibold text-white focus:border-amber-500 focus:outline-hidden cursor-pointer"
                >
                  {suppliers.map((sup) => (
                    <option key={sup.id} value={sup.code}>
                      {sup.name} ({arrangementLabel(sup.terms)})
                    </option>
                  ))}
                  <option value="ALL">All suppliers combined</option>
                </select>
              </div>

              {activeSupplier && selectedSupplierCode !== 'ALL' && (
                <div className="hidden xl:flex items-center gap-1.5 text-xs text-slate-400">
                  <span className="rounded-md bg-slate-800 px-2 py-1 font-medium text-slate-200">
                    {paymentTimingLabel(activeSupplier)} · {branchCoverageLabel(activeSupplier, branches)}
                  </span>
                  {!activeSupplierCoversCurrent && (
                    <span className="rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-1 font-semibold text-amber-300">
                      History only in {currentBranch.shortName}
                    </span>
                  )}
                </div>
              )}

              <label className="flex h-9 items-center gap-2 rounded-lg px-2 text-xs text-slate-300 cursor-pointer select-none whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={withBalanceOnly}
                  onChange={(e) => setWithBalanceOnly(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-700 bg-slate-950 accent-amber-500"
                />
                <span>In stock only</span>
              </label>
            </>
          )}
        </div>

        {/* Right: 1 Primary CTA + Clean More Menu */}
        <div className="flex items-center gap-2">
          {onOpenRequestStock && activeSupplier && selectedSupplierCode !== 'ALL' && activeSupplierCoversCurrent && (
            <button
              type="button"
              onClick={() => onOpenRequestStock(activeSupplier.id)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-orange-700 px-3.5 text-xs font-semibold text-white hover:bg-orange-800 active:scale-[0.97] transition-[background-color,transform] duration-150 cursor-pointer whitespace-nowrap"
            >
              <PackagePlus className="h-4 w-4" aria-hidden="true" />
              <span>Request stock</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowDirectoryModal(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-orange-600 px-3 text-xs font-semibold text-white hover:bg-orange-700 active:scale-[0.97] transition-[background-color,transform] duration-150 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Supplier</span>
          </button>

          <button
            type="button"
            onClick={() => setShowDirectoryModal(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 px-3 text-xs font-medium text-slate-200 hover:bg-slate-800 active:scale-[0.97] transition-[background-color,transform] duration-150 cursor-pointer whitespace-nowrap"
          >
            <Building2 className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <span>Suppliers ({suppliers.length})</span>
          </button>

          <div className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={showMoreMenu}
              onClick={() => setShowMoreMenu((prev) => !prev)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 px-3 text-xs font-medium text-slate-200 hover:bg-slate-800 active:scale-[0.97] transition-[background-color,transform] duration-150 cursor-pointer whitespace-nowrap"
            >
              <MoreHorizontal className="h-4 w-4 text-slate-400" aria-hidden="true" />
              <span>More</span>
            </button>

            {showMoreMenu && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setShowMoreMenu(false)}
                  aria-hidden="true"
                />
                <div
                  role="menu"
                  className="absolute right-0 top-full z-40 mt-1.5 w-56 rounded-xl border border-border bg-card p-1.5 shadow-lg space-y-0.5 text-xs text-foreground"
                >
                  {isAdmin && activeSupplier && selectedSupplierCode !== 'ALL' && (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setShowMoreMenu(false);
                          openEditCoverage(activeSupplier);
                        }}
                        className="flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left font-medium text-foreground hover:bg-accent cursor-pointer"
                      >
                        <Settings2 className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                        <span>Edit terms &amp; branches</span>
                      </button>
                      {onDeleteSupplier && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setShowMoreMenu(false);
                            setDeleteSupError('');
                            setDeletingSupplier(activeSupplier);
                          }}
                          className="flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Delete supplier</span>
                        </button>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowMoreMenu(false);
                      handleExportCsv();
                    }}
                    className="flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left font-medium text-foreground hover:bg-accent cursor-pointer"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                    <span>Download Excel (CSV)</span>
                  </button>
                  {isAdmin && (
                    <Link
                      href="/supplier-portal"
                      role="menuitem"
                      onClick={() => setShowMoreMenu(false)}
                      className="flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left font-medium text-foreground hover:bg-accent"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                      <span>Preview supplier portal</span>
                    </Link>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 2. ACTIVE VIEW: PAYABLES / PAYMENT HISTORY / CATALOG OFFERS / STOCK CARD */}
      {viewMode === 'payables' && onRecordPayablePayment ? (
        <SupplierPayablesPanel
          payables={payables}
          isAdmin={isAdmin}
          branchName={branchName}
          onRecordPayment={onRecordPayablePayment}
          onUpdatePayment={onUpdatePayablePayment}
          onDeletePayment={onDeletePayablePayment}
        />
      ) : viewMode === 'aged' ? (
        <div className="flex-1 overflow-auto p-4 sm:p-5 bg-slate-950">
          <AgedSupplierAnalysisReport payables={payables} branch={currentBranch} />
        </div>
      ) : viewMode === 'payments' ? (
        <SupplierPaymentHistoryPanel
          payables={payables}
          isAdmin={isAdmin}
          branchName={branchName}
          onUpdatePayment={onUpdatePayablePayment}
          onDeletePayment={onDeletePayablePayment}
        />
      ) : viewMode === 'catalog' && onReviewCatalogItem ? (
        <SupplierCatalogReviewPanel
          catalogItems={catalogItems}
          isAdmin={isAdmin}
          onReviewItem={onReviewCatalogItem}
        />
      ) : (
        <>
      {/* 2. SUPPLIER STOCK TABLE */}
      <div className="flex-1 overflow-auto bg-slate-950">
        {stockCardProducts.length === 0 ? (
          <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-3 p-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/70 text-slate-400">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1 max-w-sm">
              <h3 className="text-sm font-semibold text-white">
                {selectedSupplierCode === 'ALL'
                  ? 'No supplier products found'
                  : `No products assigned to ${activeSupplier?.name || 'this supplier'} yet`}
              </h3>
              <p className="text-xs text-slate-400">
                {withBalanceOnly
                  ? 'Turn off "In stock only" to see zero-stock items, or pick another supplier above.'
                  : 'Pick another supplier from the dropdown above, or send a stock request to get started.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {selectedSupplierCode !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setSelectedSupplierCode('ALL')}
                  className="inline-flex h-9 items-center rounded-lg border border-slate-700 bg-slate-800 px-3.5 text-xs font-medium text-slate-200 hover:bg-slate-700 active:scale-[0.97] cursor-pointer"
                >
                  Show all suppliers
                </button>
              )}
              {onOpenRequestStock && activeSupplier && selectedSupplierCode !== 'ALL' && activeSupplierCoversCurrent && (
                <button
                  type="button"
                  onClick={() => onOpenRequestStock(activeSupplier.id)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 text-xs font-semibold text-white hover:bg-emerald-800 active:scale-[0.97] cursor-pointer"
                >
                  <PackagePlus className="h-4 w-4" aria-hidden="true" />
                  <span>Request stock</span>
                </button>
              )}
            </div>
          </div>
        ) : (
        <table className="w-full border-collapse text-left text-[13px]">
          <thead className="sticky top-0 z-10 border-b border-slate-800 bg-slate-900/95 text-xs font-semibold text-slate-400 backdrop-blur-xs">
            <tr>
              <th className="px-3 py-2.5">Barcode</th>
              <th className="px-3 py-2.5">Product</th>
              <th className="px-2.5 py-2.5 text-center">Unit</th>
              <th className="px-3 py-2.5 text-right">Cost</th>
              <th className="px-3 py-2.5 text-right">Retail</th>
              <th className="px-3 py-2.5 text-right">Starting</th>
              <th className="px-3 py-2.5 text-right">Delivered</th>
              <th className="px-3 py-2.5 text-right">Sold</th>
              <th className="px-3 py-2.5 text-right">Pullout</th>
              <th className="px-3 py-2.5 text-right">Returned</th>
              <th className="px-3 py-2.5 text-right">Adjust</th>
              <th className="px-3 py-2.5 text-right">On shelf</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {stockCardProducts.map((p) => {
              const bal = computeEndingBalance(p);
              return (
                <tr key={p.id} className="hover:bg-slate-900/80 transition-colors">
                  <td className="px-3 py-2.5 font-mono text-xs text-slate-300 whitespace-nowrap">{p.barcode}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap font-medium text-white">
                    {p.itemName}
                  </td>
                  <td className="px-2.5 py-2.5 text-center font-mono text-xs text-slate-400">{p.uom}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-300">
                    ₱{p.unitCost.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-200">
                    ₱{p.retailPrice.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-300">
                    {p.beginningQty.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-300">
                    {p.deliveriesQty.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums font-semibold text-white">
                    {p.salesQty.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-400">
                    {p.pulloutQty.toLocaleString('en-PH')}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-500">
                    {p.returnQty.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-500">
                    {p.adjustmentQty.toLocaleString('en-PH')}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    <span className="inline-flex items-center rounded-md bg-emerald-500/10 px-2 py-0.5 font-semibold text-emerald-400">
                      {bal.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="sticky bottom-0 border-t border-slate-700 bg-slate-900 tabular-nums text-xs font-semibold text-white">
            <tr>
              <td colSpan={3} className="px-3 py-2.5 text-right text-slate-400">
                Totals
              </td>
              <td className="px-3 py-2.5 text-right text-slate-300">
                ₱{stockCardSummary.sumUnitCost.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </td>
              <td className="px-3 py-2.5 text-right text-slate-500">—</td>
              <td className="px-3 py-2.5 text-right text-slate-300">
                {stockCardSummary.sumBeg.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </td>
              <td className="px-3 py-2.5 text-right text-slate-300">
                {stockCardSummary.sumDel.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </td>
              <td className="px-3 py-2.5 text-right text-white">
                {stockCardSummary.sumSales.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </td>
              <td className="px-3 py-2.5 text-right text-slate-300">
                {stockCardSummary.sumPullout.toLocaleString('en-PH')}
              </td>
              <td className="px-3 py-2.5 text-right text-slate-500">
                {stockCardSummary.sumReturn.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </td>
              <td className="px-3 py-2.5 text-right text-slate-500">
                {stockCardSummary.sumAdj.toLocaleString('en-PH')}
              </td>
              <td className="px-3 py-2.5 text-right text-emerald-400 whitespace-nowrap">
                {stockCardSummary.sumBal.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (₱
                {stockCardSummary.sumEndingCostValue.toLocaleString('en-PH', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2
                })}
                )
              </td>
            </tr>
          </tfoot>
        </table>
        )}
      </div>

      {/* 3. BOTTOM PAYOUT SUMMARY BAR */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-slate-900 px-4 py-2.5 text-xs shrink-0 tabular-nums">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-semibold text-slate-300">
            Payout ({selectedSupplierCode === 'ALL' ? 'All suppliers' : activeSupplier?.name || 'None'})
          </span>

          <span className="text-slate-400">
            Sold ({stockCardSummary.sumSales}):{' '}
            <strong className="text-white">
              ₱{stockCardSummary.grossSalesAtCost.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
            </strong>
          </span>

          <span className="text-slate-600">−</span>

          <span className="text-slate-400">
            Returns ({stockCardSummary.sumPullout}):{' '}
            <strong className="text-slate-300">
              ₱{stockCardSummary.pulloutDeductionsAtCost.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
            </strong>
          </span>

          <span className="text-slate-600">=</span>

          <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1">
            <span className="text-amber-300">Amount to pay:</span>
            <strong className="text-amber-400">
              ₱{stockCardSummary.netRemittanceDue.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
            </strong>
          </span>
        </div>

        <button
          type="button"
          disabled={stockCardProducts.length === 0}
          onClick={() => setShowVoucherModal(true)}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.97] transition-[background-color,transform] duration-150 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Print payout slip</span>
        </button>
      </div>
        </>
      )}

      {/* 4. MODAL: PRINTABLE SETTLEMENT SLIP WITH 3 OFFICIAL SIGN-OFFS (Screenshot 200200.png) */}
      {showVoucherModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs print:static print:bg-white print:p-0">
          <div id="printable-voucher" className="w-full max-w-4xl overflow-hidden rounded-lg border border-slate-700 bg-white text-slate-900 shadow-2xl print:border-none print:shadow-none print:max-w-full">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3 text-slate-900 print:hidden">
              <div className="flex items-center gap-2">
                <Printer className="h-4 w-4 text-emerald-700" />
                <span className="text-xs font-semibold">
                  General Stocks Inventory & Consignment Settlement Slip
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                >
                  Print Slip
                </button>
                <button
                  type="button"
                  onClick={() => setShowVoucherModal(false)}
                  className="rounded border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>

            <div className="p-6 font-mono text-xs space-y-5 max-h-[82vh] overflow-y-auto print:max-h-none print:overflow-visible print:p-0">
              <div className="flex flex-wrap justify-between gap-4 border-b-2 border-slate-900 pb-3">
                <div>
                  <div className="text-base font-black text-slate-900">
                    PASARABU RETAIL &amp; WHOLESALE STORE
                  </div>
                  <div className="text-xs font-bold text-slate-700">
                    GENERAL STOCKS INVENTORY & SETTLEMENT VOUCHER
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Branch: {branchName} • TIN: {branchTin}
                  </div>
                </div>
                <div className="text-right text-[11px]">
                  <div className="font-bold">
                    SUPPLIER:{' '}
                    {selectedSupplierCode === 'ALL'
                      ? 'ALL SUPPLIERS'
                      : activeSupplier
                        ? `${activeSupplier.name} (${arrangementLabel(activeSupplier.terms)} · ${paymentTimingLabel(activeSupplier)})`
                        : '—'}
                  </div>
                  <div>DATE: 10/28/2026 20:01 • Page 1 of 1</div>
                  <div>TIN: {activeSupplier?.tinNo || '—'}</div>
                </div>
              </div>

              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="border-y-2 border-slate-900 text-left font-bold">
                    <th className="py-1.5">SUPPLIER</th>
                    <th className="py-1.5">ITEMCODE</th>
                    <th className="py-1.5">ITEMNAME</th>
                    <th className="py-1.5 text-center">UOM</th>
                    <th className="py-1.5 text-right">U.COST</th>
                    <th className="py-1.5 text-right">S.PRICE</th>
                    <th className="py-1.5 text-right">BEG.</th>
                    <th className="py-1.5 text-right">SALES</th>
                    <th className="py-1.5 text-right">PULLOUT</th>
                    <th className="py-1.5 text-right">DEL.</th>
                    <th className="py-1.5 text-right">BAL.</th>
                    <th className="py-1.5 text-right">NET PAYOUT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {stockCardProducts.map((p) => {
                    const bal = computeEndingBalance(p);
                    const netLine = Math.max(0, (p.salesQty - p.pulloutQty) * p.unitCost);
                    return (
                      <tr key={p.id}>
                        <td className="py-1.5">{p.supplierName}</td>
                        <td className="py-1.5">{p.barcode}</td>
                        <td className="py-1.5 font-semibold">{p.itemName}</td>
                        <td className="py-1.5 text-center">{p.uom}</td>
                        <td className="py-1.5 text-right">{p.unitCost.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td className="py-1.5 text-right">{p.retailPrice.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td className="py-1.5 text-right">{p.beginningQty.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td className="py-1.5 text-right font-bold">{p.salesQty.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td className="py-1.5 text-right">{p.pulloutQty.toLocaleString('en-PH')}</td>
                        <td className="py-1.5 text-right">{p.deliveriesQty.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td className="py-1.5 text-right font-bold">{bal.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td className="py-1.5 text-right font-bold">
                          ₱{netLine.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-900 font-bold">
                    <td colSpan={4} className="py-2 text-right">
                      TOTALS:
                    </td>
                    <td className="py-2 text-right">{stockCardSummary.sumUnitCost.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td className="py-2 text-right" />
                    <td className="py-2 text-right">{stockCardSummary.sumBeg.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td className="py-2 text-right">{stockCardSummary.sumSales.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td className="py-2 text-right">{stockCardSummary.sumPullout.toLocaleString('en-PH')}</td>
                    <td className="py-2 text-right">{stockCardSummary.sumDel.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td className="py-2 text-right">{stockCardSummary.sumBal.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td className="py-2 text-right text-emerald-800">
                      ₱{stockCardSummary.netRemittanceDue.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                </tfoot>
              </table>

              {/* 3 Official Sign-Offs (Matches Screenshot 200200.png) */}
              <div className="grid grid-cols-3 gap-8 pt-10 text-center text-xs">
                <div>
                  <div className="border-b border-slate-900 pb-1 font-bold">
                    {activeSupplier?.contactPerson || 'Representative'} ({activeSupplier?.name || 'Supplier'})
                  </div>
                  <div className="mt-1 text-slate-600">Received by:</div>
                  <div className="mt-1 text-[10px] text-slate-500">PRINTED: 10/28/2026 20:01</div>
                </div>
                <div>
                  <div className="border-b border-slate-900 pb-1 font-bold">
                    DBA (Inventory Audit Clerk)
                  </div>
                  <div className="mt-1 text-slate-600">Verified by:</div>
                </div>
                <div>
                  <div className="border-b border-slate-900 pb-1 font-bold">
                    Cristofferson (Store Owner)
                  </div>
                  <div className="mt-1 text-slate-600">Approved by:</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. MODAL: SUPPLIER DIRECTORY (Screenshot 201532.png) */}
      {showDirectoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-4xl overflow-hidden rounded-lg border border-slate-800 bg-slate-900 shadow-2xl text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-950 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-semibold text-white">Supplier Directory</h3>
                <p className="text-slate-400">
                  Manage purchase arrangements, payment timing, and branch delivery coverage
                </p>
              </div>
              <div className="flex items-center gap-2">
                {isAdmin && (
                  <div className="inline-flex rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setDirectoryTab('ACTIVE')}
                      className={`rounded-md px-2.5 py-1 font-semibold transition-colors cursor-pointer ${
                        directoryTab === 'ACTIVE'
                          ? 'bg-orange-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Active ({suppliers.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDirectoryTab('ARCHIVED')}
                      className={`rounded-md px-2.5 py-1 font-semibold transition-colors cursor-pointer ${
                        directoryTab === 'ARCHIVED'
                          ? 'bg-orange-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Archived ({archivedSuppliers.length})
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setShowDirectoryModal(false)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
              {directoryTab === 'ARCHIVED' && isAdmin ? (
                <div className="space-y-3">
                  <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 text-[11px] text-slate-400">
                    Archived suppliers are hidden from active dropdowns and new requests, while all historical deliveries, receipts, and payment history remain intact. Click <strong className="text-slate-200">Restore</strong> to reactivate a supplier anytime.
                  </div>
                  <div className="overflow-x-auto rounded-lg border border-slate-800">
                    <table className="w-full border-collapse text-left">
                      <thead className="border-b border-slate-800 bg-slate-950 text-[11px] font-medium text-slate-400">
                        <tr>
                          <th className="py-2 px-3">Code</th>
                          <th className="py-2 px-3">Supplier Name</th>
                          <th className="py-2 px-3">Arrangement</th>
                          <th className="py-2 px-3">Contact</th>
                          <th className="py-2 px-3">Archived</th>
                          <th className="py-2 px-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {loadingArchived ? (
                          <tr>
                            <td colSpan={6} className="py-6 text-center text-slate-400">
                              Loading archived suppliers…
                            </td>
                          </tr>
                        ) : archivedSuppliers.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-slate-400">
                              No archived suppliers yet.
                            </td>
                          </tr>
                        ) : (
                          archivedSuppliers.map((sup) => (
                            <tr key={sup.id} className="hover:bg-slate-800/40">
                              <td className="py-2.5 px-3 font-mono text-slate-400 whitespace-nowrap">
                                {sup.code}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-white">{sup.name}</td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                                  {arrangementLabel(sup.terms)}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-slate-300">
                                {sup.contactPerson !== '—' ? sup.contactPerson : sup.phone}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-slate-400 whitespace-nowrap">
                                {new Date(sup.archivedAt).toLocaleDateString('en-PH', {
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric'
                                })}
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                {onRestoreSupplier && (
                                  <button
                                    type="button"
                                    disabled={restoringId === sup.id}
                                    onClick={async () => {
                                      setRestoringId(sup.id);
                                      try {
                                        await onRestoreSupplier(sup.id, sup.name);
                                        await loadArchivedList();
                                      } finally {
                                        setRestoringId(null);
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-400 hover:bg-emerald-500/20 disabled:opacity-50 active:scale-[0.97] cursor-pointer"
                                  >
                                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                    <span>{restoringId === sup.id ? 'Restoring…' : 'Restore'}</span>
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                    <tr>
                      <th className="py-2 px-3">Code</th>
                      <th className="py-2 px-3">Supplier</th>
                      <th className="py-2 px-3">Arrangement</th>
                      <th className="py-2 px-3">Payment timing</th>
                      <th className="py-2 px-3">Branch coverage</th>
                      {isAdmin && <th className="py-2 px-3 text-right">Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {suppliers.map((sup) => (
                      <tr
                        key={sup.id}
                        onClick={() => {
                          setSelectedSupplierCode(sup.code);
                          setShowDirectoryModal(false);
                        }}
                        className="hover:bg-slate-800/60 cursor-pointer"
                      >
                        <td className="py-2.5 px-3 font-mono text-slate-300 whitespace-nowrap">{sup.code}</td>
                        <td className="py-2.5 px-3 font-semibold text-white">{sup.name}</td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                              sup.terms === 'CONS'
                                ? 'bg-amber-500/15 text-amber-300'
                                : 'bg-slate-800 text-slate-200'
                            }`}
                          >
                            {arrangementLabel(sup.terms)}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-300">{paymentTimingLabel(sup)}</td>
                        <td className="py-2.5 px-3 text-slate-300">
                          {branchCoverageLabel(sup, branches)}
                        </td>
                        {isAdmin && (
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setShowDirectoryModal(false);
                                  openEditCoverage(sup);
                                }}
                                className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700 active:scale-[0.97] transition-[background-color,transform] duration-150 cursor-pointer"
                              >
                                Edit
                              </button>
                              {onDeleteSupplier && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setDeleteSupError('');
                                    setDeletingSupplier(sup);
                                  }}
                                  title={`Delete ${sup.name}`}
                                  className="inline-flex items-center gap-1 rounded-md border border-rose-500/35 bg-rose-500/10 px-2 py-1 text-[11px] font-medium text-rose-500 dark:text-rose-300 hover:bg-rose-500/20 active:scale-[0.97] transition-[background-color,transform] duration-150 cursor-pointer"
                                >
                                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                                  <span>Delete</span>
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Register New Supplier Form */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newSupName.trim()) {
                    setCreateError('Enter a supplier name.');
                    return;
                  }
                  const checked = validateSupplierCoverageTerms(newSupConfig, isAdmin);
                  if (checked.error) {
                    setCreateError(checked.error);
                    return;
                  }
                  setCreateError('');
                  setSavingCreate(true);
                  try {
                    const created = await onAddSupplier({
                      code: newSupCode.trim() || undefined,
                      name: newSupName.trim(),
                      tinNo: newSupTin.trim() || undefined,
                      contactPerson: newSupContact.trim() || undefined,
                      phone: newSupPhone.trim() || undefined,
                      address: newSupAddress.trim() || undefined,
                      ...checked.payload
                    });
                    setSelectedSupplierCode(created.code);
                    setNewSupCode('');
                    setNewSupName('');
                    setNewSupTin('');
                    setNewSupAddress('');
                    setNewSupContact('');
                    setNewSupPhone('');
                    setNewSupConfig({
                      terms: 'CONS',
                      branchScope: isAdmin ? 'ALL_BRANCHES' : 'SELECTED_BRANCHES',
                      branchIds: isAdmin ? [] : currentBranch.id ? [currentBranch.id] : [],
                      paymentTiming: 'BI_MONTHLY',
                      paymentNetDays: '',
                      paymentTermsNote: ''
                    });
                    setShowDirectoryModal(false);
                  } catch (error) {
                    setCreateError(
                      error instanceof Error ? error.message : 'Unable to register supplier.'
                    );
                  } finally {
                    setSavingCreate(false);
                  }
                }}
                className="rounded-lg border border-slate-800 bg-slate-950 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-slate-200">+ Register new supplier</div>
                  {!isAdmin && (
                    <span className="text-[11px] text-slate-400">
                      Locked to {currentBranch.name} · Admin can expand branch coverage later
                    </span>
                  )}
                </div>

                {createError && (
                  <div className="rounded border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-300">
                    {createError}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <label className="sm:col-span-2 block space-y-1">
                    <span className="text-[11px] font-medium text-slate-300">Company Name *</span>
                    <input
                      type="text"
                      required
                      placeholder="e.g. El Rimms Food Products Inc."
                      value={newSupName}
                      onChange={(e) => setNewSupName(e.target.value)}
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-300">Supplier Code</span>
                    <input
                      type="text"
                      placeholder="Auto if blank"
                      value={newSupCode}
                      onChange={(e) => setNewSupCode(e.target.value)}
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-300">TIN Number</span>
                    <input
                      type="text"
                      placeholder="e.g. 123-456-789-000"
                      value={newSupTin}
                      onChange={(e) => setNewSupTin(e.target.value)}
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-300">Contact Person</span>
                    <input
                      type="text"
                      placeholder="Full name"
                      value={newSupContact}
                      onChange={(e) => setNewSupContact(e.target.value)}
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-300">Contact Number</span>
                    <input
                      type="tel"
                      placeholder="e.g. 0917-123-4567"
                      value={newSupPhone}
                      onChange={(e) => setNewSupPhone(e.target.value)}
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-white"
                    />
                  </label>
                  <label className="sm:col-span-3 block space-y-1">
                    <span className="text-[11px] font-medium text-slate-300">Address</span>
                    <input
                      type="text"
                      placeholder="Complete company / business address"
                      value={newSupAddress}
                      onChange={(e) => setNewSupAddress(e.target.value)}
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                    />
                  </label>
                </div>

                <SupplierCoverageTermsFields
                  value={newSupConfig}
                  onChange={setNewSupConfig}
                  branches={branches}
                  canManageCoverage={isAdmin}
                  lockedBranchName={currentBranch.name}
                  syncTimingOnArrangementChange={true}
                />

                <div className="flex items-center justify-end gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={savingCreate}
                    className="inline-flex items-center justify-center gap-1.5 rounded bg-orange-600 px-4 py-1.5 font-semibold text-white hover:bg-orange-700 disabled:opacity-60 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{savingCreate ? 'Saving...' : 'Save supplier'}</span>
                  </button>
                </div>
              </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 6. MODAL: ADMIN EDIT COVERAGE & PAYMENT TERMS */}
      {editingSupplier && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-lg border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden text-xs">
            <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Edit coverage &amp; payment terms · {editingSupplier.name}
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Code {editingSupplier.code} · Removing a branch keeps past deliveries, stock, and
                  sales readable while blocking new deliveries and pullouts for that branch.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingSupplier(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const checked = validateSupplierCoverageTerms(editConfig, true);
                if (checked.error) {
                  setEditError(checked.error);
                  return;
                }
                setEditError('');
                setSavingEdit(true);
                try {
                  await onUpdateSupplier(editingSupplier.id, {
                    ...checked.payload,
                    name: editSupName.trim() || editingSupplier.name,
                    tinNo: editSupTin.trim(),
                    address: editSupAddress.trim(),
                    contactPerson: editSupContact.trim(),
                    phone: editSupPhone.trim()
                  });
                  setEditingSupplier(null);
                } catch (error) {
                  setEditError(
                    error instanceof Error
                      ? error.message
                      : 'Unable to update supplier coverage and terms.'
                  );
                } finally {
                  setSavingEdit(false);
                }
              }}
              className="p-5 space-y-4 max-h-[80vh] overflow-y-auto"
            >
              {editError && (
                <div className="rounded border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-300">
                  {editError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 rounded-lg border border-slate-800 bg-slate-950 p-3">
                <label className="sm:col-span-2 block space-y-1">
                  <span className="text-[11px] font-medium text-slate-300">Company Name *</span>
                  <input
                    type="text"
                    required
                    value={editSupName}
                    onChange={(e) => setEditSupName(e.target.value)}
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-300">TIN Number</span>
                  <input
                    type="text"
                    placeholder="e.g. 123-456-789-000"
                    value={editSupTin}
                    onChange={(e) => setEditSupTin(e.target.value)}
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-300">Contact Number</span>
                  <input
                    type="tel"
                    placeholder="e.g. 0917-123-4567"
                    value={editSupPhone}
                    onChange={(e) => setEditSupPhone(e.target.value)}
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-300">Contact Person</span>
                  <input
                    type="text"
                    value={editSupContact}
                    onChange={(e) => setEditSupContact(e.target.value)}
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-300">Address</span>
                  <input
                    type="text"
                    value={editSupAddress}
                    onChange={(e) => setEditSupAddress(e.target.value)}
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                  />
                </label>
              </div>

              <SupplierCoverageTermsFields
                value={editConfig}
                onChange={setEditConfig}
                branches={branches}
                canManageCoverage={true}
                lockedBranchName={currentBranch.name}
              />

              <div className="flex items-center justify-end gap-2 border-t border-slate-800 pt-3">
                <button
                  type="button"
                  onClick={() => setEditingSupplier(null)}
                  className="rounded border border-slate-700 bg-slate-800 px-3.5 py-1.5 font-medium text-slate-200 hover:bg-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="rounded bg-orange-600 px-4 py-1.5 font-semibold text-white hover:bg-orange-700 disabled:opacity-60 cursor-pointer"
                >
                  {savingEdit ? 'Saving...' : 'Save coverage & terms'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* 7. MODAL: DELETE SUPPLIER CONFIRMATION (ADMIN ONLY) */}
      {deletingSupplier && isAdmin && onDeleteSupplier && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => {
            if (!deletingSupBusy) setDeletingSupplier(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-slate-700 bg-slate-900 p-5 text-xs text-slate-100 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-white">Delete supplier?</h3>
                <p className="mt-1 text-slate-400">
                  Archive <strong className="text-white">{deletingSupplier.name}</strong> ({deletingSupplier.code}) from the active supplier directory.
                </p>
              </div>
              <button
                type="button"
                disabled={deletingSupBusy}
                onClick={() => setDeletingSupplier(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-300">
              Historical deliveries, receipts, and past payment records will stay intact for audit and BIR reporting. Suppliers with unpaid bills cannot be deleted until settled.
            </div>

            {deleteSupError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-300"
              >
                {deleteSupError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-slate-800 pt-3">
              <button
                type="button"
                disabled={deletingSupBusy}
                onClick={() => setDeletingSupplier(null)}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 font-medium text-slate-200 hover:bg-slate-700 active:scale-[0.97] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingSupBusy}
                onClick={async () => {
                  setDeleteSupError('');
                  setDeletingSupBusy(true);
                  try {
                    await onDeleteSupplier(deletingSupplier.id, deletingSupplier.name);
                    if (selectedSupplierCode === deletingSupplier.code) {
                      setSelectedSupplierCode('ALL');
                    }
                    void loadArchivedList();
                    setDeletingSupplier(null);
                  } catch (err) {
                    setDeleteSupError(
                      err instanceof Error ? err.message : 'Unable to delete supplier.'
                    );
                  } finally {
                    setDeletingSupBusy(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 font-semibold text-white hover:bg-rose-700 disabled:opacity-60 active:scale-[0.97] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{deletingSupBusy ? 'Deleting…' : 'Delete supplier'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
