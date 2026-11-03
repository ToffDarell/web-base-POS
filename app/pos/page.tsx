'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import Link from 'next/link';
import {
  Barcode,
  Search,
  Users,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  Trash2,
  Percent,
  DollarSign,
  Layers,
  Printer,
  X,
  Check,
  CreditCard,
  Smartphone,
  ChevronRight,
  ArrowLeft,
  KeyRound,
  FileText,
  AlertTriangle,
  Receipt,
  Tag,
  ShieldCheck,
  Sparkles,
  Sun,
  Moon
} from 'lucide-react';

// ============================================================================
// SAMPLE PASALUBONG CATALOG (Matches Screenshots: Pasarabu / Best4Goods)
// ============================================================================
interface CatalogItem {
  id: string;
  barcode: string;
  itemCode: string;
  itemName: string;
  uom: string;
  supplier: string;
  retailPrice: number;
  wholesalePrice: number;
  unitCost: number;
  isSeniorEligible: boolean;
  department: string;
}

const PASALUBONG_CATALOG: CatalogItem[] = [
  {
    id: 'p1',
    barcode: '5510020260056',
    itemCode: 'CHICH-01',
    itemName: 'EL RIMMS CHICHARON BAGNET',
    uom: 'pcs',
    supplier: 'EL RIMMS',
    retailPrice: 195.00,
    wholesalePrice: 165.00,
    unitCost: 130.00,
    isSeniorEligible: true,
    department: 'Snacks & Chicharon'
  },
  {
    id: 'p2',
    barcode: '5510020260018',
    itemCode: 'ISAW-01',
    itemName: 'EL RIMMS ISAW SPECIAL',
    uom: 'pcs',
    supplier: 'EL RIMMS',
    retailPrice: 165.00,
    wholesalePrice: 140.00,
    unitCost: 110.00,
    isSeniorEligible: true,
    department: 'Snacks & Chicharon'
  },
  {
    id: 'p3',
    barcode: '5510020260032',
    itemCode: 'KASOY-01',
    itemName: 'EL RIMMS KASOY S-POUCH',
    uom: 'pcs',
    supplier: 'EL RIMMS',
    retailPrice: 150.00,
    wholesalePrice: 130.00,
    unitCost: 100.00,
    isSeniorEligible: true,
    department: 'Nuts & Delicacies'
  },
  {
    id: 'p4',
    barcode: '5510020260049',
    itemCode: 'MIKI-01',
    itemName: 'EL RIMMS MIKI CRISP',
    uom: 'pcs',
    supplier: 'EL RIMMS',
    retailPrice: 90.00,
    wholesalePrice: 75.00,
    unitCost: 60.00,
    isSeniorEligible: true,
    department: 'Snacks & Chicharon'
  },
  {
    id: 'p5',
    barcode: '5510020260025',
    itemCode: 'SALMON-01',
    itemName: 'EL RIMMS SALMON SKIN',
    uom: 'pcs',
    supplier: 'EL RIMMS',
    retailPrice: 165.00,
    wholesalePrice: 140.00,
    unitCost: 110.00,
    isSeniorEligible: true,
    department: 'Snacks & Chicharon'
  },
  {
    id: 'p6',
    barcode: '4897122221859',
    itemCode: 'UBE-01',
    itemName: 'BREN RAPHAEILS UBE JAM 450G',
    uom: 'pcs',
    supplier: 'BREN RAPHAEILS UBE',
    retailPrice: 250.00,
    wholesalePrice: 220.00,
    unitCost: 180.00,
    isSeniorEligible: true,
    department: 'Sweets & Jams'
  },
  {
    id: 'p7',
    barcode: '480016027526',
    itemCode: 'STRAW-01',
    itemName: 'BAGUIO STRAWBERRY PRESERVES',
    uom: 'pcs',
    supplier: 'BAGUIO STRW - ARIEL',
    retailPrice: 210.00,
    wholesalePrice: 180.00,
    unitCost: 140.00,
    isSeniorEligible: true,
    department: 'Sweets & Jams'
  },
  {
    id: 'p8',
    barcode: '480016027527',
    itemCode: 'YEMA-01',
    itemName: 'RODILLAS YEMA CAKE MINI',
    uom: 'pcs',
    supplier: 'RODILLAS CAKE',
    retailPrice: 320.00,
    wholesalePrice: 280.00,
    unitCost: 220.00,
    isSeniorEligible: true,
    department: 'Pastries & Cakes'
  },
  {
    id: 'p9',
    barcode: '480016027528',
    itemCode: 'FLAN-01',
    itemName: 'SAM LECHE FLAN SPECIAL',
    uom: 'pcs',
    supplier: 'SAM LECHE FLAN',
    retailPrice: 140.00,
    wholesalePrice: 115.00,
    unitCost: 90.00,
    isSeniorEligible: true,
    department: 'Pastries & Cakes'
  },
  {
    id: 'p10',
    barcode: '14800016027526',
    itemCode: 'C2-01',
    itemName: 'C2 Apple Green Tea 230ml',
    uom: 'pcs',
    supplier: 'PUREGOLD STORE',
    retailPrice: 25.00,
    wholesalePrice: 20.00,
    unitCost: 15.00,
    isSeniorEligible: false,
    department: 'Beverages'
  },
  {
    id: 'p11',
    barcode: '4801981118502',
    itemCode: 'COKE-01',
    itemName: 'COKE MISMO 290ML',
    uom: 'pcs',
    supplier: 'PUREGOLD STORE',
    retailPrice: 22.00,
    wholesalePrice: 18.00,
    unitCost: 14.00,
    isSeniorEligible: false,
    department: 'Beverages'
  }
];

interface CartLine {
  id: string;
  catalogId: string;
  qty: number;
  uom: string;
  barcode: string;
  description: string;
  unitCost: number;
  unitPrice: number;
  amount: number;
  isSeniorEligible: boolean;
}

interface SuspendedCart {
  id: string;
  label: string;
  timestamp: string;
  items: CartLine[];
  pricingMode: 'RETAIL' | 'WHOLESALE';
}

