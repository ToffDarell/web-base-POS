'use client';

import type { BranchInfo } from './pasarabu-data';
import {
  DENOMINATION_SPECS,
  type DenominationCounts,
  type PaymentBreakdown,
  type ShiftSummaryRecord
} from './shift-types';

function escapeHtml(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtNum(n: number): string {
  const safe = Number.isFinite(n) ? n : 0;
  return safe.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function padCounter(n: number | null | undefined, digits = 10): string {
  const safe = Math.max(0, Math.floor(Number(n ?? 0)));
  return String(safe).padStart(digits, '0');
}

function padSi(si: string | null | undefined): string {
  if (!si || si === 'None') return '0000000000000';
  const digitsOnly = si.replace(/\D/g, '');
  if (digitsOnly.length > 0 && digitsOnly.length <= 13) {
    return digitsOnly.padStart(13, '0');
  }
  return si;
}

function formatManilaDateStamp(d: Date): { dateLine: string; timeLine: string; printedLine: string } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).formatToParts(d);

  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const dateLine = `${get('month')}-${get('day')}-${get('year')}`;
  const timeLine = `${get('hour')}:${get('minute')}:${get('second')}`;

  const printedParts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    month: '2-digit',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).formatToParts(d);
  const pg = (t: string) => printedParts.find((p) => p.type === t)?.value ?? '';
  const printedLine = `${pg('month')}/${pg('day')}/${pg('year')} ${pg('hour')}:${pg('minute')} ${pg('dayPeriod').toUpperCase()}`;

  return { dateLine, timeLine, printedLine };
}

function buildOthersRows(pb: PaymentBreakdown): string {
  const rows: string[] = [];
  if (pb.GCASH > 0) rows.push(`<tr><td style="padding-left:8px;">GCASH:</td><td class="r">${fmtNum(pb.GCASH)}</td></tr>`);
  if (pb.MAYA > 0) rows.push(`<tr><td style="padding-left:8px;">MAYA:</td><td class="r">${fmtNum(pb.MAYA)}</td></tr>`);
  if (pb.CREDIT_CARD > 0) rows.push(`<tr><td style="padding-left:8px;">CARD:</td><td class="r">${fmtNum(pb.CREDIT_CARD)}</td></tr>`);
  return rows.join('');
}

const DOUBLE_RULE = '<div style="text-align:left;line-height:1;margin:1px 0;">==================</div>';
const THIN_RULE = '<hr class="solid"/>';

export interface ZReadSlipData {
  zCounterNo: number;
  resetCounter?: number;
  isPreview?: boolean;
  registerNo?: string;
  beginBalance: number;
  endingBalance: number;
  transactionCount: number;
  firstSiNumber: string | null;
  lastSiNumber: string | null;
  netAmount: number;
  totalRefund: number;
  totalReturns: number;
  totalVoid: number;
  totalItems: number;
  regDiscount: number;
  lineRegDisc?: number;
  coopLessVat?: number;
  chargeAmount: number;
  serviceCharge?: number;
  pointsRedeemed?: number;
  cashSales: number;
  paymentBreakdown: PaymentBreakdown;
  scLessVatAmount: number;
  scDiscVatExempt: number;
  grossAmount: number;
  preparedBy?: string;
  timestamp?: Date;
}

/**
 * Generates the client's exact BIR thermal Z-Reading format (`>>> ZREAD REPORT <<<`).
 */
