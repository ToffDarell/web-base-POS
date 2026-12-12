'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileImage,
  PackageCheck,
  Pencil,
  Printer,
  Trash2,
  Upload,
  Wallet,
  X
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { printHtmlDocument } from '../../lib/print-slip';
import type {
  SupplierCatalogItemRecord,
  SupplierPayableRecord,
  SupplierPaymentMethod,
  SupplierPaymentRecord
} from '../../lib/restock-types';

const peso = (n: number) =>
  `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const PAYMENT_METHOD_LABELS: Record<SupplierPaymentMethod, string> = {
  CASH: 'Cash',
  BANK_TRANSFER: 'Bank transfer',
  GCASH: 'GCash',
  CHECK_PDC: 'Check / PDC'
};

function formatAmountInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  const parts = cleaned.split('.');
  const intPart = (parts[0] || '').replace(/^0+(?=\d)/, '');
  const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  if (parts.length > 1) {
    return `${withCommas || '0'}.${parts.slice(1).join('').slice(0, 2)}`;
  }
  return withCommas;
}

function formatMoneyInputValue(amount: number): string {
  return amount.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function readProofFile(file: File): Promise<{ dataUrl: string; fileName: string }> {
  const maxPdfBytes = 2 * 1024 * 1024;
  if (file.type === 'application/pdf') {
    if (file.size > maxPdfBytes) {
      throw new Error('PDF proof must be under 2 MB.');
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Could not read PDF file.'));
      reader.readAsDataURL(file);
    });
    return { dataUrl, fileName: file.name };
  }

  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image (JPG, PNG, WebP) or PDF receipt.');
  }

  // Auto-compress image client-side so uploads stay crisp & instant
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });

  const compressedUrl = await new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1400;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const out = canvas.toDataURL('image/jpeg', 0.82);
      resolve(out.length < rawUrl.length ? out : rawUrl);
    };
    img.onerror = () => resolve(rawUrl);
    img.src = rawUrl;
  });

  return { dataUrl: compressedUrl, fileName: file.name };
}

interface EnrichedPaymentRow extends SupplierPaymentRecord {
  payableId: string;
  billNumber: string;
  drNumber: string | null;
  supplierName: string;
  branchName: string;
  billStatus: SupplierPayableRecord['status'];
  billAmountDue: number;
  billAmountPaid: number;
  billBalanceDue: number;
}

function printPaymentHistoryLedger(
  rows: EnrichedPaymentRow[],
  branchName: string,
  supplierFilterLabel: string
) {
  const total = rows.reduce((s, r) => s + r.amount, 0);
  const nowStr = new Date().toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
  const bodyRows = rows
    .map(
      (r) => `
      <tr>
        <td style="white-space:nowrap;">${escapeHtml(formatPaidDateTime(r.paidAt))}</td>
        <td><strong>${escapeHtml(r.supplierName)}</strong><br/><span style="font-size:10px;color:#64748b;">${escapeHtml(r.branchName)}</span></td>
        <td style="font-family:monospace;white-space:nowrap;">${escapeHtml(r.billNumber)}${r.drNumber ? `<br/><span style="font-size:10px;color:#64748b;">${escapeHtml(r.drNumber)}</span>` : ''}</td>
        <td>${escapeHtml(PAYMENT_METHOD_LABELS[r.method] || r.method)}</td>
        <td>${escapeHtml([r.referenceNo ? `Ref: ${r.referenceNo}` : '', r.notes].filter(Boolean).join(' · ') || '—')}</td>
        <td>${escapeHtml(r.recordedBy)}</td>
        <td style="text-align:right;font-family:monospace;font-weight:700;white-space:nowrap;">${escapeHtml(peso(r.amount))}</td>
      </tr>`
    )
    .join('');

  printHtmlDocument(
    'Supplier Payment History',
    `
      <div style="font-family:system-ui,-apple-system,sans-serif;color:#0f172a;padding:12px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:14px;">
          <div>
            <div style="font-size:18px;font-weight:800;letter-spacing:-0.02em;">PASARABU — Supplier Payment History</div>
            <div style="font-size:12px;color:#475569;margin-top:2px;">${escapeHtml(branchName)} · Filter: ${escapeHtml(supplierFilterLabel)}</div>
          </div>
          <div style="text-align:right;font-size:11px;color:#475569;">
            <div>Printed: ${escapeHtml(nowStr)}</div>
            <div>Transactions: <strong>${rows.length}</strong></div>
          </div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:11px;">
          <thead>
            <tr style="background:#f1f5f9;border-bottom:1px solid #cbd5e1;text-align:left;">
              <th style="padding:7px 6px;">Date Paid</th>
              <th style="padding:7px 6px;">Supplier</th>
              <th style="padding:7px 6px;">Bill / DR #</th>
              <th style="padding:7px 6px;">Method</th>
              <th style="padding:7px 6px;">Reference / Notes</th>
              <th style="padding:7px 6px;">Recorded By</th>
              <th style="padding:7px 6px;text-align:right;">Amount Paid</th>
            </tr>
          </thead>
          <tbody>
            ${bodyRows}
          </tbody>
          <tfoot>
            <tr style="border-top:2px solid #0f172a;background:#f8fafc;">
              <td colspan="6" style="padding:8px 6px;font-weight:700;text-align:right;">TOTAL PAYMENTS RECORDED</td>
              <td style="padding:8px 6px;text-align:right;font-family:monospace;font-size:13px;font-weight:800;">${escapeHtml(peso(total))}</td>
            </tr>
          </tfoot>
        </table>
      </div>`,
    'report'
  );
}

function printSupplierPaymentVoucher(row: EnrichedPaymentRow, branchName: string) {
  const nowStr = new Date().toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
  printHtmlDocument(
    `Payment Voucher - ${row.billNumber}`,
    `
      <div style="font-family:system-ui,-apple-system,sans-serif;color:#0f172a;padding:16px;border:1px solid #cbd5e1;border-radius:8px;max-width:560px;margin:0 auto;">
        <div style="text-align:center;border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:14px;">
          <div style="font-size:16px;font-weight:800;">PASARABU RETAIL &amp; WHOLESALE</div>
          <div style="font-size:11px;color:#475569;">${escapeHtml(branchName)}</div>
          <div style="font-size:13px;font-weight:700;margin-top:6px;letter-spacing:0.06em;">SUPPLIER PAYMENT VOUCHER</div>
        </div>
        <table style="width:100%;font-size:12px;border-collapse:collapse;margin-bottom:14px;">
          <tr><td style="padding:4px 0;color:#64748b;width:36%;">Payee / Supplier:</td><td style="padding:4px 0;font-weight:700;">${escapeHtml(row.supplierName)}</td></tr>
          <tr><td style="padding:4px 0;color:#64748b;">Bill / Delivery #:</td><td style="padding:4px 0;font-family:monospace;">${escapeHtml(row.billNumber)}${row.drNumber ? ` (${escapeHtml(row.drNumber)})` : ''}</td></tr>
          <tr><td style="padding:4px 0;color:#64748b;">Date Paid:</td><td style="padding:4px 0;">${escapeHtml(formatPaidDateTime(row.paidAt))}</td></tr>
          <tr><td style="padding:4px 0;color:#64748b;">Payment Method:</td><td style="padding:4px 0;">${escapeHtml(PAYMENT_METHOD_LABELS[row.method] || row.method)}</td></tr>
          <tr><td style="padding:4px 0;color:#64748b;">Reference / Check #:</td><td style="padding:4px 0;font-family:monospace;">${escapeHtml(row.referenceNo || '—')}</td></tr>
          <tr><td style="padding:4px 0;color:#64748b;">Remarks:</td><td style="padding:4px 0;">${escapeHtml(row.notes || '—')}</td></tr>
          <tr><td style="padding:4px 0;color:#64748b;">Proof Attached:</td><td style="padding:4px 0;">${row.proofImageUrl ? escapeHtml(row.proofFileName || 'Yes') : 'None'}</td></tr>
        </table>
        <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;padding:12px;display:flex;justify-content:space-between;align-items:center;margin-bottom:22px;">
          <div>
            <div style="font-size:11px;color:#64748b;">AMOUNT PAID</div>
            <div style="font-size:10px;color:#64748b;">Bill Total: ${escapeHtml(peso(row.billAmountDue))} · Remaining Balance: ${escapeHtml(peso(row.billBalanceDue))}</div>
          </div>
          <div style="font-family:monospace;font-size:20px;font-weight:800;">${escapeHtml(peso(row.amount))}</div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px;text-align:center;font-size:10px;color:#475569;margin-top:26px;">
          <div><div style="border-top:1px solid #334155;padding-top:4px;">Prepared By (${escapeHtml(row.recordedBy)})</div></div>
          <div><div style="border-top:1px solid #334155;padding-top:4px;">Approved By (Admin)</div></div>
          <div><div style="border-top:1px solid #334155;padding-top:4px;">Received By (Supplier)</div></div>
        </div>
        <div style="margin-top:14px;font-size:9px;color:#94a3b8;text-align:right;">Printed ${escapeHtml(nowStr)}</div>
      </div>`,
    'report'
  );
}

function PaymentActionModals({
  isAdmin,
  editingPayment,
  onCloseEdit,
  deletingPayment,
  onCloseDelete,
  viewingProof,
  onCloseProof,
  onUpdatePayment,
  onDeletePayment
}: {
  isAdmin: boolean;
  editingPayment: EnrichedPaymentRow | null;
  onCloseEdit: () => void;
  deletingPayment: EnrichedPaymentRow | null;
  onCloseDelete: () => void;
  viewingProof: EnrichedPaymentRow | null;
  onCloseProof: () => void;
  onUpdatePayment?: (
    paymentId: string,
    payload: {
      amount?: number;
      method?: SupplierPaymentMethod;
      referenceNo?: string;
      notes?: string;
      proofImageUrl?: string | null;
      proofFileName?: string | null;
    }
  ) => Promise<void>;
  onDeletePayment?: (paymentId: string) => Promise<void>;
}) {
  const [editAmount, setEditAmount] = useState('');
  const [editMethod, setEditMethod] = useState<SupplierPaymentMethod>('BANK_TRANSFER');
  const [editRef, setEditRef] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editProofUrl, setEditProofUrl] = useState<string | null>(null);
  const [editProofName, setEditProofName] = useState<string | null>(null);
  const [proofChanged, setProofChanged] = useState(false);
  const [editError, setEditError] = useState('');
  const [busy, setBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const lastEditIdRef = useRef<string | null>(null);

  if (editingPayment && lastEditIdRef.current !== editingPayment.id) {
    lastEditIdRef.current = editingPayment.id;
    setEditAmount(formatMoneyInputValue(editingPayment.amount));
    setEditMethod(editingPayment.method);
    setEditRef(editingPayment.referenceNo || '');
    setEditNotes(editingPayment.notes || '');
    setEditProofUrl(editingPayment.proofImageUrl ?? null);
    setEditProofName(editingPayment.proofFileName ?? null);
    setProofChanged(false);
    setEditError('');
  }
  if (!editingPayment && lastEditIdRef.current !== null) {
    lastEditIdRef.current = null;
  }

  const maxAllowedAmount = editingPayment
    ? Math.max(0, Math.round((editingPayment.billBalanceDue + editingPayment.amount) * 100) / 100)
    : 0;

  return (
    <>
      {/* Edit Payment Modal */}
      {editingPayment && onUpdatePayment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
          onClick={() => {
            if (!busy) onCloseEdit();
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-border bg-card p-5 text-card-foreground shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Edit payment · {editingPayment.billNumber}
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {editingPayment.supplierName} · Max allowed:{' '}
                  <strong className="font-mono text-foreground">{peso(maxAllowedAmount)}</strong>
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={onCloseEdit}
                className="rounded-lg p-1 text-muted-foreground hover:bg-accent cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const amt = Number(editAmount.replace(/,/g, ''));
                if (isAdmin) {
                  if (!Number.isFinite(amt) || amt <= 0) {
                    setEditError('Enter a payment amount greater than 0.');
                    return;
                  }
                  if (amt > maxAllowedAmount + 0.005) {
                    setEditError(
                      `Edited amount cannot exceed maximum bill balance (${peso(maxAllowedAmount)}).`
                    );
                    return;
                  }
                }
                setEditError('');
                setBusy(true);
                try {
                  await onUpdatePayment(editingPayment.id, {
                    ...(isAdmin ? { amount: amt } : {}),
                    method: editMethod,
                    referenceNo: editRef.trim(),
                    notes: editNotes.trim(),
                    ...(proofChanged
                      ? { proofImageUrl: editProofUrl, proofFileName: editProofName }
                      : {})
                  });
                  onCloseEdit();
                } catch (err) {
                  setEditError(err instanceof Error ? err.message : 'Unable to update payment.');
                } finally {
                  setBusy(false);
                }
              }}
              className="space-y-3 text-xs"
            >
              {editError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-300 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/15 px-3 py-2 text-rose-800 dark:text-rose-200"
                >
                  {editError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-medium text-muted-foreground">Amount paid (₱)</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    disabled={!isAdmin}
                    value={editAmount}
                    onChange={(e) => setEditAmount(formatAmountInput(e.target.value))}
                    onBlur={() => {
                      const n = Number(editAmount.replace(/,/g, ''));
                      if (Number.isFinite(n) && n > 0) setEditAmount(formatMoneyInputValue(n));
                    }}
                    className="h-9 w-full rounded-lg border border-input bg-background px-2.5 font-mono text-foreground focus:border-primary focus:outline-hidden disabled:opacity-60"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-medium text-muted-foreground">Payment method</span>
                  <select
                    value={editMethod}
                    onChange={(e) => setEditMethod(e.target.value as SupplierPaymentMethod)}
                    className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-foreground focus:border-primary focus:outline-hidden cursor-pointer"
                  >
                    <option value="BANK_TRANSFER">Bank transfer</option>
                    <option value="GCASH">GCash / Maya</option>
                    <option value="CHECK_PDC">Check / PDC</option>
                    <option value="CASH">Cash</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-medium text-muted-foreground">Reference / Check #</span>
                <input
                  type="text"
                  maxLength={80}
                  value={editRef}
                  onChange={(e) => setEditRef(e.target.value)}
                  placeholder="e.g. BDO-882910 or Check #004512"
                  className="h-9 w-full rounded-lg border border-input bg-background px-2.5 font-mono text-foreground focus:border-primary focus:outline-hidden"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-medium text-muted-foreground">Notes</span>
                <input
                  type="text"
                  maxLength={400}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Optional remittance remarks"
                  className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-foreground focus:border-primary focus:outline-hidden"
                />
              </label>

              <div className="space-y-1.5">
                <span className="block font-medium text-muted-foreground">
                  Proof of payment (JPG, PNG, WebP, PDF)
                </span>
                <div className="flex items-center gap-2">
                  <label className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground hover:bg-accent active:scale-[0.97] transition-[background-color,transform] duration-150 cursor-pointer">
                    <Upload className="h-3.5 w-3.5 text-orange-600" aria-hidden="true" />
                    <span>{editProofUrl ? 'Replace file' : 'Upload proof'}</span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      className="sr-only"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const res = await readProofFile(file);
                          setEditProofUrl(res.dataUrl);
                          setEditProofName(res.fileName);
                          setProofChanged(true);
                          setEditError('');
                        } catch (err) {
                          setEditError(
                            err instanceof Error ? err.message : 'Unable to attach file.'
                          );
                        }
                      }}
                    />
                  </label>
                  {editProofUrl && (
                    <>
                      <span className="truncate text-[11px] text-emerald-700 dark:text-emerald-400">
                        {editProofName || 'Attached'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditProofUrl(null);
                          setEditProofName(null);
                          setProofChanged(true);
                        }}
                        className="ml-auto text-[11px] font-medium text-rose-600 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-border pt-3">
                <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onCloseEdit}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={busy}>
                  {busy ? 'Saving…' : 'Save changes'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel / Delete Payment Confirmation Modal */}
      {deletingPayment && isAdmin && onDeletePayment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
          onClick={() => {
            if (!busy) onCloseDelete();
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-border bg-card p-5 text-card-foreground shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-foreground">Cancel &amp; delete payment?</h3>
                <p className="mt-1 text-muted-foreground">
                  This will remove the{' '}
                  <strong className="font-mono text-foreground">{peso(deletingPayment.amount)}</strong>{' '}
                  payment for <strong>{deletingPayment.supplierName}</strong> ({deletingPayment.billNumber}).
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={onCloseDelete}
                className="rounded-lg p-1 text-muted-foreground hover:bg-accent cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-lg border border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-300">
              The bill&apos;s remaining balance will automatically increase by{' '}
              <strong className="font-mono">{peso(deletingPayment.amount)}</strong> and return to{' '}
              <strong>Bills to pay</strong>.
            </div>

            {deleteError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-300 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/15 px-3 py-2 text-rose-800 dark:text-rose-200"
              >
                {deleteError}
              </div>
            )}

            <div className="flex justify-end gap-2 border-t border-border pt-3">
              <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onCloseDelete}>
                Keep payment
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={busy}
                onClick={async () => {
                  setDeleteError('');
                  setBusy(true);
                  try {
                    await onDeletePayment(deletingPayment.id);
                    onCloseDelete();
                  } catch (err) {
                    setDeleteError(
                      err instanceof Error ? err.message : 'Unable to cancel payment.'
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{busy ? 'Cancelling…' : 'Cancel payment'}</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Proof of Payment Lightbox Modal */}
      {viewingProof && viewingProof.proofImageUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          onClick={onCloseProof}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Proof of Payment · {viewingProof.billNumber}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {viewingProof.supplierName} · {peso(viewingProof.amount)} ·{' '}
                  {viewingProof.proofFileName || 'Receipt attachment'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={viewingProof.proofImageUrl}
                  download={viewingProof.proofFileName || `proof-${viewingProof.billNumber}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-input bg-background px-2.5 text-xs font-medium text-foreground hover:bg-accent"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download</span>
                </a>
                <button
                  type="button"
                  onClick={onCloseProof}
                  className="rounded-lg p-1 text-muted-foreground hover:bg-accent cursor-pointer"
                  aria-label="Close proof viewer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-secondary/40 p-4 flex items-center justify-center">
              {viewingProof.proofImageUrl.startsWith('data:application/pdf') ? (
                <iframe
                  src={viewingProof.proofImageUrl}
                  title="Proof of payment PDF"
                  className="h-[68vh] w-full rounded-lg border border-border bg-white"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={viewingProof.proofImageUrl}
                  alt={`Proof of payment for ${viewingProof.billNumber}`}
                  className="max-h-[70vh] max-w-full rounded-lg border border-border object-contain shadow-sm"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function formatPaidDateTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
}

interface SupplierPayablesPanelProps {
  payables: SupplierPayableRecord[];
  isAdmin?: boolean;
  branchName?: string;
  onRecordPayment: (
    payableId: string,
    payload: {
      amount: number;
      method: SupplierPaymentMethod;
      referenceNo?: string;
      notes?: string;
      proofImageUrl?: string | null;
      proofFileName?: string | null;
    }
  ) => Promise<void>;
  onUpdatePayment?: (
    paymentId: string,
    payload: {
      amount?: number;
      method?: SupplierPaymentMethod;
      referenceNo?: string;
      notes?: string;
      proofImageUrl?: string | null;
      proofFileName?: string | null;
    }
  ) => Promise<void>;
  onDeletePayment?: (paymentId: string) => Promise<void>;
}

export function SupplierPayablesPanel({
  payables,
  isAdmin = true,
  branchName = 'Store Branch',
  onRecordPayment,
  onUpdatePayment,
  onDeletePayment
}: SupplierPayablesPanelProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPEN' | 'OVERDUE' | 'PAID'>('ALL');
  const [payingBill, setPayingBill] = useState<SupplierPayableRecord | null>(null);
  const [payMode, setPayMode] = useState<'FULL' | 'PARTIAL'>('FULL');
  const [payAmount, setPayAmount] = useState<string>('');
  const [payMethod, setPayMethod] = useState<SupplierPaymentMethod>('BANK_TRANSFER');
  const [payRef, setPayRef] = useState<string>('');
  const [payNotes, setPayNotes] = useState<string>('');
  const [payProofUrl, setPayProofUrl] = useState<string | null>(null);
  const [payProofName, setPayProofName] = useState<string | null>(null);
  const [payError, setPayError] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const [editingPayment, setEditingPayment] = useState<EnrichedPaymentRow | null>(null);
  const [deletingPayment, setDeletingPayment] = useState<EnrichedPaymentRow | null>(null);
  const [viewingProof, setViewingProof] = useState<EnrichedPaymentRow | null>(null);

  const summary = useMemo(() => {
    let unpaid = 0;
    let overdue = 0;
    let overdueCount = 0;
    let dueSoon = 0;
    let dueSoonCount = 0;
    let settled = 0;
    for (const p of payables) {
      if (p.status === 'PAID') {
        settled += p.amountPaid;
      } else {
        unpaid += p.balanceDue;
        if (p.isOverdue) {
          overdue += p.balanceDue;
          overdueCount++;
        } else if (p.daysUntilDue <= 7) {
          dueSoon += p.balanceDue;
          dueSoonCount++;
        }
      }
    }
    return { unpaid, overdue, overdueCount, dueSoon, dueSoonCount, settled };
  }, [payables]);

  const filtered = useMemo(() => {
    return payables.filter((p) => {
      if (statusFilter === 'OPEN') return p.status !== 'PAID';
      if (statusFilter === 'OVERDUE') return p.isOverdue;
      if (statusFilter === 'PAID') return p.status === 'PAID';
      return true;
    });
  }, [payables, statusFilter]);

  const paymentHistory: EnrichedPaymentRow[] = useMemo(
    () =>
      payables
        .flatMap((bill) =>
          bill.payments.map((pmt) => ({
            ...pmt,
            payableId: bill.id,
            billNumber: bill.billNumber,
            drNumber: bill.drNumber,
            supplierName: bill.supplierName,
            branchName: bill.branchName,
            billStatus: bill.status,
            billAmountDue: bill.amountDue,
            billAmountPaid: bill.amountPaid,
            billBalanceDue: bill.balanceDue
          }))
        )
        .sort((a, b) => b.paidAt.localeCompare(a.paidAt)),
    [payables]
  );

  const openCount = payables.filter((p) => p.status !== 'PAID').length;
  const paidCount = payables.filter((p) => p.status === 'PAID').length;

  const openPayModal = (bill: SupplierPayableRecord, mode: 'FULL' | 'PARTIAL' = 'FULL') => {
    setPayingBill(bill);
    setPayMode(mode);
    setPayAmount(mode === 'FULL' ? formatMoneyInputValue(bill.balanceDue) : '');
    setPayMethod('BANK_TRANSFER');
    setPayRef('');
    setPayNotes('');
    setPayProofUrl(null);
    setPayProofName(null);
    setPayError('');
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 bg-background text-foreground">
      {/* KPI Summary Strip (Clickable quick filters) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setStatusFilter('OPEN')}
          className={`text-left rounded-xl border bg-card p-4 transition-colors cursor-pointer ${
            statusFilter === 'OPEN' ? 'border-emerald-700 ring-2 ring-emerald-700/15' : 'border-border hover:border-slate-400 dark:hover:border-slate-600'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Total unpaid bills</span>
            <Wallet className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-foreground tabular-nums">
            {peso(summary.unpaid)}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {openCount} unpaid {openCount === 1 ? 'bill' : 'bills'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('OVERDUE')}
          className={`text-left rounded-xl border bg-card p-4 transition-colors cursor-pointer ${
            statusFilter === 'OVERDUE' ? 'border-rose-600 ring-2 ring-rose-600/15' : 'border-rose-500/30 hover:border-rose-500/60'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-rose-700 dark:text-rose-400">
            <span>Overdue</span>
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-rose-700 dark:text-rose-400 tabular-nums">
            {peso(summary.overdue)}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {summary.overdueCount} past due date
          </div>
        </button>

        <div className="rounded-xl border border-amber-500/30 bg-card p-4">
          <div className="flex items-center justify-between text-xs text-amber-800 dark:text-amber-300">
            <span>Due within 7 days</span>
            <Clock className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-amber-800 dark:text-amber-300 tabular-nums">
            {peso(summary.dueSoon)}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {summary.dueSoonCount} upcoming {summary.dueSoonCount === 1 ? 'bill' : 'bills'}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setStatusFilter('PAID')}
          className={`text-left rounded-xl border bg-card p-4 transition-colors cursor-pointer ${
            statusFilter === 'PAID' ? 'border-emerald-700 ring-2 ring-emerald-700/15' : 'border-border hover:border-emerald-700/50'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-400">
            <span>Paid &amp; settled</span>
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {peso(summary.settled)}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {paidCount} paid {paidCount === 1 ? 'bill' : 'bills'}
          </div>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-border bg-secondary p-0.5 text-xs">
          {(
            [
              ['ALL', `All bills (${payables.length})`],
              ['OPEN', `Unpaid (${openCount})`],
              ['OVERDUE', `Overdue (${summary.overdueCount})`],
              ['PAID', `Paid (${paidCount})`]
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setStatusFilter(id)}
              className={`h-8 rounded-md px-3 font-medium active:scale-[0.97] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                statusFilter === id
                  ? 'bg-card text-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Bills are created automatically whenever you receive a supplier delivery.
        </p>
      </div>

      {/* Payables Table */}
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead className="border-b border-border bg-secondary/60 text-xs font-semibold text-muted-foreground">
            <tr>
              <th className="px-3.5 py-2.5">Bill / Delivery #</th>
              <th className="px-3.5 py-2.5">Supplier</th>
              <th className="px-3.5 py-2.5">Terms</th>
              <th className="px-3.5 py-2.5">Due date</th>
              <th className="px-3.5 py-2.5 text-right">Total bill</th>
              <th className="px-3.5 py-2.5 text-right">Paid</th>
              <th className="px-3.5 py-2.5 text-right">Balance</th>
              <th className="px-3.5 py-2.5">Status</th>
              <th className="px-3.5 py-2.5 text-right">Action / Payment</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-xs text-muted-foreground">
                  No supplier bills match this filter.
                </td>
              </tr>
            ) : (
              filtered.map((bill) => (
                <tr key={bill.id} className="hover:bg-accent/40 transition-colors">
                  <td className="px-3.5 py-3 font-mono text-xs">
                    <div className="font-semibold text-foreground">{bill.billNumber}</div>
                    {bill.drNumber && (
                      <div className="text-xs text-muted-foreground">{bill.drNumber}</div>
                    )}
                  </td>
                  <td className="px-3.5 py-3">
                    <div className="font-medium text-foreground">{bill.supplierName}</div>
                    <div className="text-xs text-muted-foreground">{bill.branchName}</div>
                  </td>
                  <td className="px-3.5 py-3 text-xs text-muted-foreground">{bill.termsLabel}</td>
                  <td className="px-3.5 py-3 font-mono text-xs">
                    <div className="text-foreground">{bill.dueDate}</div>
                    {bill.status !== 'PAID' && (
                      <div
                        className={`text-xs font-sans font-medium ${
                          bill.isOverdue
                            ? 'text-rose-700 dark:text-rose-400'
                            : bill.daysUntilDue <= 7
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-muted-foreground'
                        }`}
                      >
                        {bill.isOverdue
                          ? `Overdue ${Math.abs(bill.daysUntilDue)}d`
                          : bill.daysUntilDue === 0
                            ? 'Due today'
                            : `In ${bill.daysUntilDue}d`}
                      </div>
                    )}
                  </td>
                  <td className="px-3.5 py-3 text-right font-mono tabular-nums text-foreground">
                    {peso(bill.amountDue)}
                  </td>
                  <td className="px-3.5 py-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {peso(bill.amountPaid)}
                  </td>
                  <td className="px-3.5 py-3 text-right font-mono font-semibold tabular-nums text-foreground">
                    {peso(bill.balanceDue)}
                  </td>
                  <td className="px-3.5 py-3">
                    <span
                      className={`rounded-md px-2 py-0.5 font-mono text-xs font-semibold ${
                        bill.status === 'PAID'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                          : bill.isOverdue
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                            : 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300'
                      }`}
                    >
                      {bill.isOverdue ? 'OVERDUE' : bill.status}
                    </span>
                  </td>
                  <td className="px-3.5 py-3 text-right whitespace-nowrap">
                    {bill.status !== 'PAID' ? (
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs active:scale-[0.97]"
                          onClick={() => openPayModal(bill, 'PARTIAL')}
                        >
                          Partial
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          className="h-8 text-xs active:scale-[0.97]"
                          onClick={() => openPayModal(bill, 'FULL')}
                        >
                          Pay bill
                        </Button>
                      </div>
                    ) : (
                      <div className="text-right text-xs">
                        <div className="font-medium text-emerald-700 dark:text-emerald-400">
                          {bill.payments[0]
                            ? PAYMENT_METHOD_LABELS[bill.payments[0].method]
                            : 'Paid'}
                          {bill.payments[0]?.referenceNo ? ` · ${bill.payments[0].referenceNo}` : ''}
                        </div>
                        {bill.payments[0]?.paidAt && (
                          <div className="text-muted-foreground">
                            {formatPaidDateTime(bill.payments[0].paidAt)}
                          </div>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Payment History Ledger (Always visible so recorded payments never vanish) */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Payment history ({paymentHistory.length})
            </h3>
            <p className="text-xs text-muted-foreground">
              Edit amounts, attach proof of payment, cancel mistaken entries, or print vouchers anytime.
            </p>
          </div>
          {paymentHistory.length > 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => printPaymentHistoryLedger(paymentHistory, branchName, 'All suppliers')}
              className="h-8 gap-1.5 text-xs active:scale-[0.97]"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Print history</span>
            </Button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead className="border-b border-border bg-secondary/60 text-xs font-semibold text-muted-foreground">
              <tr>
                <th className="px-3.5 py-2.5">Date paid</th>
                <th className="px-3.5 py-2.5">Bill / Delivery #</th>
                <th className="px-3.5 py-2.5">Supplier</th>
                <th className="px-3.5 py-2.5">Method</th>
                <th className="px-3.5 py-2.5">Reference &amp; notes</th>
                <th className="px-3.5 py-2.5">Proof</th>
                <th className="px-3.5 py-2.5 text-right">Amount paid</th>
                <th className="px-3.5 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {paymentHistory.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-xs text-muted-foreground">
                    No payments recorded yet. Click Pay bill or Partial on an unpaid bill above.
                  </td>
                </tr>
              ) : (
                paymentHistory.map((pmt) => (
                  <tr key={pmt.id} className="hover:bg-accent/40 transition-colors">
                    <td className="px-3.5 py-2.5 font-mono text-xs text-muted-foreground whitespace-nowrap">
                      {formatPaidDateTime(pmt.paidAt)}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-xs whitespace-nowrap">
                      <div className="font-semibold text-foreground">{pmt.billNumber}</div>
                      {pmt.drNumber && <div className="text-muted-foreground">{pmt.drNumber}</div>}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <div className="font-medium text-foreground">{pmt.supplierName}</div>
                      <div className="text-xs text-muted-foreground">{pmt.branchName}</div>
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <span className="rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-foreground">
                        {PAYMENT_METHOD_LABELS[pmt.method]}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 text-xs text-muted-foreground">
                      {pmt.referenceNo && (
                        <div className="font-mono text-foreground">Ref: {pmt.referenceNo}</div>
                      )}
                      {pmt.notes ? <div>{pmt.notes}</div> : !pmt.referenceNo ? '—' : null}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      {pmt.proofImageUrl ? (
                        <button
                          type="button"
                          onClick={() => setViewingProof(pmt)}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                        >
                          <Eye className="h-3 w-3" aria-hidden="true" />
                          <span>View</span>
                        </button>
                      ) : onUpdatePayment ? (
                        <button
                          type="button"
                          onClick={() => setEditingPayment(pmt)}
                          className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer"
                        >
                          <Upload className="h-3 w-3" aria-hidden="true" />
                          <span>Upload</span>
                        </button>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                      {peso(pmt.amount)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          title="Print voucher"
                          onClick={() => printSupplierPaymentVoucher(pmt, branchName)}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-background px-2 text-[11px] font-medium text-foreground hover:bg-accent active:scale-[0.97] cursor-pointer"
                        >
                          <Printer className="h-3 w-3" aria-hidden="true" />
                        </button>
                        {onUpdatePayment && (
                          <button
                            type="button"
                            title="Edit payment"
                            onClick={() => setEditingPayment(pmt)}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-background px-2 text-[11px] font-medium text-foreground hover:bg-accent active:scale-[0.97] cursor-pointer"
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                        )}
                        {isAdmin && onDeletePayment && (
                          <button
                            type="button"
                            title="Cancel / delete payment"
                            onClick={() => setDeletingPayment(pmt)}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-rose-500/35 bg-rose-500/10 px-2 text-[11px] font-medium text-rose-600 dark:text-rose-300 hover:bg-rose-500/20 active:scale-[0.97] cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Supplier Payment Modal */}
      {payingBill && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
          onClick={() => {
            if (!submitting) setPayingBill(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-border bg-card p-5 text-card-foreground shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Record payment · {payingBill.billNumber}
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {payingBill.supplierName} · Balance due:{' '}
                  <strong className="font-mono text-foreground">{peso(payingBill.balanceDue)}</strong>
                </p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setPayingBill(null)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-accent cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Full vs Partial Payment Quick Toggle */}
            <div className="flex items-center gap-1.5 rounded-lg border border-border bg-secondary/50 p-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setPayMode('FULL');
                  setPayAmount(formatMoneyInputValue(payingBill.balanceDue));
                  setPayError('');
                }}
                className={`flex-1 h-8 rounded-md font-semibold transition-colors cursor-pointer ${
                  payMode === 'FULL'
                    ? 'bg-orange-600 text-white shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Full balance ({peso(payingBill.balanceDue)})
              </button>
              <button
                type="button"
                onClick={() => {
                  setPayMode('PARTIAL');
                  setPayAmount('');
                  setPayError('');
                }}
                className={`flex-1 h-8 rounded-md font-semibold transition-colors cursor-pointer ${
                  payMode === 'PARTIAL'
                    ? 'bg-orange-600 text-white shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Partial payment
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const amt = Number(payAmount.replace(/,/g, ''));
                if (!Number.isFinite(amt) || amt <= 0) {
                  setPayError('Enter a payment amount greater than 0.');
                  return;
                }
                if (amt > payingBill.balanceDue + 0.005) {
                  setPayError(
                    `Payment amount cannot exceed remaining balance (${peso(payingBill.balanceDue)}).`
                  );
                  return;
                }
                setPayError('');
                setSubmitting(true);
                try {
                  await onRecordPayment(payingBill.id, {
                    amount: amt,
                    method: payMethod,
                    referenceNo: payRef.trim() || undefined,
                    notes: payNotes.trim() || undefined,
                    ...(payProofUrl
                      ? { proofImageUrl: payProofUrl, proofFileName: payProofName }
                      : {})
                  });
                  setPayingBill(null);
                } catch (err) {
                  setPayError(err instanceof Error ? err.message : 'Unable to record payment.');
                } finally {
                  setSubmitting(false);
                }
              }}
              className="space-y-3 text-xs"
            >
              {payError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-300 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/15 px-3 py-2 text-rose-800 dark:text-rose-200"
                >
                  {payError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-muted-foreground">Amount paid (₱)</span>
                    {payMode === 'PARTIAL' && (
                      <button
                        type="button"
                        onClick={() =>
                          setPayAmount(
                            formatMoneyInputValue(Math.round(payingBill.balanceDue * 50) / 100)
                          )
                        }
                        className="text-[10px] font-semibold text-orange-600 hover:underline cursor-pointer"
                      >
                        50%
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    placeholder={payMode === 'PARTIAL' ? 'Enter partial amount' : '0.00'}
                    value={payAmount}
                    onChange={(e) => {
                      const next = formatAmountInput(e.target.value);
                      setPayAmount(next);
                      const num = Number(next.replace(/,/g, ''));
                      if (Number.isFinite(num) && num < payingBill.balanceDue - 0.005) {
                        setPayMode('PARTIAL');
                      }
                    }}
                    onBlur={() => {
                      const n = Number(payAmount.replace(/,/g, ''));
                      if (Number.isFinite(n) && n > 0) {
                        setPayAmount(formatMoneyInputValue(n));
                      }
                    }}
                    className="h-9 w-full rounded-lg border border-input bg-background px-2.5 font-mono text-foreground focus:border-primary focus:outline-hidden"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-medium text-muted-foreground">Payment method</span>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as SupplierPaymentMethod)}
                    className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-foreground focus:border-primary focus:outline-hidden cursor-pointer"
                  >
                    <option value="BANK_TRANSFER">Bank transfer</option>
                    <option value="GCASH">GCash / Maya</option>
                    <option value="CHECK_PDC">Check / PDC</option>
                    <option value="CASH">Cash</option>
                  </select>
                </label>
              </div>

              {/* Live remaining balance indicator */}
              {(() => {
                const parsed = Number(payAmount.replace(/,/g, ''));
                if (!Number.isFinite(parsed) || parsed <= 0) return null;
                const remainingAfter = Math.max(
                  0,
                  Math.round((payingBill.balanceDue - parsed) * 100) / 100
                );
                return (
                  <div
                    className={`rounded-lg border px-3 py-2 text-[11px] font-medium ${
                      remainingAfter <= 0
                        ? 'border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                        : 'border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-amber-900 dark:text-amber-300'
                    }`}
                  >
                    {remainingAfter <= 0
                      ? 'Bill will be marked PAID (₱0.00 remaining).'
                      : `Partial payment — remaining balance after this payment: ${peso(remainingAfter)}.`}
                  </div>
                );
              })()}

              <label className="block space-y-1">
                <span className="font-medium text-muted-foreground">Reference / Check # (optional)</span>
                <input
                  type="text"
                  maxLength={80}
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="e.g. BDO-882910 or Check #004512"
                  className="h-9 w-full rounded-lg border border-input bg-background px-2.5 font-mono text-foreground focus:border-primary focus:outline-hidden"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-medium text-muted-foreground">Notes (optional)</span>
                <input
                  type="text"
                  maxLength={400}
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Optional remittance remarks"
                  className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-foreground focus:border-primary focus:outline-hidden"
                />
              </label>

              {/* Proof of Payment Upload */}
              <div className="space-y-1.5">
                <span className="block font-medium text-muted-foreground">
                  Proof of payment (optional · JPG, PNG, PDF)
                </span>
                <div className="flex items-center gap-2">
                  <label className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground hover:bg-accent active:scale-[0.97] transition-[background-color,transform] duration-150 cursor-pointer">
                    <Upload className="h-3.5 w-3.5 text-orange-600" aria-hidden="true" />
                    <span>{payProofUrl ? 'Change file' : 'Upload receipt'}</span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      className="sr-only"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const res = await readProofFile(file);
                          setPayProofUrl(res.dataUrl);
                          setPayProofName(res.fileName);
                          setPayError('');
                        } catch (err) {
                          setPayError(
                            err instanceof Error ? err.message : 'Unable to attach proof file.'
                          );
                        }
                      }}
                    />
                  </label>
                  {payProofUrl && (
                    <>
                      <span className="inline-flex items-center gap-1 truncate text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        <FileImage className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate max-w-[160px]">{payProofName || 'Attached'}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setPayProofUrl(null);
                          setPayProofName(null);
                        }}
                        className="ml-auto text-[11px] font-medium text-rose-600 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-border pt-3">
                <Button type="button" variant="outline" size="sm" onClick={() => setPayingBill(null)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={submitting}>
                  {submitting ? 'Saving…' : 'Confirm payment'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <PaymentActionModals
        isAdmin={isAdmin}
        editingPayment={editingPayment}
        onCloseEdit={() => setEditingPayment(null)}
        deletingPayment={deletingPayment}
        onCloseDelete={() => setDeletingPayment(null)}
        viewingProof={viewingProof}
        onCloseProof={() => setViewingProof(null)}
        onUpdatePayment={onUpdatePayment}
        onDeletePayment={onDeletePayment}
      />
    </div>
  );
}

export function SupplierPaymentHistoryPanel({
  payables,
  isAdmin = true,
  branchName = 'Store Branch',
  onUpdatePayment,
  onDeletePayment
}: {
  payables: SupplierPayableRecord[];
  isAdmin?: boolean;
  branchName?: string;
  onUpdatePayment?: (
    paymentId: string,
    payload: {
      amount?: number;
      method?: SupplierPaymentMethod;
      referenceNo?: string;
      notes?: string;
      proofImageUrl?: string | null;
      proofFileName?: string | null;
    }
  ) => Promise<void>;
  onDeletePayment?: (paymentId: string) => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('ALL');
  const [editingPayment, setEditingPayment] = useState<EnrichedPaymentRow | null>(null);
  const [deletingPayment, setDeletingPayment] = useState<EnrichedPaymentRow | null>(null);
  const [viewingProof, setViewingProof] = useState<EnrichedPaymentRow | null>(null);

  const allPayments: EnrichedPaymentRow[] = useMemo(
    () =>
      payables
        .flatMap((bill) =>
          bill.payments.map((pmt) => ({
            ...pmt,
            payableId: bill.id,
            billNumber: bill.billNumber,
            drNumber: bill.drNumber,
            supplierName: bill.supplierName,
            branchName: bill.branchName,
            billStatus: bill.status,
            billAmountDue: bill.amountDue,
            billAmountPaid: bill.amountPaid,
            billBalanceDue: bill.balanceDue
          }))
        )
        .sort((a, b) => b.paidAt.localeCompare(a.paidAt)),
    [payables]
  );

  const supplierNames = useMemo(
    () => [...new Set(allPayments.map((p) => p.supplierName))].sort(),
    [allPayments]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allPayments.filter((p) => {
      if (supplierFilter !== 'ALL' && p.supplierName !== supplierFilter) return false;
      if (!q) return true;
      return (
        p.supplierName.toLowerCase().includes(q) ||
        p.billNumber.toLowerCase().includes(q) ||
        (p.drNumber || '').toLowerCase().includes(q) ||
        (p.referenceNo || '').toLowerCase().includes(q) ||
        p.recordedBy.toLowerCase().includes(q) ||
        p.notes.toLowerCase().includes(q)
      );
    });
  }, [allPayments, supplierFilter, search]);

  const totalPaid = useMemo(
    () => filtered.reduce((sum, p) => sum + p.amount, 0),
    [filtered]
  );

  return (
    <div className="flex-1 overflow-auto p-4 sm:p-5 space-y-4 bg-background text-foreground">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-emerald-700/25 bg-emerald-50/50 dark:bg-emerald-500/10 p-3.5">
          <div className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
            Total payments recorded
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {peso(totalPaid)}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3.5">
          <div className="text-xs font-medium text-muted-foreground">Payment transactions</div>
          <div className="mt-1 font-mono text-2xl font-bold text-foreground tabular-nums">
            {filtered.length}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3.5">
          <div className="text-xs font-medium text-muted-foreground">Suppliers paid</div>
          <div className="mt-1 font-mono text-2xl font-bold text-foreground tabular-nums">
            {supplierNames.length}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search supplier, bill #, DR #, ref..."
            className="h-9 w-64 rounded-lg border border-input bg-background px-3 text-xs text-foreground focus:border-primary focus:outline-hidden"
          />
          <select
            aria-label="Filter payment history by supplier"
            value={supplierFilter}
            onChange={(e) => setSupplierFilter(e.target.value)}
            className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs font-medium text-foreground focus:border-primary focus:outline-hidden cursor-pointer"
          >
            <option value="ALL">All suppliers</option>
            {supplierNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={filtered.length === 0}
            onClick={() =>
              printPaymentHistoryLedger(
                filtered,
                branchName,
                supplierFilter === 'ALL' ? 'All suppliers' : supplierFilter
              )
            }
            className="h-9 gap-1.5 text-xs active:scale-[0.97]"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Print payment history</span>
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-2xs">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted-foreground">
            No payments recorded yet. Payments logged under Bills to pay appear here permanently.
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-border bg-secondary/50 text-[11px] font-semibold text-muted-foreground">
              <tr>
                <th className="px-3.5 py-2.5">Date paid</th>
                <th className="px-3.5 py-2.5">Supplier</th>
                <th className="px-3.5 py-2.5">Bill / Delivery #</th>
                <th className="px-3.5 py-2.5">Method</th>
                <th className="px-3.5 py-2.5">Reference / Notes</th>
                <th className="px-3.5 py-2.5">Proof</th>
                <th className="px-3.5 py-2.5">Recorded by</th>
                <th className="px-3.5 py-2.5 text-right">Amount paid</th>
                <th className="px-3.5 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((pmt) => (
                <tr key={pmt.id} className="hover:bg-accent/40 transition-colors">
                  <td className="px-3.5 py-2.5 font-mono text-muted-foreground whitespace-nowrap">
                    {formatPaidDateTime(pmt.paidAt)}
                  </td>
                  <td className="px-3.5 py-2.5 font-semibold text-foreground">
                    {pmt.supplierName}
                  </td>
                  <td className="px-3.5 py-2.5 font-mono text-foreground whitespace-nowrap">
                    {pmt.drNumber ? `${pmt.billNumber} (${pmt.drNumber})` : pmt.billNumber}
                  </td>
                  <td className="px-3.5 py-2.5 whitespace-nowrap">
                    <span className="rounded-md bg-secondary px-2 py-0.5 font-medium text-foreground">
                      {PAYMENT_METHOD_LABELS[pmt.method] || pmt.method}
                    </span>
                  </td>
                  <td className="px-3.5 py-2.5 text-muted-foreground">
                    {[pmt.referenceNo ? `Ref: ${pmt.referenceNo}` : '', pmt.notes]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </td>
                  <td className="px-3.5 py-2.5 whitespace-nowrap">
                    {pmt.proofImageUrl ? (
                      <button
                        type="button"
                        onClick={() => setViewingProof(pmt)}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                      >
                        <Eye className="h-3 w-3" aria-hidden="true" />
                        <span>View proof</span>
                      </button>
                    ) : onUpdatePayment ? (
                      <button
                        type="button"
                        onClick={() => setEditingPayment(pmt)}
                        className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer"
                      >
                        <Upload className="h-3 w-3" aria-hidden="true" />
                        <span>Upload</span>
                      </button>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="px-3.5 py-2.5 text-muted-foreground whitespace-nowrap">
                    {pmt.recordedBy}
                  </td>
                  <td className="px-3.5 py-2.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                    {peso(pmt.amount)}
                  </td>
                  <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1">
                      <button
                        type="button"
                        title="Print payment voucher"
                        onClick={() => printSupplierPaymentVoucher(pmt, branchName)}
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-background px-2 text-[11px] font-medium text-foreground hover:bg-accent active:scale-[0.97] cursor-pointer"
                      >
                        <Printer className="h-3 w-3" aria-hidden="true" />
                        <span>Voucher</span>
                      </button>
                      {onUpdatePayment && (
                        <button
                          type="button"
                          title="Edit payment"
                          onClick={() => setEditingPayment(pmt)}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-background px-2 text-[11px] font-medium text-foreground hover:bg-accent active:scale-[0.97] cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                      )}
                      {isAdmin && onDeletePayment && (
                        <button
                          type="button"
                          title="Cancel / delete payment"
                          onClick={() => setDeletingPayment(pmt)}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-rose-500/35 bg-rose-500/10 px-2 text-[11px] font-medium text-rose-600 dark:text-rose-300 hover:bg-rose-500/20 active:scale-[0.97] cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <PaymentActionModals
        isAdmin={isAdmin}
        editingPayment={editingPayment}
        onCloseEdit={() => setEditingPayment(null)}
        deletingPayment={deletingPayment}
        onCloseDelete={() => setDeletingPayment(null)}
        viewingProof={viewingProof}
        onCloseProof={() => setViewingProof(null)}
        onUpdatePayment={onUpdatePayment}
        onDeletePayment={onDeletePayment}
      />
    </div>
  );
}

interface SupplierCatalogReviewPanelProps {
  catalogItems: SupplierCatalogItemRecord[];
  isAdmin: boolean;
  onReviewItem: (
    catalogId: string,
    payload: {
      decision: 'APPROVE' | 'REJECT';
      retailPrice?: number;
      wholesalePrice?: number;
      barcode?: string;
      minStockAlert?: number;
      rejectionReason?: string;
    }
  ) => Promise<void>;
}

export function SupplierCatalogReviewPanel({
  catalogItems,
  isAdmin,
  onReviewItem
}: SupplierCatalogReviewPanelProps) {
  const [approving, setApproving] = useState<SupplierCatalogItemRecord | null>(null);
  const [retailPrice, setRetailPrice] = useState<string>('');
  const [wholesalePrice, setWholesalePrice] = useState<string>('');
  const [barcode, setBarcode] = useState<string>('');
  const [minAlert, setMinAlert] = useState<string>('10');
  const [rejecting, setRejecting] = useState<SupplierCatalogItemRecord | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);

  const openApprove = (item: SupplierCatalogItemRecord) => {
    setApproving(item);
    const suggestedRetail = Math.max(1, Math.round(item.supplierCost * 1.25 * 100) / 100);
    const suggestedWholesale = Math.max(1, Math.round(item.supplierCost * 1.15 * 100) / 100);
    setRetailPrice(suggestedRetail.toFixed(2));
    setWholesalePrice(suggestedWholesale.toFixed(2));
    setBarcode('');
    setMinAlert('10');
    setError('');
  };

  const marginPct = useMemo(() => {
    if (!approving || approving.supplierCost <= 0) return null;
    const r = Number(retailPrice);
    if (!Number.isFinite(r) || r <= 0) return null;
    return Math.round(((r - approving.supplierCost) / approving.supplierCost) * 1000) / 10;
  }, [approving, retailPrice]);

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-background text-foreground">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <PackageCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
          <h3 className="text-sm font-semibold">
            Supplier Catalog Offerings &amp; Warehouse Availability ({catalogItems.length})
          </h3>
        </div>
        <p className="text-xs text-muted-foreground">
          Suppliers manage their available stock; only Store Admins publish new items to the live POS catalog.
        </p>
      </div>

      {catalogItems.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center text-xs text-muted-foreground">
          No supplier catalog offerings submitted yet. Suppliers can add products and update available warehouse stock from their Supplier Portal.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {catalogItems.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-border bg-card p-4 space-y-2.5 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-foreground">{item.name}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {item.supplierName} · {item.category} · {item.uom}
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold ${
                    item.approvalStatus === 'PENDING'
                      ? 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300'
                      : item.approvalStatus === 'APPROVED'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                        : 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                  }`}
                >
                  {item.approvalStatus}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-secondary/40 p-2.5 font-mono">
                <div>
                  <div className="font-sans text-[10px] text-muted-foreground">Supplier cost</div>
                  <div className="font-semibold text-foreground">{peso(item.supplierCost)}</div>
                </div>
                <div>
                  <div className="font-sans text-[10px] text-muted-foreground">Available</div>
                  <div
                    className={`font-semibold ${
                      item.availability === 'OUT_OF_STOCK'
                        ? 'text-rose-700 dark:text-rose-400'
                        : item.availability === 'LOW_STOCK'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {item.availability === 'OUT_OF_STOCK'
                      ? 'Out'
                      : `${item.availableQty} ${item.uom}`}
                  </div>
                </div>
                <div>
                  <div className="font-sans text-[10px] text-muted-foreground">Min order</div>
                  <div className="font-semibold text-foreground">
                    {item.minOrderQty} {item.uom}
                  </div>
                </div>
              </div>

              {item.notes && <p className="text-[11px] text-muted-foreground">{item.notes}</p>}
              {item.rejectionReason && (
                <p className="text-[11px] text-rose-700 dark:text-rose-400">
                  Declined: {item.rejectionReason}
                </p>
              )}

              {isAdmin && item.approvalStatus === 'PENDING' && (
                <div className="flex justify-end gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setRejecting(item);
                      setRejectReason('');
                      setError('');
                    }}
                  >
                    Decline
                  </Button>
                  <Button type="button" size="sm" onClick={() => openApprove(item)}>
                    Approve &amp; set price
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Admin Approve & Set Selling Price Modal */}
      {approving && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-5 text-card-foreground shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Approve to POS Catalog · {approving.name}
                </h3>
                <p className="mt-0.5 text-muted-foreground">
                  {approving.supplierName} · Supplier cost:{' '}
                  <strong className="font-mono text-foreground">{peso(approving.supplierCost)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setApproving(null)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-accent cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setError('');
                setBusy(true);
                try {
                  await onReviewItem(approving.id, {
                    decision: 'APPROVE',
                    retailPrice: Number(retailPrice),
                    wholesalePrice: Number(wholesalePrice) || Number(retailPrice),
                    barcode: barcode.trim() || undefined,
                    minStockAlert: Number(minAlert) || 10
                  });
                  setApproving(null);
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Unable to approve offering.');
                } finally {
                  setBusy(false);
                }
              }}
              className="space-y-3"
            >
              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-300 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/15 px-3 py-2 text-rose-800 dark:text-rose-200"
                >
                  {error}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-medium text-muted-foreground">Store retail price (₱)</span>
                  <input
                    type="number"
                    min={0.01}
                    step="0.01"
                    required
                    value={retailPrice}
                    onChange={(e) => setRetailPrice(e.target.value)}
                    className="h-9 w-full rounded-lg border border-input bg-background px-2.5 font-mono text-foreground"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-medium text-muted-foreground">Wholesale price (₱)</span>
                  <input
                    type="number"
                    min={0.01}
                    step="0.01"
                    required
                    value={wholesalePrice}
                    onChange={(e) => setWholesalePrice(e.target.value)}
                    className="h-9 w-full rounded-lg border border-input bg-background px-2.5 font-mono text-foreground"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-medium text-muted-foreground">Barcode (auto if blank)</span>
                  <input
                    type="text"
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    placeholder="Auto-generated"
                    className="h-9 w-full rounded-lg border border-input bg-background px-2.5 font-mono text-foreground"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-medium text-muted-foreground">Min stock alert</span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={minAlert}
                    onChange={(e) => setMinAlert(e.target.value)}
                    className="h-9 w-full rounded-lg border border-input bg-background px-2.5 font-mono text-foreground"
                  />
                </label>
              </div>

              {marginPct !== null && (
                <div
                  className={`rounded-lg border px-3 py-2 font-mono text-[11px] ${
                    marginPct < 10
                      ? 'border-rose-400/40 bg-rose-50 dark:bg-rose-500/15 text-rose-800 dark:text-rose-200'
                      : 'border-emerald-600/30 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-200'
                  }`}
                >
                  Estimated retail markup: <strong>{marginPct}%</strong>
                  {marginPct < 10 ? ' (Warning: low margin)' : ''}
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-border pt-3">
                <Button type="button" variant="outline" size="sm" onClick={() => setApproving(null)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={busy}>
                  {busy ? 'Publishing…' : 'Approve & Publish to POS'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Offering Modal */}
      {rejecting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-5 text-card-foreground shadow-2xl space-y-4 text-xs">
            <h3 className="text-sm font-semibold">Decline offering · {rejecting.name}</h3>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Optional reason for the supplier (e.g. Already carried by another vendor or cost too high)"
              className="w-full rounded-lg border border-input bg-background p-3 text-foreground"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setRejecting(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onReviewItem(rejecting.id, {
                      decision: 'REJECT',
                      rejectionReason: rejectReason.trim() || undefined
                    });
                    setRejecting(null);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {busy ? 'Saving…' : 'Decline offering'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
