'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AccountMenu } from './AccountContext';
import { Button } from '@/components/ui/button';
import { useRouter, usePathname } from 'next/navigation';
import {
  ChevronDown,
  Store,
  UserCheck,
  Sun,
  Moon,
  Package,
  Truck,
  Boxes,
  Receipt,
  BarChart3,
  Users,
  Building2,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  LayoutDashboard
} from 'lucide-react';
import {
  type BranchInfo,
  RoleType
} from '../lib/pasarabu-data';

export type AdminTabId =
  | 'overview'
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
  description: string;
}

export const ADMIN_NAV_TABS: NavTabItem[] = [
  { id: 'overview', label: 'Overview', description: 'Today’s sales, branch summary, and low-stock alerts' },
  { id: 'products', label: 'Products', description: 'Items, barcodes, retail & wholesale prices, and stock' },
  { id: 'suppliers', label: 'Suppliers', description: 'Supplier stock, bills to pay, and new product offers' },
  { id: 'inventory', label: 'Inventory', description: 'Deliveries, restock requests, expiring items, returns, and counts' },
  { id: 'sales', label: 'Sales & Invoices', description: 'Past receipts, customer credit, and payment summary' },
  { id: 'reports', label: 'Reports & BIR', description: 'Printable sales, stock, supplier, and BIR tax reports' },
  { id: 'users', label: 'Users & access', description: 'Staff accounts, store branches, and permissions' }
];

const TAB_ICONS: Record<AdminTabId, React.ComponentType<{ className?: string }>> = {
  overview: LayoutDashboard,
  products: Package,
  suppliers: Truck,
  inventory: Boxes,
  sales: Receipt,
  reports: BarChart3,
  users: Users
};

interface UnifiedTopNavProps {
  branches: BranchInfo[];
  selectedBranchId: string;
  onBranchChange: (branchId: string) => void;
  activeRole: RoleType;
  activeTab?: AdminTabId;
  onTabChange?: (tab: AdminTabId) => void;
  themeMode?: ThemeMode;
  onToggleTheme?: () => void;
  mobileHeaderActions?: React.ReactNode;
}