export function buildZReadThermalHtml(branch: BranchInfo, data: ZReadSlipData): string {
  const { dateLine, timeLine, printedLine } = formatManilaDateStamp(data.timestamp ?? new Date());
  const totalOthers =
    Math.round(
      ((data.paymentBreakdown.GCASH || 0) +
        (data.paymentBreakdown.MAYA || 0) +
        (data.paymentBreakdown.CREDIT_CARD || 0)) *
        100
    ) / 100;
  const tid = data.registerNo || branch.registerNo || 'T01';
  const resetCounter = String(data.resetCounter ?? 1).padStart(3, '0');
  const tinLabel = branch.tinNo?.toUpperCase().includes('NON') ? 'NONVAT REG TIN' : 'VAT REG TIN';

  return `
    <div style="text-align:center;line-height:1.15;">
      <div class="bold" style="font-size:11px;">PASARABU — ${escapeHtml(branch.name)}</div>
      ${branch.address ? `<div class="small">${escapeHtml(branch.address)}</div>` : ''}
      <div class="small">${tinLabel}: ${escapeHtml(branch.tinNo || '000-000-000-00000')}</div>
      <div class="small">MIN : ${escapeHtml(branch.minNo || '0000-000000-00000')}</div>
      <div class="small">SERIAL NO : ${escapeHtml(branch.permitNo || '0000-0000-0000')}</div>
      <div class="bold" style="margin-top:2px;font-size:11px;">&gt;&gt;&gt; ZREAD REPORT &lt;&lt;&lt;</div>
      ${data.isPreview ? '<div class="small bold">(LIVE PREVIEW — UNPOSTED)</div>' : ''}
    </div>
    ${THIN_RULE}
    <div style="text-align:center;line-height:1.15;">
      <div class="bold">${escapeHtml(dateLine)}</div>
      <div>${escapeHtml(timeLine)}</div>
    </div>
    ${THIN_RULE}
    <table>
      <tr><td>TID:</td><td class="r">${escapeHtml(tid)}</td></tr>
      <tr><td>Z-COUNTER NO:</td><td class="r">${padCounter(data.zCounterNo, 10)}</td></tr>
      <tr><td></td><td class="r">RESET COUNTER: ${resetCounter}</td></tr>
      <tr><td>BEGIN BALANCE:</td><td class="r">${fmtNum(data.beginBalance)}</td></tr>
      <tr><td>ENDING BALANCE:</td><td class="r">${fmtNum(data.endingBalance)}</td></tr>
      <tr><td>T COUNT:</td><td class="r">${data.transactionCount}</td></tr>
      <tr><td>BEGIN S.I#</td><td class="r">${escapeHtml(padSi(data.firstSiNumber))}</td></tr>
      <tr><td>END S.I#</td><td class="r">${escapeHtml(padSi(data.lastSiNumber))}</td></tr>
    </table>
    ${THIN_RULE}
    <table>
      <tr><td>NET AMOUNT:</td><td class="r">${fmtNum(data.netAmount)}</td></tr>
      <tr><td>TOTAL REFUND:</td><td class="r">${fmtNum(data.totalRefund)}</td></tr>
      <tr><td>TOTAL RETURNS:</td><td class="r">${fmtNum(data.totalReturns)}</td></tr>
      <tr><td>TOTAL VOID:</td><td class="r">${fmtNum(data.totalVoid)}</td></tr>
      <tr><td>TOTAL ITEMS:</td><td class="r">${fmtNum(data.totalItems)}</td></tr>
      <tr><td>REG DISCOUNT:</td><td class="r">${fmtNum(data.regDiscount)}</td></tr>
      <tr><td>LINE REG DISC:</td><td class="r">${fmtNum(data.lineRegDisc ?? 0)}</td></tr>
      <tr><td>COOP LESS VAT:</td><td class="r">${fmtNum(data.coopLessVat ?? 0)}</td></tr>
      <tr><td>CHARGE AMOUNT:</td><td class="r">${fmtNum(data.chargeAmount)}</td></tr>
      <tr><td>SERVICE CHARGE:</td><td class="r">${fmtNum(data.serviceCharge ?? 0)}</td></tr>
      <tr><td>POINTS REDEEMED:</td><td class="r">${fmtNum(data.pointsRedeemed ?? 0)}</td></tr>
      <tr><td>CASH SALES:</td><td class="r">${fmtNum(data.cashSales)}</td></tr>
      <tr><td colspan="2">OTHERS PAYMENT===:</td></tr>
      ${buildOthersRows(data.paymentBreakdown)}
      <tr><td>TOTAL OTHERS:</td><td class="r">${fmtNum(totalOthers)}</td></tr>
    </table>
    ${DOUBLE_RULE}
    <table>
      <tr><td>SC LESS VAT AMOUNT:</td><td class="r">${fmtNum(data.scLessVatAmount)}</td></tr>
      <tr><td>SC DISC VAT-EXEMPT:</td><td class="r">${fmtNum(data.scDiscVatExempt)}</td></tr>
    </table>
    ${DOUBLE_RULE}
    ${DOUBLE_RULE}
    <table>
      <tr class="bold"><td>GROSS AMOUNT:</td><td class="r">${fmtNum(data.grossAmount)}</td></tr>
    </table>
    ${DOUBLE_RULE}
    ${THIN_RULE}
    <div style="text-align:center;margin:3px 0;line-height:1.15;">
      <div class="bold">ACCUMULATED GRAND TOTAL</div>
      <div class="bold" style="font-size:12px;margin-top:1px;">${fmtNum(data.endingBalance)}</div>
    </div>
    ${THIN_RULE}
    <table>
      <tr><td>PRINTED:</td><td class="r">${escapeHtml(printedLine)}</td></tr>
    </table>
    <div style="text-align:center;margin-top:3px;line-height:1.15;" class="small">
      <div>POS PROVIDER: PASARABU POS SYSTEM</div>
      <div>PTU: ${escapeHtml(branch.permitNo || '0000-0000-0000')}</div>
      <div>MIN: ${escapeHtml(branch.minNo || '0000-000000-00000')}</div>
      <div class="bold" style="margin-top:1px;">THIS SERVES AS A SALES INVOICE</div>
    </div>
    <div style="margin-top:8px;font-size:9.5px;line-height:1.45;">
      <div>Prepared by: ${data.preparedBy ? escapeHtml(data.preparedBy) : '_______________________'}</div>
      <div>Cashier:     _______________________</div>
    </div>
  `;
}

