'use client';

import React, { useState } from 'react';
import {
  KeyRound,
  Lock,
  X
} from 'lucide-react';
import { StaffUserRecord } from '../../lib/pasarabu-data';

interface UsersSecurityTabProps {
  users: StaffUserRecord[];
  onUpdatePin: (userId: string, newPin: string) => void;
  onToggleUserActive: (userId: string) => void;
}

export function UsersSecurityTab({
  users,
  onUpdatePin,
  onToggleUserActive
}: UsersSecurityTabProps) {
  const [pinEditingUser, setPinEditingUser] = useState<StaffUserRecord | null>(null);
  const [newPinValue, setNewPinValue] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');

  const filteredUsers = users.filter(
    (u) => roleFilter === 'ALL' || u.role === roleFilter
  );

  return (
    <div className="flex h-full flex-col bg-slate-950 text-slate-100">
      {/* 1. CLEAN TOP ACTION STRIP */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/70 px-4 py-2.5 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['ALL', 'ADMIN', 'MANAGER', 'CASHIER', 'INVENTORY', 'SUPPLIER'] as const).map(
            (role) => (
              <button
                key={role}
                type="button"
                onClick={() => setRoleFilter(role)}
                className={`h-7 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                  roleFilter === role
                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/40'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200 border border-transparent'
                }`}
              >
                {role === 'ALL' ? 'All Roles' : role}
              </button>
            )
          )}
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Lock className="h-3.5 w-3.5 text-amber-400" />
          <span>Supervisor 4-Digit Override PIN required for Voids, Price Overrides & Pullouts</span>
        </div>
      </div>

      {/* 2. FULL-HEIGHT USER & SECURITY TABLE */}
      <div className="flex-1 overflow-auto bg-slate-950">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-slate-800 bg-slate-900/95 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-4 py-2.5">Username</th>
              <th className="px-4 py-2.5">Full Name</th>
              <th className="px-4 py-2.5">Role</th>
              <th className="px-4 py-2.5">Assigned Branch</th>
              <th className="px-4 py-2.5">Module Permissions</th>
              <th className="px-4 py-2.5 text-center">Supervisor PIN</th>
              <th className="px-4 py-2.5 text-center">Status</th>
              <th className="px-4 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {filteredUsers.map((u) => (
              <tr key={u.id} className="hover:bg-slate-900/80 transition-colors">
                <td className="px-4 py-2.5 font-mono font-semibold text-white">{u.username}</td>
                <td className="px-4 py-2.5">
                  <div className="font-medium text-white">{u.fullName}</div>
                  {u.supplierLinked && (
                    <div className="text-[11px] text-amber-400">
                      Vendor Account: {u.supplierLinked}
                    </div>
                  )}
                </td>
                <td className="px-4 py-2.5">
                  <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-200">
                    {u.role}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-slate-300">{u.branchName}</td>
                <td className="px-4 py-2.5">
                  <div className="flex flex-wrap gap-1">
                    {u.permissions.map((perm) => (
                      <span
                        key={perm}
                        className="rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-400"
                      >
                        {perm}
                      </span>
                    ))}
                  </div>
                </td>
                <td className="px-4 py-2.5 text-center font-mono">
                  {u.supervisorPin ? (
                    <span className="inline-flex items-center gap-1 rounded bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-400">
                      <KeyRound className="h-3 w-3" />
                      #{u.supervisorPin}
                    </span>
                  ) : (
                    <span className="text-slate-600">—</span>
                  )}
                </td>
                <td className="px-4 py-2.5 text-center">
                  <button
                    type="button"
                    onClick={() => onToggleUserActive(u.id)}
                    className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold cursor-pointer ${
                      u.isActive
                        ? 'bg-emerald-500/10 text-emerald-400'
                        : 'bg-slate-800 text-slate-500'
                    }`}
                  >
                    {u.isActive ? 'ACTIVE' : 'DISABLED'}
                  </button>
                </td>
                <td className="px-4 py-2.5 text-right">
                  {(u.role === 'ADMIN' || u.role === 'MANAGER') && (
                    <button
                      type="button"
                      onClick={() => {
                        setPinEditingUser(u);
                        setNewPinValue(u.supervisorPin || '8899');
                      }}
                      className="rounded border border-slate-800 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-slate-700 hover:text-white cursor-pointer"
                    >
                      Change PIN
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 3. STICKY BOTTOM SUMMARY STRIP */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 bg-slate-900 px-4 py-2.5 text-xs shrink-0 font-mono">
        <span>
          Total Accounts: <strong className="text-white">{users.length} Staff & Vendor Users</strong>
        </span>
        <span className="text-slate-400">User ID: DBA • Database: powerpos</span>
      </div>

      {/* 4. MODAL: CHANGE PIN */}
      {pinEditingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-lg border border-slate-800 bg-slate-900 p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-semibold text-white">
                Update Supervisor PIN ({pinEditingUser.username})
              </h3>
              <button
                type="button"
                onClick={() => setPinEditingUser(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (/^\d{4}$/.test(newPinValue)) {
                  onUpdatePin(pinEditingUser.id, newPinValue);
                  setPinEditingUser(null);
                }
              }}
              className="space-y-3"
            >
              <div>
                <label className="mb-1 block text-slate-400">New 4-Digit Override PIN</label>
                <input
                  type="text"
                  maxLength={4}
                  pattern="\d{4}"
                  required
                  value={newPinValue}
                  onChange={(e) => setNewPinValue(e.target.value.replace(/\D/g, ''))}
                  className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-center font-mono text-lg tracking-widest text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPinEditingUser(null)}
                  className="rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-amber-600 px-3.5 py-1.5 font-semibold text-white hover:bg-amber-500"
                >
                  Save PIN
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
