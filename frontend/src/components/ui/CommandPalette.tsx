'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useAppState } from '../../context/AppStateContext';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ isOpen, onClose }) => {
  const { products, addToCart, setRole, role } = useAppState();
  const [query, setQuery] = useState('');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        if (isOpen) onClose();
      } else if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const filteredProducts = useMemo(() => {
    if (!query.trim()) return products.slice(0, 4);
    const q = query.toLowerCase();
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.supplier.toLowerCase().includes(q)
    );
  }, [products, query]);

  if (!isOpen || !mounted) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command Menu"
      className="fixed inset-0 z-[9999] flex items-start justify-center bg-zinc-950/60 p-4 pt-16 sm:pt-24 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl transition-all"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Input Bar */}
        <div className="flex items-center border-b border-zinc-100 px-4 py-3.5">
          <svg className="h-4 w-4 text-zinc-400 shrink-0 mr-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search items, switch workspace, or tender..."
            className="w-full bg-transparent text-sm font-medium text-zinc-900 placeholder-zinc-400 focus:outline-none"
          />
          <kbd className="hidden sm:inline-flex items-center gap-0.5 rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-zinc-600">
            ESC
          </kbd>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2 no-scrollbar">
          {/* Quick Navigations */}
          {!query && (
            <div className="mb-2">
              <div className="px-3 py-1.5 text-[11px] font-semibold text-zinc-600">
                Workspaces
              </div>
              <div className="space-y-0.5">
                {[
                  { id: 'cashier' as const, label: 'Point of Sale (Cashier)', badge: 'Active Counter' },
                  { id: 'consignment' as const, label: 'Consignment Audit (Inventory)', badge: '60s Shelf Count' },
                  { id: 'owner' as const, label: 'Executive Dashboard (Owner)', badge: 'Financials & Stock' },
                ].map((ws) => (
                  <button
                    key={ws.id}
                    type="button"
                    onClick={() => {
                      setRole(ws.id);
                      onClose();
                    }}
                    className={`cursor-pointer flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition ${
                      role === ws.id ? 'bg-zinc-100 text-zinc-900 font-semibold' : 'text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900'
                    }`}
                  >
                    <span>{ws.label}</span>
                    <span className="text-[11px] text-zinc-500">{ws.badge}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Product Results */}
          <div>
            <div className="px-3 py-1.5 text-[11px] font-semibold text-zinc-600">
              {query ? 'Pasalubong Catalog Items' : 'Popular Items'}
            </div>
            {filteredProducts.length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-500">
                No pasalubong products found matching &ldquo;{query}&rdquo;
              </div>
            ) : (
              <div className="space-y-1">
                {filteredProducts.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl p-2.5 transition hover:bg-zinc-50"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-zinc-900 truncate">{p.name}</div>
                      <div className="text-xs text-zinc-600">
                        {p.supplier} · {p.category} · <span className="font-mono text-zinc-700">{p.remaining} in stock</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-sm font-bold text-zinc-900">₱{p.price}</span>
                      <button
                        type="button"
                        onClick={() => {
                          addToCart(p);
                          onClose();
                        }}
                        className="cursor-pointer inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-semibold text-white shadow-2xs hover:bg-zinc-800 active:scale-95"
                      >
                        <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                        </svg>
                        Add
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer shortcuts */}
        <div className="flex items-center justify-between border-t border-zinc-100 bg-zinc-50/70 px-4 py-2 text-[11px] text-zinc-600">
          <span>Tip: Press <kbd className="font-mono text-zinc-700 font-semibold">/</kbd> or <kbd className="font-mono text-zinc-700 font-semibold">⌘K</kbd> anytime</span>
          <span>Click outside or ESC to close</span>
        </div>
      </div>
    </div>,
    document.body
  );
};
