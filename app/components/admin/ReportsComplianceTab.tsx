'use client';

import { PrintReportButton } from '../reports/PrintReportButton';
import { ZReadingReport } from '../reports/ZReadingReport';
import { useOperations } from '../OperationsContext';
import React, { useState, useMemo } from 'react';
import {
  Printer,
  Download
} from 'lucide-react';
import {
  ProductMasterRecord,
  SalesInvoiceRecord
} from '../../lib/pasarabu-data';
import { usePersistedState } from '../../lib/usePersistedState';

const COMPLIANCE_SUBTABS = ['supplier_sales', 'bir_scpwd', 'xz_reading', 'transmittal'] as const;

interface ReportsComplianceTabProps {
  products: ProductMasterRecord[];
  invoices: SalesInvoiceRecord[];
  branchName: string;
  branchTin: string;
  branchMin: string;
  branchPermit: string;
}

export function ReportsComplianceTab({
  products,
  invoices,
  branchName,
  branchTin,
  branchMin,
  branchPermit
}: ReportsComplianceTabProps) {
  const { branches } = useOperations();
  const [reportSubTab, setReportSubTab] = usePersistedState<
    'supplier_sales' | 'bir_scpwd' | 'xz_reading' | 'transmittal'
  >('pasarabu-compliance-subtab', 'supplier_sales', COMPLIANCE_SUBTABS);
  const [mallFormat, setMallFormat] = useState<'AYALA' | 'ARANETA' | 'SAP'>('AYALA');
  const [readingMode, setReadingMode] = useState<'X_READING' | 'Z_READING'>('Z_READING');

  // 1. Sales by Supplier
  const supplierSales = useMemo(() => {
    const map = new Map<
      string,
      {
        supplierName: string;
        supplierCode: string;
        terms: string;
        unitsSold: number;
        costTotal: number;
        retailTotal: number;
        grossProfit: number;
      }
    >();

    for (let i = 0; i < products.length; i++) {
      const p = products[i];
      const existing = map.get(p.supplierCode) || {
        supplierName: p.supplierName,
        supplierCode: p.supplierCode,
        terms: p.supplierTerms,
        unitsSold: 0,
        costTotal: 0,
        retailTotal: 0,
        grossProfit: 0
      };
      const cost = p.salesQty * p.unitCost;
      const retail = p.salesQty * p.retailPrice;
      existing.unitsSold += p.salesQty;
      existing.costTotal += cost;
      existing.retailTotal += retail;
      existing.grossProfit += retail - cost;
      map.set(p.supplierCode, existing);
    }

    return Array.from(map.values()).sort((a, b) => b.retailTotal - a.retailTotal);
  }, [products]);

  // 2. BIR Senior Citizen / PWD Sales Book (Screenshot 195745.png)
  const scPwdInvoices = useMemo(
    () =>
      invoices.filter(
        (inv) =>
          inv.status === 'COMPLETED' &&
          (inv.discountType === 'SENIOR' || inv.discountType === 'PWD')
      ),
    [invoices]
  );

  // 3. X-Reading / Z-Reading Totals
  const xzSummary = useMemo(() => {
    let grossSales = 0;
    let totalDiscounts = 0;
    let vatableSales = 0;
    let vatExemptSales = 0;
    let vatAmount = 0;
    let netSales = 0;
    let voidedAmount = 0;

    for (let i = 0; i < invoices.length; i++) {
      const inv = invoices[i];
      if (inv.status === 'VOIDED') {
        voidedAmount += inv.grossAmount;
        continue;
      }
      if (inv.status !== 'COMPLETED') continue;
      grossSales += inv.grossAmount;
      totalDiscounts += inv.discountAmount;
      vatableSales += inv.vatableSales;
      vatExemptSales += inv.vatExemptSales;
      vatAmount += inv.vatAmount;
      netSales += inv.netAmount;
    }

    return {
      grossSales,
      totalDiscounts,
      vatableSales,
      vatExemptSales,
      vatAmount,
      netSales,
      voidedAmount
    };
  }, [invoices]);

  const transmittalPayload = useMemo(() => {
    if (mallFormat === 'AYALA') {
      return [
        `TRN_DATE,TENANT_ID,TERMINAL_NO,GROSS_SLS,DISC_AMT,VAT_AMT,VAT_EXEMPT,NET_SLS,TRX_CNT`,
        `20261028,PSRB-TAG-01,01,${xzSummary.grossSales.toFixed(2)},${xzSummary.totalDiscounts.toFixed(2)},${xzSummary.vatAmount.toFixed(2)},${xzSummary.vatExemptSales.toFixed(2)},${xzSummary.netSales.toFixed(2)},${invoices.length}`
      ].join('\n');
    }
    if (mallFormat === 'ARANETA') {
      return JSON.stringify(
        {
          mallCode: 'ARANETA_CUBAO_PASALUBONG',
          tenantName: 'PASARABU HOUSE OF PASALUBONG',
          reportingDate: '2026-10-28',
          zCounter: 42,
          grossSales: xzSummary.grossSales,
          scPwdDiscounts: xzSummary.totalDiscounts,
          netSales: xzSummary.netSales
        },
        null,
        2
      );
    }
    return [
      `HDR|PASARABU|${branchTin}|20261028|PHP`,
      `LIN|1000|400010|RETAIL_SALES|CR|${xzSummary.netSales.toFixed(2)}`,
      `LIN|1000|210040|OUTPUT_VAT_12|CR|${xzSummary.vatAmount.toFixed(2)}`,
      `LIN|1000|510020|SCPWD_DISC_20|DR|${xzSummary.totalDiscounts.toFixed(2)}`
    ].join('\n');
  }, [mallFormat, xzSummary, invoices.length, branchTin]);

  const handleDownloadTransmittal = () => {
    const ext = mallFormat === 'ARANETA' ? 'json' : mallFormat === 'AYALA' ? 'csv' : 'txt';
    const blob = new Blob([transmittalPayload], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `PASARABU_${mallFormat}_20261028.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex h-full flex-col bg-slate-950 text-slate-100">
      {/* 1. CLEAN TOP REPORT SELECTOR STRIP */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/70 px-4 py-2.5 shrink-0">
        <div className="inline-flex flex-wrap rounded-md border border-slate-800 bg-slate-950 p-0.5">
          <button
            type="button"
            onClick={() => setReportSubTab('supplier_sales')}
            className={`rounded px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
              reportSubTab === 'supplier_sales'
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Sales by supplier
          </button>
          <button
            type="button"
            onClick={() => setReportSubTab('bir_scpwd')}
            className={`rounded px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
              reportSubTab === 'bir_scpwd'
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Senior Citizen / PWD 20% Book
          </button>
          <button
            type="button"
            onClick={() => setReportSubTab('xz_reading')}
            className={`rounded px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
              reportSubTab === 'xz_reading'
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            X / Z-Reading Logs
          </button>
          <button
            type="button"
            onClick={() => setReportSubTab('transmittal')}
            className={`rounded px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
              reportSubTab === 'transmittal'
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Mall E-Sales Transmittal
          </button>
        </div>

        <PrintReportButton
          targetId="tax-active-report"
          title={
            reportSubTab === 'supplier_sales'
              ? 'Sales by Supplier Report'
              : reportSubTab === 'bir_scpwd'
                ? 'BIR Senior / PWD Discount Book'
                : reportSubTab === 'xz_reading'
                  ? 'X / Z-Reading Audit Log'
                  : 'Mall E-Sales Transmittal'
          }
          subtitle={`BIR Compliance · MIN: ${branchMin} · Permit: ${branchPermit}`}
          branch={{ name: branchName, tinNo: branchTin, minNo: branchMin }}
          thirdSignLabel="Approved by / Accountant"
        />
      </div>

      {/* 2. FULL-HEIGHT REPORT CONTENT */}
      <div id="tax-active-report" className="flex-1 overflow-auto bg-slate-950">
        {reportSubTab === 'supplier_sales' && (
          <div className="divide-y divide-slate-800">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-slate-800 bg-slate-900/95 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Supplier Code</th>
                  <th className="px-4 py-2.5">Supplier Name</th>
                  <th className="px-4 py-2.5">Terms</th>
                  <th className="px-4 py-2.5 text-right">Units Sold</th>
                  <th className="px-4 py-2.5 text-right">Total Cost Value</th>
                  <th className="px-4 py-2.5 text-right">Gross Retail Revenue</th>
                  <th className="px-4 py-2.5 text-right">Store Gross Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {supplierSales.map((s) => (
                  <tr key={s.supplierCode} className="hover:bg-slate-900/80 transition-colors">
                    <td className="px-4 py-2.5 font-mono text-slate-400">{s.supplierCode}</td>
                    <td className="px-4 py-2.5 font-medium text-white">{s.supplierName}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                          s.terms === 'CONS'
                            ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {s.terms}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-200">
                      {s.unitsSold}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-300">
                      ₱{s.costTotal.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-white">
                      ₱{s.retailTotal.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-emerald-400">
                      ₱{s.grossProfit.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>


          </div>
        )}

        {reportSubTab === 'bir_scpwd' && (
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 border-b border-slate-800 bg-slate-900/95 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-3 py-2.5">Date</th>
                <th className="px-3 py-2.5">Customer Name</th>
                <th className="px-3 py-2.5">OSCA / PWD ID</th>
                <th className="px-3 py-2.5">Type</th>
                <th className="px-3 py-2.5">SI Number</th>
                <th className="px-3 py-2.5 text-right">Gross Sales</th>
                <th className="px-3 py-2.5 text-right">VAT Exempt Sales</th>
                <th className="px-3 py-2.5 text-right">20% Discount</th>
                <th className="px-3 py-2.5 text-right">Net Sales</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {scPwdInvoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-900/80">
                  <td className="px-3 py-2.5 font-mono text-slate-400">{inv.dateOnly}</td>
                  <td className="px-3 py-2.5 font-medium text-white">{inv.customerName}</td>
                  <td className="px-3 py-2.5 font-mono text-slate-300">
                    {inv.scPwdId || '12345'}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                      {inv.discountType}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-slate-300">{inv.siNumber}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-slate-300">
                    ₱{inv.grossAmount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-slate-300">
                    ₱{inv.vatExemptSales.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-amber-400">
                    -₱{inv.discountAmount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold text-white">
                    ₱{inv.netAmount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {reportSubTab === 'xz_reading' && (
          <div className="p-6 flex flex-col items-center">
            <div className="mb-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setReadingMode('X_READING')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  readingMode === 'X_READING'
                    ? 'bg-orange-600 text-white'
                    : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                Shift X-Reading
              </button>
              <button
                type="button"
                onClick={() => setReadingMode('Z_READING')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  readingMode === 'Z_READING'
                    ? 'bg-orange-600 text-white'
                    : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                End-of-Day Z-Reading
              </button>
            </div>

            <ZReadingReport
              id="tax-reading"
              reading={readingMode === 'Z_READING' ? 'Z' : 'X'}
              invoices={invoices}
              branch={
                branches.find((b) => b.name === branchName) ??
                branches[0] ?? {
                  id: '',
                  code: 'BRANCH',
                  name: branchName,
                  shortName: branchName,
                  address: '',
                  tinNo: branchTin,
                  minNo: branchMin,
                  permitNo: branchPermit,
                  shiftNo: 'LIVE',
                  registerNo: 'COUNTER-01'
                }
              }
            />
          </div>
        )}

        {reportSubTab === 'transmittal' && (
          <div className="p-6 max-w-3xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {(['AYALA', 'ARANETA', 'SAP'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setMallFormat(fmt)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                      mallFormat === fmt
                        ? 'bg-orange-600 text-white'
                        : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {fmt} E-Sales Format
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleDownloadTransmittal}
                className="inline-flex items-center gap-1.5 rounded-md bg-orange-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Transmittal File</span>
              </button>
            </div>
            <pre className="rounded-lg border border-slate-800 bg-slate-900 p-4 font-mono text-xs text-slate-200 overflow-x-auto">
              {transmittalPayload}
            </pre>
          </div>
        )}
      </div>

      {/* 3. STICKY BOTTOM SUMMARY STRIP */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 bg-slate-900 px-4 py-2.5 text-xs shrink-0 font-mono">
        <div className="flex flex-wrap items-center gap-5">
          <span>
            Gross Sales: <strong className="text-white">₱{xzSummary.grossSales.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
          </span>
          <span className="text-slate-700">•</span>
          <span>
            SC/PWD Discounts:{' '}
            <strong className="text-amber-400">-₱{xzSummary.totalDiscounts.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
          </span>
          <span className="text-slate-700">•</span>
          <span>
            12% Output VAT: <strong className="text-white">₱{xzSummary.vatAmount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
          </span>
        </div>
        <span>
          Net Statutory Sales:{' '}
          <strong className="text-emerald-400">₱{xzSummary.netSales.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
        </span>
      </div>
    </div>
  );
}