export function UnifiedTopNav({
  branches,
  selectedBranchId,
  onBranchChange,
  activeRole,
  activeTab = 'overview',
  onTabChange,
  themeMode = 'light',
  onToggleTheme,
  mobileHeaderActions
}: UnifiedTopNavProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleTabs = ADMIN_NAV_TABS.filter((tab) => tab.id !== 'users' || activeRole === 'ADMIN');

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

  const handleTabClick = (tabId: AdminTabId) => {
    setMobileOpen(false);
    if (onTabChange) {
      onTabChange(tabId);
    } else {
      router.push('/');
    }
  };

  const renderSidebarContent = (isCompact: boolean) => (
    <div className="flex h-full flex-col">
      {/* Brand Header */}
      <div className={`flex h-14 items-center border-b border-sidebar-border px-3 ${isCompact ? 'justify-center' : 'justify-between'}`}>
        <Link
          href="/"
          className="flex items-center gap-2.5 min-w-0 focus:outline-hidden group"
          title="PASARABU · Retail & Wholesale POS"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-orange-500 to-orange-600 text-sm font-bold text-white shadow-sm shadow-orange-500/25">
            P
          </span>
          {!isCompact && (
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight text-sidebar-foreground leading-none">
                PASARABU
              </div>
              <div className="mt-0.5 text-[11px] font-medium text-muted-foreground truncate">
                Retail &amp; Wholesale
              </div>
            </div>
          )}
        </Link>

        {!isCompact && (
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="hidden lg:flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground transition-colors cursor-pointer"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Expand button when collapsed */}
      {isCompact && (
        <div className="hidden lg:flex justify-center pt-2.5">
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground transition-colors cursor-pointer"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Primary Action: Open Register (F1) */}
      <div className={`px-3 pt-3 ${isCompact ? 'flex justify-center' : ''}`}>
        <Button
          asChild
          size={isCompact ? 'icon' : 'default'}
          className={isCompact ? 'h-10 w-10 rounded-lg' : 'h-10 w-full justify-between rounded-lg px-3.5 font-semibold shadow-2xs'}
        >
          <Link href="/pos" title="Open Cashier Register (F1)">
            <span className="flex items-center gap-2">
              <Store className="h-4 w-4 shrink-0" aria-hidden="true" />
              {!isCompact && <span>Open register</span>}
            </span>
            {!isCompact && <kbd className="pos-kbd pos-kbd-on-primary">F1</kbd>}
          </Link>
        </Button>
      </div>

      {/* Active Branch Picker (Admin can switch branches; Managers stay scoped to their branch) */}
      {!isCompact && branches.length > 0 && (
        <div className="px-3 pt-4">
          <label htmlFor="branch-selector" className="block px-1 pb-1.5 text-xs font-medium text-muted-foreground">
            {activeRole === 'ADMIN' ? 'Active branch' : 'Assigned branch'}
          </label>
          {activeRole === 'ADMIN' && branches.length > 1 ? (
            <div className="relative flex items-center">
              <Building2 className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              <select
                id="branch-selector"
                aria-label="Active Branch Selector"
                value={selectedBranchId}
                onChange={(e) => onBranchChange(e.target.value)}
                className="h-9 w-full appearance-none rounded-lg border border-input bg-secondary/70 pl-8 pr-7 text-xs font-medium text-foreground hover:border-slate-400 dark:hover:border-slate-500 focus:border-primary focus:outline-hidden transition-colors cursor-pointer"
              >
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.shortName}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            </div>
          ) : (
            <div className="flex h-9 items-center gap-2 rounded-lg border border-border bg-secondary/50 px-2.5 text-xs font-medium text-foreground">
              <Building2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="truncate">
                {branches.find((b) => b.id === selectedBranchId)?.shortName ?? branches[0]?.shortName}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Store Navigation Links */}
      <nav aria-label="Store Management Navigation" className="flex-1 overflow-y-auto px-3 pt-5 pb-3 space-y-1">
        {!isCompact && (
          <div className="px-2 pb-1.5 text-xs font-medium text-muted-foreground">
            Store workspace
          </div>
        )}
        {visibleTabs.map((tab) => {
          const isActive = pathname === '/' && activeTab === tab.id;
          const Icon = TAB_ICONS[tab.id];
          return (
            <button
              key={tab.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              title={tab.label}
              onClick={() => handleTabClick(tab.id)}
              className={`group relative flex h-9 w-full items-center rounded-lg text-[13px] transition-colors cursor-pointer ${
                isCompact ? 'justify-center px-0' : 'gap-2.5 px-2.5'
              } ${
                isActive
                  ? 'bg-gradient-to-r from-orange-500 to-orange-600 font-semibold text-white shadow-sm shadow-orange-500/25'
                  : 'font-medium text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground'
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  isActive
                    ? 'text-white'
                    : 'text-muted-foreground group-hover:text-sidebar-foreground'
                }`}
              />
              {!isCompact && <span className="truncate">{tab.label}</span>}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-sidebar-border p-3 space-y-2.5">
        <AccountMenu compact={isCompact} />

        {onToggleTheme && (
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={`Switch to ${themeMode === 'light' ? 'Dark' : 'Light'} Mode`}
            title={`Switch to ${themeMode === 'light' ? 'Dark' : 'Light'} Mode`}
            className={`flex h-9 w-full items-center rounded-lg border border-input bg-background px-2.5 text-xs font-medium text-foreground hover:bg-accent transition-colors cursor-pointer ${
              isCompact ? 'justify-center px-0' : 'justify-between'
            }`}
          >
            <span className="flex items-center gap-2">
              {themeMode === 'light' ? (
                <Sun className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
              )}
              {!isCompact && <span>{themeMode === 'light' ? 'Daylight mode' : 'Dark mode'}</span>}
            </span>
            {!isCompact && (
              <span className="text-[11px] text-muted-foreground">Switch</span>
            )}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Left Sidebar */}
      <aside
        aria-label="Main Sidebar"
        className={`hidden lg:flex shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 ${
          collapsed ? 'w-[72px]' : 'w-60'
        }`}
      >
        {renderSidebarContent(collapsed)}
      </aside>

      {/* Mobile & Tablet Sticky Header + Quick Section Picker */}
      <header className="lg:hidden sticky top-0 z-40 shrink-0 border-b border-border bg-card text-card-foreground">
        <div className="flex h-14 items-center justify-between gap-2 px-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-input bg-background text-foreground hover:bg-accent cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>
            <Link href="/" className="flex items-center gap-2 min-w-0">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-orange-700 text-xs font-bold text-white">
                P
              </span>
              <span className="text-sm font-bold tracking-tight truncate">PASARABU</span>
            </Link>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {mobileHeaderActions}
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={`Switch to ${themeMode === 'light' ? 'Dark' : 'Light'} Mode`}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-input bg-background text-foreground hover:bg-accent active:scale-[0.97] transition-[background-color,transform] duration-150 cursor-pointer"
              >
                {themeMode === 'light' ? (
                  <Sun className="h-4 w-4 text-amber-700" />
                ) : (
                  <Moon className="h-4 w-4 text-slate-300" />
                )}
              </button>
            )}
            <Button asChild size="sm" className="h-9 rounded-lg px-3 font-semibold active:scale-[0.97]">
              <Link href="/pos">
                <Store className="h-4 w-4" aria-hidden="true" />
                <span>Register</span>
              </Link>
            </Button>
          </div>
        </div>

        {/* Compact Mobile Section + Branch Bar */}
        <div className="flex flex-wrap items-center gap-2 border-t border-border bg-secondary/50 px-3 py-2">
          <label className="flex flex-1 min-w-[140px] items-center gap-2 text-xs font-medium text-muted-foreground">
            <span>Page</span>
            <select
              aria-label="Page"
              value={activeTab}
              onChange={(e) => handleTabClick(e.target.value as AdminTabId)}
              className="h-9 flex-1 rounded-md border border-input bg-card px-2.5 text-xs font-semibold text-foreground"
            >
              {visibleTabs.map((tab) => (
                <option key={tab.id} value={tab.id}>
                  {tab.label}
                </option>
              ))}
            </select>
          </label>
          {activeRole === 'ADMIN' && branches.length > 1 ? (
            <select
              aria-label="Mobile Branch Selector"
              value={selectedBranchId}
              onChange={(e) => onBranchChange(e.target.value)}
              className="h-9 max-w-[160px] rounded-md border border-input bg-card px-2.5 text-xs font-medium text-foreground"
            >
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.shortName}
                </option>
              ))}
            </select>
          ) : branches[0] ? (
            <span className="inline-flex h-9 items-center rounded-md border border-border bg-card px-2.5 text-xs font-medium text-foreground">
              {branches.find((b) => b.id === selectedBranchId)?.shortName ?? branches[0].shortName}
            </span>
          ) : null}
        </div>
      </header>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-sidebar text-sidebar-foreground shadow-2xl border-r border-sidebar-border">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            {renderSidebarContent(false)}
          </div>
        </div>
      )}
    </>
  );
}
