'use client';

import { AccountMenu, useAccount } from '../components/AccountContext';
import { NotificationBell } from '../components/NotificationBell';
import { NotificationPopupStack } from '../components/NotificationPopupStack';
import { useOperations } from '../components/OperationsContext';
import { specialDiscount, cents } from '../lib/reporting';
import { PrintReportButton } from '../components/reports/PrintReportButton';
import { ZReadingReport } from '../components/reports/ZReadingReport';
import { OpeningFundModal, ShiftXReadingModal } from './ShiftXReadingModal';
import { VoidSettledModal } from './VoidSettledModal';
import type { DenominationCounts, ShiftStatePayload, ShiftSummaryRecord } from '../lib/shift-types';
import {
  computeEndingBalance,
  formatStockWithPacks,
  getPackSellingPrice,
  hasPackConversion,
  type BranchInfo
} from '../lib/pasarabu-data';
import { productEligibleForBranch } from '../lib/supplier-formatting';
import { Button } from '@/components/ui/button';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
  Barcode,
  Search,
  Users,
  PauseCircle,
  PlayCircle,
  Trash2,
  Percent,
  DollarSign,
  Printer,
  X,
  CreditCard,
  Smartphone,
  ChevronRight,
  ArrowLeft,
  AlertTriangle,
  Receipt,
  Tag,
  ShieldCheck,
  Sun,
  Moon,
  Minus,
  Plus,
  Building2,
  CheckCircle2
} from 'lucide-react';

interface CatalogItem {
  id: string;
  barcode: string;
  itemCode: string;
  itemName: string;
  uom: string;
  restockUom?: string;
  qtyPerBox: number;
  supplier: string;
  retailPrice: number;
  wholesalePrice: number;
  packPrice?: number;
  unitCost: number;
  isSeniorEligible: boolean;
  department: string;
  stock: number;
}

interface CartLine {
  id: string;
  catalogId: string;
  qty: number;
  uom: string;
  baseUom?: string;
  restockUom?: string;
  packSize?: number;
  soldUnit?: 'UNIT' | 'PACK';
  barcode: string;
  description: string;
  unitCost: number;
  unitPrice: number;
  originalUnitPrice?: number;
  isPriceOverridden?: boolean;
  priceOverrideReason?: string;
  isVatExempt?: boolean;
  amount: number;
  isSeniorEligible: boolean;
}

interface SuspendedCart {
  id: string;
  label: string;
  timestamp: string;
  items: CartLine[];
  pricingMode: 'RETAIL' | 'WHOLESALE';
  specialDiscount?: { kind: 'PESO' | 'PERCENT'; value: number } | null;
  seniorInfo?: { idNo: string; name: string; kind: 'PESO' | 'PERCENT'; value: number } | null;
}

