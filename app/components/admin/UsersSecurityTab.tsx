'use client';

import { useCallback, useEffect, useState } from 'react';
import { Building2, Plus, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAccount, type Account } from '../AccountContext';
import { useOperations } from '../OperationsContext';
import { usePersistedState } from '../../lib/usePersistedState';
import { ROLE_LABELS, type RoleType, type SupplierTerms } from '../../lib/pasarabu-data';
import {
  arrangementLabel,
  branchCoverageLabel,
  paymentTimingLabel,
  type SupplierBranchScope,
  type SupplierPaymentTiming
} from '../../lib/supplier-formatting';
import {
  SupplierCoverageTermsFields,
  validateSupplierCoverageTerms,
  type SupplierCoverageTermsValue
} from './SupplierCoverageTermsFields';

const USER_SECTIONS = ['accounts', 'branches'] as const;

type ScopeBranch = { id: string; code: string; name: string; isActive?: boolean };
type ScopeSupplier = {
  id: string;
  code: string;
  name: string;
  terms?: SupplierTerms;
  branchScope?: SupplierBranchScope;
  branchIds?: string[];
  paymentTiming?: SupplierPaymentTiming;
  paymentNetDays?: number | null;
  paymentTermsNote?: string | null;
};
type ManagedBranch = {
  id: string;
  code: string;
  name: string;
  address: string;
  phone: string;
  tinNo: string;
  permitNo: string;
  minNo: string;
  isActive: boolean;
  staffCount: number;
  ordersCount: number;
};

const inputStyle =
  'mt-1 h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-hidden';

