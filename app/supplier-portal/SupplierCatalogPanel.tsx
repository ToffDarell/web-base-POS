'use client';

import React, { useMemo, useState } from 'react';
import { PackageCheck, Pencil, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ProductMasterRecord } from '../lib/pasarabu-data';
import type {
  SupplierAvailability,
  SupplierCatalogItemRecord
} from '../lib/restock-types';

const UOM_OPTIONS = ['pcs', 'pack', 'box', 'kg', 'can', 'pouch', 'jar', 'bottle', 'tray', 'sack'];
const peso = (n: number) =>
  `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

interface SupplierCatalogPanelProps {
  supplierId: string;
  supplierName: string;
  products: ProductMasterRecord[];
  categories: string[];
  catalogItems: SupplierCatalogItemRecord[];
  isAdminPreview: boolean;
  onUpsertCatalogItem: (payload: {
    id?: string;
    productId?: string | null;
    name?: string;
    category?: string;
    uom?: string;
    restockUom?: string;
    brand?: string;
    qtyPerBox?: number;
    supplierCost?: number;
    availableQty: number;
    availability: SupplierAvailability;
    minOrderQty?: number;
    notes?: string;
    updateProductDetails?: boolean;
  }) => Promise<void>;
}

export function SupplierCatalogPanel({
  supplierId,
  supplierName,
  products,
  categories,
  catalogItems,
  isAdminPreview,
  onUpsertCatalogItem
}: SupplierCatalogPanelProps) {
  const myCatalogItems = useMemo(
    () => catalogItems.filter((c) => c.supplierId === supplierId),
    [catalogItems, supplierId]
  );

  const catalogByProductId = useMemo(() => {
    const map = new Map<string, SupplierCatalogItemRecord>();
    for (const item of myCatalogItems) {
      if (item.productId) map.set(item.productId, item);
    }
    return map;
  }, [myCatalogItems]);

  const proposedItems = useMemo(
    () => myCatalogItems.filter((c) => !c.productId),
    [myCatalogItems]
  );

  const [drafts, setDrafts] = useState<
    Record<string, { qty: string; availability: SupplierAvailability }>
  >({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [showOfferForm, setShowOfferForm] = useState<boolean>(false);
  const [offerName, setOfferName] = useState<string>('');
  const [offerCategory, setOfferCategory] = useState<string>(categories[0] || 'Grocery');
  const [offerUom, setOfferUom] = useState<string>('pcs');
  const [offerCost, setOfferCost] = useState<string>('');
  const [offerQty, setOfferQty] = useState<string>('50');
  const [offerMinOrder, setOfferMinOrder] = useState<string>('1');
  const [offerNotes, setOfferNotes] = useState<string>('');
  const [offerError, setOfferError] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string>('');

  const [editingTarget, setEditingTarget] = useState<
    | { mode: 'product'; product: ProductMasterRecord; catalog?: SupplierCatalogItemRecord }
    | { mode: 'offering'; item: SupplierCatalogItemRecord }
    | null
  >(null);
  const [editName, setEditName] = useState<string>('');
  const [editCategory, setEditCategory] = useState<string>('Grocery');
  const [editUom, setEditUom] = useState<string>('pcs');
  const [editRestockUom, setEditRestockUom] = useState<string>('pack');
  const [editBrand, setEditBrand] = useState<string>('');
  const [editQtyPerBox, setEditQtyPerBox] = useState<string>('1');
  const [editCost, setEditCost] = useState<string>('');
  const [editQty, setEditQty] = useState<string>('0');
  const [editAvailability, setEditAvailability] = useState<SupplierAvailability>('IN_STOCK');
  const [editMinOrder, setEditMinOrder] = useState<string>('1');
  const [editNotes, setEditNotes] = useState<string>('');
  const [editError, setEditError] = useState<string>('');

  const openEditProduct = (product: ProductMasterRecord) => {
    const saved = catalogByProductId.get(product.id);
    const draft = getDraft(product.id);
    setEditingTarget({ mode: 'product', product, catalog: saved });
    setEditName(product.itemName);
    setEditCategory(product.department || 'Grocery');
    setEditUom(product.uom || 'pcs');
    setEditRestockUom(product.restockUom || product.uom || 'pack');
    setEditBrand(product.brand || '');
    setEditQtyPerBox(String(product.qtyPerBox || 1));
    setEditCost(String(product.unitCost));
    setEditQty(draft.availability === 'OUT_OF_STOCK' ? '0' : draft.qty);
    setEditAvailability(draft.availability);
    setEditMinOrder(String(saved?.minOrderQty ?? 1));
    setEditNotes(saved?.notes || '');
    setEditError('');
  };

  const openEditOffering = (item: SupplierCatalogItemRecord) => {
    setEditingTarget({ mode: 'offering', item });
    setEditName(item.name);
    setEditCategory(item.category || 'Grocery');
    setEditUom(item.uom || 'pcs');
    setEditBrand('');
    setEditQtyPerBox('1');
    setEditCost(String(item.supplierCost));
    setEditQty(String(item.availableQty));
    setEditAvailability(item.availability);
    setEditMinOrder(String(item.minOrderQty || 1));
    setEditNotes(item.notes || '');
    setEditError('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTarget) return;
    const trimmedName = editName.trim();
    const cost = Number(editCost);
    const qty = editAvailability === 'OUT_OF_STOCK' ? 0 : Number(editQty);
    const minOrd = Math.max(1, Number(editMinOrder) || 1);
    const qtyBox = Math.max(1, Math.round(Number(editQtyPerBox) || 1));

    if (!trimmedName || trimmedName.length < 2) {
      setEditError('Enter a product name (at least 2 characters).');
      return;
    }
    if (!Number.isFinite(cost) || cost < 0) {
      setEditError('Enter a valid agreed supplier cost.');
      return;
    }
    if (!Number.isFinite(qty) || qty < 0) {
      setEditError('Enter a valid warehouse quantity.');
      return;
    }

    setEditError('');
    setSavingId('edit-modal');
    setStatusMessage('');
    try {
      if (editingTarget.mode === 'product') {
        await onUpsertCatalogItem({
          productId: editingTarget.product.id,
          name: trimmedName,
          category: editCategory.trim() || 'Grocery',
          uom: editUom,
          restockUom: editRestockUom,
          brand: editBrand.trim(),
          qtyPerBox: qtyBox,
          supplierCost: cost,
          availableQty: qty,
          availability: editAvailability,
          minOrderQty: minOrd,
          notes: editNotes.trim() || undefined,
          updateProductDetails: true
        });
        setDrafts((prev) => ({
          ...prev,
          [editingTarget.product.id]: {
            qty: String(qty),
            availability: editAvailability
          }
        }));
        setStatusMessage(`Updated product details for ${trimmedName}.`);
      } else {
        await onUpsertCatalogItem({
          id: editingTarget.item.id,
          name: trimmedName,
          category: editCategory.trim() || 'Grocery',
          uom: editUom,
          supplierCost: cost,
          availableQty: qty,
          availability: editAvailability,
          minOrderQty: minOrd,
          notes: editNotes.trim() || undefined
        });
        setStatusMessage(
          editingTarget.item.approvalStatus === 'REJECTED'
            ? `Updated and resubmitted ${trimmedName} for Store Admin approval.`
            : `Updated offering details for ${trimmedName}.`
        );
      }
      setEditingTarget(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to save product changes.');
    } finally {
      setSavingId(null);
    }
  };

  const getDraft = (productId: string) => {
    if (drafts[productId]) return drafts[productId];
    const existing = catalogByProductId.get(productId);
    return {
      qty: existing ? String(existing.availableQty) : '50',
      availability: existing?.availability ?? ('IN_STOCK' as SupplierAvailability)
    };
  };

  const handleSaveProductAvailability = async (product: ProductMasterRecord) => {
    const draft = getDraft(product.id);
    const qty = Math.max(0, Number(draft.qty));
    if (!Number.isFinite(qty)) return;
    setSavingId(product.id);
    setStatusMessage('');
    try {
      await onUpsertCatalogItem({
        productId: product.id,
        availableQty: draft.availability === 'OUT_OF_STOCK' ? 0 : qty,
        availability: draft.availability,
        supplierCost: product.unitCost
      });
      setStatusMessage(`Updated warehouse availability for ${product.itemName}.`);
    } finally {
      setSavingId(null);
    }
  };

  const handleSubmitOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    const cost = Number(offerCost);
    const qty = Number(offerQty);
    const minOrd = Number(offerMinOrder) || 1;
    if (!offerName.trim() || offerName.trim().length < 2) {
      setOfferError('Enter a product name.');
      return;
    }
    if (!Number.isFinite(cost) || cost < 0) {
      setOfferError('Enter a valid supplier cost price.');
      return;
    }
    if (!Number.isFinite(qty) || qty < 0) {
      setOfferError('Enter a valid available quantity.');
      return;
    }
    setOfferError('');
    setSavingId('new-offer');
    try {
      await onUpsertCatalogItem({
        name: offerName.trim(),
        category: offerCategory.trim() || 'Grocery',
        uom: offerUom,
        supplierCost: cost,
        availableQty: qty,
        availability: qty <= 0 ? 'OUT_OF_STOCK' : 'IN_STOCK',
        minOrderQty: Math.max(1, minOrd),
        notes: offerNotes.trim() || undefined
      });
      setOfferName('');
      setOfferCost('');
      setOfferQty('50');
      setOfferMinOrder('1');
      setOfferNotes('');
      setShowOfferForm(false);
      setStatusMessage('Product offering submitted for Store Admin approval.');
    } catch (err) {
      setOfferError(err instanceof Error ? err.message : 'Unable to submit product offering.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {isAdminPreview && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-50 dark:bg-amber-500/15 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
          Admin preview mode — sign in as a Supplier account to edit availability or submit new offerings.
        </div>
      )}

      {statusMessage && (
        <div className="flex items-center justify-between rounded-lg border border-emerald-700/30 bg-emerald-50 dark:bg-emerald-500/15 px-3.5 py-2.5 text-xs text-emerald-900 dark:text-emerald-200">
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage('')}
            className="cursor-pointer opacity-70 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Header + Add New Product Offering Button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            {supplierName} · Warehouse Availability &amp; Offerings
          </h3>
          <p className="text-xs text-muted-foreground">
            Keep your warehouse stock updated so store managers see what you have before requesting a restock.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          disabled={isAdminPreview}
          onClick={() => {
            setShowOfferForm((prev) => !prev);
            setOfferError('');
          }}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{showOfferForm ? 'Close form' : 'Offer new product'}</span>
        </Button>
      </div>

      {/* Inline Offer New Product Form */}
      {showOfferForm && (
        <form
          onSubmit={handleSubmitOffer}
          className="rounded-xl border border-border bg-secondary/40 p-4 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <div>
              <div className="font-semibold text-foreground">Submit a new product offering</div>
              <p className="text-[11px] text-muted-foreground">
                New items require Store Admin approval and retail pricing before going live at the cashier counter.
              </p>
            </div>
          </div>

          {offerError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-300 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/15 px-3 py-2 text-rose-800 dark:text-rose-200"
            >
              {offerError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
            <label className="space-y-1 block sm:col-span-3">
              <span className="font-medium text-muted-foreground">Product name</span>
              <input
                type="text"
                required
                placeholder="e.g. Special Cheese Ensaymada (6pcs)"
                value={offerName}
                onChange={(e) => setOfferName(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-foreground"
              />
            </label>
            <label className="space-y-1 block sm:col-span-2">
              <span className="font-medium text-muted-foreground">Category</span>
              <input
                type="text"
                list="supplier-offer-categories"
                value={offerCategory}
                onChange={(e) => setOfferCategory(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-foreground"
              />
              <datalist id="supplier-offer-categories">
                {(categories.length > 0 ? categories : ['Grocery', 'Snacks', 'Beverages']).map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>
            <label className="space-y-1 block">
              <span className="font-medium text-muted-foreground">UOM</span>
              <select
                value={offerUom}
                onChange={(e) => setOfferUom(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-background px-2 text-foreground cursor-pointer"
              >
                {UOM_OPTIONS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 block sm:col-span-2">
              <span className="font-medium text-muted-foreground">Supplier cost (₱)</span>
              <input
                type="number"
                min={0}
                step="0.01"
                required
                placeholder="0.00"
                value={offerCost}
                onChange={(e) => setOfferCost(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-background px-2.5 font-mono text-foreground"
              />
            </label>
            <label className="space-y-1 block sm:col-span-2">
              <span className="font-medium text-muted-foreground">Available warehouse qty</span>
              <input
                type="number"
                min={0}
                step={1}
                required
                value={offerQty}
                onChange={(e) => setOfferQty(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-background px-2.5 font-mono text-foreground"
              />
            </label>
            <label className="space-y-1 block sm:col-span-2">
              <span className="font-medium text-muted-foreground">Minimum order qty</span>
              <input
                type="number"
                min={1}
                step={1}
                value={offerMinOrder}
                onChange={(e) => setOfferMinOrder(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-background px-2.5 font-mono text-foreground"
              />
            </label>

            <label className="space-y-1 block sm:col-span-6">
              <span className="font-medium text-muted-foreground">Shelf life / notes (optional)</span>
              <input
                type="text"
                maxLength={500}
                placeholder="e.g. Freshly baked daily, 5-day shelf life, minimum 20 packs for Maramag drop-off"
                value={offerNotes}
                onChange={(e) => setOfferNotes(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-foreground"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" size="sm" onClick={() => setShowOfferForm(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={savingId === 'new-offer'}>
              {savingId === 'new-offer' ? 'Submitting…' : 'Submit for Admin approval'}
            </Button>
          </div>
        </form>
      )}

      {/* Existing Store Products Availability Table */}
      <div className="space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Active Store Catalog Products ({products.length})
        </h4>
        {products.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-background/60 p-5 text-center text-xs text-muted-foreground">
            No approved store products yet. Click <strong>Offer new product</strong> above to submit items for Store Admin approval.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border bg-background">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-border bg-secondary/60 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-3 py-2.5">Product</th>
                  <th className="px-3 py-2.5 text-right">Agreed Cost</th>
                  <th className="px-3 py-2.5">Availability Status</th>
                  <th className="px-3 py-2.5 text-right">Warehouse Qty</th>
                  <th className="px-3 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {products.map((p) => {
                  const draft = getDraft(p.id);
                  const saved = catalogByProductId.get(p.id);
                  return (
                    <tr key={p.id} className="hover:bg-accent/40">
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-foreground">{p.itemName}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {p.department || 'Grocery'} · {p.uom}
                          {saved && ` · Saved: ${saved.availableQty} ${saved.uom}`}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-muted-foreground">
                        {peso(p.unitCost)}
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          disabled={isAdminPreview}
                          value={draft.availability}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [p.id]: {
                                ...draft,
                                availability: e.target.value as SupplierAvailability
                              }
                            }))
                          }
                          className="h-8 rounded-md border border-input bg-card px-2 text-xs text-foreground cursor-pointer"
                        >
                          <option value="IN_STOCK">In stock</option>
                          <option value="LOW_STOCK">Low stock</option>
                          <option value="OUT_OF_STOCK">Out of stock</option>
                        </select>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <input
                          type="number"
                          min={0}
                          step={1}
                          disabled={isAdminPreview || draft.availability === 'OUT_OF_STOCK'}
                          value={draft.availability === 'OUT_OF_STOCK' ? '0' : draft.qty}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [p.id]: { ...draft, qty: e.target.value }
                            }))
                          }
                          className="h-8 w-24 rounded-md border border-input bg-card px-2 text-right font-mono text-xs text-foreground disabled:opacity-50"
                        />
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isAdminPreview || savingId === p.id}
                            onClick={() => openEditProduct(p)}
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            <span>Edit</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isAdminPreview || savingId === p.id}
                            onClick={() => void handleSaveProductAvailability(p)}
                          >
                            {savingId === p.id ? 'Saving…' : 'Update'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Proposed New Products Status List */}
      {proposedItems.length > 0 && (
        <div className="space-y-2">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <PackageCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Submitted Product Offerings ({proposedItems.length})</span>
          </h4>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {proposedItems.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-border bg-background p-3.5 text-xs space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-foreground">{item.name}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {item.category} · {item.uom} · Cost {peso(item.supplierCost)} · Avail:{' '}
                      {item.availableQty} {item.uom}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.approvalStatus !== 'APPROVED' && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isAdminPreview}
                        onClick={() => openEditOffering(item)}
                        className="h-7 px-2 text-[11px]"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                        <span>Edit</span>
                      </Button>
                    )}
                    <span
                      className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        item.approvalStatus === 'PENDING'
                          ? 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300'
                          : item.approvalStatus === 'APPROVED'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                      }`}
                    >
                      {item.approvalStatus}
                    </span>
                  </div>
                </div>
                {item.notes && <p className="text-[11px] text-muted-foreground">{item.notes}</p>}
                {item.rejectionReason && (
                  <p className="text-[11px] text-rose-700 dark:text-rose-400">
                    Store Admin note: {item.rejectionReason}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Edit Product / Offering Modal */}
      {editingTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
          onClick={() => {
            if (savingId !== 'edit-modal') setEditingTarget(null);
          }}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-2xl border border-border bg-card p-5 text-xs text-card-foreground shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
              <div>
                <h3 className="text-sm font-bold text-foreground">
                  {editingTarget.mode === 'product'
                    ? 'Edit Product Details'
                    : 'Edit Submitted Offering'}
                </h3>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {editingTarget.mode === 'product'
                    ? `Barcode: ${editingTarget.product.barcode} · Updates sync immediately with store catalog.`
                    : editingTarget.item.approvalStatus === 'REJECTED'
                      ? 'Saving changes will resubmit this offering for Store Admin approval.'
                      : 'Update your submitted offering details while awaiting Store Admin approval.'}
                </p>
              </div>
              <button
                type="button"
                disabled={savingId === 'edit-modal'}
                onClick={() => setEditingTarget(null)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {editError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-300 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/15 px-3 py-2 text-rose-800 dark:text-rose-200"
              >
                {editError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
              <label className="space-y-1 block sm:col-span-4">
                <span className="font-medium text-muted-foreground">Product name</span>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-foreground"
                />
              </label>

              <label className="space-y-1 block sm:col-span-2">
                <span className="font-medium text-muted-foreground">
                  {editingTarget.mode === 'product' ? 'Sold As (Branch)' : 'Unit (UOM)'}
                </span>
                <select
                  value={editUom}
                  onChange={(e) => setEditUom(e.target.value)}
                  className="h-9 w-full rounded-lg border border-input bg-background px-2 text-foreground cursor-pointer"
                >
                  {!UOM_OPTIONS.includes(editUom) && editUom && (
                    <option value={editUom}>{editUom}</option>
                  )}
                  {UOM_OPTIONS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </label>

              {editingTarget.mode === 'product' && (
                <label className="space-y-1 block sm:col-span-3">
                  <span className="font-medium text-muted-foreground">Restock / Delivery Unit</span>
                  <select
                    value={editRestockUom}
                    onChange={(e) => setEditRestockUom(e.target.value)}
                    className="h-9 w-full rounded-lg border border-input bg-background px-2 text-foreground cursor-pointer"
                  >
                    {!UOM_OPTIONS.includes(editRestockUom) && editRestockUom && (
                      <option value={editRestockUom}>{editRestockUom}</option>
                    )}
                    {UOM_OPTIONS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className={`space-y-1 block ${editingTarget.mode === 'product' ? 'sm:col-span-3' : 'sm:col-span-3'}`}>
                <span className="font-medium text-muted-foreground">Category</span>
                <input
                  type="text"
                  list="supplier-edit-categories"
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-foreground"
                />
                <datalist id="supplier-edit-categories">
                  {(categories.length > 0 ? categories : ['Grocery', 'Snacks', 'Beverages']).map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </label>

              <label className="space-y-1 block sm:col-span-3">
                <span className="font-medium text-muted-foreground">Agreed cost (₱)</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={editCost}
                  onChange={(e) => setEditCost(e.target.value)}
                  className="h-9 w-full rounded-lg border border-input bg-background px-2.5 font-mono text-foreground"
                />
              </label>

              {editingTarget.mode === 'product' && (
                <>
                  <label className="space-y-1 block sm:col-span-4">
                    <span className="font-medium text-muted-foreground">Brand (optional)</span>
                    <input
                      type="text"
                      placeholder="e.g. Local Bakery, Coca-Cola"
                      value={editBrand}
                      onChange={(e) => setEditBrand(e.target.value)}
                      className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-foreground"
                    />
                  </label>

                  <label className="space-y-1 block sm:col-span-2">
                    <span className="font-medium text-muted-foreground">Qty per box / pack</span>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={editQtyPerBox}
                      onChange={(e) => setEditQtyPerBox(e.target.value)}
                      className="h-9 w-full rounded-lg border border-input bg-background px-2.5 font-mono text-foreground"
                    />
                  </label>
                </>
              )}

              <label className="space-y-1 block sm:col-span-2">
                <span className="font-medium text-muted-foreground">Availability</span>
                <select
                  value={editAvailability}
                  onChange={(e) => setEditAvailability(e.target.value as SupplierAvailability)}
                  className="h-9 w-full rounded-lg border border-input bg-background px-2 text-foreground cursor-pointer"
                >
                  <option value="IN_STOCK">In stock</option>
                  <option value="LOW_STOCK">Low stock</option>
                  <option value="OUT_OF_STOCK">Out of stock</option>
                </select>
              </label>

              <label className="space-y-1 block sm:col-span-2">
                <span className="font-medium text-muted-foreground">Warehouse qty</span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  disabled={editAvailability === 'OUT_OF_STOCK'}
                  value={editAvailability === 'OUT_OF_STOCK' ? '0' : editQty}
                  onChange={(e) => setEditQty(e.target.value)}
                  className="h-9 w-full rounded-lg border border-input bg-background px-2.5 font-mono text-foreground disabled:opacity-50"
                />
              </label>

              <label className="space-y-1 block sm:col-span-2">
                <span className="font-medium text-muted-foreground">Min order qty</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={editMinOrder}
                  onChange={(e) => setEditMinOrder(e.target.value)}
                  className="h-9 w-full rounded-lg border border-input bg-background px-2.5 font-mono text-foreground"
                />
              </label>

              <label className="space-y-1 block sm:col-span-6">
                <span className="font-medium text-muted-foreground">Shelf life / notes (optional)</span>
                <input
                  type="text"
                  maxLength={500}
                  placeholder="e.g. Freshly baked daily, 5-day shelf life"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-foreground"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 border-t border-border pt-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={savingId === 'edit-modal'}
                onClick={() => setEditingTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={savingId === 'edit-modal'}>
                {savingId === 'edit-modal' ? 'Saving…' : 'Save changes'}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