export default function CounterRegisterPage() {
  // --------------------------------------------------------------------------
  // STATE MANAGEMENT
  // --------------------------------------------------------------------------
  const [cart, setCart] = useState<CartLine[]>([]);
  const [selectedLineIndex, setSelectedLineIndex] = useState<number>(0);
  const [barcodeInput, setBarcodeInput] = useState<string>('');
  const [pricingMode, setPricingMode] = useState<'RETAIL' | 'WHOLESALE'>('RETAIL');
  const [customerName, setCustomerName] = useState<string>('WALK-IN');
  const [cashierName] = useState<string>('CASHIER2');
  const [transNo] = useState<string>('000000000023');
  const [currentTime, setCurrentTime] = useState<string>('');
  const [currentDate, setCurrentDate] = useState<string>('');

  // Modals
  const [showTenderModal, setShowTenderModal] = useState<boolean>(false);
  const [showSearchModal, setShowSearchModal] = useState<boolean>(false);
  const [showSeniorModal, setShowSeniorModal] = useState<boolean>(false);
  const [showSuspendModal, setShowSuspendModal] = useState<boolean>(false);
  const [showXReadingModal, setShowXReadingModal] = useState<boolean>(false);
  const [showReceiptModal, setShowReceiptModal] = useState<boolean>(false);

  // Senior / PWD Discount Info
  const [seniorInfo, setSeniorInfo] = useState<{ idNo: string; name: string } | null>(null);

  // Tender Inputs
  const [tenderCash, setTenderCash] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'GCASH' | 'MAYA' | 'CARD'>('CASH');
  const [paymentRefNo, setPaymentRefNo] = useState<string>('');
  const [lastCompletedOrder, setLastCompletedOrder] = useState<any>(null);

  // Suspended Carts Queue
  const [suspendedCarts, setSuspendedCarts] = useState<SuspendedCart[]>([]);

  // Search Filter
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    const saved = window.localStorage.getItem('pasarabu-theme');
    if (saved === 'dark' || saved === 'light') {
      setThemeMode(saved);
    }
  }, []);

  const handleToggleTheme = () => {
    setThemeMode((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      window.localStorage.setItem('pasarabu-theme', next);
      return next;
    });
  };

  // Audio Beep Ref
  const barcodeInputRef = useRef<HTMLInputElement>(null);

  // --------------------------------------------------------------------------
  // CLOCK TICKER
  // --------------------------------------------------------------------------
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentDate(now.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' }));
      setCurrentTime(now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }));
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // --------------------------------------------------------------------------
  // ISOLATED THERMAL RECEIPT PRINT HANDLER (Prevents Next.js badge, DevTools, buttons leakage)
  // --------------------------------------------------------------------------
  const handlePrintThermalSlip = () => {
    const receiptEl = document.getElementById('printable-receipt');
    if (!receiptEl) {
      window.print();
      return;
    }

    let iframe = document.getElementById('pos-thermal-print-frame') as HTMLIFrameElement;
    if (!iframe) {
      iframe = document.createElement('iframe');
      iframe.id = 'pos-thermal-print-frame';
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.style.visibility = 'hidden';
      document.body.appendChild(iframe);
    }

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      window.print();
      return;
    }

    doc.open();
    doc.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>PASARABU Thermal Receipt</title>
  <style>
    @page {
      size: auto;
      margin: 0;
    }
    *, *::before, *::after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    html, body {
      width: 100%;
      height: 100%;
      min-height: 100vh;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      background: #ffffff;
      color: #000000;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
      font-size: 11px;
      line-height: 1.35;
    }
    .receipt-container {
      width: 76mm;
      max-width: 76mm;
      margin: auto;
      padding: 6mm 3mm;
      background: #ffffff;
    }
    .text-center { text-align: center; }
    .font-bold { font-weight: 700; }
    .uppercase { text-transform: uppercase; }
    .tracking-widest { letter-spacing: 0.12em; }
    .text-sm { font-size: 13px; }
    .text-\\[10px\\] { font-size: 10px; }
    .text-\\[11px\\] { font-size: 11px; }
    .text-\\[9px\\] { font-size: 9px; }
    .text-\\[8px\\] { font-size: 8px; }
    .text-zinc-600 { color: #52525b; }
    .text-zinc-700 { color: #3f3f46; }
    .text-zinc-500 { color: #71717a; }
    .text-red-600 { color: #dc2626; }
    .border-b { border-bottom: 1px dashed #71717a; }
    .border-t { border-top: 1px solid #000000; }
    .border-black { border-color: #000000; }
    .my-2 { margin-top: 8px; margin-bottom: 8px; }
    .my-3 { margin-top: 12px; margin-bottom: 12px; }
    .mt-1 { margin-top: 4px; }
    .pt-1 { padding-top: 4px; }
    .flex { display: flex; }
    .justify-between { justify-content: space-between; }
    .space-y-1 > * + * { margin-top: 4px; }
    .space-y-0\\.5 > * + * { margin-top: 2px; }
    .truncate { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  </style>
</head>
<body>
  <div class="receipt-container">
    ${receiptEl.innerHTML}
  </div>
</body>
</html>`);
    doc.close();

    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    }, 150);
  };

  // --------------------------------------------------------------------------
  // AUDIO BEEP EMULATOR (Web Audio API)
  // --------------------------------------------------------------------------
  const playBeep = (freq = 900, duration = 0.08) => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch {
      // Audio permission or unsupported, silent fallback
    }
  };

  // --------------------------------------------------------------------------
  // CALCULATIONS (Gross, VAT, Senior Exemption)
  // --------------------------------------------------------------------------
  const subtotal = useMemo(() => {
    return cart.reduce((acc, item) => acc + item.amount, 0);
  }, [cart]);

  // Philippine Senior / PWD Discount:
  // 1. Remove 12% VAT on eligible items: vatable / 1.12 = net of VAT
  // 2. Apply 20% discount on the net amount
  const { discountAmount, vatableSales, vatExemptSales, vatAmount, totalDue } = useMemo(() => {
    if (!seniorInfo) {
      // Regular walk-in: Standard 12% VAT included in retail
      const vatable = subtotal / 1.12;
      const vat = subtotal - vatable;
      return {
        discountAmount: 0,
        vatableSales: vatable,
        vatExemptSales: 0,
        vatAmount: vat,
        totalDue: subtotal
      };
    }

    // Senior / PWD Applied:
    let eligibleSubtotal = 0;
    let nonEligibleSubtotal = 0;

    cart.forEach(item => {
      if (item.isSeniorEligible) {
        eligibleSubtotal += item.amount;
      } else {
        nonEligibleSubtotal += item.amount;
      }
    });

    const eligibleNetOfVat = eligibleSubtotal / 1.12;
    const seniorDiscount = eligibleNetOfVat * 0.20;
    const eligiblePayable = eligibleNetOfVat - seniorDiscount;

    const nonEligibleVatable = nonEligibleSubtotal / 1.12;
    const nonEligibleVat = nonEligibleSubtotal - nonEligibleVatable;

    const netPayable = eligiblePayable + nonEligibleSubtotal;

    return {
      discountAmount: (eligibleSubtotal - eligiblePayable),
      vatableSales: nonEligibleVatable,
      vatExemptSales: eligibleNetOfVat,
      vatAmount: nonEligibleVat,
      totalDue: Math.max(0, netPayable)
    };
  }, [cart, subtotal, seniorInfo]);

  // Change Calculation
  const changeDue = useMemo(() => {
    const cash = parseFloat(tenderCash) || 0;
    return Math.max(0, cash - totalDue);
  }, [tenderCash, totalDue]);

  // --------------------------------------------------------------------------
  // BARCODE ADD / SCAN HANDLER
  // --------------------------------------------------------------------------
  const handleAddBarcode = (code: string) => {
    const cleaned = code.trim();
    if (!cleaned) return;

    const match = PASALUBONG_CATALOG.find(
      p => p.barcode === cleaned || p.itemCode.toLowerCase() === cleaned.toLowerCase()
    );

    if (match) {
      playBeep(1200, 0.09);
      const priceToUse = pricingMode === 'WHOLESALE' ? match.wholesalePrice : match.retailPrice;

      setCart(prev => {
        const existingIdx = prev.findIndex(item => item.catalogId === match.id);
        if (existingIdx >= 0) {
          const updated = [...prev];
          const curr = updated[existingIdx];
          const newQty = curr.qty + 1;
          updated[existingIdx] = {
            ...curr,
            qty: newQty,
            amount: newQty * curr.unitPrice
          };
          setSelectedLineIndex(existingIdx);
          return updated;
        } else {
          const newLine: CartLine = {
            id: `line-${Date.now()}-${Math.random()}`,
            catalogId: match.id,
            qty: 1,
            uom: match.uom,
            barcode: match.barcode,
            description: match.itemName,
            unitCost: match.unitCost,
            unitPrice: priceToUse,
            amount: priceToUse,
            isSeniorEligible: match.isSeniorEligible
          };
          setSelectedLineIndex(prev.length);
          return [...prev, newLine];
        }
      });
      setBarcodeInput('');
    } else {
      playBeep(400, 0.25);
      alert(`Barcode "${cleaned}" not found in catalog. Press F4 to search by name.`);
    }
  };

  // --------------------------------------------------------------------------
  // GLOBAL KEYBOARD SHORTCUTS & HARDWARE SCANNER ENGINE
  // --------------------------------------------------------------------------
  useEffect(() => {
    let fastBuffer = '';
    let lastKeyTime = Date.now();

    const handleKeyDown = (e: KeyboardEvent) => {
      const now = Date.now();
      const diff = now - lastKeyTime;
      lastKeyTime = now;

      // 1. Hardware Scanner Detection (Types > 3 chars within 35ms each)
      if (e.key === 'Enter') {
        if (fastBuffer.length >= 3 && (e.target as HTMLElement)?.tagName !== 'INPUT') {
          e.preventDefault();
          handleAddBarcode(fastBuffer);
          fastBuffer = '';
          return;
        }
        fastBuffer = '';
      } else if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
        if (diff > 80) fastBuffer = '';
        fastBuffer += e.key;
      }

      // 2. Functional F-Keys (Matching Legacy POS Screenshots)
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowTenderModal(false);
        setShowSearchModal(false);
        setShowSeniorModal(false);
        setShowSuspendModal(false);
        setShowXReadingModal(false);
        setShowReceiptModal(false);
      } else if (e.key === 'F2') {
        e.preventDefault();
        handleSuspendCart();
      } else if (e.key === 'F3') {
        e.preventDefault();
        setShowSearchModal(false);
        setShowTenderModal(false);
        setShowSuspendModal(true);
      } else if (e.key === 'F4') {
        e.preventDefault();
        setShowTenderModal(false);
        setShowSuspendModal(false);
        setShowSearchModal(true);
      } else if (e.key === 'F6') {
        e.preventDefault();
        handleDeleteSelectedLine();
      } else if (e.key === 'F7') {
        e.preventDefault();
        if (cart.length > 0) {
          setShowSearchModal(false);
          setShowSuspendModal(false);
          setShowTenderModal(true);
        }
      } else if (e.key === 'F8') {
        e.preventDefault();
        handleEditQtyPrompt();
      } else if (e.key === 'F11') {
        e.preventDefault();
        togglePricingMode();
      } else if (e.key === 'F12') {
        e.preventDefault();
        setShowSearchModal(false);
        setShowTenderModal(false);
        setShowXReadingModal(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cart, pricingMode, selectedLineIndex]);

  // --------------------------------------------------------------------------
  // ACTIONS & NUMPAD OPERATIONS
  // --------------------------------------------------------------------------
  const togglePricingMode = () => {
    const nextMode = pricingMode === 'RETAIL' ? 'WHOLESALE' : 'RETAIL';
    setPricingMode(nextMode);
    playBeep(700, 0.05);

    // Recalculate all items in cart to new mode
    setCart(prev =>
      prev.map(item => {
        const cat = PASALUBONG_CATALOG.find(c => c.id === item.catalogId);
        if (!cat) return item;
        const newPrice = nextMode === 'WHOLESALE' ? cat.wholesalePrice : cat.retailPrice;
        return {
          ...item,
          unitPrice: newPrice,
          amount: item.qty * newPrice
        };
      })
    );
  };

  const handleNumpadPress = (char: string) => {
    playBeep(850, 0.04);
    if (showTenderModal) {
      if (char === 'C') {
        setTenderCash('');
      } else {
        setTenderCash(prev => prev + char);
      }
      return;
    }

    if (char === 'C') {
      setBarcodeInput('');
    } else {
      setBarcodeInput(prev => prev + char);
      barcodeInputRef.current?.focus();
    }
  };

  const handleDeleteSelectedLine = () => {
    if (cart.length === 0) return;
    playBeep(500, 0.1);
    setCart(prev => {
      const next = prev.filter((_, idx) => idx !== selectedLineIndex);
      setSelectedLineIndex(Math.max(0, selectedLineIndex - 1));
      return next;
    });
  };

  const handleEditQtyPrompt = () => {
    if (cart.length === 0) return;
    const target = cart[selectedLineIndex];
    const raw = prompt(`Enter new quantity for: ${target.description}`, target.qty.toString());
    if (raw === null) return;
    const parsed = parseFloat(raw);
    if (isNaN(parsed) || parsed <= 0) {
      alert('Invalid quantity');
      return;
    }
    setCart(prev => {
      const updated = [...prev];
      updated[selectedLineIndex] = {
        ...target,
        qty: parsed,
        amount: parsed * target.unitPrice
      };
      return updated;
    });
  };

  const handleSuspendCart = () => {
    if (cart.length === 0) {
      alert('Cannot suspend an empty cart.');
      return;
    }
    playBeep(600, 0.15);
    const newSuspended: SuspendedCart = {
      id: `susp-${Date.now()}`,
      label: `${customerName} (${cart.length} items)`,
      timestamp: new Date().toLocaleTimeString(),
      items: cart,
      pricingMode
    };
    setSuspendedCarts(prev => [newSuspended, ...prev]);
    setCart([]);
    setSeniorInfo(null);
    setCustomerName('WALK-IN');
    alert(`Cart suspended successfully! Press F3 to resume anytime.`);
  };

  const handleResumeCart = (susp: SuspendedCart) => {
    if (cart.length > 0) {
      if (!confirm('Current cart is not empty. Do you want to replace it?')) return;
    }
    playBeep(1100, 0.1);
    setCart(susp.items);
    setPricingMode(susp.pricingMode);
    setSuspendedCarts(prev => prev.filter(c => c.id !== susp.id));
    setShowSuspendModal(false);
  };

  const handleCompleteTransaction = () => {
    if (cart.length === 0) return;
    const tendered = parseFloat(tenderCash) || 0;
    if (tendered < totalDue) {
      alert(`Tendered ${paymentMethod} amount is less than the total due amount!`);
      return;
    }

    playBeep(1400, 0.15);
    const orderData = {
      transNo,
      date: currentDate,
      time: currentTime,
      cashier: cashierName,
      customer: customerName,
      pricingMode,
      items: [...cart],
      subtotal,
      discountAmount,
      seniorInfo,
      vatableSales,
      vatExemptSales,
      vatAmount,
      totalDue,
      amountTendered: tendered,
      changeDue,
      paymentMethod,
      paymentRefNo: paymentRefNo.trim()
    };

    setLastCompletedOrder(orderData);
    setShowTenderModal(false);
    setShowReceiptModal(true);

    // Reset Cart for next customer
    setCart([]);
    setTenderCash('');
    setPaymentRefNo('');
    setSeniorInfo(null);
    setCustomerName('WALK-IN');
  };

  // --------------------------------------------------------------------------
  // RENDER
  // --------------------------------------------------------------------------
  return (
    <div
      className={`flex h-screen w-screen flex-col overflow-hidden font-sans select-none print:h-auto print:w-auto print:overflow-visible print:bg-white print:text-black ${
        themeMode === 'light'
          ? 'pos-theme-light bg-slate-50 text-slate-900'
          : 'pos-theme-dark bg-slate-900 text-slate-100'
      }`}
    >
      <style>{`
        /* Unified Inter Font & Tabular Numerals on POS Register */
        .pos-theme-light, .pos-theme-dark,
        .pos-theme-light *, .pos-theme-dark * {
          font-family: var(--font-inter), system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
          font-variant-numeric: tabular-nums;
          font-feature-settings: "tnum" 1, "cv02" 1, "cv03" 1, "cv04" 1;
        }

        /* =====================================================================
           POS DAYLIGHT LEDGER MODE (.pos-theme-light)
           Matches Admin Hub & Screenshot 194142.png (Crisp White Cart + Tactile Slate Keypad)
           ===================================================================== */
        .pos-theme-light,
        .pos-theme-light * {
          color-scheme: light !important;
        }
        .pos-theme-dark,
        .pos-theme-dark * {
          color-scheme: dark !important;
        }
        .pos-theme-light header.pos-top-banner {
          background: #0f172a !important;
          border-bottom-color: #1e293b !important;
        }
        /* Left Cart Panel */
        .pos-theme-light .pos-cart-panel {
          background-color: #ffffff !important;
          border-right-color: #cbd5e1 !important;
        }
        .pos-theme-light .pos-cart-header {
          background-color: #f8fafc !important;
          border-bottom-color: #cbd5e1 !important;
          color: #475569 !important;
        }
        .pos-theme-light .pos-cart-panel .divide-zinc-800\\/60 > :not([hidden]) ~ :not([hidden]) {
          border-color: #f1f5f9 !important;
        }
        .pos-theme-light .pos-cart-row {
          color: #0f172a !important;
          border-bottom: 1px solid #f1f5f9 !important;
        }
        .pos-theme-light .pos-cart-row:nth-child(even) {
          background-color: #f8fafc !important;
        }
        .pos-theme-light .pos-cart-row:hover {
          background-color: #fffbeb !important;
        }
        .pos-theme-light .pos-cart-row.pos-row-selected {
          background-color: #fef3c7 !important;
          border-left: 4px solid #d97706 !important;
          color: #0f172a !important;
        }
        .pos-theme-light .pos-cart-row .text-zinc-100,
        .pos-theme-light .pos-cart-row .text-zinc-200,
        .pos-theme-light .pos-cart-row .text-zinc-300 {
          color: #0f172a !important;
        }
        .pos-theme-light .pos-cart-row .text-zinc-400 {
          color: #475569 !important;
        }
        .pos-theme-light .pos-cart-row .text-yellow-400,
        .pos-theme-light .pos-cart-row .text-yellow-300 {
          color: #b45309 !important;
        }
        .pos-theme-light .pos-empty-state .text-zinc-400 {
          color: #334155 !important;
        }
        .pos-theme-light .pos-empty-state .text-zinc-500 {
          color: #64748b !important;
        }
        .pos-theme-light .pos-empty-state .text-zinc-700 {
          color: #cbd5e1 !important;
        }
        .pos-theme-light .pos-empty-state kbd {
          background-color: #f1f5f9 !important;
          color: #334155 !important;
          border: 1px solid #cbd5e1 !important;
        }
        /* Subtotal Breakdown Bar */
        .pos-theme-light .pos-subtotal-bar {
          background-color: #f8fafc !important;
          border-top-color: #cbd5e1 !important;
        }
        .pos-theme-light .pos-subtotal-bar .text-zinc-500 {
          color: #64748b !important;
        }
        .pos-theme-light .pos-subtotal-bar .text-zinc-200 {
          color: #0f172a !important;
        }
        .pos-theme-light .pos-subtotal-bar .text-red-400 {
          color: #dc2626 !important;
        }
        .pos-theme-light .pos-subtotal-bar .text-blue-400 {
          color: #047857 !important;
        }
        /* Right Numpad & Function Panel */
        .pos-theme-light .pos-right-panel {
          background-color: #f1f5f9 !important;
        }
        .pos-theme-light .pos-customer-bar {
          background-color: #ffffff !important;
          border-color: #cbd5e1 !important;
        }
        .pos-theme-light .pos-customer-bar .text-zinc-300 {
          color: #0f172a !important;
        }
        .pos-theme-light .pos-numpad-key {
          background-color: #ffffff !important;
          border-color: #cbd5e1 !important;
          color: #0f172a !important;
          box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06) !important;
        }
        .pos-theme-light .pos-numpad-key:hover {
          background-color: #f8fafc !important;
          border-color: #94a3b8 !important;
        }
        .pos-theme-light .pos-numpad-clear {
          background-color: #fef2f2 !important;
          border-color: #fecaca !important;
          color: #dc2626 !important;
        }
        .pos-theme-light .pos-fn-btn {
          background-color: #ffffff !important;
          border-color: #cbd5e1 !important;
          color: #1e293b !important;
          box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05) !important;
        }
        .pos-theme-light .pos-fn-btn:hover {
          background-color: #f8fafc !important;
          border-color: #94a3b8 !important;
        }
        /* Bottom Scan Barcode Bar */
        .pos-theme-light .pos-bottom-bar {
          background-color: #f1f5f9 !important;
          border-top-color: #cbd5e1 !important;
        }
        .pos-theme-light .pos-scan-box {
          background-color: #ffffff !important;
          border-color: #d97706 !important;
        }
        .pos-theme-light .pos-scan-box input {
          color: #0f172a !important;
        }
        .pos-theme-light .pos-scan-box input::placeholder {
          color: #94a3b8 !important;
        }
        .pos-theme-light .pos-bottom-btn {
          background-color: #ffffff !important;
          border-color: #cbd5e1 !important;
          color: #1e293b !important;
        }
        .pos-theme-light .pos-bottom-btn:hover {
          background-color: #f8fafc !important;
        }
        /* Bottom Status Footer in Light Mode */
        .pos-theme-light footer {
          background-color: #e2e8f0 !important;
          border-top-color: #cbd5e1 !important;
          color: #475569 !important;
        }
        .pos-theme-light footer .text-zinc-600 {
          color: #64748b !important;
        }
        .pos-theme-light footer .text-zinc-200,
        .pos-theme-light footer .text-zinc-300 {
          color: #0f172a !important;
        }
        .pos-theme-light footer .text-blue-400 {
          color: #b45309 !important;
        }
        .pos-theme-light footer .text-emerald-400 {
          color: #047857 !important;
        }
        .pos-theme-light footer .bg-zinc-800 {
          background-color: #ffffff !important;
          color: #0f172a !important;
          border: 1px solid #cbd5e1 !important;
        }

        /* =====================================================================
           POS MODALS IN DAYLIGHT MODE (.pos-theme-light .fixed)
           (Tender F7, Search F4, Senior/PWD, Suspend F3, X-Reading F12)
           ===================================================================== */
        .pos-theme-light .fixed.inset-0 {
          background-color: rgba(15, 23, 42, 0.45) !important;
        }
        .pos-theme-light .fixed .bg-zinc-900 {
          background-color: #ffffff !important;
          border-color: #cbd5e1 !important;
          color: #0f172a !important;
          box-shadow: 0 20px 25px -5px rgba(15, 23, 42, 0.15), 0 8px 10px -6px rgba(15, 23, 42, 0.08) !important;
        }
        .pos-theme-light .fixed .border-zinc-800,
        .pos-theme-light .fixed .border-zinc-700 {
          border-color: #e2e8f0 !important;
        }
        .pos-theme-light .fixed .divide-zinc-800 > :not([hidden]) ~ :not([hidden]) {
          border-color: #f1f5f9 !important;
        }
        .pos-theme-light .fixed h3.text-white,
        .pos-theme-light .fixed .text-zinc-100,
        .pos-theme-light .fixed .text-zinc-200 {
          color: #0f172a !important;
        }
        .pos-theme-light .fixed .text-zinc-300 {
          color: #334155 !important;
        }
        .pos-theme-light .fixed .text-zinc-400,
        .pos-theme-light .fixed .text-zinc-500 {
          color: #64748b !important;
        }
        /* Total Payable Banner inside Tender Modal */
        .pos-theme-light .fixed [class*="bg-emerald-950"] {
          background-color: #ecfdf5 !important;
          border-color: #6ee7b7 !important;
        }
        .pos-theme-light .fixed [class*="bg-emerald-950"] .text-emerald-300 {
          color: #047857 !important;
        }
        .pos-theme-light .fixed [class*="bg-emerald-950"] .text-emerald-400 {
          color: #059669 !important;
        }
        /* Buttons & Presets inside Modals */
        .pos-theme-light .fixed [class*="bg-zinc-800/50"] {
          background-color: #f8fafc !important;
          border-color: #cbd5e1 !important;
        }
        .pos-theme-light .fixed button.bg-zinc-800 {
          background-color: #f1f5f9 !important;
          border-color: #cbd5e1 !important;
          color: #334155 !important;
        }
        .pos-theme-light .fixed button.bg-zinc-800:hover {
          background-color: #e2e8f0 !important;
          color: #0f172a !important;
        }
        .pos-theme-light .fixed button.bg-blue-600,
        .pos-theme-light .fixed button.bg-emerald-600,
        .pos-theme-light .fixed button.bg-blue-600 *,
        .pos-theme-light .fixed button.bg-emerald-600 * {
          color: #ffffff !important;
        }
        /* Inputs & Change Due Box inside Modals */
        .pos-theme-light .fixed input.bg-zinc-950 {
          background-color: #ffffff !important;
          border-color: #cbd5e1 !important;
          color: #0f172a !important;
        }
        .pos-theme-light .fixed input.bg-zinc-950:focus {
          border-color: #d97706 !important;
          box-shadow: 0 0 0 3px rgba(217, 119, 6, 0.15) !important;
        }
        .pos-theme-light .fixed input.bg-zinc-950::placeholder {
          color: #94a3b8 !important;
        }
        .pos-theme-light .fixed div.bg-zinc-950 {
          background-color: #fffbeb !important;
          border-color: #fde68a !important;
          color: #0f172a !important;
        }
        .pos-theme-light .fixed .text-yellow-300,
        .pos-theme-light .fixed .text-yellow-400 {
          color: #b45309 !important;
        }
        .pos-theme-light .fixed .text-emerald-400 {
          color: #047857 !important;
        }
        .pos-theme-light .fixed .text-blue-400 {
          color: #2563eb !important;
        }
        .pos-theme-light .fixed .text-rose-400 {
          color: #e11d48 !important;
        }

        /* =====================================================================
           POS LIFTED GRAPHITE DARK MODE (.pos-theme-dark)
           ===================================================================== */
        .pos-theme-dark header.pos-top-banner {
          background: #0f172a !important;
          border-bottom-color: #1e293b !important;
        }
        .pos-theme-dark .pos-cart-panel {
          background-color: #0f172a !important;
          border-right-color: #1e293b !important;
        }
        .pos-theme-dark .pos-cart-header,
        .pos-theme-dark .pos-subtotal-bar,
        .pos-theme-dark .pos-right-panel,
        .pos-theme-dark .pos-bottom-bar,
        .pos-theme-dark .fixed .bg-zinc-900 {
          background-color: #1e293b !important;
          border-color: #334155 !important;
        }
        .pos-theme-dark .fixed input.bg-zinc-950,
        .pos-theme-dark .fixed div.bg-zinc-950 {
          background-color: #0f172a !important;
          border-color: #334155 !important;
        }
      `}</style>
      
      {/* =====================================================================
          1. HEADER BANNER (Consistent with Admin Hub Top Bar)
      ====================================================================== */}
      <header className="pos-top-banner flex h-16 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900 px-4 shadow-md">
        {/* Left: CASH SALES Title & Live Total */}
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400 border border-amber-500/40">
              <Receipt className="h-5 w-5" />
            </span>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                POS REGISTER • CASH SALES
              </div>
              <div className="text-3xl font-bold tracking-tight text-amber-400 tabular-nums">
                ₱ {totalDue.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
          </div>

          {/* Pricing Mode Badge */}
          <button
            onClick={togglePricingMode}
            className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-semibold tracking-wide uppercase transition-all shadow-xs cursor-pointer ${
              pricingMode === 'RETAIL'
                ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                : 'bg-amber-600 text-white hover:bg-amber-500'
            }`}
            title="Toggle Retail / Wholesale (F11)"
          >
            <Tag className="h-3.5 w-3.5" />
            <span>{pricingMode} MODE (F11)</span>
          </button>

          {/* Senior / PWD Indicator Badge */}
          {seniorInfo && (
            <div className="flex items-center gap-1.5 rounded-md bg-amber-500/20 px-3 py-1 text-xs font-semibold text-amber-300 border border-amber-500/30">
              <ShieldCheck className="h-4 w-4 text-amber-400" />
              <span>SC/PWD APPLIED: {seniorInfo.name}</span>
            </div>
          )}
        </div>

        {/* Right: PASARABU Logo, Light/Dark Toggle & Back to Admin */}
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2">
            <span className="inline-flex items-center justify-center rounded border border-amber-500/80 bg-amber-500/10 px-2.5 py-0.5 text-xs font-bold tracking-tight text-amber-400">
              PASARABU
            </span>
            <span className="text-xs font-medium text-slate-400">House of Pasalubong</span>
          </div>

          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={`Switch to ${themeMode === 'light' ? 'Dark' : 'Light'} Mode`}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 text-xs font-medium text-slate-200 hover:border-slate-600 hover:bg-slate-700 transition-colors cursor-pointer"
          >
            {themeMode === 'light' ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" />
                <span>Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-slate-300" />
                <span>Dark</span>
              </>
            )}
          </button>

          <Link
            href="/"
            className="flex h-8 items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 text-xs font-semibold text-slate-200 hover:bg-slate-700 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>BACK END</span>
          </Link>
        </div>
      </header>

      {/* =====================================================================
          2. MAIN BODY (Left 65% Cart Grid + Right 35% Numpad & Actions)
      ====================================================================== */}
      <div className="flex flex-1 overflow-hidden">
        
        {/* -------------------------------------------------------------------
            LEFT: TRANSACTION CART TABLE (Screenshot 194142.png)
        -------------------------------------------------------------------- */}
        <div className="pos-cart-panel flex flex-1 flex-col border-r border-zinc-800 bg-zinc-900/40">
          
          {/* Table Header */}
          <div className="pos-cart-header grid grid-cols-12 border-b border-zinc-800 bg-zinc-900 px-3 py-2.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            <div className="col-span-1 text-center">#</div>
            <div className="col-span-1 text-center">QTY</div>
            <div className="col-span-1 text-center">UOM</div>
            <div className="col-span-3">BARCODE</div>
            <div className="col-span-3">DESCRIPTION</div>
            <div className="col-span-1 text-right">PRICE</div>
            <div className="col-span-2 text-right">AMOUNT</div>
          </div>

          {/* Table Scrollable Rows */}
          <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/60 text-sm">
            {cart.length === 0 ? (
              <div className="pos-empty-state flex h-full flex-col items-center justify-center p-8 text-center text-zinc-500">
                <Barcode className="h-16 w-16 stroke-1 text-zinc-700 mb-3" />
                <p className="text-base font-semibold text-zinc-400">Ready for Next Transaction</p>
                <p className="text-xs text-zinc-500 max-w-sm mt-1">
                  Aim barcode scanner gun at item, or type barcode below and press <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-300">Enter</kbd>
                </p>
                <button
                  onClick={() => setShowSearchModal(true)}
                  className="mt-4 flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 cursor-pointer"
                >
                  <Search className="h-4 w-4" />
                  <span>Manual Item Lookup (F4)</span>
                </button>
              </div>
            ) : (
              cart.map((line, idx) => {
                const isSelected = selectedLineIndex === idx;
                return (
                  <div
                    key={line.id}
                    onClick={() => setSelectedLineIndex(idx)}
                    className={`pos-cart-row grid grid-cols-12 items-center px-3 py-2.5 transition-colors cursor-pointer ${
                      isSelected
                        ? 'pos-row-selected bg-amber-500/20 border-l-4 border-amber-500 text-white font-semibold'
                        : 'hover:bg-zinc-800/40 text-zinc-200'
                    }`}
                  >
                    <div className="col-span-1 text-center font-semibold text-zinc-400">{idx + 1}</div>
                    <div className="col-span-1 text-center font-bold text-yellow-400">{line.qty}</div>
                    <div className="col-span-1 text-center text-xs text-zinc-400">{line.uom}</div>
                    <div className="col-span-3 truncate text-xs text-zinc-400">{line.barcode}</div>
                    <div className="col-span-3 truncate text-xs font-semibold text-zinc-100">
                      {line.description}
                      {line.isSeniorEligible && seniorInfo && (
                        <span className="ml-1.5 rounded bg-amber-500/20 px-1 py-0.2 text-[9px] text-amber-400">SC-20%</span>
                      )}
                    </div>
                    <div className="col-span-1 text-right text-xs text-zinc-300">
                      {line.unitPrice.toFixed(2)}
                    </div>
                    <div className="col-span-2 text-right font-bold text-yellow-300">
                      ₱ {line.amount.toFixed(2)}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Subtotal & Breakdown Bar */}
          <div className="pos-subtotal-bar border-t border-zinc-800 bg-zinc-950/90 p-3.5">
            <div className="grid grid-cols-4 gap-4 text-xs text-zinc-400">
              <div>
                <span className="text-zinc-500">Gross Subtotal: </span>
                <span className="font-semibold text-zinc-200">₱ {subtotal.toFixed(2)}</span>
              </div>
              <div>
                <span className="text-zinc-500">Discount: </span>
                <span className="font-semibold text-red-400">-₱ {discountAmount.toFixed(2)}</span>
              </div>
              <div>
                <span className="text-zinc-500">12% VAT: </span>
                <span className="font-semibold text-zinc-200">₱ {vatAmount.toFixed(2)}</span>
              </div>
              <div className="text-right">
                <span className="text-zinc-500">Items: </span>
                <span className="font-semibold text-blue-400">{cart.reduce((a, b) => a + b.qty, 0)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* -------------------------------------------------------------------
            RIGHT: TOUCH NUMPAD & ACTION GRID (Screenshot 194142.png)
        -------------------------------------------------------------------- */}
        <div className="pos-right-panel flex w-96 flex-col bg-zinc-900/80 p-3">
          
          {/* Customer Bar */}
          <div className="pos-customer-bar mb-2 flex items-center justify-between rounded-lg border border-zinc-700/60 bg-zinc-800/80 px-3 py-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-300">
              <Users className="h-4 w-4 text-amber-500" />
              <span>{customerName}</span>
            </div>
            <button
              onClick={() => {
                const name = prompt('Enter Customer or Tour Group Name:', customerName);
                if (name) setCustomerName(name);
              }}
              className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
            >
              CHANGE
            </button>
          </div>

          {/* Touch Numpad */}
          <div className="grid grid-cols-4 gap-1.5 mb-2">
            {['7', '8', '9', 'C', '4', '5', '6', '/', '1', '2', '3', '0'].map((btn) => (
              <button
                key={btn}
                onClick={() => handleNumpadPress(btn)}
                className={`h-14 rounded-lg text-xl font-bold shadow-xs transition-all active:scale-95 cursor-pointer ${
                  btn === 'C'
                    ? 'pos-numpad-clear bg-rose-900/40 text-rose-300 border border-rose-700/60 hover:bg-rose-800/50'
                    : 'pos-numpad-key bg-zinc-800 text-zinc-100 border border-zinc-700/60 hover:bg-zinc-700'
                }`}
              >
                {btn}
              </button>
            ))}
          </div>

          {/* Quick Action Function Buttons Grid */}
          <div className="grid flex-1 grid-cols-2 gap-1.5 text-xs font-semibold tracking-wide">
            
            {/* BIG PRIMARY: SUBTOTAL (F7) */}
            <button
              onClick={() => {
                if (cart.length > 0) setShowTenderModal(true);
                else alert('Cart is empty.');
              }}
              disabled={cart.length === 0}
              className="col-span-2 flex h-14 items-center justify-center gap-2 rounded-lg bg-emerald-600 text-base font-bold text-white shadow-md transition-all hover:bg-emerald-500 active:scale-95 disabled:opacity-40 cursor-pointer"
            >
              <CreditCard className="h-5 w-5" />
              <span>SUBTOTAL (F7)</span>
            </button>

            <button
              onClick={() => setShowSearchModal(true)}
              className="pos-fn-btn flex items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-700 active:scale-95 cursor-pointer"
            >
              <Search className="h-3.5 w-3.5 text-amber-500" />
              <span>SEARCH F4</span>
            </button>

            <button
              onClick={togglePricingMode}
              className="pos-fn-btn flex items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-700 active:scale-95 cursor-pointer"
            >
              <Tag className="h-3.5 w-3.5 text-amber-500" />
              <span>WSALE F11</span>
            </button>

            <button
              onClick={handleEditQtyPrompt}
              className="pos-fn-btn flex items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-700 active:scale-95 cursor-pointer"
            >
              <Layers className="h-3.5 w-3.5 text-amber-500" />
              <span>EDIT QTY F8</span>
            </button>

            <button
              onClick={() => setShowSeniorModal(true)}
              className="pos-fn-btn flex items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-700 active:scale-95 cursor-pointer"
            >
              <Percent className="h-3.5 w-3.5 text-emerald-500" />
              <span>DISCOUNT (SC)</span>
            </button>

            <button
              onClick={handleDeleteSelectedLine}
              className="pos-fn-btn flex items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 text-zinc-300 hover:bg-zinc-700 active:scale-95 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5 text-rose-500" />
              <span>DELETE F6</span>
            </button>

            <button
              onClick={() => {
                if (confirm('Are you sure you want to VOID this entire transaction?')) {
                  setCart([]);
                  setSeniorInfo(null);
                }
              }}
              className="pos-fn-btn flex items-center justify-center gap-1.5 rounded-lg border border-rose-900/60 bg-rose-950/30 text-rose-500 hover:bg-rose-900/40 active:scale-95 cursor-pointer"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>VOID TRANS</span>
            </button>

            <button
              onClick={() => setShowXReadingModal(true)}
              className="pos-fn-btn flex items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 text-zinc-300 hover:bg-zinc-700 active:scale-95 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5 text-slate-400" />
              <span>X READING F12</span>
            </button>

            <button
              onClick={() => {
                playBeep(950, 0.2);
                alert('Cash drawer trigger kickout pulse sent.');
              }}
              className="pos-fn-btn flex items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 text-zinc-300 hover:bg-zinc-700 active:scale-95 cursor-pointer"
            >
              <DollarSign className="h-3.5 w-3.5 text-emerald-500" />
              <span>CASH DRAWER</span>
            </button>
          </div>
        </div>
      </div>

      {/* =====================================================================
          3. BOTTOM WORKFLOW BAR (Screenshot 194142.png)
      ====================================================================== */}
      <div className="pos-bottom-bar flex h-14 shrink-0 items-center gap-2 border-t border-zinc-800 bg-zinc-900 px-3">
        
        {/* SCAN BARCODE Input Box (Always Focused for Scanner Gun) */}
        <div className="pos-scan-box flex flex-1 items-center rounded-lg border border-amber-500/60 bg-zinc-950 px-3 py-1 shadow-inner">
          <Barcode className="mr-2 h-5 w-5 text-amber-500" />
          <input
            ref={barcodeInputRef}
            type="text"
            value={barcodeInput}
            onChange={(e) => setBarcodeInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddBarcode(barcodeInput);
              }
            }}
            placeholder="SCAN BARCODE (or type and press Enter)..."
            className="flex-1 bg-transparent text-sm font-semibold text-amber-400 placeholder:text-zinc-600 focus:outline-hidden"
          />
          <button
            onClick={() => handleAddBarcode(barcodeInput)}
            className="rounded bg-amber-600 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-500 cursor-pointer"
          >
            ENTER
          </button>
        </div>

        {/* Bottom Quick Action Keys */}
        <button
          onClick={handleSuspendCart}
          className="pos-bottom-btn flex h-10 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 text-xs font-semibold text-zinc-200 hover:bg-zinc-700 cursor-pointer"
          title="Suspend Current Cart (F2)"
        >
          <PauseCircle className="h-4 w-4 text-amber-500" />
          <span>SUSPEND F2</span>
        </button>

        <button
          onClick={() => setShowSuspendModal(true)}
          className="pos-bottom-btn relative flex h-10 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 text-xs font-semibold text-zinc-200 hover:bg-zinc-700 cursor-pointer"
          title="Resume Suspended Cart (F3)"
        >
          <PlayCircle className="h-4 w-4 text-emerald-400" />
          <span>RESUME F3</span>
          {suspendedCarts.length > 0 && (
            <span className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-[10px] font-black text-white">
              {suspendedCarts.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setShowSeniorModal(true)}
          className="pos-bottom-btn flex h-10 items-center gap-1.5 rounded-lg border border-blue-600/50 bg-blue-950/50 px-3 text-xs font-semibold text-blue-300 hover:bg-blue-900/50 cursor-pointer"
        >
          <ShieldCheck className="h-4 w-4 text-blue-400" />
          <span>LINE SC/PWD</span>
        </button>

        <button
          onClick={() => {
            const amt = prompt('Cash In Amount (Float replenishment):', '1000');
            if (amt) alert(`Cash In of ₱${amt} recorded in drawer.`);
          }}
          className="pos-bottom-btn flex h-10 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 text-xs font-semibold text-zinc-200 hover:bg-zinc-700 cursor-pointer"
        >
          <DollarSign className="h-4 w-4 text-emerald-400" />
          <span>CASH IN</span>
        </button>
      </div>

      {/* =====================================================================
          4. FOOTER STATUS BAR (Screenshot 194142.png)
      ====================================================================== */}
      <footer className="flex h-8 shrink-0 items-center justify-between border-t border-zinc-800/80 bg-zinc-950 px-4 font-mono text-[11px] text-zinc-400">
        <div className="flex items-center gap-6">
          <div><span className="text-zinc-600">CASHIER:</span> <span className="font-bold text-zinc-200">{cashierName}</span></div>
          <div><span className="text-zinc-600">DATE:</span> <span className="text-zinc-300">{currentDate}</span></div>
          <div><span className="text-zinc-600">TIME:</span> <span className="text-zinc-300">{currentTime}</span></div>
          <div><span className="text-zinc-600">TRANS#:</span> <span className="font-bold text-blue-400">{transNo}</span></div>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="text-emerald-400 font-semibold">POS ONLINE</span>
          </div>
          <div className="rounded bg-zinc-800 px-2 py-0.5 text-zinc-300 font-bold">{pricingMode}</div>
        </div>
      </footer>

      {/* =====================================================================
          MODAL 1: SUBTOTAL / TENDER MODAL (F7)
      ====================================================================== */}
      {showTenderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4 print:hidden">
          <div
            className={`w-full rounded-2xl border border-zinc-700 bg-zinc-900 p-6 shadow-2xl transition-all ${
              paymentMethod === 'CASH' ? 'max-w-lg' : 'max-w-2xl'
            }`}
          >
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <Receipt className="h-5 w-5 text-emerald-400" />
                <h3 className="text-base font-bold text-white uppercase tracking-wider">Tender & Payment</h3>
              </div>
              <button
                onClick={() => setShowTenderModal(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Total Due Banner */}
            <div className="my-4 rounded-xl border border-emerald-500/30 bg-emerald-950/40 p-4 text-center">
              <div className="text-xs font-bold uppercase tracking-widest text-emerald-300">Total Payable Amount</div>
              <div className="text-4xl font-black text-emerald-400 font-mono mt-1">
                ₱ {totalDue.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>

            {/* Payment Method Tabs */}
            <div className="grid grid-cols-4 gap-2 mb-4">
              {(['CASH', 'GCASH', 'MAYA', 'CARD'] as const).map(m => (
                <button
                  key={m}
                  onClick={() => {
                    setPaymentMethod(m);
                  }}
                  className={`flex flex-col items-center justify-center rounded-xl p-2.5 text-xs font-bold transition-all cursor-pointer ${
                    paymentMethod === m
                      ? 'bg-blue-600 text-white shadow-md'
                      : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700 hover:text-white'
                  }`}
                >
                  {m === 'CASH' && <DollarSign className="h-4 w-4 mb-1" />}
                  {m === 'GCASH' && <Smartphone className="h-4 w-4 mb-1 text-blue-300" />}
                  {m === 'MAYA' && <Smartphone className="h-4 w-4 mb-1 text-emerald-300" />}
                  {m === 'CARD' && <CreditCard className="h-4 w-4 mb-1 text-purple-300" />}
                  <span>{m}</span>
                </button>
              ))}
            </div>

            {/* Main Tender Body: Side-by-Side QR Code + Tender Controls when GCASH / MAYA / CARD is selected */}
            <div className={paymentMethod === 'CASH' ? 'mb-4' : 'grid grid-cols-1 md:grid-cols-12 gap-4 mb-4 items-stretch'}>
              {/* E-Payment / QRPh Scan-to-Pay Card (GCASH, MAYA, CARD) */}
              {paymentMethod !== 'CASH' && (
                <div className="md:col-span-5 flex flex-col items-center justify-between rounded-xl border border-zinc-700 bg-zinc-800/50 p-3.5 text-center">
                  <div
                    className={`w-full rounded-lg px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white ${
                      paymentMethod === 'GCASH'
                        ? 'bg-blue-600'
                        : paymentMethod === 'MAYA'
                        ? 'bg-emerald-600'
                        : 'bg-indigo-600'
                    }`}
                  >
                    {paymentMethod === 'GCASH' && 'GCASH • INSTAPAY QRPH'}
                    {paymentMethod === 'MAYA' && 'MAYA BUSINESS • QRPH'}
                    {paymentMethod === 'CARD' && 'POS TERMINAL • QRPH / TAP'}
                  </div>

                  {/* Scannable Dynamic SVG Merchant QR Code */}
                  <div className="my-2.5 flex flex-col items-center">
                    <div className="relative rounded-xl border-2 border-slate-200 bg-white p-2.5 shadow-sm">
                      <svg
                        viewBox="0 0 29 29"
                        className="h-32 w-32"
                        shapeRendering="crispEdges"
                        aria-label={`${paymentMethod} Merchant QR Code`}
                      >
                        <rect width="29" height="29" fill="#ffffff" />
                        {/* Top-Left Finder Pattern */}
                        <path
                          fill="#0f172a"
                          d="M2,2 h7 v7 h-7 z M3,3 v5 h5 v-5 z M4,4 h3 v3 h-3 z"
                          fillRule="evenodd"
                        />
                        {/* Top-Right Finder Pattern */}
                        <path
                          fill="#0f172a"
                          d="M20,2 h7 v7 h-7 z M21,3 v5 h5 v-5 z M22,4 h3 v3 h-3 z"
                          fillRule="evenodd"
                        />
                        {/* Bottom-Left Finder Pattern */}
                        <path
                          fill="#0f172a"
                          d="M2,20 h7 v7 h-7 z M3,21 v5 h5 v-5 z M4,22 h3 v3 h-3 z"
                          fillRule="evenodd"
                        />
                        {/* Alignment Pattern */}
                        <path
                          fill="#0f172a"
                          d="M20,20 h5 v5 h-5 z M21,21 v3 h3 v-3 z M22,22 h1 v1 h-1 z"
                          fillRule="evenodd"
                        />
                        {/* Timing & Data Modules */}
                        <path
                          fill={
                            paymentMethod === 'GCASH'
                              ? '#1d4ed8'
                              : paymentMethod === 'MAYA'
                              ? '#047857'
                              : '#3730a3'
                          }
                          d="M10,2h1v1h-1z M12,2h2v1h-2z M15,2h1v2h-1z M17,2h2v1h-2z M10,4h2v1h-2z M13,4h1v2h-1z M16,4h2v1h-2z M10,6h1v1h-1z M12,6h1v1h-1z M14,6h1v1h-1z M16,6h1v1h-1z M18,6h1v1h-1z M10,8h3v1h-3z M15,8h2v1h-2z M2,10h2v1h-2z M5,10h1v2h-1z M7,10h2v1h-2z M10,10h2v1h-2z M18,10h2v1h-2z M22,10h2v1h-2z M25,10h2v1h-2z M2,12h1v2h-1z M4,12h1v1h-1z M6,12h1v1h-1z M8,12h2v1h-2z M19,12h2v1h-2z M23,12h1v2h-1z M26,12h1v2h-1z M3,14h2v1h-2z M6,14h1v2h-1z M8,14h1v1h-1z M20,14h2v1h-2z M24,14h2v1h-2z M2,16h2v1h-2z M5,16h1v1h-1z M7,16h2v1h-2z M19,16h1v2h-1z M21,16h2v1h-2z M25,16h2v1h-2z M3,18h3v1h-3z M7,18h1v1h-1z M10,18h2v1h-2z M14,18h2v1h-2z M17,18h1v1h-1z M22,18h2v1h-2z M26,18h1v1h-1z M10,20h2v1h-2z M13,20h2v1h-2z M16,20h2v1h-2z M26,20h1v2h-1z M10,22h1v2h-1z M12,22h2v1h-2z M15,22h1v2h-1z M18,22h1v2h-1z M25,23h2v1h-2z M11,24h2v1h-2z M14,24h1v1h-1z M16,24h2v1h-2z M10,26h3v1h-3z M14,26h2v1h-2z M18,26h3v1h-3z M23,26h3v1h-3z"
                        />
                        {/* Center Brand Badge */}
                        <rect
                          x="11"
                          y="11"
                          width="7"
                          height="7"
                          rx="1.2"
                          fill={
                            paymentMethod === 'GCASH'
                              ? '#2563eb'
                              : paymentMethod === 'MAYA'
                              ? '#059669'
                              : '#4f46e5'
                          }
                        />
                        <rect x="12.5" y="12.5" width="4" height="4" rx="0.6" fill="#ffffff" />
                      </svg>
                    </div>
                    <div className="mt-1.5 text-[11px] font-bold text-zinc-200">
                      PASARABU HOUSE OF PASALUBONG
                    </div>
                    <div className="text-[10px] font-medium text-zinc-400">
                      {paymentMethod === 'GCASH' && 'GCash Merchant: 0917-882-4500'}
                      {paymentMethod === 'MAYA' && 'Maya Business ID: MID-8849-2026'}
                      {paymentMethod === 'CARD' && 'Terminal ID: BDO-POS-0023'}
                    </div>
                  </div>

                  {/* Optional Reference / Approval Code Input */}
                  <div className="w-full text-left">
                    <label className="text-[10px] font-bold uppercase text-zinc-400">
                      {paymentMethod} Ref / Approval # (Optional)
                    </label>
                    <input
                      type="text"
                      value={paymentRefNo}
                      onChange={(e) => setPaymentRefNo(e.target.value)}
                      placeholder={paymentMethod === 'CARD' ? 'Approval Code / Last 4' : 'Last 6 digits of Ref#'}
                      className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs font-semibold text-zinc-100 focus:border-blue-500 focus:outline-hidden"
                    />
                  </div>
                </div>
              )}

              {/* Right Column (or Full Width for CASH): Presets, Received Input & Change Due */}
              <div className={paymentMethod === 'CASH' ? 'space-y-3' : 'md:col-span-7 flex flex-col justify-between space-y-3'}>
                <div>
                  <div className="text-[11px] font-bold uppercase text-zinc-400 mb-1.5">
                    Quick Tender Presets
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setTenderCash(totalDue.toFixed(2))}
                      className="flex-1 rounded-lg border border-zinc-700 bg-zinc-800 py-2.5 text-xs font-bold text-zinc-200 hover:bg-zinc-700 cursor-pointer"
                    >
                      Exact (₱{totalDue.toFixed(0)})
                    </button>
                    {[200, 500, 1000].map(amt => (
                      <button
                        key={amt}
                        onClick={() => setTenderCash(amt.toString())}
                        className="flex-1 rounded-lg border border-zinc-700 bg-zinc-800 py-2.5 text-xs font-bold text-zinc-200 hover:bg-zinc-700 font-mono cursor-pointer"
                      >
                        ₱{amt}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Amount / Cash Received Input */}
                <div>
                  <label className="text-xs font-bold uppercase text-zinc-400">
                    {paymentMethod === 'CASH' ? 'Cash Received (₱)' : `${paymentMethod} Received (₱)`}
                  </label>
                  <input
                    type="number"
                    autoFocus
                    value={tenderCash}
                    onChange={(e) => setTenderCash(e.target.value)}
                    placeholder="0.00"
                    className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 p-3 font-mono text-2xl font-black text-yellow-300 focus:border-blue-500 focus:outline-hidden"
                  />
                </div>

                {/* Change Output */}
                <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 p-3.5 font-mono">
                  <span className="text-xs font-bold text-zinc-400 uppercase">Change Due:</span>
                  <span className={`text-2xl font-black ${changeDue >= 0 ? 'text-yellow-400' : 'text-red-400'}`}>
                    ₱ {changeDue.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            </div>

            {/* Complete Payment Button */}
            <div className="flex gap-3">
              <button
                onClick={() => setShowTenderModal(false)}
                className="flex-1 rounded-xl border border-zinc-700 bg-zinc-800 py-3 text-sm font-bold text-zinc-300 hover:bg-zinc-700"
              >
                Cancel
              </button>
              <button
                onClick={handleCompleteTransaction}
                className="flex-2 rounded-xl bg-emerald-600 py-3 text-sm font-black text-white shadow-lg hover:bg-emerald-500"
              >
                CONFIRM & PRINT RECEIPT
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: SENIOR CITIZEN / PWD DISCOUNT MODAL
      ====================================================================== */}
      {showSeniorModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4 print:hidden">
          <div className="w-full max-w-md rounded-2xl border border-blue-500/40 bg-zinc-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-blue-400" />
                <h3 className="text-base font-bold text-white uppercase tracking-wider">Senior / PWD 20% Discount</h3>
              </div>
              <button
                onClick={() => setShowSeniorModal(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="my-4 space-y-3">
              <p className="text-xs text-zinc-400 leading-relaxed">
                Applies Philippine statutory 20% discount + VAT Exemption on qualified food and pasalubong items.
              </p>
              <div>
                <label className="text-xs font-bold text-zinc-300">Senior / PWD ID Number *</label>
                <input
                  id="sc-id-input"
                  type="text"
                  defaultValue={seniorInfo?.idNo || ''}
                  placeholder="e.g. SC-1029485"
                  className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 p-2.5 text-sm font-mono text-zinc-100 focus:border-blue-500 focus:outline-hidden"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-zinc-300">Cardholder Full Name *</label>
                <input
                  id="sc-name-input"
                  type="text"
                  defaultValue={seniorInfo?.name || ''}
                  placeholder="e.g. Juanita Dela Cruz"
                  className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 p-2.5 text-sm text-zinc-100 focus:border-blue-500 focus:outline-hidden"
                />
              </div>
            </div>

            <div className="flex gap-2">
              {seniorInfo && (
                <button
                  onClick={() => {
                    setSeniorInfo(null);
                    setShowSeniorModal(false);
                  }}
                  className="flex-1 rounded-xl border border-rose-800/60 bg-rose-950/30 py-2.5 text-xs font-bold text-rose-300 hover:bg-rose-900/40"
                >
                  Remove Discount
                </button>
              )}
              <button
                onClick={() => {
                  const idEl = document.getElementById('sc-id-input') as HTMLInputElement;
                  const nameEl = document.getElementById('sc-name-input') as HTMLInputElement;
                  if (!idEl.value || !nameEl.value) {
                    alert('Please enter both ID number and cardholder name.');
                    return;
                  }
                  setSeniorInfo({ idNo: idEl.value, name: nameEl.value });
                  setShowSeniorModal(false);
                }}
                className="flex-2 rounded-xl bg-blue-600 py-2.5 text-xs font-bold text-white hover:bg-blue-500"
              >
                Apply 20% SC/PWD Discount
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 3: PRODUCT SEARCH / LOOKUP (F4)
      ====================================================================== */}
      {showSearchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4 print:hidden">
          <div className="flex h-[80vh] w-full max-w-3xl flex-col rounded-2xl border border-zinc-700 bg-zinc-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 p-4">
              <div className="flex items-center gap-2">
                <Search className="h-5 w-5 text-blue-400" />
                <h3 className="text-base font-bold text-white uppercase tracking-wider">Product Master Lookup (F4)</h3>
              </div>
              <button
                onClick={() => setShowSearchModal(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Search Input */}
            <div className="p-4 border-b border-zinc-800">
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by Item Name, Barcode, or Supplier (e.g. Chicharon, Ube, El Rimms)..."
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 p-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-hidden"
              />
            </div>

            {/* Results Grid */}
            <div className="flex-1 overflow-y-auto divide-y divide-zinc-800 p-2">
              {PASALUBONG_CATALOG.filter(item =>
                item.itemName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                item.barcode.includes(searchQuery) ||
                item.supplier.toLowerCase().includes(searchQuery.toLowerCase())
              ).map(item => (
                <div
                  key={item.id}
                  onClick={() => {
                    handleAddBarcode(item.barcode);
                    setShowSearchModal(false);
                  }}
                  className="flex items-center justify-between p-3 rounded-lg hover:bg-blue-600/20 cursor-pointer transition-colors"
                >
                  <div>
                    <div className="text-sm font-bold text-zinc-100">{item.itemName}</div>
                    <div className="flex items-center gap-3 text-xs text-zinc-400 mt-0.5">
                      <span className="font-mono text-zinc-500">{item.barcode}</span>
                      <span>•</span>
                      <span className="text-blue-400 font-semibold">{item.supplier}</span>
                      <span>•</span>
                      <span>{item.department}</span>
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-base font-black text-yellow-300">₱ {item.retailPrice.toFixed(2)}</div>
                    <div className="text-xs text-zinc-500">WSale: ₱{item.wholesalePrice.toFixed(2)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 4: SUSPENDED CARTS QUEUE (F3)
      ====================================================================== */}
      {showSuspendModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4 print:hidden">
          <div className="w-full max-w-md rounded-2xl border border-zinc-700 bg-zinc-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <PlayCircle className="h-5 w-5 text-emerald-400" />
                <h3 className="text-base font-bold text-white uppercase tracking-wider">Resume Suspended Cart (F3)</h3>
              </div>
              <button
                onClick={() => setShowSuspendModal(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="my-4 space-y-2 max-h-80 overflow-y-auto">
              {suspendedCarts.length === 0 ? (
                <div className="py-8 text-center text-xs text-zinc-500">No suspended carts in queue.</div>
              ) : (
                suspendedCarts.map(susp => (
                  <div
                    key={susp.id}
                    onClick={() => handleResumeCart(susp)}
                    className="flex items-center justify-between p-3 rounded-xl border border-zinc-800 bg-zinc-950 hover:border-emerald-500/60 cursor-pointer transition-all"
                  >
                    <div>
                      <div className="text-sm font-bold text-zinc-200">{susp.label}</div>
                      <div className="text-xs text-zinc-500">{susp.timestamp} • Mode: {susp.pricingMode}</div>
                    </div>
                    <ChevronRight className="h-5 w-5 text-emerald-400" />
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 5: THERMAL RECEIPT SLIP PREVIEW
      ====================================================================== */}
      {showReceiptModal && lastCompletedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4">
          <div className="flex flex-col items-center">
            {/* 58mm / 80mm POS Thermal Slip */}
            <div
              id="printable-receipt"
              className="w-80 rounded-lg bg-white p-6 font-mono text-xs text-black shadow-2xl"
            >
              <div className="text-center font-bold text-sm tracking-widest uppercase">PASARABU</div>
              <div className="text-center text-[10px] text-zinc-600">House of Pasalubong</div>
              <div className="text-center text-[10px] text-zinc-600 mt-1">Tagaytay - Santa Rosa Rd.</div>
              <div className="text-center text-[10px] text-zinc-600">VAT REG TIN: 123-456-789-000</div>
              <div className="text-center text-[10px] text-zinc-600">MIN: 20261028-001</div>

              <div className="my-2 border-b border-dashed border-zinc-400"></div>

              <div className="flex justify-between text-[10px]">
                <span>SI#: {lastCompletedOrder.transNo}</span>
                <span>{lastCompletedOrder.date}</span>
              </div>
              <div className="flex justify-between text-[10px]">
                <span>Cashier: {lastCompletedOrder.cashier}</span>
                <span>{lastCompletedOrder.time}</span>
              </div>
              <div className="text-[10px]">Cust: {lastCompletedOrder.customer}</div>

              <div className="my-2 border-b border-dashed border-zinc-400"></div>

              {/* Items List */}
              <div className="space-y-1">
                {lastCompletedOrder.items.map((it: CartLine, i: number) => (
                  <div key={i}>
                    <div className="font-bold truncate">{it.description}</div>
                    <div className="flex justify-between text-[10px] text-zinc-700">
                      <span>{it.qty} {it.uom} @ P{it.unitPrice.toFixed(2)}</span>
                      <span>P{it.amount.toFixed(2)}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="my-2 border-b border-dashed border-zinc-400"></div>

              <div className="space-y-0.5 text-[11px]">
                <div className="flex justify-between font-bold">
                  <span>SUBTOTAL:</span>
                  <span>P{lastCompletedOrder.subtotal.toFixed(2)}</span>
                </div>
                {lastCompletedOrder.discountAmount > 0 && (
                  <div className="flex justify-between text-red-600">
                    <span>DISCOUNT (SC/PWD):</span>
                    <span>-P{lastCompletedOrder.discountAmount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-sm border-t border-black pt-1">
                  <span>TOTAL DUE:</span>
                  <span>P{lastCompletedOrder.totalDue.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Tendered ({lastCompletedOrder.paymentMethod}):</span>
                  <span>P{lastCompletedOrder.amountTendered.toFixed(2)}</span>
                </div>
                {lastCompletedOrder.paymentRefNo && (
                  <div className="flex justify-between text-[10px] text-zinc-600">
                    <span>Ref / Appr #:</span>
                    <span>{lastCompletedOrder.paymentRefNo}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold">
                  <span>CHANGE:</span>
                  <span>P{lastCompletedOrder.changeDue.toFixed(2)}</span>
                </div>
              </div>

              <div className="my-2 border-b border-dashed border-zinc-400"></div>

              {/* Tax Details */}
              <div className="text-[9px] text-zinc-600 space-y-0.5">
                <div className="flex justify-between">
                  <span>VATable Sales:</span>
                  <span>P{lastCompletedOrder.vatableSales.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>VAT-Exempt Sales:</span>
                  <span>P{lastCompletedOrder.vatExemptSales.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>VAT Amount (12%):</span>
                  <span>P{lastCompletedOrder.vatAmount.toFixed(2)}</span>
                </div>
              </div>

              <div className="my-3 text-center text-[10px] font-bold">
                THANK YOU FOR YOUR PATRONAGE!
                <div className="text-[8px] font-normal text-zinc-500">THIS SERVES AS AN OFFICIAL SALES INVOICE</div>
              </div>
            </div>

            {/* Modal Actions */}
            <div id="receipt-modal-actions" className="mt-4 flex gap-3">
              <button
                type="button"
                onClick={handlePrintThermalSlip}
                className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-bold text-white shadow-lg hover:bg-blue-500 cursor-pointer transition-all active:scale-95"
              >
                <Printer className="h-4 w-4" />
                <span>Print Thermal Slip</span>
              </button>
              <button
                type="button"
                onClick={() => setShowReceiptModal(false)}
                className="rounded-xl border border-zinc-700 bg-zinc-800 px-5 py-2 text-xs font-bold text-zinc-300 hover:bg-zinc-700 cursor-pointer transition-all active:scale-95"
              >
                Done (Next Customer)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 6: X-READING (SHIFT AUDIT - F12)
      ====================================================================== */}
      {showXReadingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4 print:hidden">
          <div className="w-full max-w-md rounded-2xl border border-zinc-700 bg-zinc-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-yellow-400" />
                <h3 className="text-base font-bold text-white uppercase tracking-wider">Cashier X-Reading (F12)</h3>
              </div>
              <button
                onClick={() => setShowXReadingModal(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="my-4 space-y-2 text-xs font-mono">
              <div className="flex justify-between border-b border-zinc-800 pb-1">
                <span className="text-zinc-500">Terminal:</span>
                <span className="font-bold text-zinc-200">COUNTER-1</span>
              </div>
              <div className="flex justify-between border-b border-zinc-800 pb-1">
                <span className="text-zinc-500">Cashier:</span>
                <span className="font-bold text-zinc-200">{cashierName}</span>
              </div>
              <div className="flex justify-between border-b border-zinc-800 pb-1">
                <span className="text-zinc-500">Shift Started:</span>
                <span className="text-zinc-300">{currentDate} 08:00 AM</span>
              </div>
              <div className="flex justify-between border-b border-zinc-800 pb-1">
                <span className="text-zinc-500">Opening Fund Float:</span>
                <span className="font-bold text-emerald-400">₱ 2,000.00</span>
              </div>
              <div className="flex justify-between border-b border-zinc-800 pb-1">
                <span className="text-zinc-500">Gross Cash Sales:</span>
                <span className="font-bold text-yellow-300">₱ 18,450.00</span>
              </div>
              <div className="flex justify-between border-b border-zinc-800 pb-1">
                <span className="text-zinc-500">GCash / Maya Sales:</span>
                <span className="font-bold text-blue-400">₱ 6,210.00</span>
              </div>
              <div className="flex justify-between border-b border-zinc-800 pb-1">
                <span className="text-zinc-500">SC/PWD Discounts Total:</span>
                <span className="font-bold text-rose-400">-₱ 1,420.00</span>
              </div>
              <div className="flex justify-between border-t border-zinc-700 pt-2 font-bold text-sm">
                <span className="text-zinc-200">EXPECTED DRAWER CASH:</span>
                <span className="text-emerald-400">₱ 20,450.00</span>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => {
                  alert('X-Reading slip printed to receipt printer.');
                  setShowXReadingModal(false);
                }}
                className="flex-1 rounded-xl bg-blue-600 py-2.5 text-xs font-bold text-white hover:bg-blue-500"
              >
                Print X-Reading Slip
              </button>
              <button
                onClick={() => setShowXReadingModal(false)}
                className="rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-xs font-bold text-zinc-300 hover:bg-zinc-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
