'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAppState } from '../../context/AppStateContext';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export const BadOrderModal: React.FC<Props> = ({ isOpen, onClose }) => {
  const { products, reportBadOrder } = useAppState();
  const [mounted, setMounted] = useState(false);
  const [productId, setProductId] = useState(products[0]?.id || 'p1');
  const [qty, setQty] = useState(1);
  const [reason, setReason] = useState('Crushed box');

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen || !mounted) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    reportBadOrder(productId, qty, reason);
    onClose();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bad-order-title"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-rose-100 bg-rose-50/60 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <div>
              <h3 id="bad-order-title" className="text-base font-extrabold text-rose-900">
                Report Bad Order (BO)
              </h3>
              <p className="text-xs text-rose-700/80">
                Pull damaged or expired boxes from shelf for Owner review.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-rose-100 hover:text-rose-800"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label htmlFor="bo-product" className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
              Affected Pasalubong Item
            </label>
            <select
              id="bo-product"
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-rose-500 focus:bg-white focus:outline-none focus:ring-3 focus:ring-rose-500/15"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.remaining} left on shelf)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="bo-qty" className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Damaged Qty
              </label>
              <input
                id="bo-qty"
                type="number"
                min={1}
                value={qty}
                onChange={(e) => setQty(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 font-mono text-sm font-bold text-slate-900 focus:border-rose-500 focus:bg-white focus:outline-none focus:ring-3 focus:ring-rose-500/15"
              />
            </div>
            <div>
              <label htmlFor="bo-reason" className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Write-Off Reason
              </label>
              <select
                id="bo-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-rose-500 focus:bg-white focus:outline-none focus:ring-3 focus:ring-rose-500/15"
              >
                <option value="Crushed box">Crushed box</option>
                <option value="Expired on shelf">Expired on shelf</option>
                <option value="Mold / Moisture">Mold / Moisture</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="cursor-pointer rounded-xl bg-rose-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm shadow-rose-600/20 hover:bg-rose-700"
            >
              Submit Bad Order
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
