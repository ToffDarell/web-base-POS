'use client';

import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { NumberTicker } from './NumberTicker';

interface SaleCelebrationProps {
  isOpen: boolean;
  onClose: () => void;
  orderNumber: string;
  total: number;
  itemsCount: number;
  tenderType: 'cash' | 'gcash';
}

export const SaleCelebration: React.FC<SaleCelebrationProps> = ({
  isOpen,
  onClose,
  orderNumber,
  total,
  itemsCount,
  tenderType,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sale Completed"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm overflow-hidden rounded-3xl border border-zinc-200/90 bg-white p-6 shadow-2xl text-center relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Animated Checkmark Circle */}
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 shadow-sm animate-scale-in">
          <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>

        <h3 className="mt-4 text-lg font-extrabold text-zinc-900 tracking-tight">
          Sale Completed!
        </h3>
        <p className="mt-0.5 text-xs text-zinc-500">
          Payment received via {tenderType === 'cash' ? 'Cash Drawer' : 'GCash QR'}
        </p>

        {/* Digital Receipt Card */}
        <div className="my-5 rounded-2xl border border-dashed border-zinc-200 bg-zinc-50/80 p-4 text-left space-y-2">
          <div className="flex justify-between text-xs text-zinc-500">
            <span>Ticket #</span>
            <span className="font-mono font-bold text-zinc-800">{orderNumber}</span>
          </div>
          <div className="flex justify-between text-xs text-zinc-500">
            <span>Items Packed</span>
            <span className="font-semibold text-zinc-800">{itemsCount} {itemsCount === 1 ? 'box' : 'boxes'}</span>
          </div>
          <div className="border-t border-zinc-200/80 pt-2 flex justify-between items-baseline">
            <span className="text-xs font-bold text-zinc-700">Total Tendered</span>
            <span className="text-xl font-bold font-mono text-zinc-900">
              <NumberTicker value={total} prefix="₱" />
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer w-full inline-flex items-center justify-center gap-2 rounded-xl bg-zinc-900 py-2.5 text-xs font-semibold text-white shadow-2xs hover:bg-zinc-800 active:scale-98 transition"
          >
            <span>Next Customer</span>
            <kbd className="rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.2 font-mono text-[11px] text-zinc-300">
              Enter ↵
            </kbd>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="cursor-pointer w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-50 active:scale-98 transition"
          >
            <svg className="h-3.5 w-3.5 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
            </svg>
            Print Receipt
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
