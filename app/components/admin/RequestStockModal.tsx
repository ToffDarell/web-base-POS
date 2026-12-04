'use client';

import React, { useMemo, useState } from 'react';
import { PackagePlus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  computeEndingBalance,
  type BranchInfo,
  type ProductMasterRecord,
  type SupplierRecord
} from '../../lib/pasarabu-data';
import {
  arrangementLabel,
  paymentTimingLabel,
  supplierCoversBranch
} from '../../lib/supplier-formatting';
import type {
  RestockRequestMode,
  SupplierCatalogItemRecord
} from '../../lib/restock-types';

const UOM_OPTIONS = ['pcs', 'pack', 'box', 'kg', 'can', 'pouch', 'jar', 'bottle', 'tray', 'sack'];

interface RequestStockModalProps {
  branch: BranchInfo;
  suppliers: SupplierRecord[];
  products: ProductMasterRecord[];
  categories: string[];
  catalogItems?: SupplierCatalogItemRecord[];
  initialSupplierId?: string;
  initialProductId?: string;
  onClose: () => void;
  onSubmit: (payload: {
    branchId: string;
    supplierId: string;
    mode: RestockRequestMode;
    categoryName?: string | null;
    customItemName?: string | null;
    customQty?: number | null;
    customUom?: string | null;
    neededByDate?: string | null;
    notes?: string;
    items: { productId: string; requestedQty: number }[];
  }) => Promise<void>;
}