const formatPeso = (amount: number) =>
  `₱${amount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function CounterRegisterPage() {
  const [cart, setCart] = useState<CartLine[]>([]);
  const [selectedLineIndex, setSelectedLineIndex] = useState<number>(0);
  const [barcodeInput, setBarcodeInput] = useState<string>('');
  const [pricingMode, setPricingMode] = useState<'RETAIL' | 'WHOLESALE'>('RETAIL');
  const [customerName, setCustomerName] = useState<string>('Walk-in customer');
  const account = useAccount();
  const cashierName = account.username;
  const {
    branches,
    selectedBranchId,
    suppliers,
    products,
    invoices,
    setInvoices,
    submitOrder,
    refreshOperations,
    notifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead
  } = useOperations();
  const [submittingSale, setSubmittingSale] = useState(false);
  const currentBranch: BranchInfo = branches.find((branch) => branch.id === selectedBranchId) ??
    branches[0] ?? {
      id: '',
      code: 'BRANCH',
      name: 'Loading branch…',
      shortName: 'Loading…',
      address: '',
      tinNo: '',
      minNo: '',
      permitNo: '',
      shiftNo: '',
      registerNo: 'COUNTER-01'
    };

  const catalog: CatalogItem[] = useMemo(() => {
    const supplierById = new Map(suppliers.map((s) => [s.id, s]));
    const supplierByCode = new Map(suppliers.map((s) => [s.code, s]));
    return products
      .filter((product) => {
        if (!product.isActive) return false;
        const sup =
          (product.supplierId ? supplierById.get(product.supplierId) : undefined) ??
          supplierByCode.get(product.supplierCode);
        return productEligibleForBranch(product, sup, currentBranch.id);
      })
      .map((product) => ({
        ...product,
        supplier: product.supplierName,
        stock: computeEndingBalance(product)
      }))
      .sort((a, b) => {
        if (a.stock > 0 && b.stock <= 0) return -1;
        if (b.stock > 0 && a.stock <= 0) return 1;
        return a.itemName.localeCompare(b.itemName);
      });
  }, [products, suppliers, currentBranch.id]);

  const transNo = String(Math.max(0, ...invoices.map((sale) => Number(sale.transNumber) || 0)) + 1).padStart(12, '0');
  const [specialOffer, setSpecialOffer] = useState<{ kind: 'PESO' | 'PERCENT'; value: number } | null>(null);
  const [showSpecialDiscount, setShowSpecialDiscount] = useState(false);
  const [discountKind, setDiscountKind] = useState<'PESO' | 'PERCENT'>('PESO');
  const [discountValue, setDiscountValue] = useState('');
  const [discountError, setDiscountError] = useState('');
  const [showVoid, setShowVoid] = useState(false);
  const [voidPassword, setVoidPassword] = useState('');
  const [voidReason, setVoidReason] = useState('');
  const [voidError, setVoidError] = useState('');
  const [approvingVoid, setApprovingVoid] = useState(false);
  const [showZReading, setShowZReading] = useState(false);
  const [currentTime, setCurrentTime] = useState<string>('');
  const [currentDate, setCurrentDate] = useState<string>('');

  // Modals
  const [showTenderModal, setShowTenderModal] = useState<boolean>(false);
  const [showSearchModal, setShowSearchModal] = useState<boolean>(false);
  const [showSeniorModal, setShowSeniorModal] = useState<boolean>(false);
  const [showSuspendModal, setShowSuspendModal] = useState<boolean>(false);
  const [showXReadingModal, setShowXReadingModal] = useState<boolean>(false);
  const [showReceiptModal, setShowReceiptModal] = useState<boolean>(false);
  const [showCustomerModal, setShowCustomerModal] = useState<boolean>(false);
  const [customerDraft, setCustomerDraft] = useState<string>('');
  const [showCashInModal, setShowCashInModal] = useState<boolean>(false);
  const [cashInDraft, setCashInDraft] = useState<string>('1000');
  const [posNotice, setPosNotice] = useState<string | null>(null);

  // Shift (Opening Fund / Closing Fund / X-Reading) State
  const [shiftState, setShiftState] = useState<ShiftStatePayload | null>(null);
  const [shiftLoaded, setShiftLoaded] = useState<boolean>(false);
  const [showOpeningFundModal, setShowOpeningFundModal] = useState<boolean>(false);

  // Settled Void & Void Summary Modal State
  const [showVoidSettledModal, setShowVoidSettledModal] = useState<boolean>(false);
  const [voidSettledInitialTab, setVoidSettledInitialTab] = useState<'void' | 'summary'>('void');

  // Price Override & VAT / Non-VAT Override State (Supervisor-gated)
  const [isVatExemptOverride, setIsVatExemptOverride] = useState<boolean>(false);
  const [vatOverrideReason, setVatOverrideReason] = useState<string>('');
  const [overrideSupervisorPassword, setOverrideSupervisorPassword] = useState<string>('');
  const [priceOverrideLineIdx, setPriceOverrideLineIdx] = useState<number | null>(null);
  const [priceOverrideDraft, setPriceOverrideDraft] = useState<string>('');
  const [priceOverrideReasonDraft, setPriceOverrideReasonDraft] = useState<string>('');
  const [priceOverridePassword, setPriceOverridePassword] = useState<string>('');
  const [priceOverrideError, setPriceOverrideError] = useState<string>('');
  const [approvingPriceOverride, setApprovingPriceOverride] = useState<boolean>(false);

  const [vatModalTarget, setVatModalTarget] = useState<'ORDER' | number | null>(null);
  const [vatReasonDraft, setVatReasonDraft] = useState<string>('');
  const [vatPasswordDraft, setVatPasswordDraft] = useState<string>('');
  const [vatOverrideError, setVatOverrideError] = useState<string>('');
  const [approvingVatOverride, setApprovingVatOverride] = useState<boolean>(false);

  const refreshShiftState = useCallback(async () => {
    if (!currentBranch.id) return;
    try {
      const res = await fetch(
        `/api/operations/shifts?branchId=${encodeURIComponent(currentBranch.id)}`,
        { credentials: 'same-origin' }
      );
      if (res.ok) {
        const data = (await res.json()) as ShiftStatePayload;
        setShiftState(data);
        if (!data.currentShift && account.role === 'CASHIER') {
          setShowOpeningFundModal(true);
        }
      }
    } catch {
      // ignore transient errors
    } finally {
      setShiftLoaded(true);
    }
  }, [currentBranch.id, account.role]);

  useEffect(() => {
    void refreshShiftState();
  }, [refreshShiftState]);

  const handleOpenShift = async (payload: {
    openingFund: number;
    denominations?: DenominationCounts;
  }) => {
    const res = await fetch('/api/operations/shifts/open', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        branchId: currentBranch.id,
        registerNo: currentBranch.registerNo,
        ...payload
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to open shift.');
    setShowOpeningFundModal(false);
    setPosNotice(`Shift opened with Opening Fund ${formatPeso(payload.openingFund)}.`);
    await refreshShiftState();
  };

  const handleRecordCashMovement = async (payload: {
    type: 'CASH_IN' | 'CASH_OUT';
    amount: number;
    reason: string;
  }) => {
    const res = await fetch('/api/operations/shifts/cash-movement', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        branchId: currentBranch.id,
        ...payload
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to record cash movement.');
    setPosNotice(
      `${payload.type === 'CASH_IN' ? 'Cash In' : 'Cash Out'} ${formatPeso(payload.amount)} recorded.`
    );
    await refreshShiftState();
  };

  const handlePostXReading = async (payload: {
    denominations: DenominationCounts;
    actualCashCount: number;
    notes?: string;
  }): Promise<ShiftSummaryRecord> => {
    const res = await fetch('/api/operations/shifts/close', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        branchId: currentBranch.id,
        ...payload
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to post X-Reading.');
    setPosNotice(`X-Reading #${data.shift.xReadingNo} posted and shift closed.`);
    await refreshShiftState();
    return data.shift as ShiftSummaryRecord;
  };

  const handleConfirmPriceOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (priceOverrideLineIdx == null) return;
    const line = cart[priceOverrideLineIdx];
    if (!line) return;
    const nextPrice = Number(priceOverrideDraft);
    if (!Number.isFinite(nextPrice) || nextPrice <= 0) {
      setPriceOverrideError('Enter a valid price greater than zero.');
      return;
    }
    if (!priceOverrideReasonDraft.trim()) {
      setPriceOverrideError('Enter a reason for the price override.');
      return;
    }
    setPriceOverrideError('');
    setApprovingPriceOverride(true);
    try {
      const res = await fetch('/api/supervisor-approval', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password: priceOverridePassword })
      });
      const data = await res.json();
      if (!res.ok || !data.approved) {
        throw new Error(data.error || 'Supervisor password rejected.');
      }
      setOverrideSupervisorPassword(priceOverridePassword);
      setCart((prev) =>
        prev.map((item, idx) =>
          idx === priceOverrideLineIdx
            ? {
                ...item,
                originalUnitPrice: item.originalUnitPrice ?? item.unitPrice,
                unitPrice: Math.round(nextPrice * 100) / 100,
                isPriceOverridden: true,
                priceOverrideReason: priceOverrideReasonDraft.trim(),
                amount: Math.round(nextPrice * item.qty * 100) / 100
              }
            : item
        )
      );
      setPosNotice(`Price overridden on ${line.description} to ${formatPeso(nextPrice)}.`);
      setPriceOverrideLineIdx(null);
      setPriceOverridePassword('');
      setPriceOverrideReasonDraft('');
    } catch (err) {
      setPriceOverrideError(err instanceof Error ? err.message : 'Unable to approve price override.');
    } finally {
      setApprovingPriceOverride(false);
    }
  };

  const handleConfirmVatOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (vatModalTarget === null) return;
    const isRemoving =
      vatModalTarget === 'ORDER'
        ? !isVatExemptOverride
        : !cart[vatModalTarget]?.isVatExempt;

    if (isRemoving && !vatReasonDraft.trim()) {
      setVatOverrideError('Enter a reason for removing VAT (Non-VAT override).');
      return;
    }
    setVatOverrideError('');
    setApprovingVatOverride(true);
    try {
      if (isRemoving) {
        const res = await fetch('/api/supervisor-approval', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ password: vatPasswordDraft })
        });
        const data = await res.json();
        if (!res.ok || !data.approved) {
          throw new Error(data.error || 'Supervisor password rejected.');
        }
        setOverrideSupervisorPassword(vatPasswordDraft);
      }

      if (vatModalTarget === 'ORDER') {
        setIsVatExemptOverride(isRemoving);
        setVatOverrideReason(isRemoving ? vatReasonDraft.trim() : '');
        setPosNotice(isRemoving ? 'Whole transaction switched to Non-VAT (VAT removed).' : '12% VAT restored on transaction.');
      } else {
        setCart((prev) =>
          prev.map((item, idx) =>
            idx === vatModalTarget ? { ...item, isVatExempt: isRemoving } : item
          )
        );
        setPosNotice(
          isRemoving
            ? `VAT removed on ${cart[vatModalTarget]?.description}.`
            : `12% VAT restored on ${cart[vatModalTarget]?.description}.`
        );
      }
      setVatModalTarget(null);
      setVatPasswordDraft('');
      setVatReasonDraft('');
    } catch (err) {
      setVatOverrideError(err instanceof Error ? err.message : 'Unable to approve VAT override.');
    } finally {
      setApprovingVatOverride(false);
    }
  };

  // Senior / PWD Discount Info
  const [seniorInfo, setSeniorInfo] = useState<{
    idNo: string;
    name: string;
    kind: 'PESO' | 'PERCENT';
    value: number;
  } | null>(null);
  const [seniorIdInput, setSeniorIdInput] = useState('');
  const [seniorNameInput, setSeniorNameInput] = useState('');
  const [seniorKind, setSeniorKind] = useState<'PESO' | 'PERCENT'>('PERCENT');
  const [seniorAmountInput, setSeniorAmountInput] = useState('');
  const [seniorError, setSeniorError] = useState('');

  // Tender Inputs
  const [tenderCash, setTenderCash] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'GCASH' | 'MAYA' | 'CARD'>('CASH');
  const [paymentRefNo, setPaymentRefNo] = useState<string>('');
  const [tenderError, setTenderError] = useState<string>('');
  const [lastCompletedOrder, setLastCompletedOrder] = useState<any>(null);

  // Suspended Carts Queue
  const [suspendedCarts, setSuspendedCarts] = useState<SuspendedCart[]>([]);

  // Search Filter & Theme
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showOutOfStockInSearch, setShowOutOfStockInSearch] = useState<boolean>(false);
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>('light');

  const barcodeInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const saved = window.localStorage.getItem('pasarabu-theme');
    if (saved === 'dark' || saved === 'light') {
      setThemeMode(saved);
    }
  }, []);

  useEffect(() => {
    if (!posNotice) return;
    const timer = setTimeout(() => setPosNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [posNotice]);

  const handleToggleTheme = () => {
    setThemeMode((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      window.localStorage.setItem('pasarabu-theme', next);
      return next;
    });
  };

  // Clock Ticker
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

  // Isolated Thermal Receipt Print Handler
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
    @page { size: auto; margin: 0; }
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%; height: 100%; min-height: 100vh; margin: 0; padding: 0;
      display: flex; flex-direction: column; justify-content: center; align-items: center;
      background: #ffffff; color: #000000;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 11px; line-height: 1.35;
    }
    .receipt-container { width: 76mm; max-width: 76mm; margin: auto; padding: 6mm 3mm; background: #ffffff; }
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
  <div class="receipt-container">${receiptEl.innerHTML}</div>
</body>
</html>`);
    doc.close();

    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    }, 150);
  };

  // Audio Beep Emulator
  const playBeep = (freq = 900, duration = 0.08) => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch {
      // silent fallback
    }
  };

  // Calculations (supports whole-transaction and per-item Non-VAT override)
  const { subtotal, vatableLineGross, vatExemptLineGross } = useMemo(() => {
    let subCents = 0;
    let vatGrossCents = 0;
    let exemptGrossCents = 0;
    for (const item of cart) {
      const lineExempt = isVatExemptOverride || Boolean(item.isVatExempt);
      const effUnitCents =
        lineExempt && !seniorInfo
          ? Math.round(cents(item.unitPrice) / 1.12)
          : cents(item.unitPrice);
      const lineCents = Math.round(effUnitCents * item.qty);
      subCents += lineCents;
      if (lineExempt) exemptGrossCents += lineCents;
      else vatGrossCents += lineCents;
    }
    return {
      subtotal: subCents / 100,
      vatableLineGross: vatGrossCents / 100,
      vatExemptLineGross: exemptGrossCents / 100
    };
  }, [cart, isVatExemptOverride, seniorInfo]);

  const { discountAmount, vatableSales, vatExemptSales, vatAmount, totalDue } = useMemo(() => {
    if (!seniorInfo) {
      const offer = specialOffer
        ? specialDiscount(
            subtotal,
            specialOffer.kind,
            specialOffer.kind === 'PESO' ? Math.min(specialOffer.value, subtotal) : specialOffer.value
          )
        : 0;
      const payable = (cents(subtotal) - cents(offer)) / 100;
      if (isVatExemptOverride) {
        return {
          discountAmount: offer,
          vatableSales: 0,
          vatExemptSales: payable,
          vatAmount: 0,
          totalDue: payable
        };
      }
      if (vatExemptLineGross > 0 && subtotal > 0) {
        const exemptPortion = Math.round((vatExemptLineGross / subtotal) * cents(payable)) / 100;
        const vatableGrossPortion = Math.max(0, (cents(payable) - cents(exemptPortion)) / 100);
        const vatable = Math.round((vatableGrossPortion / 1.12) * 100) / 100;
        const vat = (cents(vatableGrossPortion) - cents(vatable)) / 100;
        return {
          discountAmount: offer,
          vatableSales: vatable,
          vatExemptSales: exemptPortion,
          vatAmount: vat,
          totalDue: payable
        };
      }
      const vatable = Math.round((payable / 1.12) * 100) / 100;
      const vat = (cents(payable) - cents(vatable)) / 100;
      return {
        discountAmount: offer,
        vatableSales: vatable,
        vatExemptSales: 0,
        vatAmount: vat,
        totalDue: payable
      };
    }

    const scDiscount = specialDiscount(
      subtotal,
      seniorInfo.kind,
      seniorInfo.kind === 'PESO' ? Math.min(seniorInfo.value, subtotal) : seniorInfo.value
    );
    const payable = Math.max(0, (cents(subtotal) - cents(scDiscount)) / 100);

    return {
      discountAmount: scDiscount,
      vatableSales: 0,
      vatExemptSales: payable,
      vatAmount: 0,
      totalDue: payable
    };
  }, [subtotal, vatableLineGross, vatExemptLineGross, seniorInfo, specialOffer, isVatExemptOverride]);

  const wholesaleSavings = useMemo(() => {
    if (pricingMode !== 'WHOLESALE') return 0;
    return cart.reduce((acc, line) => {
      const cat = catalog.find((c) => c.id === line.catalogId);
      if (!cat) return acc;
      const diff = (cat.retailPrice - cat.wholesalePrice) * line.qty;
      return acc + (diff > 0 ? diff : 0);
    }, 0);
  }, [cart, catalog, pricingMode]);

  const changeDue = useMemo(() => {
    const cash = parseFloat(tenderCash) || 0;
    return Math.max(0, cash - totalDue);
  }, [tenderCash, totalDue]);

  // Barcode Add / Scan Handler
  const handleAddBarcode = (code: string) => {
    const cleaned = code.trim();
    if (!cleaned) return;

    const match = catalog.find(
      (p) => p.barcode === cleaned || p.itemCode.toLowerCase() === cleaned.toLowerCase()
    );

    if (match) {
      playBeep(1200, 0.09);
      const supportsPack = hasPackConversion(match);
      const defaultSoldUnit: 'UNIT' | 'PACK' =
        supportsPack && pricingMode === 'WHOLESALE' && match.stock >= match.qtyPerBox ? 'PACK' : 'UNIT';
      const priceToUse =
        defaultSoldUnit === 'PACK'
          ? getPackSellingPrice(match)
          : pricingMode === 'WHOLESALE'
            ? match.wholesalePrice
            : match.retailPrice;
      const unitLabel =
        defaultSoldUnit === 'PACK'
          ? `${match.restockUom || 'pack'} (${match.qtyPerBox} ${match.uom})`
          : match.uom;

      setCart((prev) => {
        const existingIdx = prev.findIndex(
          (item) => item.catalogId === match.id && (item.soldUnit ?? 'UNIT') === defaultSoldUnit
        );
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
        }
        const newLine: CartLine = {
          id: `line-${Date.now()}-${Math.random()}`,
          catalogId: match.id,
          qty: 1,
          uom: unitLabel,
          baseUom: match.uom,
          restockUom: match.restockUom,
          packSize: match.qtyPerBox,
          soldUnit: defaultSoldUnit,
          barcode: match.barcode,
          description: match.itemName,
          unitCost:
            defaultSoldUnit === 'PACK' ? match.unitCost * match.qtyPerBox : match.unitCost,
          unitPrice: priceToUse,
          amount: priceToUse,
          isSeniorEligible: match.isSeniorEligible
        };
        setSelectedLineIndex(prev.length);
        return [...prev, newLine];
      });
      setBarcodeInput('');
    } else {
      playBeep(400, 0.2);
      setPosNotice(`Barcode "${cleaned}" not found. Press F4 to search by name.`);
    }
  };

  // Switch a cart line between single unit (pcs) and full pack/box
  const handleToggleCartLineUnit = (idx: number, nextUnit: 'UNIT' | 'PACK') => {
    setCart((prev) => {
      const target = prev[idx];
      if (!target) return prev;
      if ((target.soldUnit ?? 'UNIT') === nextUnit) return prev;
      const cat = catalog.find((c) => c.id === target.catalogId);
      if (!cat || !hasPackConversion(cat)) return prev;

      const neededBaseUnits = nextUnit === 'PACK' ? target.qty * cat.qtyPerBox : target.qty;
      if (neededBaseUnits > cat.stock) {
        setPosNotice(
          `Not enough stock for ${target.qty} ${cat.restockUom} (need ${neededBaseUnits} ${cat.uom}, available: ${formatStockWithPacks(cat.stock, cat.uom, cat.restockUom, cat.qtyPerBox)}).`
        );
        playBeep(400, 0.16);
        return prev;
      }

      const nextPrice =
        nextUnit === 'PACK'
          ? getPackSellingPrice(cat)
          : pricingMode === 'WHOLESALE'
            ? cat.wholesalePrice
            : cat.retailPrice;
      const nextUom =
        nextUnit === 'PACK'
          ? `${cat.restockUom || 'pack'} (${cat.qtyPerBox} ${cat.uom})`
          : cat.uom;
      const nextCost = nextUnit === 'PACK' ? cat.unitCost * cat.qtyPerBox : cat.unitCost;

      playBeep(820, 0.05);
      const updated = [...prev];
      updated[idx] = {
        ...target,
        soldUnit: nextUnit,
        uom: nextUom,
        unitPrice: nextPrice,
        unitCost: nextCost,
        originalUnitPrice: undefined,
        isPriceOverridden: false,
        priceOverrideReason: undefined,
        amount: target.qty * nextPrice
      };
      return updated;
    });
  };

  // Switch pricing mode
  const setModeAndRecalculate = (nextMode: 'RETAIL' | 'WHOLESALE') => {
    if (nextMode === pricingMode) return;
    setPricingMode(nextMode);
    playBeep(700, 0.05);
    setCart((prev) =>
      prev.map((item) => {
        if (item.soldUnit === 'PACK' || item.isPriceOverridden) return item;
        const cat = catalog.find((c) => c.id === item.catalogId);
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

  const togglePricingMode = () => {
    setModeAndRecalculate(pricingMode === 'RETAIL' ? 'WHOLESALE' : 'RETAIL');
  };

  // Global Keyboard Shortcuts & Hardware Scanner Engine
  useEffect(() => {
    let fastBuffer = '';
    let lastKeyTime = Date.now();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (showVoid || showSpecialDiscount || showSeniorModal || showCustomerModal || showCashInModal) {
        if (e.key === 'Escape' && !approvingVoid) {
          setShowVoid(false);
          setShowSpecialDiscount(false);
          setShowSeniorModal(false);
          setShowCustomerModal(false);
          setShowCashInModal(false);
          setVoidPassword('');
        }
        return;
      }
      const now = Date.now();
      const diff = now - lastKeyTime;
      lastKeyTime = now;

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

      if (e.key === 'Escape') {
        e.preventDefault();
        setShowTenderModal(false);
        setShowSearchModal(false);
        setShowSeniorModal(false);
        setShowSuspendModal(false);
        setShowXReadingModal(false);
        setShowZReading(false);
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
          setTenderError('');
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
  }, [cart, pricingMode, selectedLineIndex, showVoid, showSpecialDiscount, showSeniorModal, showCustomerModal, showCashInModal, approvingVoid]);

  const handleNumpadPress = (char: string) => {
    playBeep(850, 0.04);
    if (showTenderModal) {
      if (char === 'C') setTenderCash('');
      else setTenderCash((prev) => prev + char);
      return;
    }

    if (char === 'C') {
      setBarcodeInput('');
    } else {
      setBarcodeInput((prev) => prev + char);
      barcodeInputRef.current?.focus();
    }
  };

  const handleDeleteSelectedLine = () => {
    if (cart.length === 0) return;
    playBeep(500, 0.09);
    setCart((prev) => {
      const next = prev.filter((_, idx) => idx !== selectedLineIndex);
      setSelectedLineIndex(Math.max(0, selectedLineIndex - 1));
      return next;
    });
  };

  const handleRemoveLineAt = (idx: number) => {
    playBeep(500, 0.08);
    setCart((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      setSelectedLineIndex((curr) => Math.max(0, Math.min(curr, next.length - 1)));
      return next;
    });
  };

  const handleAdjustLineQty = (idx: number, delta: number) => {
    playBeep(760, 0.04);
    setCart((prev) => {
      const target = prev[idx];
      if (!target) return prev;
      const nextQty = target.qty + delta;
      if (nextQty <= 0) {
        return prev.filter((_, i) => i !== idx);
      }
      return prev.map((line, i) =>
        i === idx ? { ...line, qty: nextQty, amount: nextQty * line.unitPrice } : line
      );
    });
    setSelectedLineIndex(idx);
  };

  const handleEditQtyPrompt = () => {
    if (cart.length === 0) return;
    const target = cart[selectedLineIndex];
    if (!target) return;
    const raw = prompt(`Enter quantity for ${target.description}:`, target.qty.toString());
    if (raw === null) return;
    const parsed = parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setPosNotice('Enter a whole number quantity greater than zero.');
      return;
    }
    setCart((prev) => {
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
      setPosNotice('Add an item first before holding a sale.');
      return;
    }
    playBeep(600, 0.12);
    const newSuspended: SuspendedCart = {
      id: `susp-${Date.now()}`,
      label: `${customerName} (${cart.length} ${cart.length === 1 ? 'item' : 'items'})`,
      timestamp: new Date().toLocaleTimeString(),
      items: cart,
      pricingMode,
      specialDiscount: specialOffer,
      seniorInfo
    };
    setSuspendedCarts((prev) => [newSuspended, ...prev]);
    setCart([]);
    setSeniorInfo(null);
    setSpecialOffer(null);
    setCustomerName('Walk-in customer');
    setPosNotice('Sale placed on hold. Press F3 or Resume sale anytime.');
  };

  const handleResumeCart = (susp: SuspendedCart) => {
    if (cart.length > 0) {
      if (!confirm('Current cart has items. Replace with this held sale?')) return;
    }
    playBeep(1100, 0.08);
    setCart(susp.items);
    setPricingMode(susp.pricingMode);
    setSpecialOffer(susp.specialDiscount ?? null);
    setSeniorInfo(susp.seniorInfo ?? null);
    setSuspendedCarts((prev) => prev.filter((c) => c.id !== susp.id));
    setShowSuspendModal(false);
    setPosNotice('Held sale restored.');
  };

  function recordSale(status: 'COMPLETED' | 'VOIDED', tendered: number, reason?: string) {
    const date = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
    setInvoices((previous) => [
      {
        id: crypto.randomUUID(),
        branchId: selectedBranchId,
        siNumber: transNo,
        transNumber: transNo,
        createdAt: new Date().toISOString(),
        dateOnly: date,
        customerName,
        cashierName,
        pricingTier: pricingMode,
        paymentMethod: paymentMethod === 'CARD' ? 'CREDIT_CARD' : paymentMethod,
        paymentRef: paymentRefNo,
        grossAmount: subtotal,
        discountType: seniorInfo ? 'SENIOR' : specialOffer ? 'REGULAR' : 'NONE',
        discountAmount,
        scPwdId: seniorInfo?.idNo,
        vatableSales,
        vatExemptSales,
        vatAmount,
        netAmount: status === 'COMPLETED' ? totalDue : 0,
        amountTendered: tendered,
        changeAmount: status === 'COMPLETED' ? changeDue : 0,
        status,
        supervisorVoidBy: status === 'VOIDED' ? 'Supervisor password approval' : undefined,
        voidReason: reason,
        items: cart.map((item) => {
          const catalogItem = catalog.find((product) => product.id === item.catalogId)!;
          return {
            barcode: item.barcode,
            itemName: item.description,
            qty: item.qty,
            uom: item.uom,
            department: catalogItem.department,
            supplierName: catalogItem.supplier,
            unitPrice: item.unitPrice,
            unitCost: item.unitCost,
            lineTotal: item.amount
          };
        })
      },
      ...previous
    ]);
  }

  const handleCompleteTransaction = async () => {
    if (cart.length === 0 || submittingSale) return;
    const unavailable = cart.find((line) => {
      const product = products.find((item) => item.id === line.catalogId);
      return !product || line.qty > computeEndingBalance(product);
    });
    if (unavailable) {
      setTenderError(`Insufficient stock for ${unavailable.description}. Reduce quantity first.`);
      return;
    }
    const tendered = Number(tenderCash);
    if (!Number.isFinite(tendered) || cents(tendered) < cents(totalDue)) {
      setTenderError(`Received ${paymentMethod} amount is less than the total due.`);
      return;
    }

    setTenderError('');
    setSubmittingSale(true);
    try {
      const saved = await submitOrder({
        branchId: currentBranch.id,
        pricingTier: pricingMode,
        paymentMethod: paymentMethod === 'CARD' ? 'CREDIT_CARD' : paymentMethod,
        paymentRef: paymentRefNo.trim() || undefined,
        customerName,
        discountType: seniorInfo ? 'SENIOR' : specialOffer ? 'REGULAR' : 'NONE',
        discountAmount,
        scPwdId: seniorInfo?.idNo,
        amountTendered: tendered,
        isVatExemptOverride,
        vatOverrideReason: vatOverrideReason || undefined,
        supervisorPassword: overrideSupervisorPassword || undefined,
        items: cart.map((line) => ({
          productId: line.catalogId,
          qty: line.qty,
          soldUnit: line.soldUnit ?? 'UNIT',
          overrideUnitPrice: line.isPriceOverridden ? line.unitPrice : undefined,
          priceOverrideReason: line.priceOverrideReason,
          isVatExempt: Boolean(line.isVatExempt)
        }))
      });
      void refreshShiftState();

      playBeep(1400, 0.14);
      const orderData = {
        transNo: saved.orderNumber || transNo,
        date: currentDate,
        time: currentTime,
        cashier: cashierName,
        customer: customerName,
        pricingMode,
        items: [...cart],
        subtotal,
        discountAmount,
        seniorInfo,
        specialOffer,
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
      setSpecialOffer(null);
      setIsVatExemptOverride(false);
      setVatOverrideReason('');
      setOverrideSupervisorPassword('');
      setCustomerName('Walk-in customer');
    } catch (err) {
      playBeep(400, 0.2);
      setTenderError((err as Error).message || 'Could not save order to database.');
    } finally {
      setSubmittingSale(false);
    }
  };

  const totalItemsCount = cart.reduce((a, b) => a + b.qty, 0);

  return (
    <div
      className={`flex min-h-dvh lg:h-screen w-full flex-col lg:overflow-hidden bg-background text-foreground select-none print:h-auto print:w-auto print:overflow-visible print:bg-white print:text-black ${
        themeMode === 'light' ? 'pos-theme-light' : 'pos-theme-dark dark'
      }`}
    >
      {/* =====================================================================
          1. TOP REGISTER HEADER — Brand, Retail/Wholesale Mode Switch, Utilities
      ====================================================================== */}
      <header className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-4 py-2">
        {/* Left: Brand + Branch + Retail / Wholesale Segmented Switcher */}
        <div className="flex flex-wrap items-center gap-3">
          {account.role === 'CASHIER' ? (
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-700 text-sm font-bold text-white">
                P
              </span>
              <div className="hidden sm:block leading-none">
                <div className="text-sm font-bold tracking-tight text-foreground">PASARABU</div>
                <div className="mt-0.5 text-[11px] text-muted-foreground">{currentBranch.shortName}</div>
              </div>
            </div>
          ) : (
            <Link href="/" className="flex items-center gap-2 focus:outline-hidden" title="Back to Store Admin">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-700 text-sm font-bold text-white">
                P
              </span>
              <div className="hidden sm:block leading-none">
                <div className="text-sm font-bold tracking-tight text-foreground">PASARABU</div>
                <div className="mt-0.5 text-[11px] text-muted-foreground">{currentBranch.shortName}</div>
              </div>
            </Link>
          )}

          <span className="hidden sm:inline-block h-5 w-px bg-border" aria-hidden="true" />

          {/* Signature Retail <-> Wholesale Mode Switcher */}
          <div
            role="group"
            aria-label="Pricing mode"
            className="inline-flex items-center rounded-lg border border-border bg-secondary p-0.5"
          >
            <button
              type="button"
              onClick={() => setModeAndRecalculate('RETAIL')}
              aria-pressed={pricingMode === 'RETAIL'}
              className={`flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors cursor-pointer ${
                pricingMode === 'RETAIL'
                  ? 'bg-orange-700 text-white shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Tag className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retail</span>
            </button>
            <button
              type="button"
              onClick={() => setModeAndRecalculate('WHOLESALE')}
              aria-pressed={pricingMode === 'WHOLESALE'}
              className={`flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors cursor-pointer ${
                pricingMode === 'WHOLESALE'
                  ? 'bg-amber-700 text-white shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Wholesale</span>
            </button>
            <kbd className="pos-kbd mx-1.5 hidden sm:inline-flex" title="Shortcut: F11">
              F11
            </kbd>
          </div>

          {/* Active Discount Chips */}
          {seniorInfo && (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-600/30 bg-amber-50 dark:bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-900 dark:text-amber-300">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                SC/PWD: {seniorInfo.name} · {seniorInfo.kind === 'PESO' ? '₱' : ''}
                {seniorInfo.value}
                {seniorInfo.kind === 'PERCENT' ? '%' : ''}
              </span>
              <button
                type="button"
                onClick={() => setSeniorInfo(null)}
                aria-label="Remove Senior or PWD discount"
                className="ml-0.5 rounded p-0.5 hover:bg-amber-200/70 dark:hover:bg-amber-500/25 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}

          {specialOffer && (
            <div
              role="status"
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/30 bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-900 dark:text-emerald-300"
            >
              <Percent className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Special discount · {specialOffer.kind === 'PESO' ? '₱' : ''}
                {specialOffer.value}
                {specialOffer.kind === 'PERCENT' ? '%' : ''}
              </span>
              <button
                type="button"
                onClick={() => setSpecialOffer(null)}
                className="ml-1 underline hover:opacity-80 cursor-pointer"
              >
                Remove discount
              </button>
            </div>
          )}
        </div>

        {/* Right: Theme Switch, Store Admin (Admin/Manager), & Account Menu */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={`Switch to ${themeMode === 'light' ? 'Dark' : 'Light'} Mode`}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground hover:bg-accent transition-colors cursor-pointer"
          >
            {themeMode === 'light' ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                <span>Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
                <span>Dark</span>
              </>
            )}
          </button>

          {account.role !== 'CASHIER' && (
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-input bg-background px-3 text-xs font-semibold text-foreground hover:bg-accent transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Store admin</span>
            </Link>
          )}

          <NotificationBell
            notifications={notifications}
            unreadCount={unreadNotificationCount}
            onMarkRead={markNotificationRead}
            onMarkAllRead={markAllNotificationsRead}
          />

          <AccountMenu variant="header" />
        </div>
      </header>

      {/* =====================================================================
          2. MAIN WORKSPACE — Left Cart Ledger + Right Checkout Console
      ====================================================================== */}
      <div className="flex flex-1 flex-col lg:flex-row lg:overflow-hidden">
        {/* LEFT COLUMN: Scan Bar + Live Cart Ledger + Subtotal Summary */}
        <section aria-label="Active sale ticket" className="flex min-w-0 flex-1 flex-col border-b lg:border-b-0 lg:border-r border-border bg-card">
          {/* Scan / Search Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 border-b border-border bg-background/70 p-3 sm:px-4">
            <div className="flex w-full sm:flex-1 min-w-0 items-center gap-2 rounded-xl border border-input bg-card px-3 h-11 focus-within:border-emerald-700 focus-within:ring-2 focus-within:ring-emerald-700/15 transition-colors">
              <Barcode className="h-4 w-4 text-muted-foreground shrink-0" aria-hidden="true" />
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
                aria-label="Item barcode"
                placeholder="Scan or type barcode..."
                className="flex-1 min-w-0 bg-transparent text-sm font-medium text-foreground placeholder:text-muted-foreground focus:outline-hidden"
              />
              <Button
                type="button"
                size="sm"
                onClick={() => handleAddBarcode(barcodeInput)}
                className="h-8 rounded-lg px-3 text-xs font-semibold shrink-0 active:scale-[0.97]"
              >
                Add
              </Button>
            </div>

            <button
              type="button"
              onClick={() => setShowSearchModal(true)}
              className="inline-flex h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-input bg-card px-3.5 text-xs font-semibold text-foreground hover:bg-accent active:scale-[0.97] transition-[background-color,transform] duration-150 cursor-pointer shrink-0"
            >
              <Search className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span>Find item</span>
              <kbd className="pos-kbd hidden sm:inline-flex">F4</kbd>
            </button>
          </div>

          {/* Cart Column Headers */}
          <div className="grid grid-cols-12 items-center gap-2 border-b border-border bg-secondary/50 px-4 py-2 text-xs font-medium text-muted-foreground">
            <div className="col-span-5 sm:col-span-5">Item</div>
            <div className="col-span-3 sm:col-span-3 text-center">Quantity</div>
            <div className="hidden sm:block sm:col-span-2 text-right">Unit price</div>
            <div className="col-span-4 sm:col-span-2 text-right">Amount</div>
          </div>

          {/* Cart Rows */}
          <div className="flex-1 overflow-y-auto divide-y divide-border min-h-[220px]">
            {cart.length === 0 ? (
              <div className="flex h-full min-h-[220px] flex-col items-center justify-center p-8 text-center">
                <h2 className="inline-flex items-center gap-2 text-base font-semibold text-foreground">
                  <Barcode className="h-5 w-5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                  <span>Ready for next sale</span>
                </h2>
                <p className="mt-1.5 max-w-xs text-xs text-muted-foreground">
                  Scan a product barcode above or press <kbd className="pos-kbd mx-0.5">F4</kbd> to look up items by name.
                </p>
                <button
                  type="button"
                  onClick={() => setShowSearchModal(true)}
                  className="mt-4 inline-flex h-9 items-center gap-2 rounded-lg border border-input bg-card px-4 text-xs font-semibold text-foreground hover:bg-accent transition-colors cursor-pointer"
                >
                  <Search className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                  <span>Browse catalog (F4)</span>
                </button>
              </div>
            ) : (
              cart.map((line, idx) => {
                const isSelected = selectedLineIndex === idx;
                return (
                  <div
                    key={line.id}
                    onClick={() => setSelectedLineIndex(idx)}
                    className={`grid grid-cols-12 items-center gap-2 px-4 py-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-orange-600/[0.07] dark:bg-orange-500/12'
                        : 'hover:bg-accent/50'
                    }`}
                  >
                    {/* Item Name + Barcode + SC / Override / Non-VAT Badges */}
                    <div className="col-span-5 sm:col-span-5 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-foreground">
                          {line.description}
                        </span>
                        {line.isSeniorEligible && seniorInfo && (
                          <span className="shrink-0 rounded bg-amber-100 dark:bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900 dark:text-amber-300">
                            SC-20%
                          </span>
                        )}
                        {line.isPriceOverridden && (
                          <span className="shrink-0 rounded bg-indigo-100 dark:bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-800 dark:text-indigo-300">
                            PRICE OVERRIDE
                          </span>
                        )}
                        {(line.isVatExempt || isVatExemptOverride) && (
                          <span className="shrink-0 rounded bg-sky-100 dark:bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800 dark:text-sky-300">
                            NON-VAT
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground">
                        <span className="truncate">{line.barcode}</span>
                        <span className="sm:hidden">· {formatPeso(line.unitPrice)}/{line.uom}</span>
                        {line.packSize &&
                          line.packSize > 1 &&
                          line.restockUom &&
                          line.baseUom &&
                          line.restockUom.toLowerCase() !== line.baseUom.toLowerCase() && (
                            <span
                              className="inline-flex items-center rounded-md border border-border bg-secondary/60 p-0.5 font-sans text-[10px]"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => handleToggleCartLineUnit(idx, 'UNIT')}
                                className={`rounded px-1.5 py-0.5 font-semibold transition-colors cursor-pointer ${
                                  (line.soldUnit ?? 'UNIT') === 'UNIT'
                                    ? 'bg-orange-600 text-white shadow-2xs'
                                    : 'text-muted-foreground hover:text-foreground'
                                }`}
                              >
                                {line.baseUom}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleCartLineUnit(idx, 'PACK')}
                                className={`rounded px-1.5 py-0.5 font-semibold transition-colors cursor-pointer ${
                                  line.soldUnit === 'PACK'
                                    ? 'bg-orange-600 text-white shadow-2xs'
                                    : 'text-muted-foreground hover:text-foreground'
                                }`}
                              >
                                {line.restockUom} (×{line.packSize})
                              </button>
                            </span>
                          )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPriceOverrideLineIdx(idx);
                            setPriceOverrideDraft(String(line.unitPrice));
                            setPriceOverrideReasonDraft(line.priceOverrideReason || '');
                            setPriceOverridePassword('');
                            setPriceOverrideError('');
                          }}
                          className="font-sans text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          Override price
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setVatModalTarget(idx);
                            setVatReasonDraft('');
                            setVatPasswordDraft('');
                            setVatOverrideError('');
                          }}
                          className="font-sans text-[10px] font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                        >
                          {line.isVatExempt ? 'Restore VAT' : 'Remove VAT'}
                        </button>
                      </div>
                    </div>

                    {/* Inline Tactile - 1 + Stepper */}
                    <div
                      className="col-span-3 sm:col-span-3 flex items-center justify-center"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center rounded-lg border border-input bg-background p-0.5">
                        <button
                          type="button"
                          onClick={() => handleAdjustLineQty(idx, -1)}
                          aria-label={`Decrease quantity of ${line.description}`}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-8 px-1 text-center font-mono text-sm font-semibold text-foreground tabular-nums">
                          {line.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleAdjustLineQty(idx, 1)}
                          aria-label={`Increase quantity of ${line.description}`}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Unit Price */}
                    <div className="hidden sm:block sm:col-span-2 text-right font-mono text-xs text-muted-foreground tabular-nums">
                      {formatPeso(line.unitPrice)}
                      <span className="ml-1 text-[11px]">/{line.uom}</span>
                    </div>

                    {/* Line Total + Remove */}
                    <div className="col-span-4 sm:col-span-2 flex items-center justify-end gap-2">
                      <span className="font-mono text-sm font-semibold text-foreground tabular-nums">
                        {formatPeso(line.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveLineAt(idx);
                        }}
                        aria-label={`Remove ${line.description}`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-500/15 dark:hover:text-rose-400 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Wholesale Savings Banner (Only when Wholesale mode saves money) */}
          {wholesaleSavings > 0 && (
            <div className="flex items-center justify-between border-t border-amber-600/20 bg-amber-50 dark:bg-amber-500/10 px-4 py-2 text-xs font-medium text-amber-900 dark:text-amber-300">
              <span>Wholesale pricing active</span>
              <span className="font-mono font-semibold tabular-nums">
                Buyer saves {formatPeso(wholesaleSavings)} vs retail
              </span>
            </div>
          )}

          {/* Calm Breakdown Footer */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-border bg-secondary/40 px-4 py-3 text-xs">
            <div>
              <span className="text-muted-foreground">Subtotal</span>
              <div className="mt-0.5 font-mono text-sm font-semibold text-foreground tabular-nums">
                {formatPeso(subtotal)}
              </div>
            </div>
            <div>
              <span className="text-muted-foreground">Discounts</span>
              <div className="mt-0.5 font-mono text-sm font-semibold text-rose-700 dark:text-rose-400 tabular-nums">
                -{formatPeso(discountAmount)}
              </div>
            </div>
            <div>
              <span className="text-muted-foreground">12% VAT</span>
              <div className="mt-0.5 font-mono text-sm font-semibold text-foreground tabular-nums">
                {formatPeso(vatAmount)}
              </div>
            </div>
            <div className="sm:text-right">
              <span className="text-muted-foreground">Items</span>
              <div className="mt-0.5 font-mono text-sm font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {totalItemsCount} {totalItemsCount === 1 ? 'unit' : 'units'}
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: Focal Amount Due, Primary Checkout, Quick Actions, Touch Numpad */}
        <aside aria-label="Checkout controls" className="flex w-full lg:w-[390px] shrink-0 flex-col gap-3 overflow-y-auto bg-background p-3.5 sm:p-4">
          {/* Focal Hero: Amount Due + Customer */}
          <div className="rounded-xl border border-border bg-card p-4 shadow-2xs space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-muted-foreground">Amount due</div>
                <div className="mt-0.5 font-mono text-3xl font-bold tracking-tight text-foreground tabular-nums">
                  {formatPeso(totalDue)}
                </div>
              </div>
              <span
                className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                  pricingMode === 'WHOLESALE'
                    ? 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300'
                    : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                }`}
              >
                {pricingMode === 'WHOLESALE' ? 'Wholesale' : 'Retail'}
              </span>
            </div>

            {/* Customer Row */}
            <div className="flex items-center justify-between border-t border-border pt-2.5 text-xs">
              <div className="flex items-center gap-2 min-w-0 text-muted-foreground">
                <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate font-medium text-foreground">{customerName}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCustomerDraft(customerName);
                  setShowCustomerModal(true);
                }}
                className="shrink-0 font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                Change
              </button>
            </div>

            {/* Primary Focal Checkout CTA */}
            <Button
              type="button"
              size="lg"
              disabled={cart.length === 0}
              onClick={() => {
                setTenderError('');
                setShowTenderModal(true);
              }}
              className="h-13 w-full justify-center sm:justify-between rounded-xl px-4 text-sm font-semibold shadow-xs active:scale-[0.98]"
            >
              <span className="flex items-center gap-2">
                <CreditCard className="h-4 w-4" aria-hidden="true" />
                <span>Take payment</span>
              </span>
              <kbd className="pos-kbd pos-kbd-on-primary hidden sm:inline-flex">F7</kbd>
            </Button>
          </div>

          {/* 4 Essential Sale Actions (2x2 Grid — Calm, Uniform, Zero Clutter) */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setDiscountError('');
                setShowSpecialDiscount(true);
              }}
              disabled={!cart.length}
              className="flex h-11 items-center justify-center gap-2 rounded-xl border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-accent disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.97] transition-[background-color,transform] duration-150 cursor-pointer"
            >
              <Percent className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <span className="truncate">Special discount</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSeniorIdInput(seniorInfo?.idNo || '');
                setSeniorNameInput(seniorInfo?.name || '');
                setSeniorKind(seniorInfo?.kind || 'PERCENT');
                setSeniorAmountInput(seniorInfo ? String(seniorInfo.value) : '');
                setSeniorError('');
                setShowSeniorModal(true);
              }}
              disabled={!cart.length}
              className="flex h-11 items-center justify-center gap-2 rounded-xl border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-accent disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.97] transition-[background-color,transform] duration-150 cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400 shrink-0" aria-hidden="true" />
              <span className="truncate">Senior / PWD</span>
            </button>

            <button
              type="button"
              onClick={handleSuspendCart}
              className="flex h-11 items-center justify-center sm:justify-between rounded-xl border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-accent active:scale-[0.97] transition-[background-color,transform] duration-150 cursor-pointer"
              title="Hold current sale (F2)"
            >
              <span className="flex items-center gap-1.5 truncate">
                <PauseCircle className="h-3.5 w-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                <span>Hold sale</span>
              </span>
              <kbd className="pos-kbd hidden sm:inline-flex">F2</kbd>
            </button>

            <button
              type="button"
              onClick={() => setShowSuspendModal(true)}
              className="relative flex h-11 items-center justify-center sm:justify-between rounded-xl border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-accent active:scale-[0.97] transition-[background-color,transform] duration-150 cursor-pointer"
              title="Resume held sale (F3)"
            >
              <span className="flex items-center gap-1.5 truncate">
                <PlayCircle className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                <span>Resume</span>
              </span>
              {suspendedCarts.length > 0 ? (
                <span className="ml-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-700 px-1.5 text-[11px] font-bold text-white">
                  {suspendedCarts.length}
                </span>
              ) : (
                <kbd className="pos-kbd hidden sm:inline-flex">F3</kbd>
              )}
            </button>
          </div>

          {/* Tactile Touch Numpad */}
          <div className="mt-auto rounded-xl border border-border bg-card p-2.5">
            <div className="grid grid-cols-4 gap-1.5">
              {['7', '8', '9', 'C', '4', '5', '6', '/', '1', '2', '3', '0'].map((btn) => (
                <button
                  key={btn}
                  type="button"
                  onClick={() => handleNumpadPress(btn)}
                  className={`h-12 rounded-lg font-mono text-base font-semibold transition-colors active:scale-[0.97] cursor-pointer ${
                    btn === 'C'
                      ? 'border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/15 text-rose-800 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/25'
                      : 'border border-border bg-secondary/50 text-foreground hover:bg-accent'
                  }`}
                >
                  {btn}
                </button>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {/* =====================================================================
          3. QUIET BOTTOM REGISTER & SHIFT BAR
      ====================================================================== */}
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-card px-4 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 font-sans font-semibold text-emerald-800 dark:text-emerald-400">
            <span className="h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-400" aria-hidden="true" />
            Online
          </span>
          <span>Cashier: <strong className="text-foreground">{cashierName}</strong></span>
          <span className="hidden sm:inline">SI# <strong className="text-foreground">{transNo}</strong></span>
          <span className="hidden md:inline">{currentDate} · {currentTime}</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setCashInDraft('1000');
              setShowCashInModal(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground hover:bg-accent active:scale-[0.97] transition-[background-color,transform] duration-150 cursor-pointer"
          >
            <DollarSign className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            <span>Cash in</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playBeep(950, 0.16);
              setPosNotice('Cash drawer pulse sent.');
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground hover:bg-accent active:scale-[0.97] transition-[background-color,transform] duration-150 cursor-pointer"
          >
            <Receipt className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            <span>Open drawer</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!shiftState?.currentShift) {
                setShowOpeningFundModal(true);
              } else {
                setShowXReadingModal(true);
              }
            }}
            title="Opening Fund, Closing Fund & Per-Cashier X-Reading Cut-Off (F12)"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 active:scale-[0.97] transition cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {shiftState?.currentShift
                ? `X-Reading · Fund ${formatPeso(shiftState.currentShift.openingFund)}`
                : 'Open Shift (Fund)'}
            </span>
            <kbd className="pos-kbd hidden md:inline-flex">F12</kbd>
          </button>

          <button
            type="button"
            onClick={() => setShowZReading(true)}
            title="End-of-day BIR Z-reading report"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground hover:bg-accent active:scale-[0.97] transition-[background-color,transform] duration-150 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            <span>End-of-day (Z)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setVatModalTarget('ORDER');
              setVatReasonDraft(vatOverrideReason);
              setVatPasswordDraft('');
              setVatOverrideError('');
            }}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition cursor-pointer ${
              isVatExemptOverride
                ? 'border-sky-500 bg-sky-600 text-white hover:bg-sky-500'
                : 'border-input bg-background text-foreground hover:bg-accent'
            }`}
          >
            <span>{isVatExemptOverride ? 'Non-VAT Active (Restore VAT)' : 'Override Non-VAT'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setVoidSettledInitialTab('void');
              setShowVoidSettledModal(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-50 dark:bg-amber-500/15 px-3 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/25 cursor-pointer"
          >
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Void / Return</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setVoidSettledInitialTab('summary');
              setShowVoidSettledModal(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground hover:bg-accent cursor-pointer"
          >
            <span>Void Report</span>
          </button>

          {/* Destructive Void Safely Separated */}
          <button
            type="button"
            onClick={() => {
              setVoidError('');
              setVoidPassword('');
              setVoidReason('');
              setShowVoid(true);
            }}
            disabled={cart.length === 0}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/15 px-2.5 text-xs font-semibold text-rose-800 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/25 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Void sale</span>
          </button>
        </div>
      </footer>

      {/* Quiet Toast Feedback */}
      {posNotice && (
        <div
          role="status"
          className="fixed bottom-16 left-1/2 z-50 -translate-x-1/2 flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-xs font-medium text-foreground shadow-lg"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          <span>{posNotice}</span>
          <button
            type="button"
            onClick={() => setPosNotice(null)}
            aria-label="Dismiss message"
            className="ml-1 rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* =====================================================================
          MODAL: EDIT CUSTOMER NAME (Replaces window.prompt)
      ====================================================================== */}
      {showCustomerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4">
          <form
            className="w-full max-w-sm rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-xl space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              setCustomerName(customerDraft.trim() || 'Walk-in customer');
              setShowCustomerModal(false);
            }}
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-semibold">Customer or business name</h2>
              <button type="button" onClick={() => setShowCustomerModal(false)} aria-label="Close" className="rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
              <span>Name on invoice</span>
              <input
                type="text"
                autoFocus
                value={customerDraft}
                onChange={(e) => setCustomerDraft(e.target.value)}
                placeholder="e.g. Walk-in customer or Sari-Sari Mart"
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-hidden"
              />
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowCustomerModal(false)}>Cancel</Button>
              <Button type="submit">Save customer</Button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL: CASH IN FLOAT (Replaces window.prompt)
      ====================================================================== */}
      {showCashInModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4">
          <form
            className="w-full max-w-sm rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-xl space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const val = Number(cashInDraft);
              if (!Number.isFinite(val) || val <= 0) return;
              setShowCashInModal(false);
              setPosNotice(`Cash float of ${formatPeso(val)} recorded in drawer.`);
            }}
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-semibold">Record cash in (float)</h2>
              <button type="button" onClick={() => setShowCashInModal(false)} aria-label="Close" className="rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
              <span>Amount added to drawer (₱)</span>
              <input
                type="number"
                min="1"
                step="1"
                autoFocus
                required
                value={cashInDraft}
                onChange={(e) => setCashInDraft(e.target.value)}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 font-mono text-sm font-semibold text-foreground focus:border-primary focus:outline-hidden"
              />
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowCashInModal(false)}>Cancel</Button>
              <Button type="submit">Record cash in</Button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL: SPECIAL DISCOUNT (PESO / PERCENT)
      ====================================================================== */}
      {showSpecialDiscount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4">
          <form
            aria-label="Special discount"
            className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-xl space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              try {
                if (discountValue.trim() === '') throw new Error('Enter a discount amount.');
                specialDiscount(subtotal, discountKind, Number(discountValue));
                setSpecialOffer({ kind: discountKind, value: Number(discountValue) });
                setSeniorInfo(null);
                setShowSpecialDiscount(false);
              } catch (error) {
                setDiscountError((error as Error).message);
              }
            }}
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-semibold">Special discount</h2>
              <button type="button" onClick={() => setShowSpecialDiscount(false)} aria-label="Close" className="rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
              <span>Discount type</span>
              <select
                aria-label="Discount type"
                className="block h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-hidden"
                value={discountKind}
                onChange={(event) => setDiscountKind(event.target.value as 'PESO' | 'PERCENT')}
              >
                <option value="PESO">Peso (₱)</option>
                <option value="PERCENT">Percentage (%)</option>
              </select>
            </label>
            <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
              <span>Amount</span>
              <input
                className="block h-10 w-full rounded-lg border border-input bg-background px-3 font-mono text-sm font-semibold text-foreground focus:border-primary focus:outline-hidden"
                type="number"
                min="0"
                step="0.01"
                required
                value={discountValue}
                onChange={(event) => setDiscountValue(event.target.value)}
              />
            </label>
            <p className="text-xs text-muted-foreground">
              Applies to this sale. Selecting a special discount replaces any Senior/PWD discount.
            </p>
            {discountError && (
              <p role="alert" className="rounded-lg border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-800 dark:text-rose-300">
                {discountError}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" onClick={() => setShowSpecialDiscount(false)}>Cancel</Button>
              <Button type="submit">Apply discount</Button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL: SUPERVISOR VOID APPROVAL
      ====================================================================== */}
      {showVoid && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4">
          <form
            aria-label="Void approval"
            className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-xl space-y-4"
            onSubmit={async (event) => {
              event.preventDefault();
              if (!voidReason.trim() || approvingVoid) return;
              setApprovingVoid(true);
              setVoidError('');
              try {
                const response = await fetch('/api/supervisor-approval', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ password: voidPassword })
                });
                if (!response.headers.get('content-type')?.includes('application/json')) {
                  throw new Error('The approval service is unavailable. Try again or contact your administrator.');
                }
                const result = await response.json();
                setVoidPassword('');
                if (!response.ok || result.approved !== true) {
                  throw new Error(result.error || 'Approval failed.');
                }
                recordSale('VOIDED', 0, voidReason.trim());
                setCart([]);
                setSeniorInfo(null);
                setSpecialOffer(null);
                setShowVoid(false);
                setPosNotice('Sale voided and recorded.');
              } catch (error) {
                setVoidError((error as Error).message);
              } finally {
                setApprovingVoid(false);
              }
            }}
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-semibold">Supervisor approval · Void sale</h2>
              <button
                type="button"
                disabled={approvingVoid}
                onClick={() => {
                  setShowVoid(false);
                  setVoidPassword('');
                }}
                aria-label="Close"
                className="rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
              <span>Reason</span>
              <input
                className="block h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-hidden"
                placeholder="e.g. Customer changed mind or duplicate scan"
                required
                maxLength={250}
                value={voidReason}
                onChange={(event) => setVoidReason(event.target.value)}
              />
            </label>
            <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
              <span>Supervisor password</span>
              <input
                className="block h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-hidden"
                type="password"
                autoComplete="off"
                required
                maxLength={256}
                value={voidPassword}
                onChange={(event) => setVoidPassword(event.target.value)}
              />
            </label>
            {voidError && (
              <p role="alert" className="rounded-lg border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-800 dark:text-rose-300">
                {voidError}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                disabled={approvingVoid}
                onClick={() => {
                  setShowVoid(false);
                  setVoidPassword('');
                }}
              >
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={approvingVoid}>
                {approvingVoid ? 'Checking…' : 'Approve void'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL: Z-READING DRAFT
      ====================================================================== */}
      {showZReading && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="mx-auto max-w-3xl rounded-2xl border border-border bg-white p-6 text-slate-900 shadow-2xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <PrintReportButton
                targetId="cashier-z-report"
                title="Z-Reading Draft"
                subtitle={`Cashier: ${cashierName} · Register ${currentBranch.registerNo}`}
                branch={currentBranch}
                preparedBy={cashierName}
                thirdSignLabel="Supervisor / Manager"
              />
              <Button variant="outline" onClick={() => setShowZReading(false)}>Close</Button>
            </div>
            <ZReadingReport
              id="cashier-z-report"
              invoices={invoices.filter((sale) => sale.dateOnly === new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }))}
              branch={currentBranch}
            />
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: TENDER & PAYMENT (F7)
      ====================================================================== */}
      {showTenderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 print:hidden">
          <div
            className={`w-full rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl max-h-[94dvh] overflow-y-auto ${
              paymentMethod === 'CASH' ? 'max-w-lg' : 'max-w-2xl'
            }`}
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Receipt className="h-5 w-5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                <h3 className="text-base font-semibold">Take payment</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowTenderModal(false)}
                aria-label="Close"
                className="rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Total Due Banner */}
            <div className="my-4 rounded-xl border border-emerald-700/25 bg-emerald-50 dark:bg-emerald-500/10 p-4 text-center">
              <div className="text-xs font-medium text-emerald-800 dark:text-emerald-300">Total payable amount</div>
              <div className="mt-1 font-mono text-3xl font-bold text-emerald-800 dark:text-emerald-400 tabular-nums">
                {formatPeso(totalDue)}
              </div>
            </div>

            {/* Payment Method Tabs */}
            <div className="grid grid-cols-4 gap-2 mb-4">
              {(['CASH', 'GCASH', 'MAYA', 'CARD'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPaymentMethod(m)}
                  className={`flex flex-col items-center justify-center rounded-xl border py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                    paymentMethod === m
                      ? 'border-orange-600 bg-orange-600 text-white shadow-2xs'
                      : 'border-border bg-secondary/50 text-foreground hover:bg-accent'
                  }`}
                >
                  {m === 'CASH' && <DollarSign className="h-4 w-4 mb-1" />}
                  {m === 'GCASH' && <Smartphone className="h-4 w-4 mb-1" />}
                  {m === 'MAYA' && <Smartphone className="h-4 w-4 mb-1" />}
                  {m === 'CARD' && <CreditCard className="h-4 w-4 mb-1" />}
                  <span>{m}</span>
                </button>
              ))}
            </div>

            <div className={paymentMethod === 'CASH' ? 'mb-4' : 'grid grid-cols-1 md:grid-cols-12 gap-4 mb-4 items-stretch'}>
              {paymentMethod !== 'CASH' && (
                <div className="md:col-span-5 flex flex-col items-center justify-between rounded-xl border border-border bg-secondary/40 p-3.5 text-center">
                  <div className="w-full rounded-lg bg-orange-600 px-2.5 py-1.5 text-xs font-semibold text-white">
                    {paymentMethod === 'GCASH' && 'GCash · InstaPay QRPh'}
                    {paymentMethod === 'MAYA' && 'Maya Business · QRPh'}
                    {paymentMethod === 'CARD' && 'POS Terminal · Tap / QRPh'}
                  </div>

                  <div className="my-3 flex flex-col items-center">
                    <div className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-2xs">
                      <svg
                        viewBox="0 0 29 29"
                        className="h-28 w-28"
                        shapeRendering="crispEdges"
                        aria-label={`${paymentMethod} Merchant QR Code`}
                      >
                        <rect width="29" height="29" fill="#ffffff" />
                        <path fill="#0f172a" d="M2,2 h7 v7 h-7 z M3,3 v5 h5 v-5 z M4,4 h3 v3 h-3 z" fillRule="evenodd" />
                        <path fill="#0f172a" d="M20,2 h7 v7 h-7 z M21,3 v5 h5 v-5 z M22,4 h3 v3 h-3 z" fillRule="evenodd" />
                        <path fill="#0f172a" d="M2,20 h7 v7 h-7 z M3,21 v5 h5 v-5 z M4,22 h3 v3 h-3 z" fillRule="evenodd" />
                        <path fill="#0f172a" d="M11,2 h2 v1 h-2 z M15,2 h1 v2 h-1 z M17,3 h1 v2 h-1 z M11,5 h3 v1 h-3 z M10,7 h2 v1 h-2 z M14,7 h4 v1 h-4 z M2,11 h2 v2 h-2 z M6,10 h2 v2 h-2 z M10,10 h2 v1 h-2 z M20,10 h3 v1 h-3 z M25,11 h2 v2 h-2 z M3,14 h3 v1 h-3 z M8,13 h1 v3 h-1 z M20,13 h2 v2 h-2 z M24,14 h2 v1 h-2 z M2,17 h2 v1 h-2 z M6,16 h2 v2 h-2 z M19,17 h3 v1 h-3 z M24,17 h3 v2 h-3 z M11,20 h2 v2 h-2 z M15,20 h3 v1 h-3 z M20,20 h2 v2 h-2 z M24,20 h3 v2 h-3 z M13,23 h3 v2 h-3 z M18,22 h2 v3 h-2 z M22,23 h2 v2 h-2 z M11,26 h2 v1 h-2 z M16,26 h3 v1 h-3 z M21,26 h2 v1 h-2 z M25,25 h2 v2 h-2 z" />
                        <rect x="11" y="11" width="7" height="7" rx="1.2" fill="#047857" />
                        <rect x="12.5" y="12.5" width="4" height="4" rx="0.6" fill="#ffffff" />
                      </svg>
                    </div>
                    <div className="mt-2 text-xs font-semibold text-foreground">PASARABU Retail &amp; Wholesale</div>
                    <div className="text-[11px] text-muted-foreground">
                      {paymentMethod === 'GCASH' && 'GCash: 0917-882-4500'}
                      {paymentMethod === 'MAYA' && 'Maya MID: MID-8849-2026'}
                      {paymentMethod === 'CARD' && 'Terminal: BDO-POS-0023'}
                    </div>
                  </div>

                  <div className="w-full text-left">
                    <label className="block text-xs font-medium text-muted-foreground">
                      {paymentMethod} ref / approval # (optional)
                    </label>
                    <input
                      type="text"
                      value={paymentRefNo}
                      onChange={(e) => setPaymentRefNo(e.target.value)}
                      placeholder={paymentMethod === 'CARD' ? 'Approval code / last 4' : 'Last 6 digits'}
                      className="mt-1 h-9 w-full rounded-lg border border-input bg-card px-2.5 text-xs font-medium text-foreground focus:border-primary focus:outline-hidden"
                    />
                  </div>
                </div>
              )}

              <div className={paymentMethod === 'CASH' ? 'space-y-3' : 'md:col-span-7 flex flex-col justify-between space-y-3'}>
                <div>
                  <div className="text-xs font-medium text-muted-foreground mb-1.5">Quick tender</div>
                  <div className="grid grid-cols-4 gap-2">
                    <button
                      type="button"
                      onClick={() => setTenderCash(totalDue.toFixed(2))}
                      className="rounded-lg border border-input bg-secondary/60 py-2 text-xs font-semibold text-foreground hover:bg-accent cursor-pointer"
                    >
                      Exact
                    </button>
                    {[200, 500, 1000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setTenderCash(amt.toString())}
                        className="rounded-lg border border-input bg-secondary/60 py-2 font-mono text-xs font-semibold text-foreground hover:bg-accent cursor-pointer"
                      >
                        ₱{amt}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground">
                    {paymentMethod === 'CASH' ? 'Cash received (₱)' : `${paymentMethod} received (₱)`}
                  </label>
                  <input
                    type="number"
                    autoFocus
                    value={tenderCash}
                    onChange={(e) => {
                      setTenderError('');
                      setTenderCash(e.target.value);
                    }}
                    placeholder="0.00"
                    className="mt-1 w-full rounded-xl border border-input bg-background p-3 font-mono text-2xl font-bold text-foreground focus:border-primary focus:outline-hidden"
                  />
                </div>

                <div className="flex items-center justify-between rounded-xl border border-border bg-secondary/50 p-3.5">
                  <span className="text-xs font-semibold text-muted-foreground">Change due</span>
                  <span className="font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {formatPeso(changeDue)}
                  </span>
                </div>
              </div>
            </div>

            {tenderError && (
              <p role="alert" className="mb-3 rounded-lg border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-800 dark:text-rose-300">
                {tenderError}
              </p>
            )}

            <div className="flex gap-2.5">
              <Button type="button" variant="outline" onClick={() => setShowTenderModal(false)} className="h-11 flex-1">
                Cancel
              </Button>
              <Button type="button" onClick={handleCompleteTransaction} className="h-11 flex-[2] font-semibold">
                Confirm &amp; print receipt
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: SENIOR CITIZEN / PWD DISCOUNT (PESO / PERCENT)
      ====================================================================== */}
      {showSeniorModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 print:hidden">
          <form
            aria-label="Senior or PWD discount"
            className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-xl space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              const idVal = seniorIdInput.trim();
              const nameVal = seniorNameInput.trim();
              if (!idVal || !nameVal) {
                setSeniorError('Enter both Senior / PWD ID number and cardholder name.');
                return;
              }
              if (seniorAmountInput.trim() === '') {
                setSeniorError('Enter a discount amount.');
                return;
              }
              try {
                const numericVal = Number(seniorAmountInput);
                specialDiscount(subtotal, seniorKind, numericVal);
                setSpecialOffer(null);
                setSeniorInfo({
                  idNo: idVal,
                  name: nameVal,
                  kind: seniorKind,
                  value: numericVal
                });
                setSeniorError('');
                setShowSeniorModal(false);
              } catch (err) {
                setSeniorError((err as Error).message);
              }
            }}
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                <h2 className="text-base font-semibold">Senior / PWD discount</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowSeniorModal(false)}
                aria-label="Close"
                className="rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
                <span>Senior / PWD ID number</span>
                <input
                  type="text"
                  value={seniorIdInput}
                  onChange={(e) => {
                    setSeniorIdInput(e.target.value);
                    if (seniorError) setSeniorError('');
                  }}
                  placeholder="e.g. SC-1029485"
                  className="h-10 w-full rounded-lg border border-input bg-background px-3 font-mono text-sm text-foreground focus:border-primary focus:outline-hidden"
                />
              </label>

              <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
                <span>Cardholder full name</span>
                <input
                  type="text"
                  value={seniorNameInput}
                  onChange={(e) => {
                    setSeniorNameInput(e.target.value);
                    if (seniorError) setSeniorError('');
                  }}
                  placeholder="e.g. Juanita Dela Cruz"
                  className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-hidden"
                />
              </label>

              <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
                <span>Discount type</span>
                <select
                  aria-label="Senior or PWD discount type"
                  className="block h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-hidden"
                  value={seniorKind}
                  onChange={(event) => {
                    setSeniorKind(event.target.value as 'PESO' | 'PERCENT');
                    if (seniorError) setSeniorError('');
                  }}
                >
                  <option value="PERCENT">Percentage (%)</option>
                  <option value="PESO">Peso (₱)</option>
                </select>
              </label>

              <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
                <span>Amount</span>
                <input
                  className="block h-10 w-full rounded-lg border border-input bg-background px-3 font-mono text-sm font-semibold text-foreground focus:border-primary focus:outline-hidden"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder={seniorKind === 'PERCENT' ? 'e.g. 20' : 'e.g. 50'}
                  value={seniorAmountInput}
                  onChange={(event) => {
                    setSeniorAmountInput(event.target.value);
                    if (seniorError) setSeniorError('');
                  }}
                />
              </label>
            </div>

            <p className="text-xs text-muted-foreground leading-relaxed">
              Applies to this sale as a VAT-exempt Senior / PWD discount. Selecting this replaces any Special discount.
            </p>

            {seniorError && (
              <p
                role="alert"
                className="rounded-lg border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-800 dark:text-rose-300"
              >
                {seniorError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              {seniorInfo && (
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => {
                    setSeniorInfo(null);
                    setShowSeniorModal(false);
                  }}
                >
                  Remove
                </Button>
              )}
              <Button type="button" variant="outline" onClick={() => setShowSeniorModal(false)}>
                Cancel
              </Button>
              <Button type="submit">Apply discount</Button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL: PRODUCT LOOKUP (F4) — Defaults to In-Stock Items for Active Branch
      ====================================================================== */}
      {showSearchModal && (() => {
        const q = searchQuery.trim().toLowerCase();
        const matchingAll = catalog.filter(
          (item) =>
            !q ||
            item.itemName.toLowerCase().includes(q) ||
            item.barcode.toLowerCase().includes(q) ||
            item.supplier.toLowerCase().includes(q)
        );
        const inStockMatches = matchingAll.filter((item) => item.stock > 0);
        const outOfStockCount = matchingAll.length - inStockMatches.length;
        const displayedItems = showOutOfStockInSearch ? matchingAll : inStockMatches;

        return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 print:hidden">
          <div className="flex h-[82vh] w-full max-w-3xl flex-col rounded-2xl border border-border bg-card text-card-foreground shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <Search className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                <h3 className="text-base font-semibold">Find item</h3>
                <kbd className="pos-kbd hidden sm:inline-flex">F4</kbd>
                <span className="rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground">
                  {currentBranch.shortName} · {inStockMatches.length} in stock
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowSearchModal(false)}
                aria-label="Close"
                className="rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 border-b border-border bg-secondary/40 p-3.5">
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search item name, barcode, or supplier"
                className="h-10 flex-1 rounded-lg border border-input bg-card px-3.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-hidden"
              />
              {outOfStockCount > 0 && (
                <label className="flex h-10 shrink-0 items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showOutOfStockInSearch}
                    onChange={(e) => setShowOutOfStockInSearch(e.target.checked)}
                    className="h-4 w-4 accent-emerald-700"
                  />
                  <span>Show out-of-stock ({outOfStockCount})</span>
                </label>
              )}
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-border">
              {displayedItems.length === 0 ? (
                <div className="flex h-full min-h-[200px] flex-col items-center justify-center gap-2.5 p-8 text-center">
                  <p className="text-sm font-medium text-foreground">
                    {q
                      ? `No in-stock items match "${searchQuery}" in ${currentBranch.shortName}.`
                      : `No items currently in stock in ${currentBranch.shortName}.`}
                  </p>
                  {outOfStockCount > 0 && !showOutOfStockInSearch && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setShowOutOfStockInSearch(true)}
                    >
                      Show {outOfStockCount} out-of-stock {outOfStockCount === 1 ? 'item' : 'items'}
                    </Button>
                  )}
                </div>
              ) : (
                displayedItems.map((item) => {
                  const isOutOfStock = item.stock <= 0;
                  return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={isOutOfStock}
                    onClick={() => {
                      if (isOutOfStock) return;
                      handleAddBarcode(item.barcode);
                      setShowSearchModal(false);
                    }}
                    className={`flex w-full items-center justify-between gap-4 px-5 py-3 text-left transition-colors ${
                      isOutOfStock
                        ? 'opacity-55 cursor-not-allowed bg-secondary/20'
                        : 'hover:bg-accent cursor-pointer'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-foreground">{item.itemName}</span>
                        {isOutOfStock && (
                          <span className="shrink-0 rounded-md bg-rose-100 dark:bg-rose-500/20 px-1.5 py-0.5 text-[11px] font-semibold text-rose-800 dark:text-rose-300">
                            Out of stock
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span className="font-mono">{item.barcode}</span>
                        <span>·</span>
                        <span>{item.supplier}</span>
                        <span>·</span>
                        <span className={item.stock <= 5 ? 'font-semibold text-rose-700 dark:text-rose-400' : ''}>
                          {item.stock} {item.uom} in stock
                        </span>
                      </div>
                    </div>

                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <div className={`text-sm font-bold ${pricingMode === 'RETAIL' ? 'text-emerald-700 dark:text-emerald-400' : 'text-muted-foreground'}`}>
                        Retail {formatPeso(item.retailPrice)}
                      </div>
                      <div className={`text-xs ${pricingMode === 'WHOLESALE' ? 'font-bold text-amber-800 dark:text-amber-300' : 'text-muted-foreground'}`}>
                        Wholesale {formatPeso(item.wholesalePrice)}
                      </div>
                    </div>
                  </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
        );
      })()}

      {/* =====================================================================
          MODAL: RESUME HELD SALES (F3)
      ====================================================================== */}
      {showSuspendModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 print:hidden">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <PlayCircle className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                <h3 className="text-base font-semibold">Held sales</h3>
                <kbd className="pos-kbd">F3</kbd>
              </div>
              <button
                type="button"
                onClick={() => setShowSuspendModal(false)}
                aria-label="Close"
                className="rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto space-y-2">
              {suspendedCarts.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  No held sales right now. Press F2 during a sale to hold it for later.
                </div>
              ) : (
                suspendedCarts.map((susp) => (
                  <button
                    key={susp.id}
                    type="button"
                    onClick={() => handleResumeCart(susp)}
                    className="flex w-full items-center justify-between rounded-xl border border-border bg-background p-3 text-left hover:border-emerald-700/50 hover:bg-accent transition-colors cursor-pointer"
                  >
                    <div>
                      <div className="text-sm font-semibold text-foreground">{susp.label}</div>
                      <div className="text-xs text-muted-foreground">
                        {susp.timestamp} · {susp.pricingMode === 'WHOLESALE' ? 'Wholesale' : 'Retail'}
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: THERMAL RECEIPT SLIP PREVIEW
      ====================================================================== */}
      {showReceiptModal && lastCompletedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4">
          <div className="flex flex-col items-center">
            <div
              id="printable-receipt"
              className="w-80 rounded-xl bg-white p-6 font-mono text-xs text-black shadow-2xl"
            >
              <div className="text-center font-bold text-sm tracking-widest uppercase">PASARABU</div>
              <div className="text-center text-[10px] text-zinc-600">Retail &amp; Wholesale POS</div>
              <div className="text-center text-[10px] text-zinc-600 mt-1">{currentBranch.address}</div>
              <div className="text-center text-[10px] text-zinc-600">TIN: {currentBranch.tinNo}</div>
              <div className="text-center text-[10px] text-zinc-600">MIN: {currentBranch.minNo}</div>

              <div className="my-2 border-b border-dashed border-zinc-400" />

              <div className="flex justify-between text-[10px]">
                <span>SI#: {lastCompletedOrder.transNo}</span>
                <span>{lastCompletedOrder.date}</span>
              </div>
              <div className="flex justify-between text-[10px]">
                <span>Cashier: {lastCompletedOrder.cashier}</span>
                <span>{lastCompletedOrder.time}</span>
              </div>
              <div className="text-[10px]">Cust: {lastCompletedOrder.customer}</div>

              <div className="my-2 border-b border-dashed border-zinc-400" />

              <div className="space-y-1">
                {lastCompletedOrder.items.map((it: CartLine, i: number) => (
                  <div key={i}>
                    <div className="font-bold truncate">{it.description}</div>
                    <div className="flex justify-between text-[10px] text-zinc-700">
                      <span>{it.qty} {it.uom} @ {formatPeso(it.unitPrice)}</span>
                      <span>{formatPeso(it.amount)}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="my-2 border-b border-dashed border-zinc-400" />

              <div className="space-y-0.5 text-[11px]">
                <div className="flex justify-between font-bold">
                  <span>SUBTOTAL:</span>
                  <span>{formatPeso(lastCompletedOrder.subtotal)}</span>
                </div>
                {lastCompletedOrder.discountAmount > 0 && (
                  <div className="flex justify-between text-red-600">
                    <span>{lastCompletedOrder.specialOffer ? 'SPECIAL DISCOUNT:' : 'SC/PWD DISCOUNT & VAT RELIEF:'}</span>
                    <span>-{formatPeso(lastCompletedOrder.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-sm border-t border-black pt-1">
                  <span>TOTAL DUE:</span>
                  <span>{formatPeso(lastCompletedOrder.totalDue)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Tendered ({lastCompletedOrder.paymentMethod}):</span>
                  <span>{formatPeso(lastCompletedOrder.amountTendered)}</span>
                </div>
                {lastCompletedOrder.paymentRefNo && (
                  <div className="flex justify-between text-[10px] text-zinc-600">
                    <span>Ref / Appr #:</span>
                    <span>{lastCompletedOrder.paymentRefNo}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold">
                  <span>CHANGE:</span>
                  <span>{formatPeso(lastCompletedOrder.changeDue)}</span>
                </div>
              </div>

              <div className="my-2 border-b border-dashed border-zinc-400" />

              <div className="text-[9px] text-zinc-600 space-y-0.5">
                <div className="flex justify-between">
                  <span>VATable Sales:</span>
                  <span>{formatPeso(lastCompletedOrder.vatableSales)}</span>
                </div>
                <div className="flex justify-between">
                  <span>VAT-Exempt Sales:</span>
                  <span>{formatPeso(lastCompletedOrder.vatExemptSales)}</span>
                </div>
                <div className="flex justify-between">
                  <span>VAT Amount (12%):</span>
                  <span>{formatPeso(lastCompletedOrder.vatAmount)}</span>
                </div>
              </div>

              <div className="my-3 text-center text-[10px] font-bold">
                THANK YOU FOR YOUR BUSINESS
                <div className="text-[8px] font-normal text-zinc-500">PREVIEW SALES RECEIPT</div>
              </div>
            </div>

            <div id="receipt-modal-actions" className="mt-4 flex gap-2.5">
              <Button type="button" onClick={handlePrintThermalSlip}>
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>Print thermal slip</span>
              </Button>
              <Button type="button" variant="outline" onClick={() => setShowReceiptModal(false)} className="bg-card text-foreground">
                Next customer
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: OPENING FUND (START OF SHIFT)
      ====================================================================== */}
      {showOpeningFundModal && shiftLoaded && !shiftState?.currentShift && (
        <OpeningFundModal
          branch={currentBranch}
          cashierName={account.fullName || cashierName}
          lastClosingFund={
            shiftState?.recentShifts.find((s) => s.status === 'CLOSED' && s.actualCashCount != null)
              ?.actualCashCount ?? null
          }
          onOpenShift={handleOpenShift}
          canDismiss={account.role === 'ADMIN' || account.role === 'MANAGER'}
          onClose={() => setShowOpeningFundModal(false)}
        />
      )}

      {/* =====================================================================
          MODAL: X-READING & CLOSING FUND DENOMINATION CUT-OFF (F12)
      ====================================================================== */}
      {showXReadingModal && shiftState?.currentShift && (
        <ShiftXReadingModal
          shift={shiftState.currentShift}
          branch={currentBranch}
          onRecordCashMovement={handleRecordCashMovement}
          onPostXReading={handlePostXReading}
          onClose={() => setShowXReadingModal(false)}
        />
      )}

      {/* =====================================================================
          MODAL: VOID SETTLED TRANSACTION & CASHIER VOID SUMMARY REPORT
      ====================================================================== */}
      {showVoidSettledModal && (
        <VoidSettledModal
          invoices={invoices}
          branch={currentBranch}
          currentShiftId={shiftState?.currentShift?.id ?? null}
          cashierUsername={cashierName}
          isAdminOrManager={account.role === 'ADMIN' || account.role === 'MANAGER'}
          initialTab={voidSettledInitialTab}
          onVoidSuccess={async () => {
            await Promise.all([refreshOperations(), refreshShiftState()]);
            setPosNotice('Settled transaction voided and inventory restored.');
          }}
          onClose={() => setShowVoidSettledModal(false)}
        />
      )}

      {/* =====================================================================
          MODAL: PRICE OVERRIDE (SUPERVISOR PASSWORD GATED)
      ====================================================================== */}
      {priceOverrideLineIdx != null && cart[priceOverrideLineIdx] && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleConfirmPriceOverride}
            className="w-full max-w-md rounded-xl border border-border bg-card p-5 text-foreground shadow-2xl space-y-3.5"
          >
            <div className="flex items-center justify-between border-b border-border pb-2.5">
              <div>
                <h3 className="text-sm font-bold">Supervisor Price Override</h3>
                <p className="text-xs text-muted-foreground">
                  {cart[priceOverrideLineIdx].description} · Current {formatPeso(cart[priceOverrideLineIdx].unitPrice)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPriceOverrideLineIdx(null)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold">New Unit Price (₱) *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={priceOverrideDraft}
                onChange={(e) => setPriceOverrideDraft(e.target.value)}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 font-mono text-sm font-bold"
              />
              {Number(priceOverrideDraft) > 0 &&
                Number(priceOverrideDraft) < cart[priceOverrideLineIdx].unitCost && (
                  <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                    Warning: New price is below unit cost ({formatPeso(cart[priceOverrideLineIdx].unitCost)}).
                  </p>
                )}
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold">Reason *</label>
              <input
                type="text"
                required
                placeholder="e.g. Damaged packaging, bulk negotiation, promo match"
                value={priceOverrideReasonDraft}
                onChange={(e) => setPriceOverrideReasonDraft(e.target.value)}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold">Supervisor Password *</label>
              <input
                type="password"
                required
                autoComplete="off"
                placeholder="Enter supervisor / manager password"
                value={priceOverridePassword}
                onChange={(e) => setPriceOverridePassword(e.target.value)}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs"
              />
            </div>

            {priceOverrideError && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
                {priceOverrideError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" onClick={() => setPriceOverrideLineIdx(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={approvingPriceOverride}>
                {approvingPriceOverride ? 'Verifying...' : 'Apply Price Override'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL: VAT / NON-VAT OVERRIDE (SUPERVISOR PASSWORD GATED)
      ====================================================================== */}
      {vatModalTarget !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleConfirmVatOverride}
            className="w-full max-w-md rounded-xl border border-border bg-card p-5 text-foreground shadow-2xl space-y-3.5"
          >
            <div className="flex items-center justify-between border-b border-border pb-2.5">
              <div>
                <h3 className="text-sm font-bold">
                  {vatModalTarget === 'ORDER'
                    ? isVatExemptOverride
                      ? 'Restore 12% VAT on Transaction'
                      : 'Override Transaction to Non-VAT (Remove 12% VAT)'
                    : cart[vatModalTarget]?.isVatExempt
                      ? 'Restore 12% VAT on Item'
                      : `Remove 12% VAT on ${cart[vatModalTarget]?.description}`}
                </h3>
                <p className="text-xs text-muted-foreground">
                  Reclassifies sales into VAT-Exempt / Non-VAT and strips 12% VAT from the price.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVatModalTarget(null)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {((vatModalTarget === 'ORDER' && !isVatExemptOverride) ||
              (typeof vatModalTarget === 'number' && !cart[vatModalTarget]?.isVatExempt)) && (
              <>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold">Reason *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Non-VAT agricultural item, PEZA/Zero-rated buyer, tax-exempt org"
                    value={vatReasonDraft}
                    onChange={(e) => setVatReasonDraft(e.target.value)}
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold">Supervisor Password *</label>
                  <input
                    type="password"
                    required
                    autoComplete="off"
                    placeholder="Enter supervisor / manager password"
                    value={vatPasswordDraft}
                    onChange={(e) => setVatPasswordDraft(e.target.value)}
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs"
                  />
                </div>
              </>
            )}

            {vatOverrideError && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
                {vatOverrideError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" onClick={() => setVatModalTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={approvingVatOverride}>
                {approvingVatOverride ? 'Verifying...' : 'Confirm VAT Change'}
              </Button>
            </div>
          </form>
        </div>
      )}
      <NotificationPopupStack />
    </div>
  );
}
