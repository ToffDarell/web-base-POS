'use client';

import { Button } from '@/components/ui/button';
import { NumericInput } from '../NumericInput';

import React, { useState, useMemo } from 'react';
import {
  Search,
  Plus,
  Percent,
  Edit3,
  Trash2,
  Check,
  X
} from 'lucide-react';
import {
  type BranchInfo,
  ProductMasterRecord,
  type RoleType,
  SupplierRecord,
  computeEndingBalance,
  formatStockWithPacks,
  getPackSellingPrice,
  hasPackConversion
} from '../../lib/pasarabu-data';
import {
  arrangementLabel,
  branchCoverageLabel,
  paymentTimingLabel,
  productCarriedInBranch,
  productEligibleForBranch,
  supplierCoversBranch
} from '../../lib/supplier-formatting';
import {
  SupplierCoverageTermsFields,
  validateSupplierCoverageTerms,
  type SupplierCoverageTermsValue
} from './SupplierCoverageTermsFields';
import { usePersistedState } from '../../lib/usePersistedState';

interface ProductMasterTabProps {
  activeRole: RoleType;
  branches: BranchInfo[];
  currentBranch: BranchInfo;
  products: ProductMasterRecord[];
  suppliers: SupplierRecord[];
  categories: string[];
  onSaveProduct: (product: ProductMasterRecord) => void;
  onDeleteProduct: (productId: string) => void;
  onBulkPriceUpdate: (supplierCode: string, percentDelta: number) => void;
  onCreateCategory: (name: string) => Promise<string>;
  onCreateSupplier: (
    supplier: Partial<SupplierRecord> & { name: string; terms: 'COD' | 'CONS' }
  ) => Promise<SupplierRecord>;
}

