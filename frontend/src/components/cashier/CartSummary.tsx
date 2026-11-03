'use client';

import React, { useState } from 'react';
import { useAppState } from '../../context/AppStateContext';
import { ReceiptModal, buildReceiptHtml } from './ReceiptModal';
import { ShimmerButton } from '../ui/ShimmerButton';
import { NumberTicker } from '../ui/NumberTicker';

interface CartSummaryProps {
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  onExpand?: () => void;
}

export const CartSummary: React.FC<CartSummaryProps> = ({
  isCollapsed: controlledCollapsed,
  onToggleCollapse,
  onExpand,
}) => {
  const { cart, activeBranch, changeCartQty, clearCart, checkout } = useAppState();
  const [confirming, setConfirming] = useState(false);
  const [method, setMethod] = useState<'CASH' | 'GCASH'>('CASH');
  const [internalCollapsed, setInternalCollapsed] = useState(false);

  const isControlled = controlledCollapsed !== undefined;
  const isCollapsed = isControlled ? controlledCollapsed : internalCollapsed;

  const total = cart.reduce((s, i) => s + i.product.price * i.qty, 0);
  const totalQty = cart.reduce((s, i) => s + i.qty, 0);

  const prevTotalQtyRef = React.useRef(totalQty);

  React.useEffect(() => {
    if (totalQty > prevTotalQtyRef.current) {
      if (isControlled) {
        onExpand?.();
      } else {
        setInternalCollapsed(false);
      }
    }
    prevTotalQtyRef.current = totalQty;
  }, [totalQty, isControlled, onExpand]);

  const handleToggle = () => {
    if (isControlled) {
      onToggleCollapse?.();
    } else {
      setInternalCollapsed((prev) => !prev);
    }
  };

  const handleConfirm = (printReceipt: boolean) => {
    const html = printReceipt
      ? buildReceiptHtml({ items: cart, total, method, branchName: activeBranch.name, cashier: activeBranch.cashier })
      : null;
    checkout(method);
    if (!printReceipt) {
      setConfirming(false);
    }
    if (!html) return;
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
    document.body.appendChild(frame);
    frame.srcdoc = html;
    frame.onload = () => {
      try {
        if (typeof window !== 'undefined' && !(window.navigator as unknown as { webdriver?: boolean }).webdriver) {
          frame.contentWindow?.focus();
          frame.contentWindow?.print();
        } else {
          console.log('[Print] Automated environment detected, skipping native dialog');
        }
      } catch (err) {
        console.warn('Silent print catch:', err);
      }
      setTimeout(() => frame.remove(), 1500);
    };
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white transition-all duration-200 shadow-2xs xl:sticky xl:top-5">
      {/* Ticket Header */}
      <div
        onClick={isCollapsed ? handleToggle : undefined}
        className={`flex items-center justify-between px-4 py-3.5 border-b border-zinc-100 ${
          isCollapsed ? 'cursor-pointer hover:bg-zinc-50/80 transition' : ''
        }`}
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleToggle();
            }}
            aria-label={isCollapsed ? 'Expand order ticket' : 'Collapse order ticket'}
            className="cursor-pointer flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 transition"
          >
            <svg
              className={`h-4 w-4 transform transition-transform duration-200 ${
                isCollapsed ? '-rotate-90' : 'rotate-0'
              }`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </button>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-zinc-900 tracking-tight">Current Order</h2>
            {totalQty > 0 && (
              <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-semibold text-zinc-600">
                {totalQty} {totalQty === 1 ? 'box' : 'boxes'}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isCollapsed ? (
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-sm font-bold text-zinc-900">
                ₱{total.toLocaleString()}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleToggle();
                }}
                className="cursor-pointer rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-zinc-800 transition"
              >
                Expand
              </button>
            </div>
          ) : (
            cart.length > 0 && (
              <button
                type="button"
                onClick={clearCart}
                aria-label="Clear order ticket"
                title="Clear order"
                className="cursor-pointer flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-rose-50 hover:text-rose-600 transition"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </button>
            )
          )}
        </div>
      </div>

      {/* Ticket Body */}
      {!isCollapsed && (
        <>
          {/* Column Header */}
          <div className="grid grid-cols-[1fr_auto_60px] gap-2 px-4 py-2 text-[11px] font-semibold text-zinc-600 border-b border-zinc-100 bg-zinc-50/70">
            <span>Item</span>
            <span className="w-24 text-center">Qty</span>
            <span className="text-right">Subtotal</span>
          </div>

          {/* Items List */}
          <div className="max-h-[380px] overflow-y-auto divide-y divide-zinc-100 no-scrollbar">
            {cart.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-4 py-8 text-center">
                <svg className="h-8 w-8 text-zinc-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
                </svg>
                <p className="mt-2.5 text-xs font-semibold text-zinc-700">Ticket is empty</p>
                <p className="mt-0.5 text-xs text-zinc-500">Tap products in the catalog to add items.</p>
              </div>
            ) : (
              cart.map(({ product, qty }) => (
                <div key={product.id} className="grid grid-cols-[1fr_auto_60px] items-center gap-2 px-4 py-2.5 hover:bg-zinc-50/50 transition">
                  <div className="min-w-0 pr-1">
                    <div className="truncate text-xs font-bold text-zinc-900">{product.name}</div>
                    <div className="text-xs font-medium text-zinc-500">₱{product.price} each</div>
                  </div>

                  {/* Quantity Stepper */}
                  <div className="flex w-24 items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 p-0.5">
                    <button
                      type="button"
                      aria-label={`Decrease ${product.name}`}
                      onClick={() => changeCartQty(product.id, -1)}
                      className="cursor-pointer flex h-6 w-6 items-center justify-center rounded-md text-zinc-600 hover:bg-white hover:text-zinc-900 active:scale-90 transition"
                    >
                      <svg className="h-2.5 w-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M20 12H4" />
                      </svg>
                    </button>
                    <span className="font-mono text-xs font-bold text-zinc-900">{qty}</span>
                    <button
                      type="button"
                      aria-label={`Increase ${product.name}`}
                      onClick={() => changeCartQty(product.id, 1)}
                      disabled={qty >= product.remaining}
                      className="cursor-pointer flex h-6 w-6 items-center justify-center rounded-md text-zinc-600 hover:bg-white hover:text-zinc-900 active:scale-90 transition disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      <svg className="h-2.5 w-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                      </svg>
                    </button>
                  </div>

                  <div className="text-right font-mono text-xs font-bold text-zinc-900">
                    ₱{product.price * qty}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Payment & Checkout Footer */}
          <div className="space-y-3.5 border-t border-zinc-200 bg-zinc-50/40 p-4">
            {/* Tender Selector */}
            <div>
              <span className="text-[11px] font-semibold text-zinc-700 block mb-1.5">
                Payment method
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMethod('CASH')}
                  className={`cursor-pointer flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-bold transition-all active:scale-95 ${
                    method === 'CASH'
                      ? 'border-zinc-900 bg-zinc-900 text-white shadow-2xs'
                      : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300'
                  }`}
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
                  </svg>
                  <span>Cash Drawer</span>
                </button>

                <button
                  type="button"
                  onClick={() => setMethod('GCASH')}
                  className={`cursor-pointer flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-bold transition-all active:scale-95 ${
                    method === 'GCASH'
                      ? 'border-sky-600 bg-sky-600 text-white shadow-2xs'
                      : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300'
                  }`}
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />
                  </svg>
                  <span>GCash QR</span>
                </button>
              </div>
            </div>

            {/* Total Display */}
            <div className="flex items-baseline justify-between border-t border-zinc-200/80 pt-3">
              <div>
                <span className="text-xs font-semibold text-zinc-700">Total due</span>
                <span className="block text-xs text-zinc-500 font-normal">Inclusive of 12% VAT</span>
              </div>
              <span className="font-mono text-2xl font-black text-zinc-900">
                <NumberTicker value={total} prefix="₱" />
              </span>
            </div>

            {/* Checkout Action Button */}
            <ShimmerButton
              disabled={cart.length === 0}
              onClick={() => setConfirming(true)}
              className="w-full py-3 px-4 text-xs sm:text-sm font-bold shadow-2xs"
            >
              <svg className="h-4 w-4 transition-transform group-hover:scale-110" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
              <span>Complete Sale · ₱{total.toLocaleString()}</span>
            </ShimmerButton>
          </div>
        </>
      )}

      {/* Receipt Modal */}
      <ReceiptModal
        isOpen={confirming}
        items={cart}
        total={total}
        method={method}
        branchName={activeBranch.name}
        cashier={activeBranch.cashier}
        onCancel={() => setConfirming(false)}
        onConfirm={handleConfirm}
      />
    </section>
  );
};
