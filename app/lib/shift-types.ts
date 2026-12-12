export type DenominationKey =
  | 'c025'
  | 'c1'
  | 'c5'
  | 'c10'
  | 'b20'
  | 'b50'
  | 'b100'
  | 'b200'
  | 'b500'
  | 'b1000';

export type DenominationCounts = Record<DenominationKey, number>;

export interface DenominationSpec {
  key: DenominationKey;
  label: string;
  value: number;
  kind: 'COIN' | 'BILL';
  accent: string;
}

export const DENOMINATION_SPECS: readonly DenominationSpec[] = [
  { key: 'c025', label: '₱0.25', value: 0.25, kind: 'COIN', accent: '#cbd5e1' },
  { key: 'c1', label: '₱1', value: 1, kind: 'COIN', accent: '#e2e8f0' },
  { key: 'c5', label: '₱5', value: 5, kind: 'COIN', accent: '#fbbf24' },
  { key: 'c10', label: '₱10', value: 10, kind: 'COIN', accent: '#f59e0b' },
  { key: 'b20', label: '₱20', value: 20, kind: 'BILL', accent: '#f97316' },
  { key: 'b50', label: '₱50', value: 50, kind: 'BILL', accent: '#ef4444' },
  { key: 'b100', label: '₱100', value: 100, kind: 'BILL', accent: '#8b5cf6' },
  { key: 'b200', label: '₱200', value: 200, kind: 'BILL', accent: '#22c55e' },
  { key: 'b500', label: '₱500', value: 500, kind: 'BILL', accent: '#eab308' },
  { key: 'b1000', label: '₱1,000', value: 1000, kind: 'BILL', accent: '#3b82f6' }
] as const;

export function emptyDenominations(): DenominationCounts {
  return {
    c025: 0,
    c1: 0,
    c5: 0,
    c10: 0,
    b20: 0,
    b50: 0,
    b100: 0,
    b200: 0,
    b500: 0,
    b1000: 0
  };
}

export function computeDenominationTotal(counts: Partial<DenominationCounts> | null | undefined): number {
  if (!counts) return 0;
  let cents = 0;
  for (const spec of DENOMINATION_SPECS) {
    const qty = Number(counts[spec.key] ?? 0);
    if (Number.isFinite(qty) && qty > 0) {
      cents += Math.round(qty * Math.round(spec.value * 100));
    }
  }
  return Math.round(cents) / 100;
}

export interface PaymentBreakdown {
  CASH: number;
  GCASH: number;
  MAYA: number;
  CREDIT_CARD: number;
  CHARGE_ACCOUNT: number;
}

export interface ShiftCashMovementRecord {
  id: string;
  type: 'CASH_IN' | 'CASH_OUT';
  amount: number;
  reason: string;
  createdBy: string;
  createdAt: string;
}

export interface ShiftSummaryRecord {
  id: string;
  branchId: string;
  branchName: string;
  registerNo: string;
  status: 'OPEN' | 'CLOSED';
  cashierId: string;
  cashierName: string;
  cashierUsername: string;
  openedAt: string;
  closedAt: string | null;
  xReadingNo: number | null;
  openingFund: number;
  cashInTotal: number;
  cashOutTotal: number;
  grossSales: number;
  netSales: number;
  cashSales: number;
  othersPayment: number;
  chargeAmount: number;
  discountTotal: number;
  regDiscAmount: number;
  scDiscAmount?: number;
  pwdDiscAmount?: number;
  scLessVatAmount?: number;
  vatableSales: number;
  vatExemptSales: number;
  vatAmount: number;
  voidCount: number;
  voidTotal: number;
  returnCount: number;
  returnTotal: number;
  refundTotal: number;
  totalItems?: number;
  transactionCount: number;
  expectedCash: number;
  actualCashCount: number | null;
  cashDiscrepancy: number | null;
  firstSiNumber: string | null;
  lastSiNumber: string | null;
  paymentBreakdown: PaymentBreakdown;
  denominations: DenominationCounts | null;
  closingNotes: string | null;
  cashMovements: ShiftCashMovementRecord[];
}

export interface ShiftStatePayload {
  currentShift: ShiftSummaryRecord | null;
  recentShifts: ShiftSummaryRecord[];
  openBranchShiftCount: number;
}

export interface ZReadingRecord {
  id: string;
  zReadingNo: number;
  businessDate: string;
  branchId: string;
  branchName: string;
  registerNo: string;
  firstSiNumber: string | null;
  lastSiNumber: string | null;
  shiftCount: number;
  transactionCount: number;
  grossSales: number;
  discountTotal: number;
  regDiscAmount?: number;
  scDiscAmount?: number;
  pwdDiscAmount?: number;
  scLessVatAmount?: number;
  totalItems?: number;
  voidCount: number;
  voidTotal: number;
  returnCount: number;
  returnTotal: number;
  refundTotal?: number;
  netSales: number;
  vatableSales: number;
  vatExemptSales: number;
  vatAmount: number;
  previousGrandTotal: number;
  newGrandTotal: number;
  cashVarianceTotal: number;
  paymentBreakdown: PaymentBreakdown;
  generatedBy: string;
  notes: string | null;
  createdAt: string;
}

export interface ZReadingsPayload {
  zReadings: ZReadingRecord[];
  todayBusinessDate: string;
  todayAlreadyFinalized: boolean;
  openShiftCount: number;
  lastGrandTotal: number;
  nextZReadingNo: number;
}