export function ProductMasterTab({
  activeRole,
  branches,
  currentBranch,
  products,
  suppliers,
  categories,
  onSaveProduct,
  onDeleteProduct,
  onBulkPriceUpdate,
  onCreateCategory,
  onCreateSupplier
}: ProductMasterTabProps) {
  const isAdmin = activeRole === 'ADMIN';
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [allColumns, setAllColumns] = useState(false);
  const [branchFilter, setBranchFilter] = usePersistedState<'branch' | 'in-stock' | 'all'>(
    'pasarabu-products-branch-scope',
    'branch',
    ['branch', 'in-stock', 'all'] as const
  );
  const [selectedDept, setSelectedDept] = usePersistedState<string>(
    'pasarabu-products-dept',
    'All'
  );

  // Modals
  const [editingProduct, setEditingProduct] = useState<ProductMasterRecord | null>(null);
  const [isNewModalOpen, setIsNewModalOpen] = useState<boolean>(false);
  const [isBulkModalOpen, setIsBulkModalOpen] = useState<boolean>(false);
  const [bulkSupplierCode, setBulkSupplierCode] = useState<string>('ALL');
  const [bulkPercent, setBulkPercent] = useState<string>('5');

  // Inline custom Category & Supplier creators inside Product modal
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [categoryError, setCategoryError] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);

  const [showNewSupplier, setShowNewSupplier] = useState(false);
  const [newSupplierName, setNewSupplierName] = useState('');
  const [newSupplierConfig, setNewSupplierConfig] = useState<SupplierCoverageTermsValue>({
    terms: 'CONS',
    branchScope: isAdmin ? 'ALL_BRANCHES' : 'SELECTED_BRANCHES',
    branchIds: isAdmin ? [] : currentBranch.id ? [currentBranch.id] : [],
    paymentTiming: 'BI_MONTHLY',
    paymentNetDays: '',
    paymentTermsNote: ''
  });
  const [supplierError, setSupplierError] = useState('');
  const [savingSupplier, setSavingSupplier] = useState(false);

  const categoryOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      const trimmed = c.trim();
      if (trimmed) map.set(trimmed.toLowerCase(), trimmed);
    }
    for (const p of products) {
      const trimmed = (p.department || '').trim();
      if (trimmed && !map.has(trimmed.toLowerCase())) {
        map.set(trimmed.toLowerCase(), trimmed);
      }
    }
    if (editingProduct?.department?.trim() && !map.has(editingProduct.department.trim().toLowerCase())) {
      map.set(editingProduct.department.trim().toLowerCase(), editingProduct.department.trim());
    }
    const list = [...map.values()].sort((a, b) => a.localeCompare(b));
    return list.length > 0 ? list : ['Grocery', 'Beverages', 'Snacks'];
  }, [categories, products, editingProduct?.department]);

  const filterPills = useMemo(() => ['All', ...categoryOptions], [categoryOptions]);

  const supplierLookup = useMemo(() => {
    const byId = new Map(suppliers.map((s) => [s.id, s]));
    const byCode = new Map(suppliers.map((s) => [s.code, s]));
    return (p: ProductMasterRecord) =>
      (p.supplierId ? byId.get(p.supplierId) : undefined) ?? byCode.get(p.supplierCode);
  }, [suppliers]);

  const branchCarriedCount = useMemo(
    () =>
      products.filter((p) =>
        productCarriedInBranch(p, supplierLookup(p), currentBranch.id)
      ).length,
    [products, supplierLookup, currentBranch.id]
  );

  const inStockCount = useMemo(
    () => products.filter((p) => computeEndingBalance(p) > 0).length,
    [products]
  );

  const allCatalogCount = useMemo(
    () =>
      isAdmin
        ? products.length
        : products.filter((p) =>
            productEligibleForBranch(p, supplierLookup(p), currentBranch.id)
          ).length,
    [isAdmin, products, supplierLookup, currentBranch.id]
  );

  // Memoized filtering (branch scope + category + instant search)
  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const sup = supplierLookup(p);
      if (branchFilter === 'branch') {
        if (!productCarriedInBranch(p, sup, currentBranch.id)) return false;
      } else if (branchFilter === 'in-stock') {
        if (computeEndingBalance(p) <= 0) return false;
      } else if (!isAdmin) {
        if (!productEligibleForBranch(p, sup, currentBranch.id)) return false;
      }
      if (selectedDept !== 'All' && p.department !== selectedDept) return false;
      if (!q) return true;
      return (
        p.itemName.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.supplierName.toLowerCase().includes(q) ||
        p.department.toLowerCase().includes(q)
      );
    });
  }, [products, supplierLookup, branchFilter, currentBranch.id, isAdmin, searchQuery, selectedDept]);

  // Real database catalog totals
  const summaryStats = useMemo(() => {
    let rowsCapital = 0;
    let rowsSelling = 0;

    for (let i = 0; i < filteredProducts.length; i++) {
      const p = filteredProducts[i];
      const bal = computeEndingBalance(p);
      rowsCapital += bal * p.unitCost;
      rowsSelling += bal * p.retailPrice;
    }

    return {
      skuCount: filteredProducts.length,
      totalCapital: rowsCapital,
      totalSelling: rowsSelling
    };
  }, [filteredProducts]);

  const handleOpenNewProduct = () => {
    const defaultSup = suppliers[0];
    setShowNewCategory(false);
    setShowNewSupplier(false);
    setCategoryError('');
    setSupplierError('');
    setEditingProduct({
      id: '',
      barcode: `4800160${Math.floor(10000 + Math.random() * 89999)}`,
      itemCode: `4800160${Math.floor(10000 + Math.random() * 89999)}`,
      stickerName: 'NEW ITEM',
      itemName: '',
      genericName: '',
      uom: 'pcs',
      restockUom: 'pack',
      department: categoryOptions[0] || 'Grocery',
      division: 'General Merchandise',
      brand: defaultSup?.name || '',
      section: 'Main',
      supplierId: defaultSup?.id || '',
      supplierCode: defaultSup?.code || '',
      supplierName: defaultSup?.name || '',
      supplierTerms: defaultSup?.terms || 'CONS',
      unitCost: 100,
      retailPrice: 150,
      wholesalePrice: 135,
      wholesaleDiscount: 10.0,
      specialPrice: 130,
      markupPercent: 50.0,
      beginningQty: 20,
      deliveriesQty: 0,
      salesQty: 0,
      pulloutQty: 0,
      returnQty: 0,
      adjustmentQty: 0,
      minStockAlert: 10,
      qtyPerBox: 24,
      vatTag: 'V',
      isSeniorEligible: true,
      isScaleTag: false,
      isPharmaTag: false,
      isSerialTag: false,
      isActive: true,
      lastModified: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' })
    });
    setIsNewModalOpen(true);
  };

  const handleCreateCustomCategory = async () => {
    const trimmed = newCategoryName.trim();
    if (trimmed.length < 2) {
      setCategoryError('Enter a category name (at least 2 characters).');
      return;
    }
    setSavingCategory(true);
    setCategoryError('');
    try {
      const savedName = await onCreateCategory(trimmed);
      setEditingProduct((prev) => (prev ? { ...prev, department: savedName } : prev));
      setNewCategoryName('');
      setShowNewCategory(false);
    } catch (err) {
      setCategoryError((err as Error).message || 'Could not save category.');
    } finally {
      setSavingCategory(false);
    }
  };

  const handleCreateCustomSupplier = async () => {
    const trimmed = newSupplierName.trim();
    if (trimmed.length < 2) {
      setSupplierError('Enter a supplier name (at least 2 characters).');
      return;
    }
    const checked = validateSupplierCoverageTerms(newSupplierConfig, isAdmin);
    if (checked.error) {
      setSupplierError(checked.error);
      return;
    }
    setSavingSupplier(true);
    setSupplierError('');
    try {
      const created = await onCreateSupplier({ name: trimmed, ...checked.payload });
      setEditingProduct((prev) =>
        prev
          ? {
              ...prev,
              supplierId: created.id,
              supplierCode: created.code,
              supplierName: created.name,
              supplierTerms: created.terms
            }
          : prev
      );
      setNewSupplierName('');
      setShowNewSupplier(false);
    } catch (err) {
      setSupplierError((err as Error).message || 'Could not save supplier.');
    } finally {
      setSavingSupplier(false);
    }
  };

  return (
    <div className="flex h-full flex-col bg-slate-950 text-slate-100">
      {/* 1. CLEAN TOP ACTION STRIP */}
      <div className="product-toolbar flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-800 bg-slate-900/70 px-4 py-2.5 shrink-0">
        {/* Left: Branch Scope Toggle + Instant Search + Category Pills */}
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div
            role="group"
            aria-label="Product branch filter"
            className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-xs shrink-0"
          >
            <button
              type="button"
              aria-pressed={branchFilter === 'branch'}
              onClick={() => setBranchFilter('branch')}
              className={`h-8 rounded-md px-2.5 font-medium whitespace-nowrap active:scale-[0.97] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                branchFilter === 'branch'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {currentBranch.shortName.replace(' Branch', '')} ({branchCarriedCount})
            </button>
            <button
              type="button"
              aria-pressed={branchFilter === 'in-stock'}
              onClick={() => setBranchFilter('in-stock')}
              className={`h-8 rounded-md px-2.5 font-medium whitespace-nowrap active:scale-[0.97] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                branchFilter === 'in-stock'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              In stock ({inStockCount})
            </button>
            <button
              type="button"
              aria-pressed={branchFilter === 'all'}
              onClick={() => setBranchFilter('all')}
              className={`h-8 rounded-md px-2.5 font-medium whitespace-nowrap active:scale-[0.97] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                branchFilter === 'all'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {isAdmin ? `All catalog (${allCatalogCount})` : `All available (${allCatalogCount})`}
            </button>
          </div>

          <div className="relative w-52 shrink-0">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              aria-label="Search products by name, barcode, or supplier"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search product or barcode..."
              className="h-9 w-full rounded-lg border border-slate-800 bg-slate-950 pl-8 pr-7 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-hidden"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-2 text-slate-500 hover:text-slate-300 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {filterPills.map((cat) => {
              const active = selectedDept === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedDept(cat)}
                  className={`h-9 rounded-lg px-3 text-xs font-medium whitespace-nowrap active:scale-[0.97] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                    active
                      ? 'bg-amber-500/15 text-amber-300 border border-amber-500/40'
                      : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Primary Actions (+ Add Product & Bulk Price Update) */}
        <div className="flex items-center gap-2 shrink-0">
          <button type="button" aria-pressed={allColumns} onClick={() => setAllColumns(!allColumns)}
            className="catalog-columns h-9 rounded-lg border border-slate-700 px-3 text-xs font-semibold cursor-pointer">
            {allColumns ? 'Simple view' : 'All columns'}
          </button>
          <Button
            type="button"
            onClick={() => setIsBulkModalOpen(true)}
            variant="outline" size="sm"
            className="h-9 active:scale-[0.97]"
          >
            <Percent className="h-3.5 w-3.5 text-slate-400" />
            <span>Update prices</span>
          </Button>

          <Button
            type="button"
            onClick={handleOpenNewProduct}
            size="sm"
            className="h-9 active:scale-[0.97]"
          >
            <Plus className="h-4 w-4" />
            <span>Add product</span>
          </Button>
        </div>
      </div>

      {/* 2. FULL-HEIGHT MASTER DATA TABLE */}
      <div className="flex-1 overflow-auto bg-slate-950">
        <table data-compact={!allColumns} className="catalog-table w-full border-collapse text-left text-[13px]">
          <thead className="sticky top-0 z-10 border-b border-slate-800 bg-slate-900/95 text-xs font-semibold text-slate-400 backdrop-blur-xs">
            <tr>
              <th className="w-12 px-2.5 py-2.5 text-center">Tax</th>
              <th className="px-3 py-2.5">Barcode</th>
              <th className="px-3 py-2.5">Product</th>
              <th className="px-3 py-2.5">Supplier</th>
              <th className="px-3 py-2.5 text-right">Cost</th>
              <th className="px-3 py-2.5 text-right">Retail</th>
              <th className="px-3 py-2.5 text-right">Wholesale</th>
              <th className="px-3 py-2.5 text-right">Special</th>
              <th className="px-3 py-2.5 text-right">In stock</th>
              <th className="w-28 px-3 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {filteredProducts.map((p) => {
              const balance = computeEndingBalance(p);
              const isLowStock = balance <= p.minStockAlert;

              return (
                <tr
                  key={p.id}
                  onClick={() => {
                    setEditingProduct({ ...p });
                    setIsNewModalOpen(false);
                  }}
                  className="group transition-colors hover:bg-slate-900/80 cursor-pointer"
                >
                  {/* Tax */}
                  <td
                    className="px-2.5 py-2.5 text-center font-mono text-xs text-slate-400"
                    title={p.vatTag === 'V' ? '12% VAT included' : 'VAT exempt'}
                  >
                    {p.vatTag === 'V' ? 'VAT' : 'Non'}
                  </td>

                  {/* Barcode */}
                  <td className="px-3 py-2.5 font-mono text-xs text-slate-300">
                    {p.barcode}
                  </td>

                  {/* Product Name */}
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium text-white group-hover:text-amber-300 transition-colors">
                        {p.itemName}
                      </span>
                      {p.isSeniorEligible && (
                        <span className="rounded-md bg-slate-800 px-1.5 py-0.5 text-xs font-medium text-slate-400">
                          Senior/PWD
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Supplier */}
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-300">{p.supplierName}</span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                          p.supplierTerms === 'CONS'
                            ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {p.supplierTerms === 'CONS' ? 'Consignment' : 'Outright'}
                      </span>
                      {branchFilter === 'all' &&
                        balance <= 0 &&
                        !supplierCoversBranch(supplierLookup(p), currentBranch.id) && (
                          <span className="rounded-md border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[11px] font-medium text-slate-400">
                            Other branch
                          </span>
                        )}
                    </div>
                  </td>

                  {/* Cost */}
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-400">
                    ₱{p.unitCost.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>

                  {/* Retail Price */}
                  <td className="px-3 py-2.5 text-right tabular-nums font-semibold text-white">
                    ₱{p.retailPrice.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>

                  {/* Wholesale Price */}
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-300 whitespace-nowrap">
                    ₱{p.wholesalePrice.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>

                  {/* Special Price */}
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-300">
                    ₱{p.specialPrice.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>

                  {/* In Stock */}
                  <td className="px-3 py-2.5 text-right tabular-nums whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${
                        isLowStock
                          ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                          : 'bg-emerald-500/10 text-emerald-400'
                      }`}
                    >
                      {formatStockWithPacks(balance, p.uom, p.restockUom, p.qtyPerBox)}
                    </span>
                  </td>

                  {/* Actions: Edit / Delete */}
                  <td
                    className="px-3 py-2.5 text-right whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProduct({ ...p });
                          setIsNewModalOpen(false);
                        }}
                        title="Edit Product"
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-800 bg-slate-900 px-2.5 text-xs font-medium text-slate-300 hover:border-slate-700 hover:text-white active:scale-[0.97] cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteProduct(p.id)}
                        title="Delete Product"
                        aria-label={`Delete ${p.itemName}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-800 bg-slate-900 text-slate-400 hover:border-red-900/60 hover:bg-red-950/40 hover:text-red-300 active:scale-[0.97] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}

            {filteredProducts.length === 0 && (
              <tr>
                <td colSpan={10} className="px-4 py-12 text-center text-sm text-slate-400">
                  <div className="space-y-2.5">
                    <p>
                      {searchQuery
                        ? `No products match "${searchQuery}" in ${branchFilter === 'branch' ? currentBranch.shortName : selectedDept}.`
                        : branchFilter === 'branch'
                          ? `No products carried in ${currentBranch.shortName} under ${selectedDept} yet.`
                          : 'No products in this filter yet.'}
                    </p>
                    {branchFilter !== 'all' && allCatalogCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setBranchFilter('all')}
                        className="inline-flex h-9 items-center rounded-lg border border-slate-700 bg-slate-800 px-3.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
                      >
                        Show {isAdmin ? `all ${allCatalogCount} store products` : `all ${allCatalogCount} available products`}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* 3. STICKY BOTTOM SUMMARY STRIP */}
      <div className="catalog-summary flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 bg-slate-900 px-4 py-2.5 text-xs shrink-0 tabular-nums">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <span className="font-semibold text-white">
            {summaryStats.skuCount} {summaryStats.skuCount === 1 ? 'product' : 'products'}
          </span>

          <span className="hidden sm:inline text-slate-700">·</span>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-400">Stock cost value:</span>
            <span className="font-semibold text-slate-200">
              ₱{summaryStats.totalCapital.toLocaleString('en-PH', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
              })}
            </span>
          </div>

          <span className="hidden sm:inline text-slate-700">·</span>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-400">Stock retail value:</span>
            <span className="font-semibold text-emerald-400">
              ₱{summaryStats.totalSelling.toLocaleString('en-PH', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
              })}
            </span>
          </div>
        </div>

        <div className="hidden items-center text-xs text-slate-400 lg:flex">
          <span>Click any row to edit prices or low-stock alert</span>
        </div>
      </div>

      {/* 4. MODAL: MASTER LIST ITEM ENTRY (Screenshot 195051.png) */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-3xl overflow-hidden rounded-lg border border-slate-800 bg-slate-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950 px-5 py-3.5">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  {isNewModalOpen ? 'Add New Product to Master List' : 'Edit Product Master Record'}
                </h2>
                <p className="text-xs text-slate-400">
                  Configure item details, supplier terms, and 4 pricing tiers
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cost = Math.max(0.01, editingProduct.unitCost);
                const markup = ((editingProduct.retailPrice - cost) / cost) * 100;
                const wsDisc =
                  editingProduct.retailPrice > 0
                    ? ((editingProduct.retailPrice - editingProduct.wholesalePrice) /
                        editingProduct.retailPrice) *
                      100
                    : 0;

                onSaveProduct({
                  ...editingProduct,
                  itemCode: editingProduct.barcode,
                  markupPercent: Math.round(markup * 100) / 100,
                  wholesaleDiscount: Math.max(0, Math.round(wsDisc * 100) / 100),
                  lastModified: '10/28/2026'
                });
                setEditingProduct(null);
              }}
              className="p-5 space-y-5 max-h-[82vh] overflow-y-auto text-xs"
            >
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-slate-400">Barcode / Item Code</label>
                    <input
                      type="text"
                      required
                      value={editingProduct.barcode}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          barcode: e.target.value,
                          itemCode: e.target.value
                        })
                      }
                      className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-white focus:border-amber-500 focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-slate-400">Item Name</label>
                    <input
                      type="text"
                      required
                      value={editingProduct.itemName}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, itemName: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-white focus:border-amber-500 focus:outline-hidden"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="product-category-select" className="text-slate-400">
                          Category
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setShowNewCategory((prev) => !prev);
                            setCategoryError('');
                          }}
                          className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          {showNewCategory ? 'Cancel' : '+ New'}
                        </button>
                      </div>
                      <select
                        id="product-category-select"
                        value={editingProduct.department}
                        onChange={(e) => {
                          if (e.target.value === '__new_cat__') {
                            setShowNewCategory(true);
                            setCategoryError('');
                            return;
                          }
                          setEditingProduct({
                            ...editingProduct,
                            department: e.target.value
                          });
                        }}
                        className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 text-white"
                      >
                        {categoryOptions.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                        <option value="__new_cat__">+ Add new category…</option>
                      </select>

                      {showNewCategory && (
                        <div className="rounded-md border border-slate-700 bg-slate-950 p-2 space-y-2">
                          <input
                            type="text"
                            value={newCategoryName}
                            onChange={(e) => {
                              setNewCategoryName(e.target.value);
                              if (categoryError) setCategoryError('');
                            }}
                            placeholder="e.g. Frozen Goods"
                            maxLength={60}
                            className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white focus:border-emerald-600 focus:outline-hidden"
                          />
                          {categoryError && (
                            <p className="text-[11px] text-rose-400">{categoryError}</p>
                          )}
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={savingCategory}
                              onClick={() => void handleCreateCustomCategory()}
                              className="rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                            >
                              {savingCategory ? 'Saving…' : 'Save & select'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                    <div>
                      <label htmlFor="product-uom-select" className="mb-1.5 block text-slate-400">
                        Sold As (Selling Unit)
                      </label>
                      <select
                        id="product-uom-select"
                        value={editingProduct.uom}
                        onChange={(e) =>
                          setEditingProduct({
                            ...editingProduct,
                            uom: e.target.value
                          })
                        }
                        className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 text-white"
                      >
                        <option value="pcs">pcs</option>
                        <option value="bottle">bottle</option>
                        <option value="can">can</option>
                        <option value="pouch">pouch</option>
                        <option value="jar">jar</option>
                        <option value="pack">pack</option>
                        <option value="box">box</option>
                        <option value="kg">kg</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="product-restock-uom-select" className="mb-1.5 block text-slate-400">
                        Restock / Delivery Unit
                      </label>
                      <select
                        id="product-restock-uom-select"
                        value={editingProduct.restockUom || editingProduct.uom}
                        onChange={(e) =>
                          setEditingProduct({
                            ...editingProduct,
                            restockUom: e.target.value
                          })
                        }
                        className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 text-white"
                      >
                        <option value="pack">pack</option>
                        <option value="box">box</option>
                        <option value="case">case</option>
                        <option value="sack">sack</option>
                        <option value="tray">tray</option>
                        <option value="pcs">pcs</option>
                        <option value="bottle">bottle</option>
                        <option value="can">can</option>
                        <option value="pouch">pouch</option>
                        <option value="jar">jar</option>
                        <option value="kg">kg</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="product-qty-per-box" className="mb-1.5 block text-slate-400">
                        {editingProduct.uom} per {editingProduct.restockUom || editingProduct.uom}
                      </label>
                      <NumericInput
                        id="product-qty-per-box"
                        min={1}
                        step={1}
                        required
                        emptyValue={1}
                        value={editingProduct.qtyPerBox}
                        onValueChange={(val) =>
                          setEditingProduct({
                            ...editingProduct,
                            qtyPerBox: Math.max(1, Math.round(val))
                          })
                        }
                        className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-white"
                      />
                    </div>
                  </div>
                  {hasPackConversion(editingProduct) && (
                    <div className="rounded-lg border border-orange-500/30 bg-orange-500/10 px-3 py-2 text-[11px] text-orange-700 dark:text-orange-300">
                      <strong>Pack-to-Piece enabled:</strong> Restock by{' '}
                      <span className="font-semibold">{editingProduct.restockUom}</span> (1{' '}
                      {editingProduct.restockUom} = {editingProduct.qtyPerBox} {editingProduct.uom}).
                      Cashier can sell by <strong>{editingProduct.uom}</strong> or full{' '}
                      <strong>{editingProduct.restockUom}</strong>.
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="product-supplier-select" className="text-slate-400">
                        Supplier
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setShowNewSupplier((prev) => !prev);
                          setSupplierError('');
                        }}
                        className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        {showNewSupplier ? 'Cancel' : '+ New supplier'}
                      </button>
                    </div>
                    <select
                      id="product-supplier-select"
                      value={editingProduct.supplierCode}
                      onChange={(e) => {
                        if (e.target.value === '__new_sup__') {
                          setShowNewSupplier(true);
                          setSupplierError('');
                          return;
                        }
                        const sup = suppliers.find((s) => s.code === e.target.value);
                        if (sup) {
                          setEditingProduct({
                            ...editingProduct,
                            supplierId: sup.id,
                            supplierCode: sup.code,
                            supplierName: sup.name,
                            supplierTerms: sup.terms
                          });
                        }
                      }}
                      className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                    >
                      {suppliers.map((s) => {
                        const covered = supplierCoversBranch(s, currentBranch.id);
                        return (
                          <option key={s.id} value={s.code}>
                            {s.name} · {arrangementLabel(s.terms)} · {paymentTimingLabel(s)} ·{' '}
                            {branchCoverageLabel(s, branches)}
                            {!covered ? ' (outside this branch)' : ''}
                          </option>
                        );
                      })}
                      <option value="__new_sup__">+ Add custom supplier…</option>
                    </select>

                    {showNewSupplier && (
                      <div className="rounded-lg border border-border bg-secondary/40 p-3 space-y-2.5">
                        <input
                          type="text"
                          value={newSupplierName}
                          onChange={(e) => {
                            setNewSupplierName(e.target.value);
                            if (supplierError) setSupplierError('');
                          }}
                          placeholder="Supplier name"
                          maxLength={120}
                          className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus:border-primary focus:outline-hidden"
                        />
                        <SupplierCoverageTermsFields
                          value={newSupplierConfig}
                          onChange={(next) => {
                            setNewSupplierConfig(next);
                            if (supplierError) setSupplierError('');
                          }}
                          branches={branches}
                          canManageCoverage={isAdmin}
                          lockedBranchName={currentBranch.name}
                          compact
                          syncTimingOnArrangementChange
                        />
                        {supplierError && (
                          <p className="text-[11px] font-medium text-rose-700 dark:text-rose-400">
                            {supplierError}
                          </p>
                        )}
                        <div className="flex justify-end">
                          <button
                            type="button"
                            disabled={savingSupplier}
                            onClick={() => void handleCreateCustomSupplier()}
                            className="rounded-md bg-emerald-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                          >
                            {savingSupplier ? 'Saving…' : 'Save & select'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="mb-1 block text-slate-400">Beginning Stock</label>
                      <NumericInput
                        min={0}
                        value={editingProduct.beginningQty}
                        onValueChange={(val) =>
                          setEditingProduct({
                            ...editingProduct,
                            beginningQty: val
                          })
                        }
                        className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-slate-400">Min Stock Alert</label>
                      <NumericInput
                        min={0}
                        step={1}
                        value={editingProduct.minStockAlert}
                        onValueChange={(val) =>
                          setEditingProduct({
                            ...editingProduct,
                            minStockAlert: Math.max(0, Math.round(val))
                          })
                        }
                        className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-slate-400">VAT Tag</label>
                      <select
                        value={editingProduct.vatTag}
                        onChange={(e) =>
                          setEditingProduct({
                            ...editingProduct,
                            vatTag: e.target.value as 'V' | 'E'
                          })
                        }
                        className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-white"
                      >
                        <option value="E">E (Exempt)</option>
                        <option value="V">V (12% VAT)</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 pt-2">
                    <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingProduct.isSeniorEligible}
                        onChange={(e) =>
                          setEditingProduct({
                            ...editingProduct,
                            isSeniorEligible: e.target.checked
                          })
                        }
                        className="h-3.5 w-3.5 rounded border-slate-700 bg-slate-950 accent-amber-500"
                      />
                      <span>Senior / PWD 20% Eligible</span>
                    </label>
                    <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingProduct.isScaleTag}
                        onChange={(e) =>
                          setEditingProduct({
                            ...editingProduct,
                            isScaleTag: e.target.checked
                          })
                        }
                        className="h-3.5 w-3.5 rounded border-slate-700 bg-slate-950 accent-amber-500"
                      />
                      <span>Weighing Scale Item</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* 4 Pricing Tiers */}
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-300">
                  <span>
                    Cost &amp; 4 Pricing Tiers{' '}
                    <span className="font-normal text-slate-400">
                      (per single {editingProduct.uom})
                    </span>
                  </span>
                  {hasPackConversion(editingProduct) && (
                    <span className="font-mono text-[11px] font-medium text-orange-600 dark:text-orange-400">
                      1 {editingProduct.restockUom} cost = ₱
                      {(editingProduct.unitCost * editingProduct.qtyPerBox).toLocaleString('en-PH', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2
                      })}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-slate-400">
                      Unit Cost (₱ / {editingProduct.uom})
                    </label>
                    <NumericInput
                      step="0.01"
                      min={0}
                      required
                      value={editingProduct.unitCost}
                      onValueChange={(val) =>
                        setEditingProduct({
                          ...editingProduct,
                          unitCost: val
                        })
                      }
                      className="w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-2 font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-slate-400">
                      1. Retail Price (₱ / {editingProduct.uom})
                    </label>
                    <NumericInput
                      step="0.01"
                      min={0}
                      required
                      value={editingProduct.retailPrice}
                      onValueChange={(val) =>
                        setEditingProduct({
                          ...editingProduct,
                          retailPrice: val
                        })
                      }
                      className="w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-2 font-mono font-semibold text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-slate-400">
                      2. Wholesale Price (₱ / {editingProduct.uom})
                    </label>
                    <NumericInput
                      step="0.01"
                      min={0}
                      required
                      value={editingProduct.wholesalePrice}
                      onValueChange={(val) =>
                        setEditingProduct({
                          ...editingProduct,
                          wholesalePrice: val
                        })
                      }
                      className="w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-2 font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-slate-400">
                      4. Special Price (₱ / {editingProduct.uom})
                    </label>
                    <NumericInput
                      step="0.01"
                      min={0}
                      required
                      value={editingProduct.specialPrice}
                      onValueChange={(val) =>
                        setEditingProduct({
                          ...editingProduct,
                          specialPrice: val
                        })
                      }
                      className="w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-2 font-mono text-white"
                    />
                  </div>
                </div>
                {hasPackConversion(editingProduct) && (
                  <div className="mt-3 rounded-lg border border-slate-700/80 bg-slate-900/40 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <label className="block font-medium text-slate-300">
                          Full {editingProduct.restockUom} Selling Price (₱) — optional
                        </label>
                        <p className="text-[11px] text-slate-400">
                          Used when customer buys a full {editingProduct.restockUom} ({editingProduct.qtyPerBox}{' '}
                          {editingProduct.uom}) at POS. Leave blank to auto-use ₱
                          {getPackSellingPrice({ ...editingProduct, packPrice: undefined }).toLocaleString('en-PH', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2
                          })}.
                        </p>
                      </div>
                      <NumericInput
                        step="0.01"
                        min={0}
                        placeholder={getPackSellingPrice({ ...editingProduct, packPrice: undefined }).toFixed(2)}
                        value={editingProduct.packPrice}
                        onValueChange={(val) =>
                          setEditingProduct({
                            ...editingProduct,
                            packPrice: val
                          })
                        }
                        onEmpty={() =>
                          setEditingProduct({
                            ...editingProduct,
                            packPrice: undefined
                          })
                        }
                        className="w-36 rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 text-right font-mono font-semibold text-white"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-800 pt-3">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="rounded-md border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-md bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-500"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Save Product</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. MODAL: BULK PRICE UPDATE */}
      {isBulkModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-lg border border-slate-800 bg-slate-900 p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-semibold text-white">Bulk Price Update</h3>
              <button
                type="button"
                onClick={() => setIsBulkModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const delta = Number(bulkPercent);
                if (!Number.isNaN(delta) && delta !== 0) {
                  onBulkPriceUpdate(bulkSupplierCode, delta);
                }
                setIsBulkModalOpen(false);
              }}
              className="space-y-4"
            >
              <div>
                <label className="mb-1 block text-slate-400">Target Supplier</label>
                <select
                  value={bulkSupplierCode}
                  onChange={(e) => setBulkSupplierCode(e.target.value)}
                  className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                >
                  <option value="ALL">All Suppliers (Entire Catalog)</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.code}>
                      {s.name} ({s.terms})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-slate-400">
                  Adjustment Percentage (+% or -%)
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={bulkPercent}
                  onChange={(e) => setBulkPercent(e.target.value)}
                  className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsBulkModalOpen(false)}
                  className="rounded-md border border-slate-700 bg-slate-800 px-3.5 py-2 text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-amber-600 px-4 py-2 font-semibold text-white hover:bg-amber-500"
                >
                  Apply Bulk Update
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
