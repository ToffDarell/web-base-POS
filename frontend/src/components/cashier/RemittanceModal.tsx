'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAppState } from '../../context/AppStateContext';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export const RemittanceModal: React.FC<Props> = ({ isOpen, onClose }) => {
  const { activeBranch, submitRemittance } = useAppState();
  const [mounted, setMounted] = useState(false);
  const [amount, setAmount] = useState(12500);
  const [gcashRef, setGcashRef] = useState('GC-8821-4091');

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
    submitRemittance(amount, gcashRef);
    onClose();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="remittance-title"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400 text-slate-950">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
            </div>
            <div>
              <h3 id="remittance-title" className="text-base font-extrabold">
                End-of-Day GCash Remittance
              </h3>
              <p className="text-xs text-slate-400">
                {activeBranch.name} · Cashier: {activeBranch.cashier}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label htmlFor="remit-amount" className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
              Total Remittance Amount (₱)
            </label>
            <input
              id="remit-amount"
              type="number"
              min={1}
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 font-mono text-base font-extrabold text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-3 focus:ring-emerald-500/15"
            />
          </div>

          <div>
            <label htmlFor="remit-ref" className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
              GCash Reference Number
            </label>
            <input
              id="remit-ref"
              type="text"
              required
              value={gcashRef}
              onChange={(e) => setGcashRef(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 font-mono text-sm font-bold text-indigo-700 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-3 focus:ring-emerald-500/15"
            />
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
              className="cursor-pointer rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-extrabold text-amber-400 shadow-sm hover:bg-slate-800"
            >
              Transmit to Owner Queue
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
