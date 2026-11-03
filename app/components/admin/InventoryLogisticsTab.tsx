'use client';

import React, { useState, useMemo } from 'react';
import {
  Search,
  Plus,
  X
} from 'lucide-react';
import {
  ProductMasterRecord,
  ReceivingDeliveryRecord,
  PulloutRecord,
  computeEndingBalance
} from '../../lib/pasarabu-data';

interface InventoryLogisticsTabProps {
  products: ProductMasterRecord[];
  receivings: ReceivingDeliveryRecord[];
  pullouts: PulloutRecord[];
  onRecordDelivery: (drNumber: string, productId: string, qty: number, notes: string) => void;
  onRecordPullout: (
    productId: string,
    qty: number,
    reason: 'EXPIRED' | 'BAD_ORDER' | 'STORE_RECALL',
    notes: string
  ) => void;
  onAdjustCount: (productId: string, actualPhysicalCount: number) => void;
}

export function InventoryLogisticsTab({
  products,
  receivings,
  pullouts,
  onRecordDelivery,
  onRecordPullout,
  onAdjustCount
}: InventoryLogisticsTabProps) {
  const [subTab, setSubTab] = useState<'receiving' | 'pullout' | 'audit'>('receiving');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Delivery Modal State
  const [showDeliveryModal, setShowDeliveryModal] = useState<boolean>(false);
  const [drNumber, setDrNumber] = useState<string>('DR-2026-1094');
  const [delProductId, setDelProductId] = useState<string>(products[0]?.id || 'prod-1');
  const [delQty, setDelQty] = useState<number>(20);
  const [delNotes, setDelNotes] = useState<string>('Fresh morning highway van drop-off; seals intact.');

  // Pullout Modal State
  const [showPulloutModal, setShowPulloutModal] = useState<boolean>(false);
  const [poProductId, setPoProductId] = useState<string>(products[0]?.id || 'prod-1');
  const [poQty, setPoQty] = useState<number>(2);
  const [poReason, setPoReason] = useState<'EXPIRED' | 'BAD_ORDER' | 'STORE_RECALL'>('BAD_ORDER');
  const [poNotes, setPoNotes] = useState<string>('Damaged packaging on display shelf.');

  // Physical Count Audit State
  const [auditCounts, setAuditCounts] = useState<Record<string, string>>({});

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

  const lowStockCount = useMemo(
    () => products.filter((p) => computeEndingBalance(p) <= p.minStockAlert).length,
    [products]
  );

  return (
    <div className="flex h-full flex-col bg-slate-950 text-slate-100">
      {/* 1. CLEAN TOP ACTION & TOGGLE STRIP */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/70 px-4 py-2.5 shrink-0">
        {/* Left: View Toggle + Search */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-md border border-slate-800 bg-slate-950 p-0.5">
            <button
              type="button"
              onClick={() => setSubTab('receiving')}
              className={`rounded px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                subTab === 'receiving'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Delivery Receipts (DR#) ({receivings.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('pullout')}
              className={`rounded px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                subTab === 'pullout'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Bad Order / Expiry Pullouts ({pullouts.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('audit')}
              className={`rounded px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                subTab === 'audit'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Physical Count Audit
            </button>
          </div>

          <div className="relative w-60">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter DR#, supplier, or item..."
              className="h-8 w-full rounded-md border border-slate-800 bg-slate-950 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-hidden"
            />
          </div>
        </div>

        {/* Right: Quick Action Buttons (+ Receive Delivery & + Log Pullout) */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPulloutModal(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/90 px-3 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-slate-400" />
            <span>+ Log Pullout</span>
          </button>

          <button
            type="button"
            onClick={() => setShowDeliveryModal(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-amber-600 px-3 text-xs font-semibold text-white hover:bg-amber-500 transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>+ Receive Delivery</span>
          </button>
        </div>
      </div>

      {/* 2. FULL-HEIGHT TABLE AREA */}
      <div className="flex-1 overflow-auto bg-slate-950">
        {subTab === 'receiving' && (
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 border-b border-slate-800 bg-slate-900/95 text-[11px] font-semibold uppercase tracking-wider text-slate-400 backdrop-blur-xs">
              <tr>
                <th className="px-3 py-2.5">DR Number</th>
                <th className="px-3 py-2.5">PO Ref</th>
                <th className="px-3 py-2.5">Received At</th>
                <th className="px-3 py-2.5">Supplier</th>
                <th className="px-3 py-2.5">Terms</th>
                <th className="px-3 py-2.5">Line Items</th>
                <th className="px-3 py-2.5 text-right">Total Qty</th>
                <th className="px-3 py-2.5 text-right">Total Cost</th>
                <th className="px-3 py-2.5">Received By</th>
                <th className="px-3 py-2.5 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredReceivings.map((rec) => (
                <tr key={rec.id} className="hover:bg-slate-900/80 transition-colors">
                  <td className="px-3 py-2.5 font-mono font-semibold text-white">
                    {rec.drNumber}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-slate-400">{rec.poNumber}</td>
                  <td className="px-3 py-2.5 font-mono text-slate-400">{rec.receivedAt}</td>
                  <td className="px-3 py-2.5 font-medium text-slate-200">{rec.supplierName}</td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                        rec.supplierTerms === 'CONS'
                          ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {rec.supplierTerms}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="space-y-0.5">
                      {rec.lines.map((line, idx) => (
                        <div key={idx} className="text-[11px] text-slate-300">
                          <span className="font-mono text-emerald-400">+{line.qty}</span>{' '}
                          {line.itemName}
                        </div>
                      ))}
                      <div className="text-[11px] text-slate-500">{rec.notes}</div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold text-emerald-400">
                    +{rec.totalQty}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold text-white">
                    ₱{rec.totalCost.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="px-3 py-2.5 text-slate-400">{rec.receivedBy}</td>
                  <td className="px-3 py-2.5 text-center">
                    <span className="rounded bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-400">
                      {rec.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {subTab === 'pullout' && (
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 border-b border-slate-800 bg-slate-900/95 text-[11px] font-semibold uppercase tracking-wider text-slate-400 backdrop-blur-xs">
              <tr>
                <th className="px-3 py-2.5">Pullout #</th>
                <th className="px-3 py-2.5">Logged At</th>
                <th className="px-3 py-2.5">Supplier</th>
                <th className="px-3 py-2.5">Barcode</th>
                <th className="px-3 py-2.5">Item Name</th>
                <th className="px-3 py-2.5 text-right">Qty</th>
                <th className="px-3 py-2.5 text-right">Unit Cost</th>
                <th className="px-3 py-2.5 text-right">Total Deducted</th>
                <th className="px-3 py-2.5">Reason</th>
                <th className="px-3 py-2.5">Audit Remarks</th>
                <th className="px-3 py-2.5 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredPullouts.map((po) => (
                <tr key={po.id} className="hover:bg-slate-900/80 transition-colors">
                  <td className="px-3 py-2.5 font-mono font-semibold text-white">
                    {po.pulloutNumber}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-slate-400">{po.createdAt}</td>
                  <td className="px-3 py-2.5 font-medium text-slate-200">{po.supplierName}</td>
                  <td className="px-3 py-2.5 font-mono text-slate-400">{po.barcode}</td>
                  <td className="px-3 py-2.5 font-medium text-white">{po.itemName}</td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold text-amber-400">
                    -{po.qty} {po.uom}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-slate-400">
                    ₱{po.unitCost.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold text-white">
                    -₱{po.totalCost.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                      {po.reason}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-slate-400">{po.notes}</td>
                  <td className="px-3 py-2.5 text-center">
                    <span className="rounded bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-amber-400">
                      {po.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {subTab === 'audit' && (
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 border-b border-slate-800 bg-slate-900/95 text-[11px] font-semibold uppercase tracking-wider text-slate-400 backdrop-blur-xs">
              <tr>
                <th className="px-3 py-2.5">Barcode</th>
                <th className="px-3 py-2.5">Item Name</th>
                <th className="px-3 py-2.5">Supplier</th>
                <th className="px-3 py-2.5 text-right">System Expected</th>
                <th className="px-3 py-2.5 text-right">Current Adj</th>
                <th className="px-3 py-2.5 text-right">Actual Shelf Count</th>
                <th className="px-3 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {products.map((p) => {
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
                        disabled={diff === 0 || Number.isNaN(Number(val))}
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
      </div>

      {/* 3. STICKY BOTTOM SUMMARY STRIP */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 bg-slate-900 px-4 py-2.5 text-xs shrink-0 font-mono">
        <div className="flex flex-wrap items-center gap-6">
          <span>
            Deliveries Logged: <strong className="text-white">{receivings.length} DR Batches</strong>
          </span>
          <span className="text-slate-700">•</span>
          <span>
            Pullouts Logged: <strong className="text-white">{pullouts.length} Records</strong>
          </span>
          <span className="text-slate-700">•</span>
          <span>
            Low-Stock Watchdog:{' '}
            <strong className="text-amber-400">{lowStockCount} SKUs at/below threshold</strong>
          </span>
        </div>
        <span className="text-slate-400">Inventory Module • Auto-updates Supplier Stock Card</span>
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
                onRecordDelivery(drNumber, delProductId, delQty, delNotes);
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
                <label className="mb-1 block text-slate-400">Product</label>
                <select
                  value={delProductId}
                  onChange={(e) => setDelProductId(e.target.value)}
                  className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.itemName} ({p.supplierName})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-slate-400">Quantity Delivered</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={delQty}
                  onChange={(e) => setDelQty(Number(e.target.value))}
                  className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-white"
                />
              </div>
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
                onRecordPullout(poProductId, poQty, poReason, poNotes);
                setShowPulloutModal(false);
              }}
              className="space-y-3"
            >
              <div>
                <label className="mb-1 block text-slate-400">Product</label>
                <select
                  value={poProductId}
                  onChange={(e) => setPoProductId(e.target.value)}
                  className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.itemName} ({p.supplierName})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-slate-400">Pullout Qty</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={poQty}
                    onChange={(e) => setPoQty(Number(e.target.value))}
                    className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-white"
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
                  className="rounded-md bg-amber-600 px-4 py-2 font-semibold text-white hover:bg-amber-500"
                >
                  Confirm Pullout
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
