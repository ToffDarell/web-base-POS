'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCheck,
  CheckCircle2,
  MessageSquareText,
  PackageCheck,
  PackagePlus,
  RotateCcw,
  Truck,
  Wallet
} from 'lucide-react';
import type { AppNotificationRecord } from '../lib/restock-types';

interface NotificationBellProps {
  notifications: AppNotificationRecord[];
  unreadCount: number;
  onMarkRead: (notificationId: string) => Promise<void> | void;
  onMarkAllRead: () => Promise<void> | void;
  onSelectNotification?: (notification: AppNotificationRecord) => void;
}

export function relativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });
}

export function NotificationIcon({ kind }: { kind: AppNotificationRecord['kind'] }) {
  switch (kind) {
    case 'RESTOCK_REQUEST':
      return (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-400">
          <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      );
    case 'DELIVERY_PLANNED':
      return (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-600/15 text-emerald-700 dark:text-emerald-400">
          <Truck className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      );
    case 'DELIVERY_RECEIVED':
      return (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-600/15 text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      );
    case 'RESTOCK_DECLINED':
      return (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-400">
          <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      );
    case 'RESTOCK_REPLIED':
      return (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-700 dark:text-sky-400">
          <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      );
    case 'CATALOG_SUBMITTED':
    case 'CATALOG_REVIEWED':
      return (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-600/15 text-emerald-700 dark:text-emerald-400">
          <PackageCheck className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      );
    case 'PAYABLE_PAID':
      return (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-600/15 text-emerald-700 dark:text-emerald-400">
          <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      );
    case 'PULLOUT_LOGGED':
      return (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-400">
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      );
  }
}

export function NotificationBell({
  notifications,
  unreadCount,
  onMarkRead,
  onMarkAllRead,
  onSelectNotification
}: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [panelPos, setPanelPos] = useState<{ top: number; left: number; width: number }>({
    top: 64,
    left: 16,
    width: 360
  });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  const computePanelPos = () => {
    const btn = buttonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const margin = 12;
    const width = Math.min(384, window.innerWidth - margin * 2);
    // Prefer right-aligning to the bell button; if that clips on the left (e.g. wrapped header), left-align instead.
    let left = rect.right - width;
    if (left < margin) {
      left = Math.min(rect.left, window.innerWidth - width - margin);
    }
    left = Math.max(margin, Math.min(left, window.innerWidth - width - margin));
    const top = Math.min(rect.bottom + 8, window.innerHeight - 160);
    setPanelPos({ top, left, width });
  };

  useEffect(() => {
    if (!open) return;
    computePanelPos();
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const onReposition = () => computePanelPos();
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => {
          if (!open) computePanelPos();
          setOpen((prev) => !prev);
        }}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        className="relative inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-orange-700 px-1 text-[10px] font-bold text-white tabular-nums shadow-2xs">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          style={{
            top: `${panelPos.top}px`,
            left: `${panelPos.left}px`,
            width: `${panelPos.width}px`
          }}
          className="fixed overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-xl z-50"
        >
          <div className="flex items-center justify-between border-b border-border bg-secondary/40 px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-foreground">Notifications</span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-orange-600/15 px-2 py-0.5 text-[10px] font-semibold text-orange-800 dark:bg-orange-500/20 dark:text-orange-300 tabular-nums">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={markingAll}
                onClick={async () => {
                  setMarkingAll(true);
                  try {
                    await onMarkAllRead();
                  } finally {
                    setMarkingAll(false);
                  }
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-orange-700 dark:text-orange-400 hover:underline cursor-pointer disabled:opacity-50"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-border">
            {notifications.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-xs font-medium text-foreground">All caught up</p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Restock requests and planned delivery alerts will appear here.
                </p>
              </div>
            ) : (
              notifications.map((notif) => (
                <button
                  key={notif.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    if (!notif.isRead) {
                      void onMarkRead(notif.id);
                    }
                    setOpen(false);
                    onSelectNotification?.(notif);
                  }}
                  className={`flex w-full items-start gap-2.5 px-3.5 py-3 text-left transition-colors hover:bg-accent/60 cursor-pointer ${
                    notif.isRead ? 'opacity-75' : 'bg-orange-600/[0.04] dark:bg-orange-500/[0.06]'
                  }`}
                >
                  <NotificationIcon kind={notif.kind} />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-semibold text-foreground">{notif.title}</p>
                      <span className="shrink-0 text-[10px] text-muted-foreground">
                        {relativeTime(notif.createdAt)}
                      </span>
                    </div>
                    <p className="text-[11px] leading-snug text-muted-foreground line-clamp-2">
                      {notif.message}
                    </p>
                    <div className="flex items-center gap-1.5 pt-0.5 text-[10px] text-muted-foreground">
                      <span className="rounded bg-secondary px-1.5 py-0.5 font-medium text-foreground/80">
                        {notif.branchName}
                      </span>
                      <span className="truncate">{notif.supplierName}</span>
                    </div>
                  </div>
                  {!notif.isRead && (
                    <span
                      className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-orange-600"
                      aria-label="Unread"
                    />
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
