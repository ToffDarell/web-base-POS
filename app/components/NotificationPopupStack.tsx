'use client';

import React, { useEffect, useRef, useState } from 'react';
import { BellRing, Check, X } from 'lucide-react';
import type { AppNotificationRecord } from '../lib/restock-types';
import { NotificationIcon, relativeTime } from './NotificationBell';
import { useOperations } from './OperationsContext';

interface NotificationPopupStackProps {
  onSelectNotification?: (notification: AppNotificationRecord) => void;
}

const AUTO_DISMISS_MS = 8500;

function playGentleChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [880, 1174.66]; // A5 -> D6 soft two-tone chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.06, now + idx * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.26);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Ignore autoplay restrictions or unsupported Web Audio environments
  }
}

function NotificationPopupCard({
  notification,
  onDismiss,
  onMarkRead,
  onSelect
}: {
  notification: AppNotificationRecord;
  onDismiss: (id: string) => void;
  onMarkRead: (id: string) => Promise<void> | void;
  onSelect?: (notification: AppNotificationRecord) => void;
}) {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => {
      onDismiss(notification.id);
    }, AUTO_DISMISS_MS);
    return () => window.clearTimeout(timer);
  }, [notification.id, onDismiss, paused]);

  const handleOpen = () => {
    void onMarkRead(notification.id);
    onDismiss(notification.id);
    onSelect?.(notification);
  };

  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="notif-popup-enter pointer-events-auto relative overflow-hidden rounded-xl border border-border border-l-4 border-l-orange-500 bg-card text-card-foreground shadow-xl ring-1 ring-black/5 dark:ring-white/10"
    >
      <div className="flex items-start gap-2.5 p-3.5">
        <NotificationIcon kind={notification.kind} />

        <div
          role="button"
          tabIndex={0}
          onClick={handleOpen}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleOpen();
            }
          }}
          className="min-w-0 flex-1 space-y-1 text-left cursor-pointer focus:outline-none"
        >
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-orange-600/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-orange-700 dark:bg-orange-500/20 dark:text-orange-300">
              <BellRing className="h-2.5 w-2.5" aria-hidden="true" />
              New
            </span>
            <span className="text-[10px] font-medium text-muted-foreground">
              {relativeTime(notification.createdAt)}
            </span>
          </div>

          <p className="text-xs font-bold leading-snug text-foreground line-clamp-1">
            {notification.title}
          </p>
          <p className="text-[11px] leading-snug text-muted-foreground line-clamp-2">
            {notification.message}
          </p>

          <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10px] text-muted-foreground">
            <span className="rounded bg-secondary px-1.5 py-0.5 font-medium text-foreground/85">
              {notification.branchName}
            </span>
            <span className="truncate font-medium">{notification.supplierName}</span>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDismiss(notification.id);
            }}
            aria-label="Dismiss notification"
            className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void onMarkRead(notification.id);
            }}
            title="Mark as read"
            className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-orange-700 hover:bg-orange-500/10 dark:text-orange-300 transition-colors cursor-pointer"
          >
            <Check className="h-3 w-3" aria-hidden="true" />
            <span>Read</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function NotificationPopupStack({ onSelectNotification }: NotificationPopupStackProps) {
  const { popupNotifications, dismissPopupNotification, markNotificationRead } = useOperations();
  const playedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const unseen = popupNotifications.filter((n) => !playedIdsRef.current.has(n.id));
    if (unseen.length > 0) {
      unseen.forEach((n) => playedIdsRef.current.add(n.id));
      playGentleChime();
    }
  }, [popupNotifications]);

  if (popupNotifications.length === 0) return null;

  return (
    <div
      aria-label="Live notifications"
      className="fixed top-16 right-4 z-[90] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2.5 pointer-events-none print:hidden"
    >
      {popupNotifications.map((notif) => (
        <NotificationPopupCard
          key={notif.id}
          notification={notif}
          onDismiss={dismissPopupNotification}
          onMarkRead={markNotificationRead}
          onSelect={onSelectNotification}
        />
      ))}
    </div>
  );
}
