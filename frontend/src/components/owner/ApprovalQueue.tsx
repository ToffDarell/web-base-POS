'use client';

import React from 'react';
import { useAppState } from '../../context/AppStateContext';

const StatusPill: React.FC<{ status: string }> = ({ status }) => {
  const isApproved = status === 'VERIFIED' || status === 'APPROVED';
  const isRejected = status === 'REJECTED';

  if (isApproved) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        {status}
      </span>
    );
  }

  if (isRejected) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-rose-200/80 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
        <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
        {status}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200/80 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
      {status}
    </span>
  );
};

export const ApprovalQueue: React.FC = () => {
  const { badOrders, remittances, handleBadOrderDecision, handleRemittanceDecision } = useAppState();

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      {/* GCash Remittances */}
      <section className="rounded-2xl border border-zinc-200/80 bg-white p-5 sm:p-6 shadow-2xs">
        <div className="mb-4 flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700">
            <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />
            </svg>
          </div>
          <div>
            <h3 className="text-base font-bold tracking-tight text-zinc-900">GCash Remittances</h3>
            <p className="text-xs text-zinc-500">Cross-reference bank reference IDs before marking cleared.</p>
          </div>
        </div>

        {remittances.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-200 p-6 text-center text-xs text-zinc-500">
            No remittance requests currently in queue.
          </div>
        ) : (
          <div className="divide-y divide-zinc-100">
            {remittances.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-zinc-900">₱{r.amount.toLocaleString()}</span>
                    <span className="text-zinc-300">·</span>
                    <span className="text-xs font-semibold text-zinc-700">{r.branchName}</span>
                  </div>
                  <div className="mt-0.5 text-xs text-zinc-500">
                    <span>{r.cashier}</span> · <span className="font-mono font-medium text-indigo-700">{r.gcashRef}</span>
                  </div>
                </div>

                {r.status === 'PENDING' ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleRemittanceDecision(r.id, 'VERIFIED')}
                      className="cursor-pointer inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-zinc-800 active:scale-95"
                    >
                      <svg className="h-3.5 w-3.5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                      Verify
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemittanceDecision(r.id, 'REJECTED')}
                      className="cursor-pointer rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-semibold text-zinc-600 transition hover:bg-zinc-50 active:scale-95"
                    >
                      Reject
                    </button>
                  </div>
                ) : (
                  <StatusPill status={r.status} />
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Bad Orders */}
      <section className="rounded-2xl border border-zinc-200/80 bg-white p-5 sm:p-6 shadow-2xs">
        <div className="mb-4 flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-rose-200/80 bg-rose-50 text-rose-700">
            <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <div>
            <h3 className="text-base font-bold tracking-tight text-zinc-900">Bad Orders (BO)</h3>
            <p className="text-xs text-zinc-500">Approve write-offs or decline damaged consignment claims.</p>
          </div>
        </div>

        {badOrders.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-200 p-6 text-center text-xs text-zinc-500">
            No pending bad order reports.
          </div>
        ) : (
          <div className="divide-y divide-zinc-100">
            {badOrders.map((b) => (
              <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-zinc-900">
                    <span className="font-mono font-bold text-zinc-800">{b.qty}×</span> {b.productName}
                  </div>
                  <div className="mt-0.5 text-xs text-rose-600 font-medium">
                    Reason: {b.reason}
                  </div>
                </div>

                {b.status === 'PENDING' ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleBadOrderDecision(b.id, 'APPROVED')}
                      className="cursor-pointer inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-zinc-800 active:scale-95"
                    >
                      <svg className="h-3.5 w-3.5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBadOrderDecision(b.id, 'REJECTED')}
                      className="cursor-pointer rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-semibold text-zinc-600 transition hover:bg-zinc-50 active:scale-95"
                    >
                      Reject
                    </button>
                  </div>
                ) : (
                  <StatusPill status={b.status} />
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

