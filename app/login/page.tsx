'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, Eye, EyeOff, Loader2, Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';

const SAMPLE_SLIP_LINES = [
  { name: 'Jasmine Rice 1kg', qty: '2 kg', unit: '₱65.00', total: '₱130.00' },
  { name: 'Cooking Oil 1L', qty: '1 bottle', unit: '₱140.00', total: '₱140.00' },
  { name: 'Banana Chips 100g', qty: '4 pouch', unit: '₱55.00', total: '₱220.00' }
];

const SAMPLE_BRANCH_TOTALS = [
  { name: 'Main Branch', code: 'BR-01', share: 17, total: '₱2,412.00' },
  { name: 'Downtown Branch', code: 'BR-02', share: 33, total: '₱4,824.00' },
  { name: 'Market Branch', code: 'BR-03', share: 50, total: '₱7,236.00' }
];

export default function LoginPage() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [usernameValue, setUsernameValue] = useState('');
  const [passwordValue, setPasswordValue] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ username?: string; password?: string }>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const saved = window.localStorage.getItem('pasarabu-theme');
    if (saved === 'dark' || saved === 'light') {
      setTheme(saved);
    }
  }, []);

  function toggleTheme() {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    window.localStorage.setItem('pasarabu-theme', next);
  }

  function checkCapsLock(event: React.KeyboardEvent<HTMLInputElement>) {
    if (typeof event.getModifierState === 'function') {
      setCapsLockOn(event.getModifierState('CapsLock'));
    }
  }

  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedUser = usernameValue.trim();
    const nextErrors: { username?: string; password?: string } = {};

    if (!trimmedUser) {
      nextErrors.username = 'Enter a username';
    }
    if (!passwordValue) {
      nextErrors.password = 'Enter a password';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError('');
      return;
    }

    setFieldErrors({});
    setBusy(true);
    setError('');

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: trimmedUser, password: passwordValue })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error((result as { error?: string }).error || 'Invalid username or password');
      }
      const role = (result as { user?: { role?: string } }).user?.role;
      window.location.replace(
        role === 'SUPPLIER' ? '/supplier-portal' : role === 'CASHIER' ? '/pos' : '/'
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to connect. Try again.');
      setBusy(false);
    }
  }

  return (
    <div
      className={`min-h-svh w-full flex flex-col lg:flex-row bg-background text-foreground ${
        theme === 'dark' ? 'dark' : ''
      }`}
    >
      {/* LEFT PANEL — Quiet Neutral Surface + Single Coded Ledger Specimen */}
      <aside
        aria-label="PASARABU counter and branch ledger preview"
        className="hidden lg:flex lg:w-[52%] flex-col justify-between border-r border-border bg-secondary/60 dark:bg-[#0e1525] p-10 xl:p-12"
      >
        {/* Flat Brand Mark + Wordmark */}
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#c2410c] text-sm font-medium text-white">
            P
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-base font-medium text-foreground">PASARABU</span>
            <span className="text-xs text-muted-foreground">Retail &amp; Wholesale</span>
          </div>
        </div>

        {/* Centered Editorial Lead + Authentic Counter & Branch Ledger Sheet */}
        <div className="my-auto max-w-lg py-8 space-y-6">
          <div className="space-y-2">
            <h2 className="text-2xl font-medium leading-snug text-foreground text-balance">
              Retail counter and multi-branch ledger
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground max-w-[46ch]">
              Dual retail and wholesale pricing, real-time stock balances, and supplier payouts scoped by role
            </p>
          </div>

          {/* One Authored Moment — Coded Counter Slip + Multi-Branch Ledger Sheet */}
          <div className="rounded-2xl border border-border bg-card shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.05)] dark:shadow-none overflow-hidden">
            {/* Slip Header with Retail / Wholesale Signature Control */}
            <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-4">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-foreground">Counter slip</p>
                <p className="font-mono text-xs text-muted-foreground tabular-nums">
                  Main Branch · SI #0024
                </p>
              </div>
              <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-secondary p-1 text-xs">
                <span className="rounded-md bg-[#c2410c] px-2.5 py-1 font-medium text-white">
                  Retail
                </span>
                <span className="rounded-md px-2.5 py-1 font-medium text-[#92400e] dark:text-[#f59e0b]">
                  Wholesale
                </span>
                <kbd className="pos-kbd ml-0.5">F11</kbd>
              </div>
            </div>

            {/* Line Items Table */}
            <div className="px-5 py-3 divide-y divide-border text-xs">
              {SAMPLE_SLIP_LINES.map((line) => (
                <div key={line.name} className="flex items-center justify-between gap-4 py-2.5">
                  <div className="min-w-0">
                    <p className="font-medium text-foreground truncate">{line.name}</p>
                    <p className="font-mono text-muted-foreground tabular-nums">
                      {line.qty} × {line.unit}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono font-medium text-foreground tabular-nums">
                    {line.total}
                  </span>
                </div>
              ))}
              <div className="flex items-baseline justify-between gap-4 pt-3 pb-1">
                <span className="text-xs text-muted-foreground">Amount due · 12% VAT incl.</span>
                <span className="font-mono text-base font-medium text-foreground tabular-nums">
                  ₱490.00
                </span>
              </div>
            </div>

            {/* Consolidated Branch Summary (Same Sheet, Separated by 1px Hairline) */}
            <div className="border-t border-border bg-secondary/40 px-5 py-4 space-y-3">
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-xs font-medium text-muted-foreground">
                  Consolidated branch sales
                </span>
                <span className="font-mono text-sm font-medium text-[#ea580c] dark:text-[#fb923c] tabular-nums">
                  ₱14,472.00
                </span>
              </div>
              <div className="space-y-2">
                {SAMPLE_BRANCH_TOTALS.map((branch) => (
                  <div key={branch.code} className="space-y-1">
                    <div className="flex items-center justify-between gap-4 text-xs">
                      <span className="text-foreground">{branch.name}</span>
                      <span className="font-mono text-muted-foreground tabular-nums">
                        {branch.total}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-border/80">
                      <div
                        className="h-full rounded-full bg-foreground/25 dark:bg-foreground/30"
                        style={{ width: `${branch.share}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Signature Keyboard Shortcuts Strip */}
          <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <kbd className="pos-kbd">F1</kbd>
              <span>Register</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="pos-kbd">F4</kbd>
              <span>Find item</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="pos-kbd">F7</kbd>
              <span>Take payment</span>
            </span>
          </div>
        </div>

        {/* Quiet Role Scope Footnote */}
        <p className="text-xs text-muted-foreground">
          Admin, Branch Manager, Cashier, and Supplier accounts are verified on the server
        </p>
      </aside>

      {/* RIGHT PANEL — Clean Daylight / Lifted Graphite Sign-In Workspace */}
      <main className="flex flex-1 flex-col justify-between bg-background p-6 sm:p-8">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 lg:invisible">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#c2410c] text-sm font-medium text-white">
              P
            </span>
            <span className="text-base font-medium text-foreground">PASARABU</span>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'light' ? 'Dark' : 'Light'} Mode`}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent transition-[color,background-color,border-color] duration-150 cursor-pointer"
          >
            {theme === 'light' ? (
              <>
                <Moon className="h-4 w-4 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
                <span>Dark mode</span>
              </>
            ) : (
              <>
                <Sun className="h-4 w-4 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
                <span>Daylight mode</span>
              </>
            )}
          </button>
        </div>

        {/* Centered Anchored Sign-In Card */}
        <div className="mx-auto my-auto w-full max-w-sm py-8">
          <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.05)] dark:shadow-none">
            <div className="space-y-1.5">
              <h1 className="text-2xl font-medium text-foreground">Sign in to PASARABU</h1>
              <p className="text-sm text-muted-foreground">
                Enter your store username and password
              </p>
            </div>

            <form onSubmit={signIn} noValidate className="mt-6 space-y-5">
              {/* Username */}
              <div className="space-y-2">
                <label
                  htmlFor="login-username"
                  className="block text-sm font-medium text-foreground"
                >
                  Username
                </label>
                <input
                  id="login-username"
                  name="username"
                  type="text"
                  value={usernameValue}
                  onChange={(e) => {
                    setUsernameValue(e.target.value);
                    if (fieldErrors.username) {
                      setFieldErrors((prev) => ({ ...prev, username: undefined }));
                    }
                  }}
                  autoFocus
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  maxLength={64}
                  aria-invalid={Boolean(fieldErrors.username)}
                  aria-describedby={fieldErrors.username ? 'login-username-error' : undefined}
                  className={`h-11 w-full rounded-lg border bg-background px-3.5 text-sm text-foreground outline-none transition-[border-color,box-shadow] duration-150 ${
                    fieldErrors.username
                      ? 'border-rose-600 focus:border-rose-600 focus:ring-3 focus:ring-rose-600/15'
                      : 'border-input focus:border-primary focus:ring-3 focus:ring-primary/15'
                  }`}
                />
                {fieldErrors.username && (
                  <p
                    id="login-username-error"
                    className="text-xs font-medium text-rose-700 dark:text-rose-400"
                  >
                    {fieldErrors.username}
                  </p>
                )}
              </div>

              {/* Password */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="login-password"
                    className="block text-sm font-medium text-foreground"
                  >
                    Password
                  </label>
                  {capsLockOn && (
                    <span className="text-xs text-muted-foreground">Caps Lock on</span>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    value={passwordValue}
                    onChange={(e) => {
                      setPasswordValue(e.target.value);
                      if (fieldErrors.password) {
                        setFieldErrors((prev) => ({ ...prev, password: undefined }));
                      }
                    }}
                    onKeyUp={checkCapsLock}
                    onKeyDown={checkCapsLock}
                    autoComplete="current-password"
                    required
                    maxLength={128}
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
                    className={`h-11 w-full rounded-lg border bg-background pl-3.5 pr-11 text-sm text-foreground outline-none transition-[border-color,box-shadow] duration-150 ${
                      fieldErrors.password
                        ? 'border-rose-600 focus:border-rose-600 focus:ring-3 focus:ring-rose-600/15'
                        : 'border-input focus:border-primary focus:ring-3 focus:ring-primary/15'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-[color,background-color] duration-150 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                    )}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p
                    id="login-password-error"
                    className="text-xs font-medium text-rose-700 dark:text-rose-400"
                  >
                    {fieldErrors.password}
                  </p>
                )}
              </div>

              {/* Auth Error */}
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/12 px-3 py-2.5 text-sm text-rose-800 dark:text-rose-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              {/* Primary Action */}
              <Button
                type="submit"
                disabled={busy}
                className="h-11 w-full rounded-lg bg-[#c2410c] text-sm font-medium text-white hover:bg-[#9a3412] dark:bg-[#ea580c] dark:text-white dark:hover:bg-[#c2410c] transition-[background-color,transform] duration-150 active:scale-[0.98] cursor-pointer"
              >
                {busy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} aria-hidden="true" />
                    <span>Signing in…</span>
                  </>
                ) : (
                  'Sign in'
                )}
              </Button>
            </form>
          </div>

          <p className="mt-5 text-center text-xs text-muted-foreground leading-relaxed">
            Need an account or password reset? Contact your store administrator.
          </p>
        </div>

        {/* Quiet Footer */}
        <footer className="flex flex-wrap items-center justify-center lg:justify-between gap-2 text-xs text-muted-foreground">
          <span>PASARABU Retail &amp; Wholesale</span>
          <span>Redirects by account role</span>
        </footer>
      </main>
    </div>
  );
}