export function UsersSecurityTab() {
  const account = useAccount();
  const { refreshOperations } = useOperations();

  const [section, setSection] = usePersistedState<'accounts' | 'branches'>(
    'pasarabu-users-section',
    'accounts',
    USER_SECTIONS,
    'section'
  );
  const [users, setUsers] = useState<Account[]>([]);
  const [scopes, setScopes] = useState<{ branches: ScopeBranch[]; suppliers: ScopeSupplier[] }>({
    branches: [],
    suppliers: []
  });
  const [managedBranches, setManagedBranches] = useState<ManagedBranch[]>([]);

  const [role, setRole] = useState<RoleType>('CASHIER');
  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [showNewSupplier, setShowNewSupplier] = useState(false);
  const [newSupplierName, setNewSupplierName] = useState('');
  const [newSupplierCode, setNewSupplierCode] = useState('');
  const [newSupplierTin, setNewSupplierTin] = useState('');
  const [newSupplierAddress, setNewSupplierAddress] = useState('');
  const [newSupplierContact, setNewSupplierContact] = useState('');
  const [newSupplierPhone, setNewSupplierPhone] = useState('');
  const [newSupplierConfig, setNewSupplierConfig] = useState<SupplierCoverageTermsValue>({
    terms: 'CONS',
    branchScope: 'ALL_BRANCHES',
    branchIds: [],
    paymentTiming: 'BI_MONTHLY',
    paymentNetDays: '',
    paymentTermsNote: ''
  });
  const [creatingSupplier, setCreatingSupplier] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [reset, setReset] = useState<Account | null>(null);

  const authRequest = useCallback(async (path: string, method = 'GET', body?: unknown) => {
    const response = await fetch(`/api/auth/${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    if (response.status === 401) {
      window.location.replace('/login');
      throw new Error('Please sign in again.');
    }
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Unable to update accounts.');
    return data;
  }, []);

  const opsRequest = useCallback(async (path: string, method = 'GET', body?: unknown) => {
    const response = await fetch(`/api/operations/${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    if (response.status === 401) {
      window.location.replace('/login');
      throw new Error('Please sign in again.');
    }
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Unable to update branches.');
    return data;
  }, []);

  const refresh = useCallback(async () => {
    const [data, options, branchData] = await Promise.all([
      authRequest('users'),
      authRequest('scopes'),
      opsRequest('branches')
    ]);
    setUsers(data.users);
    setScopes(options);
    setManagedBranches(branchData.branches || []);
  }, [authRequest, opsRequest]);

  useEffect(() => {
    refresh()
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, [refresh]);

  async function createAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await authRequest('users', 'POST', {
        username: data.get('username'),
        fullName: data.get('fullName'),
        password: data.get('password'),
        role,
        branchId: data.get('branchId'),
        supplierId: role === 'SUPPLIER' ? selectedSupplierId : data.get('supplierId')
      });
      form.reset();
      setSelectedSupplierId('');
      setShowNewSupplier(false);
      await refresh();
      setNotice('Account created. The user can now sign in.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function createCustomSupplier() {
    const trimmedName = newSupplierName.trim();
    if (trimmedName.length < 2) {
      setError('Enter a supplier name (at least 2 characters).');
      return;
    }
    const checked = validateSupplierCoverageTerms(newSupplierConfig, true);
    if (checked.error) {
      setError(checked.error);
      return;
    }
    setCreatingSupplier(true);
    setError('');
    setNotice('');
    try {
      const res = await opsRequest('suppliers', 'POST', {
        name: trimmedName,
        code: newSupplierCode.trim() || undefined,
        tinNo: newSupplierTin.trim() || undefined,
        address: newSupplierAddress.trim() || undefined,
        contactPerson: newSupplierContact.trim() || undefined,
        phone: newSupplierPhone.trim() || undefined,
        ...checked.payload
      });
      await Promise.all([refresh(), refreshOperations()]);
      if (res?.supplier?.id) {
        setSelectedSupplierId(res.supplier.id);
      }
      setNewSupplierName('');
      setNewSupplierCode('');
      setNewSupplierTin('');
      setNewSupplierAddress('');
      setNewSupplierContact('');
      setNewSupplierPhone('');
      setShowNewSupplier(false);
      setNotice(`Added supplier "${res.supplier.name}" (${res.supplier.code}) and selected it.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCreatingSupplier(false);
    }
  }

  async function updateAccount(user: Account, values: { isActive?: boolean; password?: string }) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await authRequest(`users/${user.id}`, 'PATCH', values);
      setReset(null);
      await refresh();
      setNotice('Account updated. Previous sessions were signed out.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function createBranch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const name = String(data.get('branchName') || '').trim();
      const code = String(data.get('branchCode') || '').trim().toUpperCase();
      await opsRequest('branches', 'POST', {
        name,
        code,
        address: String(data.get('branchAddress') || '').trim(),
        phone: String(data.get('branchPhone') || '').trim(),
        tinNo: String(data.get('branchTin') || '').trim()
      });
      form.reset();
      await Promise.all([refresh(), refreshOperations()]);
      setNotice(`Branch "${name}" (${code}) added and initialized with active product stock cards.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleBranchStatus(branch: ManagedBranch) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await opsRequest(`branches/${branch.id}`, 'PATCH', { isActive: !branch.isActive });
      await Promise.all([refresh(), refreshOperations()]);
      setNotice(
        branch.isActive
          ? `Disabled "${branch.name}". Active sessions for that branch were signed out.`
          : `Re-enabled "${branch.name}".`
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const nextSuggestedCode = `BRANCH-${String(managedBranches.length + 1).padStart(2, '0')}`;

  return (
    <section className="h-full overflow-y-auto p-4 sm:p-6 text-foreground">
      <div className="mx-auto max-w-[1280px] space-y-6">
        {/* Header + Section Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">
              {section === 'accounts' ? 'Store accounts' : 'Store branches'}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {section === 'accounts'
                ? 'Create staff and supplier accounts and manage branch access.'
                : 'Add new store locations or enable and disable existing branches.'}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Users and branches sections"
            className="inline-flex rounded-lg border border-border bg-secondary p-0.5 text-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={section === 'accounts'}
              onClick={() => {
                setSection('accounts');
                setError('');
                setNotice('');
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold transition-colors cursor-pointer ${
                section === 'accounts'
                  ? 'bg-card text-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Store accounts ({users.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === 'branches'}
              onClick={() => {
                setSection('branches');
                setError('');
                setNotice('');
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold transition-colors cursor-pointer ${
                section === 'branches'
                  ? 'bg-card text-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Branches ({managedBranches.length})</span>
            </button>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-rose-300 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/15 p-3 text-sm text-rose-800 dark:text-rose-200"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="rounded-lg border border-emerald-700/30 bg-emerald-50 dark:bg-emerald-500/15 p-3 text-sm text-emerald-900 dark:text-emerald-200"
          >
            {notice}
          </p>
        )}

        {/* TAB 1: STORE ACCOUNTS */}
        {section === 'accounts' && (
          <>
            <form onSubmit={createAccount} className="rounded-xl border border-border bg-card p-5 shadow-2xs">
              <h3 className="mb-4 font-semibold">Create an account</h3>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <label className="text-sm font-medium">
                  Full name
                  <input className={inputStyle} name="fullName" required maxLength={120} />
                </label>
                <label className="text-sm font-medium">
                  Username
                  <input
                    className={inputStyle}
                    name="username"
                    required
                    minLength={3}
                    maxLength={64}
                    autoComplete="off"
                    autoCapitalize="none"
                    pattern="[a-zA-Z0-9._\-]+"
                  />
                </label>
                <label className="text-sm font-medium">
                  Password
                  <input
                    className={inputStyle}
                    name="password"
                    type="password"
                    required
                    minLength={12}
                    maxLength={128}
                    autoComplete="new-password"
                  />
                  <span className="text-xs font-normal text-muted-foreground">At least 12 characters</span>
                </label>
                <label className="text-sm font-medium">
                  Role
                  <select
                    className={inputStyle}
                    value={role}
                    onChange={(e) => setRole(e.target.value as RoleType)}
                  >
                    {Object.entries(ROLE_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                {(role === 'MANAGER' || role === 'CASHIER') && (
                  <label className="text-sm font-medium">
                    Assigned branch
                    <select className={inputStyle} name="branchId" required defaultValue="">
                      <option value="" disabled>
                        Select a branch
                      </option>
                      {scopes.branches.map((branch) => (
                        <option key={branch.id} value={branch.id}>
                          {branch.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {role === 'SUPPLIER' && (
                  <>
                    <div className="space-y-1.5 sm:col-span-1 lg:col-span-2">
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="account-supplier-select" className="text-sm font-medium">
                          Supplier
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowNewSupplier((prev) => !prev)}
                          className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          {showNewSupplier ? 'Close form' : '+ New supplier'}
                        </button>
                      </div>
                      <select
                        id="account-supplier-select"
                        className={inputStyle}
                        name="supplierId"
                        required
                        value={selectedSupplierId}
                        onChange={(e) => {
                          if (e.target.value === '__new__') {
                            setShowNewSupplier(true);
                            return;
                          }
                          setSelectedSupplierId(e.target.value);
                        }}
                      >
                        <option value="" disabled>
                          Select a supplier
                        </option>
                        {scopes.suppliers.map((supplier) => {
                          const branchList = scopes.branches.map((b) => ({
                            id: b.id,
                            name: b.name,
                            shortName: b.name
                          }));
                          const cov = branchCoverageLabel(
                            { branchScope: supplier.branchScope, branchIds: supplier.branchIds },
                            branchList
                          );
                          const arr = supplier.terms ? arrangementLabel(supplier.terms) : null;
                          const timing = supplier.terms
                            ? paymentTimingLabel({
                                terms: supplier.terms,
                                paymentTiming: supplier.paymentTiming,
                                paymentNetDays: supplier.paymentNetDays,
                                paymentTermsNote: supplier.paymentTermsNote
                              })
                            : null;
                          return (
                            <option key={supplier.id} value={supplier.id}>
                              {supplier.name}
                              {arr ? ` · ${arr}` : ''}
                              {timing ? ` (${timing})` : ''} · {cov}
                            </option>
                          );
                        })}
                        <option value="__new__">+ Add custom supplier…</option>
                      </select>
                      <p className="text-xs text-muted-foreground">
                        One supplier account covers every branch assigned to that supplier.
                      </p>
                    </div>

                    {showNewSupplier && (
                      <div className="sm:col-span-2 lg:col-span-3 rounded-xl border border-border bg-secondary/40 p-4 space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-foreground">
                              Add custom supplier
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Create a new supplier with its purchase arrangement, payment timing,
                              and allowed branches, then link it to this account.
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <div className="space-y-1 sm:col-span-2">
                            <label className="block text-xs font-medium text-muted-foreground">
                              Company name
                            </label>
                            <input
                              type="text"
                              value={newSupplierName}
                              onChange={(e) => setNewSupplierName(e.target.value)}
                              placeholder="e.g. Bukidnon Local Bakery"
                              maxLength={120}
                              className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-hidden"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="block text-xs font-medium text-muted-foreground">
                              Code (optional)
                            </label>
                            <input
                              type="text"
                              value={newSupplierCode}
                              onChange={(e) => setNewSupplierCode(e.target.value)}
                              placeholder="Auto-generated"
                              maxLength={32}
                              className="h-10 w-full rounded-lg border border-input bg-background px-3 font-mono text-sm uppercase text-foreground focus:border-primary focus:outline-hidden"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="block text-xs font-medium text-muted-foreground">
                              TIN number
                            </label>
                            <input
                              type="text"
                              value={newSupplierTin}
                              onChange={(e) => setNewSupplierTin(e.target.value)}
                              placeholder="e.g. 123-456-789-000"
                              maxLength={40}
                              className="h-10 w-full rounded-lg border border-input bg-background px-3 font-mono text-sm text-foreground focus:border-primary focus:outline-hidden"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="block text-xs font-medium text-muted-foreground">
                              Contact person
                            </label>
                            <input
                              type="text"
                              value={newSupplierContact}
                              onChange={(e) => setNewSupplierContact(e.target.value)}
                              placeholder="e.g. Juan Dela Cruz"
                              maxLength={100}
                              className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-hidden"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="block text-xs font-medium text-muted-foreground">
                              Contact number
                            </label>
                            <input
                              type="tel"
                              value={newSupplierPhone}
                              onChange={(e) => setNewSupplierPhone(e.target.value)}
                              placeholder="e.g. 0917-123-4567"
                              maxLength={40}
                              className="h-10 w-full rounded-lg border border-input bg-background px-3 font-mono text-sm text-foreground focus:border-primary focus:outline-hidden"
                            />
                          </div>

                          <div className="space-y-1 sm:col-span-3">
                            <label className="block text-xs font-medium text-muted-foreground">
                              Company address
                            </label>
                            <input
                              type="text"
                              value={newSupplierAddress}
                              onChange={(e) => setNewSupplierAddress(e.target.value)}
                              placeholder="e.g. Purok 2, Maramag, Bukidnon"
                              maxLength={240}
                              className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-hidden"
                            />
                          </div>
                        </div>

                        <SupplierCoverageTermsFields
                          value={newSupplierConfig}
                          onChange={setNewSupplierConfig}
                          branches={scopes.branches.map((b) => ({
                            id: b.id,
                            code: b.code,
                            name: b.name,
                            shortName: b.name
                          }))}
                          canManageCoverage
                          syncTimingOnArrangementChange
                        />

                        <div className="flex justify-end gap-2 border-t border-border/70 pt-3">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={creatingSupplier}
                            onClick={() => setShowNewSupplier(false)}
                          >
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={creatingSupplier}
                            onClick={() => void createCustomSupplier()}
                          >
                            {creatingSupplier ? 'Saving…' : 'Save & select'}
                          </Button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
              {role === 'ADMIN' && (
                <p className="mt-3 text-sm text-muted-foreground">
                  Admins have access to all branches.
                </p>
              )}
              <Button type="submit" className="mt-4" disabled={busy || loading}>
                {busy ? 'Saving…' : 'Create account'}
              </Button>
            </form>

            {reset && (
              <form
                className="rounded-xl border border-border bg-card p-5 shadow-2xs"
                onSubmit={(event) => {
                  event.preventDefault();
                  void updateAccount(reset, {
                    password: String(new FormData(event.currentTarget).get('password'))
                  });
                }}
              >
                <label className="text-sm font-medium">
                  New password for {reset.username}
                  <input
                    className={inputStyle}
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={12}
                    maxLength={128}
                  />
                </label>
                <div className="mt-3 flex gap-2">
                  <Button disabled={busy}>Reset password</Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => setReset(null)}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            )}

            <div className="overflow-auto rounded-xl border border-border bg-card shadow-2xs">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-secondary/40 text-xs text-muted-foreground">
                  <tr>
                    {['Name', 'Username', 'Role', 'Access', 'Status', 'Actions'].map((label) => (
                      <th key={label} className="p-3 font-medium whitespace-nowrap">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {users.map((user) => (
                    <tr key={user.id} className="border-b border-border last:border-0">
                      <td className="p-3 font-medium">{user.fullName}</td>
                      <td className="p-3 font-mono text-xs">{user.username}</td>
                      <td className="p-3">{ROLE_LABELS[user.role]}</td>
                      <td className="p-3">
                        {user.role === 'ADMIN'
                          ? 'All branches'
                          : scopes.branches.find((b) => b.id === user.branchId)?.name ??
                            scopes.suppliers.find((s) => s.id === user.supplierId)?.name ??
                            'Unavailable'}
                      </td>
                      <td className="p-3">
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${
                            user.isActive
                              ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                              : 'bg-secondary text-muted-foreground'
                          }`}
                        >
                          {user.isActive ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                      <td className="p-3">
                        {user.id === account.id ? (
                          <span className="text-xs text-muted-foreground">Your account</span>
                        ) : (
                          <div className="flex gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={busy}
                              onClick={() => updateAccount(user, { isActive: !user.isActive })}
                            >
                              {user.isActive ? 'Disable' : 'Enable'}
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={busy}
                              onClick={() => setReset(user)}
                            >
                              Reset password
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                  {loading && (
                    <tr>
                      <td colSpan={6} className="p-4 text-muted-foreground">
                        Loading accounts…
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* TAB 2: BRANCHES */}
        {section === 'branches' && (
          <>
            <form onSubmit={createBranch} className="rounded-xl border border-border bg-card p-5 shadow-2xs">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-semibold">Add a branch</h3>
                  <p className="text-xs text-muted-foreground">
                    New branches automatically receive 0-stock inventory cards for all active products.
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <label className="text-sm font-medium">
                  Branch name
                  <input
                    className={inputStyle}
                    name="branchName"
                    required
                    minLength={2}
                    maxLength={120}
                    placeholder="e.g. Sta. Rosa Branch"
                  />
                </label>
                <label className="text-sm font-medium">
                  Branch code
                  <input
                    className={`${inputStyle} font-mono uppercase`}
                    name="branchCode"
                    required
                    minLength={2}
                    maxLength={32}
                    pattern="[A-Za-z0-9_\-]+"
                    defaultValue={nextSuggestedCode}
                    placeholder="e.g. BRANCH-04"
                  />
                </label>
                <label className="text-sm font-medium">
                  Phone (optional)
                  <input
                    className={inputStyle}
                    name="branchPhone"
                    maxLength={60}
                    placeholder="e.g. 0917-555-0192"
                  />
                </label>
                <label className="text-sm font-medium sm:col-span-2">
                  Address (optional)
                  <input
                    className={inputStyle}
                    name="branchAddress"
                    maxLength={240}
                    placeholder="Street, Barangay, City"
                  />
                </label>
                <label className="text-sm font-medium">
                  BIR TIN (optional)
                  <input
                    className={`${inputStyle} font-mono`}
                    name="branchTin"
                    maxLength={60}
                    placeholder="e.g. 009-482-910-004"
                  />
                </label>
              </div>

              <Button type="submit" className="mt-4" disabled={busy || loading}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{busy ? 'Creating…' : 'Add branch'}</span>
              </Button>
            </form>

            <div className="overflow-auto rounded-xl border border-border bg-card shadow-2xs">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-secondary/40 text-xs text-muted-foreground">
                  <tr>
                    {['Branch', 'Code', 'Address & TIN', 'Activity', 'Status', 'Actions'].map((label) => (
                      <th key={label} className="p-3 font-medium whitespace-nowrap">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {managedBranches.map((branch) => (
                    <tr key={branch.id} className="border-b border-border last:border-0">
                      <td className="p-3 font-medium">{branch.name}</td>
                      <td className="p-3 font-mono text-xs text-muted-foreground">{branch.code}</td>
                      <td className="p-3 text-xs text-muted-foreground">
                        <div>{branch.address || '—'}</div>
                        {branch.tinNo && <div className="font-mono mt-0.5">TIN: {branch.tinNo}</div>}
                      </td>
                      <td className="p-3 font-mono text-xs text-muted-foreground tabular-nums">
                        {branch.staffCount} staff · {branch.ordersCount} sales
                      </td>
                      <td className="p-3">
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${
                            branch.isActive
                              ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                              : 'bg-secondary text-muted-foreground'
                          }`}
                        >
                          {branch.isActive ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                      <td className="p-3">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          onClick={() => toggleBranchStatus(branch)}
                        >
                          {branch.isActive ? 'Disable' : 'Enable'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {loading && (
                    <tr>
                      <td colSpan={6} className="p-4 text-muted-foreground">
                        Loading branches…
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
