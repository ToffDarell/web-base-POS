'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import {
  ChevronDown,
  Terminal,
  UserCheck,
  Sun,
  Moon
} from 'lucide-react';
import {
  PASARABU_BRANCHES,
  RoleType
} from '../lib/pasarabu-data';

export type AdminTabId =
  | 'products'
  | 'suppliers'
  | 'inventory'
  | 'sales'
  | 'reports'
  | 'users';

export type ThemeMode = 'light' | 'dark';

export interface NavTabItem {
  id: AdminTabId;
  label: string;
}

export const ADMIN_NAV_TABS: NavTabItem[] = [
  { id: 'products', label: 'Products' },
  { id: 'suppliers', label: 'Suppliers & Consignment' },
  { id: 'inventory', label: 'Receiving & Pullouts' },
  { id: 'sales', label: 'Sales & Invoices' },
  { id: 'reports', label: 'Reports & BIR' },
  { id: 'users', label: 'Users' }
];

export const ROLE_LABELS: Record<RoleType, string> = {
  ADMIN: 'DBA (Admin)',
  MANAGER: 'Branch Manager',
  CASHIER: 'Cashier',
  SUPPLIER: 'El Rimms (Supplier)'
};

interface UnifiedTopNavProps {
  selectedBranchId: string;
  onBranchChange: (branchId: string) => void;
  activeRole: RoleType;
  onRoleChange: (role: RoleType) => void;
  activeTab?: AdminTabId;
  onTabChange?: (tab: AdminTabId) => void;
  themeMode?: ThemeMode;
  onToggleTheme?: () => void;
}

export function UnifiedTopNav({
  selectedBranchId,
  onBranchChange,
  activeRole,
  onRoleChange,
  activeTab = 'products',
  onTabChange,
  themeMode = 'light',
  onToggleTheme
}: UnifiedTopNavProps) {
  const router = useRouter();
  const pathname = usePathname();

  // F1 Global Keyboard Shortcut -> Open Cashier POS (/pos)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F1') {
        e.preventDefault();
        router.push('/pos');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [router]);

  const handleRoleSelect = (newRole: RoleType) => {
    onRoleChange(newRole);
    if (newRole === 'SUPPLIER' && pathname !== '/supplier-portal') {
      router.push('/supplier-portal');
    } else if (newRole !== 'SUPPLIER' && pathname === '/supplier-portal') {
      router.push('/');
    }
  };

  const handleTabClick = (tabId: AdminTabId) => {
    if (onTabChange) {
      onTabChange(tabId);
    } else {
      router.push('/');
    }
  };

  return (
    <header className="sticky top-0 z-40 h-14 shrink-0 border-b border-slate-800 bg-slate-900 text-slate-100 shadow-xs">
      <div className="mx-auto flex h-full w-full max-w-[1920px] items-center justify-between gap-2 px-3">
        {/* Left: Store Logo "PASARABU" + Branch Selector Dropdown */}
        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/"
            className="flex items-center focus:outline-hidden group"
            title="PASARABU - House of Pasalubong"
          >
            <span className="inline-flex items-center justify-center rounded border border-amber-500/80 bg-amber-500/10 px-2.5 py-0.5 text-xs font-bold tracking-tight text-amber-400 transition-colors group-hover:border-amber-400">
              PASARABU
            </span>
          </Link>

          {/* Branch Selector Dropdown */}
          <div className="relative flex items-center">
            <label htmlFor="branch-selector" className="sr-only">
              Active Branch
            </label>
            <select
              id="branch-selector"
              aria-label="Active Branch Selector"
              value={selectedBranchId}
              onChange={(e) => onBranchChange(e.target.value)}
              className="h-7 appearance-none rounded-md border border-slate-700 bg-slate-800 pl-2.5 pr-6 text-xs font-medium text-slate-200 hover:border-slate-600 focus:border-amber-500 focus:outline-hidden cursor-pointer"
            >
              {PASARABU_BRANCHES.map((branch) => (
                <option key={branch.id} value={branch.id} className="bg-slate-900 text-slate-100">
                  {branch.shortName}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-1.5 h-3 w-3 text-slate-400" />
          </div>
        </div>

        {/* Center: All 6 Navigation Tabs */}
        <nav
          aria-label="Store Management Navigation"
          className="flex h-full items-center gap-0.5 overflow-x-auto no-scrollbar"
        >
          {ADMIN_NAV_TABS.map((tab) => {
            const isActive = pathname === '/' && activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabClick(tab.id)}
                className={`relative flex h-full items-center px-2.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  isActive
                    ? 'text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>{tab.label}</span>
                {isActive && (
                  <span
                    className="absolute inset-x-1.5 bottom-0 h-0.5 rounded-full bg-amber-500"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: Light/Dark Theme Toggle + User Chip + "[ OPEN CASHIER POS (F1) ]" */}
        <div className="flex items-center gap-2 shrink-0">
          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={`Switch to ${themeMode === 'light' ? 'Dark' : 'Light'} Mode`}
              title={`Current: ${themeMode === 'light' ? 'Daylight Ledger' : 'Graphite Dark'} — Click to switch`}
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 text-xs font-medium text-slate-200 hover:border-slate-600 hover:bg-slate-700/80 transition-colors cursor-pointer"
            >
              {themeMode === 'light' ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-400" />
                  <span>Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-slate-300" />
                  <span>Dark</span>
                </>
              )}
            </button>
          )}

          <div className="relative hidden md:flex items-center">
            <label htmlFor="role-switcher" className="sr-only">
              User Role
            </label>
            <UserCheck className="pointer-events-none absolute left-2 h-3 w-3 text-slate-400" />
            <select
              id="role-switcher"
              aria-label="User Role"
              value={activeRole}
              onChange={(e) => handleRoleSelect(e.target.value as RoleType)}
              className="h-7 appearance-none rounded-md border border-slate-700 bg-slate-800 pl-6 pr-5 text-xs font-medium text-slate-200 hover:border-slate-600 focus:border-amber-500 focus:outline-hidden cursor-pointer"
            >
              {(Object.keys(ROLE_LABELS) as RoleType[]).map((roleKey) => (
                <option key={roleKey} value={roleKey} className="bg-slate-900 text-slate-200">
                  {ROLE_LABELS[roleKey]}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-1.5 h-3 w-3 text-slate-400" />
          </div>

          <Link
            href="/pos"
            className="inline-flex h-7 items-center gap-1.5 rounded-md bg-emerald-600 px-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-500 active:bg-emerald-700 whitespace-nowrap"
          >
            <Terminal className="h-3 w-3" />
            <span>[ OPEN CASHIER POS (F1) ]</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
