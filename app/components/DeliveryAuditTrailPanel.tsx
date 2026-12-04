'use client';

import React, { useMemo, useState } from 'react';
import { History, Search, CheckCircle2, Truck, FileText, XCircle, MessageSquare, PackageCheck } from 'lucide-react';
import type { RestockAuditEventRecord } from '../lib/restock-types';

const ACTION_META: Record<string, { label: string; badgeClass: string; Icon: React.ComponentType<{ className?: string }> }> = {
  REQUEST_CREATED: {
    label: 'Request Created',
    badgeClass: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30',
    Icon: FileText
  },
  SUPPLIER_REPLIED: {
    label: 'Supplier Replied',
    badgeClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30',
    Icon: MessageSquare
  },
  REQUEST_DECLINED: {
    label: 'Declined',
    badgeClass: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30',
    Icon: XCircle
  },
  REQUEST_CANCELLED: {
    label: 'Cancelled',
    badgeClass: 'bg-slate-500/15 text-slate-600 dark:text-slate-400 border-slate-500/30',
    Icon: XCircle
  },
  REQUEST_CLOSED: {
    label: 'Closed Complete',
    badgeClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
    Icon: CheckCircle2
  },
  DELIVERY_PLANNED: {
    label: 'Delivery Scheduled',
    badgeClass: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-500/30',
    Icon: Truck
  },
  DELIVERY_PLAN_CANCELLED: {
    label: 'Plan Cancelled',
    badgeClass: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30',
    Icon: XCircle
  },
  DELIVERY_RECEIVED: {
    label: 'Delivery Received',
    badgeClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
    Icon: PackageCheck
  }
};

function formatManilaDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-PH', {
    timeZone: 'Asia/Manila',
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

interface DeliveryAuditTrailPanelProps {
  events: RestockAuditEventRecord[];
  title?: string;
  subtitle?: string;
  compact?: boolean;
  filterRequestId?: string | null;
}

export function DeliveryAuditTrailPanel({
  events,
  title = 'Request & Delivery Transaction Audit Trail',
  subtitle = 'Chronological log of restock requests, supplier replies, scheduled deliveries, and verified store receivings.',
  compact = false,
  filterRequestId = null
}: DeliveryAuditTrailPanelProps) {
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<string>('ALL');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((e) => {
      if (filterRequestId && e.restockRequestId !== filterRequestId) return false;
      if (actionFilter !== 'ALL' && e.action !== actionFilter) return false;
      if (!q) return true;
      return (
        e.summary.toLowerCase().includes(q) ||
        e.actorName.toLowerCase().includes(q) ||
        e.supplierName.toLowerCase().includes(q) ||
        e.branchName.toLowerCase().includes(q) ||
        (e.restockRequestNumber || '').toLowerCase().includes(q) ||
        (e.deliveryPlanNumber || '').toLowerCase().includes(q) ||
        (e.drNumber || '').toLowerCase().includes(q)
      );
    });
  }, [events, filterRequestId, actionFilter, search]);

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <History className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
            {!compact && (
              <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search REQ#, PLN#, DR#, actor..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 w-64"
            />
          </div>
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          >
            <option value="ALL">All Events ({events.length})</option>
            {Object.entries(ACTION_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
          No delivery audit events recorded yet. Events appear automatically when requests are created, replied to, planned, or received.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[420px] overflow-y-auto">
          {filtered.map((ev) => {
            const meta = ACTION_META[ev.action] || {
              label: ev.action,
              badgeClass: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30',
              Icon: History
            };
            const Icon = meta.Icon;
            return (
              <div key={ev.id} className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <span className={`mt-0.5 inline-flex w-36 justify-center items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0 ${meta.badgeClass}`}>
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{meta.label}</span>
                  </span>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 leading-snug break-words">
                      {ev.summary}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                      <span>
                        By <strong className="font-semibold text-slate-900 dark:text-slate-100">{ev.actorName}</strong>{' '}
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">({ev.actorRole})</span>
                      </span>
                      <span className="text-slate-300 dark:text-slate-600">•</span>
                      <span>{ev.supplierName}</span>
                      <span className="text-slate-300 dark:text-slate-600">•</span>
                      <span>{ev.branchName}</span>
                    </div>
                    {(ev.restockRequestNumber || ev.deliveryPlanNumber || ev.drNumber) && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {ev.restockRequestNumber && (
                          <span className="inline-flex items-center rounded border border-blue-500/25 bg-blue-500/10 px-1.5 py-0.5 font-mono text-[11px] font-medium text-blue-700 dark:text-blue-300">
                            {ev.restockRequestNumber}
                          </span>
                        )}
                        {ev.deliveryPlanNumber && (
                          <span className="inline-flex items-center rounded border border-indigo-500/25 bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                            {ev.deliveryPlanNumber}
                          </span>
                        )}
                        {ev.drNumber && (
                          <span className="inline-flex items-center rounded border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                            {ev.drNumber}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <span className="text-xs font-mono font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0 sm:pt-0.5">
                  {formatManilaDateTime(ev.createdAt)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function RequestInlineTimeline({
  events
}: {
  events: RestockAuditEventRecord[];
}) {
  const chronological = useMemo(
    () =>
      [...events].sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      ),
    [events]
  );

  if (chronological.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-secondary/30 px-3 py-2.5 text-xs text-muted-foreground">
        No audit events recorded for this request yet.
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-secondary/30 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <History className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
          <span>Transaction timeline ({chronological.length})</span>
        </span>
        <span>Oldest → Latest</span>
      </div>
      <ol className="relative ml-2 border-l border-border pl-4 space-y-3">
        {chronological.map((ev) => {
          const meta = ACTION_META[ev.action] || {
            label: ev.action,
            badgeClass: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30',
            Icon: History
          };
          const Icon = meta.Icon;
          return (
            <li key={ev.id} className="relative">
              <span
                className="absolute -left-[21px] top-1 flex h-2.5 w-2.5 rounded-full border-2 border-card bg-emerald-600 dark:bg-emerald-400"
                aria-hidden="true"
              />
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                    >
                      <Icon className="h-2.5 w-2.5" aria-hidden="true" />
                      {meta.label}
                    </span>
                    {ev.deliveryPlanNumber && (
                      <span className="font-mono text-[10px] font-semibold text-indigo-700 dark:text-indigo-400">
                        {ev.deliveryPlanNumber}
                      </span>
                    )}
                    {ev.drNumber && (
                      <span className="font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                        {ev.drNumber}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-medium text-foreground">{ev.summary}</p>
                  <p className="text-[11px] text-muted-foreground">
                    By <strong className="text-foreground">{ev.actorName}</strong> ({ev.actorRole})
                  </p>
                </div>
                <span className="font-mono text-[11px] text-muted-foreground whitespace-nowrap shrink-0">
                  {formatManilaDateTime(ev.createdAt)}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