/**
 * Generates the client's exact thermal X-Reading format (`>>> XREAD REPORT <<<`),
 * optionally followed by the cash denomination tally when counted.
 */
export function buildXReadThermalHtml(
  branch: BranchInfo,
  shift: ShiftSummaryRecord,
  options?: {
    denominations?: DenominationCounts | null;
    actualCashCount?: number | null;
    timestamp?: Date;
  }
): string {
  const { dateLine, timeLine, printedLine } = formatManilaDateStamp(
    options?.timestamp ?? (shift.closedAt ? new Date(shift.closedAt) : new Date())
  );
  const denoms = options?.denominations !== undefined ? options.denominations : shift.denominations;
  const totalCount =
    options?.actualCashCount != null
      ? options.actualCashCount
      : shift.actualCashCount != null
        ? shift.actualCashCount
        : shift.expectedCash;
  const variance = Math.round((totalCount - shift.expectedCash) * 100) / 100;
  const tid = shift.registerNo || branch.registerNo || 'T01';
  const totalOthers =
    Math.round(
      ((shift.paymentBreakdown.GCASH || 0) +
        (shift.paymentBreakdown.MAYA || 0) +
        (shift.paymentBreakdown.CREDIT_CARD || 0)) *
        100
    ) / 100;

  const slipDenomLabel = (v: number) =>
    v < 1 ? `.${String(Math.round(v * 100)).padStart(2, '0')}` : String(v);
  const hasAnyDenom = denoms
    ? DENOMINATION_SPECS.some((s) => (denoms[s.key] || 0) > 0)
    : false;
  const denomRows =
    denoms && hasAnyDenom
      ? DENOMINATION_SPECS.map((s) => {
          const qty = denoms[s.key] || 0;
          return `<tr>
            <td class="qty">${qty.toLocaleString('en-PH')}</td>
            <td class="x">X ${slipDenomLabel(s.value)}</td>
            <td class="r">${fmtNum(qty * s.value)}</td>
          </tr>`;
        }).join('')
      : '';

  return `
    <div style="text-align:center;line-height:1.15;">
      <div class="bold" style="font-size:11px;">PASARABU — ${escapeHtml(branch.name)}</div>
      ${branch.address ? `<div class="small">${escapeHtml(branch.address)}</div>` : ''}
      <div class="bold" style="margin-top:2px;font-size:11px;">&gt;&gt;&gt; XREAD REPORT &lt;&lt;&lt;</div>
    </div>
    ${THIN_RULE}
    <div style="text-align:center;line-height:1.15;">
      <div class="bold">${escapeHtml(dateLine)}</div>
      <div>${escapeHtml(timeLine)}</div>
    </div>
    ${THIN_RULE}
    <table>
      <tr><td>TID:</td><td class="r">${escapeHtml(tid)}</td></tr>
      <tr><td>T. REPORT NO:</td><td class="r">${shift.xReadingNo ? padCounter(shift.xReadingNo, 10) : 'INTERIM'}</td></tr>
      <tr><td>T COUNT:</td><td class="r">${shift.transactionCount}</td></tr>
      <tr><td>BEGIN S.I#</td><td class="r">${escapeHtml(padSi(shift.firstSiNumber))}</td></tr>
      <tr><td>END S.I#</td><td class="r">${escapeHtml(padSi(shift.lastSiNumber))}</td></tr>
    </table>
    ${THIN_RULE}
    <table>
      <tr><td>NET AMOUNT:</td><td class="r">${fmtNum(shift.netSales)}</td></tr>
      <tr><td>TOTAL REFUND:</td><td class="r">${fmtNum(shift.refundTotal)}</td></tr>
      <tr><td>TOTAL RETURNS:</td><td class="r">${fmtNum(shift.returnTotal)}</td></tr>
      <tr><td>TOTAL VOID:</td><td class="r">${fmtNum(shift.voidTotal)}</td></tr>
      <tr><td>TOTAL ITEMS:</td><td class="r">${fmtNum(shift.totalItems ?? shift.transactionCount)}</td></tr>
      <tr><td>REG DISCOUNT:</td><td class="r">${fmtNum(shift.regDiscAmount)}</td></tr>
      <tr><td>LINE REG DISC:</td><td class="r">${fmtNum(0)}</td></tr>
      <tr><td>COOP LESS VAT:</td><td class="r">${fmtNum(0)}</td></tr>
      <tr><td>CHARGE AMOUNT:</td><td class="r">${fmtNum(shift.chargeAmount)}</td></tr>
      <tr><td>SERVICE CHARGE:</td><td class="r">${fmtNum(0)}</td></tr>
      <tr><td>CASH OUT:</td><td class="r">${fmtNum(shift.cashOutTotal)}</td></tr>
      <tr><td>CASH IN:</td><td class="r">${fmtNum(shift.cashInTotal)}</td></tr>
      <tr><td>POINTS REDEEMED:</td><td class="r">${fmtNum(0)}</td></tr>
      <tr><td>CASH SALES:</td><td class="r">${fmtNum(shift.cashSales)}</td></tr>
      <tr><td colspan="2">OTHERS PAYMENT===:</td></tr>
      ${buildOthersRows(shift.paymentBreakdown)}
      <tr><td>TOTAL OTHERS:</td><td class="r">${fmtNum(totalOthers)}</td></tr>
    </table>
    ${DOUBLE_RULE}
    <table>
      <tr><td>SC DISC:</td><td class="r">${fmtNum(shift.scDiscAmount ?? 0)}</td></tr>
    </table>
    ${DOUBLE_RULE}
    <table>
      <tr><td>PWD DISC:</td><td class="r">${fmtNum(shift.pwdDiscAmount ?? 0)}</td></tr>
    </table>
    ${DOUBLE_RULE}
    <table>
      <tr class="bold"><td>GROSS AMOUNT:</td><td class="r">${fmtNum(shift.grossSales)}</td></tr>
    </table>
    ${DOUBLE_RULE}
    <div class="bold" style="margin-top:1px;">BREAKDOWN</div>
    ${DOUBLE_RULE}
    <table>
      <tr><td>TOTAL COUNT:</td><td class="r">${fmtNum(totalCount)}</td></tr>
      <tr><td>OPENING FUND:</td><td class="r">${fmtNum(shift.openingFund)}</td></tr>
      <tr><td>CASH SALES:-&gt;</td><td class="r">${fmtNum(shift.cashSales)}</td></tr>
      <tr><td>T. CASH OUT:</td><td class="r">${fmtNum(shift.cashOutTotal)}</td></tr>
      <tr class="bold"><td>VARIANCE:</td><td class="r">${fmtNum(variance)}</td></tr>
    </table>
    ${DOUBLE_RULE}
    <div style="margin-top:1px;">CASH OUT</div>
    ${THIN_RULE}
    ${
      denomRows
        ? `
      <div class="bold" style="text-align:center;margin:2px 0 1px;">DENOMINATION</div>
      <table>${denomRows}</table>
      ${THIN_RULE}
    `
        : ''
    }
    <div style="text-align:center;margin-top:6px;line-height:1.2;">
      <div class="bold">${escapeHtml((shift.cashierUsername || shift.cashierName).toUpperCase())}</div>
      <div>${escapeHtml(shift.cashierName || 'Cashier Name')}</div>
    </div>
    <table style="margin-top:4px;">
      <tr><td>PRINTED:</td><td class="r">${escapeHtml(printedLine)}</td></tr>
    </table>
    <div style="margin-top:8px;font-size:9.5px;line-height:1.45;">
      <div>Prepared by: _______________________</div>
      <div>Cashier:     _______________________</div>
    </div>
  `;
}