export function RequestStockModal({
  branch,
  suppliers,
  products,
  categories,
  catalogItems = [],
  initialSupplierId,
  initialProductId,
  onClose,
  onSubmit
}: RequestStockModalProps) {
  const activeSuppliers = useMemo(
    () => suppliers.filter((s) => s.isActive && supplierCoversBranch(s, branch.id)),
    [suppliers, branch.id]
  );

  const initialProduct = initialProductId
    ? products.find((p) => p.id === initialProductId)
    : undefined;

  const resolvedDefaultSupplierId =
    initialSupplierId && activeSuppliers.some((s) => s.id === initialSupplierId)
      ? initialSupplierId
      : initialProduct
        ? activeSuppliers.find((s) => s.code === initialProduct.supplierCode)?.id ??
          activeSuppliers[0]?.id ??
          ''
        : activeSuppliers[0]?.id ?? '';

  const [supplierId, setSupplierId] = useState<string>(resolvedDefaultSupplierId);
  const [mode, setMode] = useState<RestockRequestMode>('PRODUCT');

  const selectedSupplier = useMemo(
    () => activeSuppliers.find((s) => s.id === supplierId) ?? null,
    [activeSuppliers, supplierId]
  );

  const supplierProducts = useMemo(() => {
    if (!selectedSupplier) return [];
    return products.filter((p) => p.supplierCode === selectedSupplier.code);
  }, [products, selectedSupplier]);

  const supplierAvailabilityByProductId = useMemo(() => {
    const map = new Map<string, SupplierCatalogItemRecord>();
    if (!selectedSupplier) return map;
    for (const item of catalogItems) {
      if (item.supplierId === selectedSupplier.id && item.productId) {
        map.set(item.productId, item);
      }
    }
    return map;
  }, [catalogItems, selectedSupplier]);

  const supplierCategories = useMemo(() => {
    const set = new Set<string>();
    for (const p of supplierProducts) {
      if (p.department?.trim()) set.add(p.department.trim());
    }
    const list = [...set].sort((a, b) => a.localeCompare(b));
    return list.length > 0 ? list : categories.length > 0 ? categories : ['Grocery'];
  }, [supplierProducts, categories]);

  const [selectedQtyByProduct, setSelectedQtyByProduct] = useState<Record<string, string>>(() => {
    if (!initialProduct) return {};
    const bal = computeEndingBalance(initialProduct);
    const suggested = Math.max(10, initialProduct.minStockAlert * 2 - bal);
    return { [initialProduct.id]: String(suggested) };
  });

  const [categoryName, setCategoryName] = useState<string>(supplierCategories[0] ?? 'Grocery');
  const [includeLowStockInCategory, setIncludeLowStockInCategory] = useState<boolean>(true);
  const [customItemName, setCustomItemName] = useState<string>('');
  const [customQty, setCustomQty] = useState<string>('20');
  const [customUom, setCustomUom] = useState<string>('pcs');
  const [neededByDate, setNeededByDate] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);

  const effectiveCategory =
    categoryName && supplierCategories.includes(categoryName)
      ? categoryName
      : supplierCategories[0] ?? 'Grocery';

  const lowStockInCategory = useMemo(() => {
    if (!effectiveCategory) return [];
    return supplierProducts.filter(
      (p) =>
        (p.department || '').trim().toLowerCase() === effectiveCategory.toLowerCase() &&
        computeEndingBalance(p) <= p.minStockAlert
    );
  }, [supplierProducts, effectiveCategory]);

  const selectAllLowStock = () => {
    const next: Record<string, string> = {};
    for (const p of supplierProducts) {
      const bal = computeEndingBalance(p);
      if (bal <= p.minStockAlert) {
        next[p.id] = String(Math.max(10, p.minStockAlert * 2 - bal));
      }
    }
    setSelectedQtyByProduct(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId) {
      setError('Select a supplier that covers this branch.');
      return;
    }

    let items: { productId: string; requestedQty: number }[] = [];
    if (mode === 'PRODUCT') {
      for (const [productId, rawQty] of Object.entries(selectedQtyByProduct)) {
        const qty = Number(rawQty);
        if (Number.isFinite(qty) && qty > 0) {
          items.push({ productId, requestedQty: qty });
        }
      }
      if (items.length === 0) {
        setError('Check at least one product and enter a quantity greater than 0.');
        return;
      }
    } else if (mode === 'CATEGORY') {
      if (!effectiveCategory) {
        setError('Select a category to request restock for.');
        return;
      }
      if (includeLowStockInCategory) {
        items = lowStockInCategory.map((p) => {
          const bal = computeEndingBalance(p);
          return {
            productId: p.id,
            requestedQty: Math.max(10, p.minStockAlert * 2 - bal)
          };
        });
      }
    } else {
      const qty = Number(customQty);
      if (!customItemName.trim()) {
        setError('Enter the custom item name you are requesting.');
        return;
      }
      if (!Number.isFinite(qty) || qty <= 0) {
        setError('Enter a positive quantity for the custom item.');
        return;
      }
    }

    setError('');
    setSaving(true);
    try {
      await onSubmit({
        branchId: branch.id,
        supplierId,
        mode,
        categoryName: mode === 'CATEGORY' ? effectiveCategory : null,
        customItemName: mode === 'CUSTOM' ? customItemName.trim() : null,
        customQty: mode === 'CUSTOM' ? Number(customQty) : null,
        customUom: mode === 'CUSTOM' ? customUom : null,
        neededByDate: neededByDate || null,
        notes: notes.trim(),
        items
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send restock request.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xl">
        <div className="flex items-center justify-between border-b border-border bg-secondary/40 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-700/15 text-emerald-700 dark:text-emerald-400">
              <PackagePlus className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Request stock from supplier
              </h3>
              <p className="text-xs text-muted-foreground">
                Branch: <strong className="text-foreground">{branch.name}</strong> · Sends an instant notification to the supplier portal.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="max-h-[82vh] overflow-y-auto p-5 space-y-4 text-xs">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-300 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/15 px-3 py-2 text-xs text-rose-800 dark:text-rose-200"
            >
              {error}
            </div>
          )}

          {activeSuppliers.length === 0 ? (
            <div className="rounded-lg border border-amber-500/40 bg-amber-50 dark:bg-amber-500/15 p-4 text-amber-900 dark:text-amber-200">
              No active suppliers currently cover <strong>{branch.name}</strong>. Update supplier branch coverage in the Suppliers tab first.
            </div>
          ) : (
            <>
              {/* Supplier + 3-way Mode */}
              <div className="space-y-3">
                <label className="space-y-1 block">
                  <span className="font-medium text-muted-foreground">
                    Supplier (active for {branch.shortName})
                  </span>
                  <select
                    value={supplierId}
                    onChange={(e) => {
                      setSupplierId(e.target.value);
                      setSelectedQtyByProduct({});
                    }}
                    className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-xs font-medium text-foreground focus:border-primary focus:outline-hidden"
                  >
                    {activeSuppliers.map((sup) => (
                      <option key={sup.id} value={sup.id}>
                        {sup.name} · {arrangementLabel(sup.terms)} ({paymentTimingLabel(sup)})
                      </option>
                    ))}
                  </select>
                </label>

                <div className="space-y-1">
                  <span className="block font-medium text-muted-foreground">Request type</span>
                  <div
                    role="group"
                    aria-label="Restock request mode"
                    className="grid grid-cols-3 rounded-lg border border-border bg-secondary p-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => setMode('PRODUCT')}
                      className={`h-8 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        mode === 'PRODUCT'
                          ? 'bg-card text-foreground shadow-2xs'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Specific products
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('CATEGORY')}
                      className={`h-8 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        mode === 'CATEGORY'
                          ? 'bg-card text-foreground shadow-2xs'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      By category
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('CUSTOM')}
                      className={`h-8 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        mode === 'CUSTOM'
                          ? 'bg-card text-foreground shadow-2xs'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Custom item
                    </button>
                  </div>
                </div>
              </div>

              {/* PRODUCT PICKER WITH LIVE SUPPLIER AVAILABILITY */}
              {mode === 'PRODUCT' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-muted-foreground">
                      Select items to restock ({Object.keys(selectedQtyByProduct).length} selected)
                    </span>
                    <button
                      type="button"
                      onClick={selectAllLowStock}
                      className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Select low-stock items
                    </button>
                  </div>

                  {supplierProducts.length === 0 ? (
                    <div className="rounded-lg border border-border bg-secondary/40 p-3.5 text-muted-foreground space-y-1">
                      <p>This supplier has no approved store products registered yet.</p>
                      <p>
                        Switch to <strong className="text-foreground">By category</strong> or{' '}
                        <strong className="text-foreground">Custom item</strong> to request unlisted items.
                      </p>
                    </div>
                  ) : (
                    <div className="max-h-56 overflow-y-auto divide-y divide-border rounded-lg border border-border bg-background">
                      {supplierProducts.map((p) => {
                        const bal = computeEndingBalance(p);
                        const isLow = bal <= p.minStockAlert;
                        const isChecked = p.id in selectedQtyByProduct;
                        const suggested = Math.max(10, p.minStockAlert * 2 - bal);
                        const supStock = supplierAvailabilityByProductId.get(p.id);
                        return (
                          <div
                            key={p.id}
                            className="flex items-center justify-between gap-3 px-3 py-2"
                          >
                            <label className="flex min-w-0 flex-1 items-center gap-2.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) => {
                                  setSelectedQtyByProduct((prev) => {
                                    const next = { ...prev };
                                    if (e.target.checked) {
                                      next[p.id] = String(suggested);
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
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                                  <span>{p.department || 'Uncategorized'}</span>
                                  <span>·</span>
                                  <span
                                    className={
                                      isLow ? 'font-semibold text-amber-700 dark:text-amber-400' : ''
                                    }
                                  >
                                    Shelf: {bal} {p.uom} {isLow ? `(Low)` : ''}
                                  </span>
                                  {supStock && (
                                    <>
                                      <span>·</span>
                                      <span
                                        className={`font-medium ${
                                          supStock.availability === 'OUT_OF_STOCK'
                                            ? 'text-rose-700 dark:text-rose-400'
                                            : supStock.availability === 'LOW_STOCK'
                                              ? 'text-amber-700 dark:text-amber-400'
                                              : 'text-emerald-700 dark:text-emerald-400'
                                        }`}
                                      >
                                        {supStock.availability === 'OUT_OF_STOCK'
                                          ? 'Supplier: Out of stock'
                                          : `Supplier has: ${supStock.availableQty} ${supStock.uom}`}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </label>

                            {isChecked && (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="text-[11px] text-muted-foreground">Qty:</span>
                                <input
                                  type="number"
                                  min={1}
                                  step={1}
                                  value={selectedQtyByProduct[p.id] ?? ''}
                                  onChange={(e) =>
                                    setSelectedQtyByProduct((prev) => ({
                                      ...prev,
                                      [p.id]: e.target.value
                                    }))
                                  }
                                  className="h-8 w-20 rounded-md border border-input bg-card px-2 text-right font-mono text-xs text-foreground focus:border-primary focus:outline-hidden"
                                />
                                <span className="text-[11px] text-muted-foreground">{p.uom}</span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* CATEGORY REQUEST */}
              {mode === 'CATEGORY' && (
                <div className="space-y-3 rounded-lg border border-border bg-secondary/40 p-3.5">
                  <label className="block space-y-1">
                    <span className="font-medium text-muted-foreground">Category to restock</span>
                    <select
                      value={effectiveCategory}
                      onChange={(e) => setCategoryName(e.target.value)}
                      className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-xs font-medium text-foreground focus:border-primary focus:outline-hidden"
                    >
                      {supplierCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={includeLowStockInCategory}
                      onChange={(e) => setIncludeLowStockInCategory(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-input accent-emerald-700"
                    />
                    <span>
                      Auto-attach low-stock items from this category ({lowStockInCategory.length} SKU
                      {lowStockInCategory.length === 1 ? '' : 's'} currently low)
                    </span>
                  </label>
                </div>
              )}

              {/* CUSTOM / UNLISTED ITEM REQUEST */}
              {mode === 'CUSTOM' && (
                <div className="space-y-3 rounded-lg border border-border bg-secondary/40 p-3.5">
                  <p className="text-[11px] text-muted-foreground">
                    Request an item that is not yet in the supplier’s availability list. The supplier can reply with availability, price, or schedule a delivery.
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                    <label className="space-y-1 block sm:col-span-2">
                      <span className="font-medium text-muted-foreground">Custom item description</span>
                      <input
                        type="text"
                        maxLength={140}
                        placeholder="e.g. Christmas Hamper Box 500g"
                        value={customItemName}
                        onChange={(e) => setCustomItemName(e.target.value)}
                        className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-xs text-foreground focus:border-primary focus:outline-hidden"
                      />
                    </label>
                    <label className="space-y-1 block">
                      <span className="font-medium text-muted-foreground">Quantity</span>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={customQty}
                        onChange={(e) => setCustomQty(e.target.value)}
                        className="h-9 w-full rounded-lg border border-input bg-background px-2.5 font-mono text-xs text-foreground focus:border-primary focus:outline-hidden"
                      />
                    </label>
                    <label className="space-y-1 block">
                      <span className="font-medium text-muted-foreground">UOM</span>
                      <select
                        value={customUom}
                        onChange={(e) => setCustomUom(e.target.value)}
                        className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-xs text-foreground focus:border-primary focus:outline-hidden cursor-pointer"
                      >
                        {UOM_OPTIONS.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
              )}

              {/* Needed-by date + Notes */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="space-y-1 block">
                  <span className="font-medium text-muted-foreground">Needed by (optional)</span>
                  <input
                    type="date"
                    value={neededByDate}
                    onChange={(e) => setNeededByDate(e.target.value)}
                    className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-xs text-foreground focus:border-primary focus:outline-hidden"
                  />
                </label>

                <label className="space-y-1 block sm:col-span-2">
                  <span className="font-medium text-muted-foreground">Note to supplier (optional)</span>
                  <input
                    type="text"
                    maxLength={1000}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. Fast-moving weekend rush — please prioritize morning delivery"
                    className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-xs text-foreground focus:border-primary focus:outline-hidden"
                  />
                </label>
              </div>
            </>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
            <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={saving || activeSuppliers.length === 0}>
              {saving ? 'Sending…' : 'Send restock request'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
