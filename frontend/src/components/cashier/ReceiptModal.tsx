'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CartItem } from '../../context/AppStateContext';

interface Props {
  isOpen: boolean;
  items: CartItem[];
  total: number;
  method: 'CASH' | 'GCASH';
  branchName: string;
  cashier: string;
  onCancel: () => void;
  onConfirm: (printReceipt: boolean) => void;
}

const peso = (n: number) => `₱${n.toLocaleString()}`;

export const buildReceiptHtml = (p: Pick<Props, 'items' | 'total' | 'method' | 'branchName' | 'cashier'>) => {
  const rows = p.items
    .map(
      ({ product, qty }) =>
        `<tr><td>${product.name}<br><small>${qty} x ${peso(product.price)}</small></td><td style="text-align:right;vertical-align:top">${peso(product.price * qty)}</td></tr>`
    )
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Official Receipt</title>
<style>
  @page { size: 80mm auto; margin: 4mm; }
  body { font-family: 'Courier New', monospace; font-size: 12px; width: 72mm; margin: 0 auto; color: #000; }
  h1 { font-size: 15px; text-align: center; margin: 0; }
  p { text-align: center; margin: 2px 0; }
  table { width: 100%; border-collapse: collapse; margin: 8px 0; }
  td { padding: 3px 0; }
  hr { border: 0; border-top: 1px dashed #000; }
  .total { display: flex; justify-content: space-between; font-weight: bold; font-size: 14px; }
  .center { text-align: center; }
</style></head><body>
<h1>PASALUBONG POS</h1>
<p>${p.branchName}</p>
<p>${new Date().toLocaleString()}</p>
<p>Cashier: ${p.cashier}</p>
<hr><table>${rows}</table><hr>
<div class="total"><span>TOTAL DUE</span><span>${peso(p.total)}</span></div>
<p style="text-align:left; margin-top: 6px;">Payment: ${p.method === 'CASH' ? 'CASH' : 'GCASH'}</p>
<p style="text-align:left;">Status: COMPLETED</p>
<hr>
<p class="center">*** THANK YOU & BALIK KAYO! ***</p>
<p class="center" style="font-size: 10px; margin-top: 6px;">Customer Support: support@biyahengpasalubong.ph</p>
</body></html>`;
};

// Play realistic gentle mechanical print sound using Web Audio API
const playThermalPrintSound = () => {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();

    // Stepper motor pulses
    for (let i = 0; i < 9; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(130 + (i % 2) * 50, ctx.currentTime + i * 0.15);
      gain.gain.setValueAtTime(0.015, ctx.currentTime + i * 0.15);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.15 + 0.07);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.15);
      osc.stop(ctx.currentTime + i * 0.15 + 0.08);
    }

    // Success chime at completion
    setTimeout(() => {
      try {
        const chime = ctx.createOscillator();
        const chimeGain = ctx.createGain();
        chime.type = 'sine';
        chime.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
        chime.frequency.setValueAtTime(783.99, ctx.currentTime + 0.1); // G5
        chimeGain.gain.setValueAtTime(0.035, ctx.currentTime);
        chimeGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
        chime.connect(chimeGain);
        chimeGain.connect(ctx.destination);
        chime.start(ctx.currentTime);
        chime.stop(ctx.currentTime + 0.4);
      } catch {
        // ignore
      }
    }, 1400);
  } catch {
    // Ignore audio error if not permitted
  }
};

export const ReceiptModal: React.FC<Props> = ({
  isOpen,
  items,
  total,
  method,
  branchName,
  cashier,
  onCancel,
  onConfirm,
}) => {
  const [mounted, setMounted] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [printDone, setPrintDone] = useState(false);
  const [txnId, setTxnId] = useState('');
  const [savedItems, setSavedItems] = useState<CartItem[]>([]);
  const [savedTotal, setSavedTotal] = useState(0);
  const printBtnRef = useRef<HTMLButtonElement>(null);
  const doneBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Snapshot details when opened so they persist across reset
  useEffect(() => {
    if (isOpen && !isPrinting) {
      setSavedItems([...items]);
      setSavedTotal(total);
      setTxnId(`TXN-${Math.floor(100000 + Math.random() * 900000)}`);
    }
  }, [isOpen, isPrinting]);

  useEffect(() => {
    if (!isOpen) return;
    if (!isPrinting) {
      printBtnRef.current?.focus();
    } else if (printDone) {
      doneBtnRef.current?.focus();
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isPrinting) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isPrinting, printDone, onCancel]);

  if (!isOpen || !mounted) return null;

  const displayItems = savedItems.length > 0 ? savedItems : items;
  const displayTotal = savedTotal > 0 ? savedTotal : total;
  const totalBoxes = displayItems.reduce((acc, i) => acc + i.qty, 0);

  const handlePrintClick = () => {
    setIsPrinting(true);
    setPrintDone(false);
    playThermalPrintSound();

    // After animation completes, mark done and trigger physical print
    setTimeout(() => {
      setPrintDone(true);
      onConfirm(true);
    }, 1600);
  };

  const handleNoReceiptClick = () => {
    onConfirm(false);
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-dialog-title"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
    >
      <div className="relative w-full max-w-sm overflow-hidden rounded-3xl bg-white shadow-2xl transition-all duration-300">
        {!isPrinting ? (
          /* ========================================================= */
          /* STAGE 1: CONFIRMATION WITH PRINT / NO RECEIPT OPTIONS     */
          /* ========================================================= */
          <div className="p-6">
            <div className="text-center">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-8 ring-emerald-50/50">
                <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                </svg>
              </div>
              <h2 id="receipt-dialog-title" className="text-xl font-bold tracking-tight text-slate-900">
                Receipt Confirmation
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {branchName} · Cashier: {cashier}
              </p>
            </div>

            {/* Order Card Overview */}
            <div className="mt-5 rounded-2xl border border-slate-100 bg-slate-50/80 p-4">
              <div className="flex items-center justify-between border-b border-slate-200/70 pb-3">
                <span className="text-xs font-semibold text-slate-500">Payment Tender</span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-slate-800 shadow-2xs">
                  <span className={`h-2 w-2 rounded-full ${method === 'CASH' ? 'bg-emerald-500' : 'bg-blue-500'}`} />
                  {method === 'CASH' ? 'Cash Drawer' : 'GCash QR'}
                </span>
              </div>

              {/* Items preview */}
              <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 py-2">
                {displayItems.map(({ product, qty }) => (
                  <div key={product.id} className="flex items-center justify-between py-1.5 text-xs">
                    <span className="truncate pr-2 font-medium text-slate-700">
                      {qty}× {product.name}
                    </span>
                    <span className="shrink-0 font-mono font-semibold text-slate-900">
                      {peso(product.price * qty)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-baseline justify-between border-t border-slate-200/70 pt-3">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Total Due
                  </span>
                  <span className="block text-[11px] text-slate-400">
                    {totalBoxes} {totalBoxes === 1 ? 'box' : 'boxes'}
                  </span>
                </div>
                <span className="font-mono text-2xl font-extrabold text-slate-900">
                  {peso(displayTotal)}
                </span>
              </div>
            </div>

            {/* Actions */}
            <div className="mt-6 space-y-2.5">
              <button
                ref={printBtnRef}
                type="button"
                onClick={handlePrintClick}
                className="cursor-pointer group flex w-full items-center justify-center gap-2.5 rounded-xl bg-emerald-600 py-3.5 px-4 text-sm font-bold text-white shadow-md shadow-emerald-600/20 transition-all hover:bg-emerald-700 active:scale-[0.99] focus:outline-none focus:ring-4 focus:ring-emerald-500/20"
              >
                <svg className="h-5 w-5 transition-transform group-hover:-translate-y-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                </svg>
                <span>Print Official Receipt</span>
              </button>

              <button
                type="button"
                onClick={handleNoReceiptClick}
                className="cursor-pointer flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-3 px-4 text-sm font-bold text-slate-700 transition hover:bg-slate-50 active:scale-[0.99]"
              >
                <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
                <span>Complete Without Receipt</span>
              </button>

              <button
                type="button"
                onClick={onCancel}
                className="cursor-pointer w-full py-2 text-xs font-semibold text-slate-400 transition hover:text-slate-700"
              >
                Back to Order
              </button>
            </div>
          </div>
        ) : (
          /* ========================================================= */
          /* STAGE 2: REALISTIC THERMAL RECEIPT PRINTING ANIMATION     */
          /* ========================================================= */
          <div className="bg-slate-100 p-5">
            {/* Top Thermal Printer Hardware Head */}
            <div className="relative overflow-hidden rounded-2xl bg-slate-900 p-3 shadow-lg ring-1 ring-slate-800">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${printDone ? 'bg-emerald-400 ring-4 ring-emerald-400/20' : 'bg-amber-400 animate-ping'}`} />
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-300">
                    {printDone ? 'PRINTER READY' : 'THERMAL PRINTING...'}
                  </span>
                </div>
                <span className="text-[10px] font-mono text-slate-400">ESC/POS 80mm</span>
              </div>

              {/* Thermal Slot with Black Shadow Interior */}
              <div className="relative mt-2.5 h-3 w-full rounded-sm bg-black shadow-inner">
                <div className="absolute inset-x-4 top-0 h-1 bg-gradient-to-b from-black to-slate-900" />
              </div>
            </div>

            {/* Animated Receipt Paper Rolling Out of the Slot */}
            <div className="relative mx-auto mt-0 max-h-[380px] w-full max-w-[310px] overflow-hidden drop-shadow-md">
              <div className="animate-receipt-feed relative origin-top rounded-t-xs bg-[#FCFAF5] px-4.5 pt-3 pb-6 text-slate-900 font-mono text-xs shadow-sm border-x border-amber-100">
                {/* Laser scan line effect during printing */}
                {!printDone && (
                  <div className="animate-scan-line pointer-events-none absolute inset-x-0 h-1 bg-emerald-400/40 shadow-xs" />
                )}

                {/* Receipt Header */}
                <div className="text-center space-y-0.5">
                  <div className="font-extrabold text-sm tracking-wider uppercase">
                    BIYAHENG PASALUBONG
                  </div>
                  <div className="text-[10px] text-slate-600 font-sans">
                    {branchName} Outlet
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {new Date().toLocaleDateString()} {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Cashier: {cashier} · {txnId}
                  </div>
                </div>

                {/* Perforated Line */}
                <div className="my-2.5 border-b border-dashed border-slate-400" />

                {/* Items Table */}
                <div className="space-y-1.5 text-[11px]">
                  {displayItems.map(({ product, qty }) => (
                    <div key={product.id}>
                      <div className="flex justify-between font-bold text-slate-800">
                        <span className="truncate pr-1">{product.name}</span>
                        <span>{peso(product.price * qty)}</span>
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {qty} x {peso(product.price)}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Perforated Line */}
                <div className="my-2.5 border-b border-dashed border-slate-400" />

                {/* Calculations */}
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal</span>
                    <span>{peso(displayTotal)}</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>12% VAT Included</span>
                    <span>{peso(Math.round(displayTotal * 0.12))}</span>
                  </div>
                  <div className="flex items-baseline justify-between pt-1 font-extrabold text-sm text-slate-900">
                    <span>TOTAL DUE</span>
                    <span>{peso(displayTotal)}</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-600 pt-0.5">
                    <span>Payment Tender</span>
                    <span className="font-bold">{method === 'CASH' ? 'CASH' : 'GCASH'}</span>
                  </div>
                </div>

                {/* Perforated Line */}
                <div className="my-2.5 border-b border-dashed border-slate-400" />

                {/* Simulated Barcode */}
                <div className="flex flex-col items-center justify-center pt-1">
                  <div className="flex h-7 items-center gap-[2px]">
                    {[4, 2, 5, 2, 1, 4, 3, 2, 5, 1, 3, 4, 2, 5, 2, 4, 1, 3, 5, 2, 4].map((h, idx) => (
                      <span
                        key={idx}
                        className="w-[2px] bg-slate-800 inline-block"
                        style={{ height: `${h * 4 + 8}px` }}
                      />
                    ))}
                  </div>
                  <span className="mt-1 text-[9px] tracking-widest text-slate-500">
                    *{txnId}*
                  </span>
                  <p className="mt-1 text-[10px] font-sans text-slate-500 text-center font-medium">
                    Maraming Salamat! Balik Kayo!
                  </p>
                </div>

                {/* Serrated Tear Edge at bottom */}
                <div className="absolute inset-x-0 bottom-0 flex h-2 overflow-hidden">
                  {Array.from({ length: 32 }).map((_, i) => (
                    <span
                      key={i}
                      className="inline-block w-2.5 h-2.5 -rotate-45 transform bg-slate-100"
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Status Feedback and Complete Button */}
            <div className="mt-4 text-center">
              {printDone ? (
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                    <svg className="h-4 w-4 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                    Receipt Printed & Sale Completed!
                  </div>
                  <button
                    ref={doneBtnRef}
                    type="button"
                    onClick={() => {
                      setIsPrinting(false);
                      onCancel();
                    }}
                    className="cursor-pointer w-full rounded-xl bg-slate-900 py-3 text-sm font-bold text-white shadow-md transition hover:bg-slate-800 focus:outline-none focus:ring-4 focus:ring-slate-900/20"
                  >
                    Done (Next Customer)
                  </button>
                </div>
              ) : (
                <div className="space-y-2 py-2">
                  <div className="text-xs font-semibold text-slate-600">
                    Feeding thermal paper...
                  </div>
                  <div className="mx-auto h-1.5 w-48 overflow-hidden rounded-full bg-slate-200">
                    <div className="h-full bg-emerald-500 animate-[receiptFeed_1.5s_ease-out_infinite]" />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
