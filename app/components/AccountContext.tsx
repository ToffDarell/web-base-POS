'use client';

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { ChevronDown, KeyRound, LogOut, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ROLE_LABELS, type RoleType } from '../lib/pasarabu-data';

export type Account = {
  id: string;
  username: string;
  fullName: string;
  role: RoleType;
  branchId: string | null;
  supplierId: string | null;
  isActive: boolean;
};

const Context = createContext<Account | null>(null);

export function AccountProvider({ user, children }: { user: Account; children: React.ReactNode }) {
  return <Context.Provider value={user}>{children}</Context.Provider>;
}

export function useAccount() {
  const user = useContext(Context);
  if (!user) throw new Error('An authenticated account is required.');
  return user;
}

export function AccountMenu({
  compact = false,
  variant = 'sidebar'
}: {
  compact?: boolean;
  variant?: 'sidebar' | 'header';
}) {
  const user = useAccount();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState('');

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const initials = user.fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || user.username.slice(0, 2).toUpperCase();

  async function logout() {
    setBusy(true);
    setError('');
    try {
      const result = await fetch('/api/auth/logout', { method: 'POST' });
      if (!result.ok) throw new Error('Could not sign out. Please try again.');
      window.location.replace('/login');
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  async function changePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const currentPassword = String(form.get('currentPassword') || '');
    const password = String(form.get('password') || '');
    const confirm = String(form.get('confirmPassword') || '');
    if (password !== confirm) {
      setPwError('New passwords do not match.');
      return;
    }
    setPwBusy(true);
    setPwError('');
    try {
      const res = await fetch('/api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, password })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as { error?: string }).error || 'Could not update password.');
      window.location.replace('/login');
    } catch (e) {
      setPwError((e as Error).message);
      setPwBusy(false);
    }
  }

  return (
    <>
      {variant === 'header' ? (
        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-input bg-background px-2.5 text-xs text-foreground hover:bg-accent transition-colors cursor-pointer"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-orange-600/12 text-[11px] font-semibold text-orange-700 dark:bg-orange-500/20 dark:text-orange-300">
              {initials}
            </span>
            <span className="hidden sm:inline max-w-[140px] truncate font-medium">
              {user.fullName}
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 text-muted-foreground transition-transform ${
                menuOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-1.5 w-56 rounded-xl border border-border bg-card p-1.5 text-card-foreground shadow-lg z-40"
            >
              <div className="border-b border-border px-2.5 py-2">
                <p className="text-xs font-semibold text-foreground truncate">{user.fullName}</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground truncate">
                  {ROLE_LABELS[user.role]} · {user.username}
                </p>
              </div>
              <div className="mt-1 space-y-0.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setPwError('');
                    setShowPasswordModal(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground hover:bg-accent transition-colors cursor-pointer"
                >
                  <KeyRound className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                  <span>Change password</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    void logout();
                  }}
                  disabled={busy}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{busy ? 'Signing out…' : 'Sign out'}</span>
                </button>
              </div>
              {error && (
                <p role="alert" className="mt-1 px-2.5 py-1 text-[11px] text-rose-700 dark:text-rose-400">
                  {error}
                </p>
              )}
            </div>
          )}
        </div>
      ) : compact ? (
        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setPwError('');
              setShowPasswordModal(true);
            }}
            title={`Change password (${user.username})`}
            aria-label="Change password"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-input bg-background text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer"
          >
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={logout}
            disabled={busy}
            title={`Sign out (${user.username})`}
            aria-label="Sign out"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-input bg-background text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="space-y-2 text-xs">
          <div className="px-0.5">
            <p className="font-semibold text-foreground truncate">{user.fullName}</p>
            <p className="text-muted-foreground truncate">
              {ROLE_LABELS[user.role]} · {user.username}
            </p>
          </div>
          <div className="flex gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setPwError('');
                setShowPasswordModal(true);
              }}
              className="flex-1 h-8 px-2 text-xs"
            >
              <KeyRound className="h-3 w-3" aria-hidden="true" />
              <span>Password</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={logout}
              disabled={busy}
              className="flex-1 h-8 px-2 text-xs"
            >
              <LogOut className="h-3 w-3" aria-hidden="true" />
              <span>{busy ? 'Out…' : 'Sign out'}</span>
            </Button>
          </div>
          {error && (
            <p role="alert" className="text-rose-700 dark:text-rose-400">
              {error}
            </p>
          )}
        </div>
      )}

      {showPasswordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="change-password-title"
            className="w-full max-w-sm rounded-xl border border-border bg-card p-5 text-card-foreground shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h2 id="change-password-title" className="text-base font-semibold">
                  Change password
                </h2>
                <p className="text-xs text-muted-foreground">
                  You will be signed out on all devices after saving.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPasswordModal(false)}
                aria-label="Close password modal"
                className="rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={changePassword} className="mt-4 space-y-3.5 text-sm">
              <label className="block">
                <span className="text-xs font-medium text-muted-foreground">Current password</span>
                <input
                  name="currentPassword"
                  type="password"
                  autoComplete="current-password"
                  required
                  maxLength={128}
                  className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-hidden"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-muted-foreground">
                  New password (at least 12 characters)
                </span>
                <input
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={12}
                  maxLength={128}
                  className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-hidden"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-muted-foreground">Confirm new password</span>
                <input
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={12}
                  maxLength={128}
                  className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-hidden"
                />
              </label>
              {pwError && (
                <p
                  role="alert"
                  className="rounded-lg border border-rose-300 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/15 px-3 py-2 text-xs text-rose-800 dark:text-rose-200"
                >
                  {pwError}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pwBusy}
                  onClick={() => setShowPasswordModal(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={pwBusy}>
                  {pwBusy ? 'Updating…' : 'Update password'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
