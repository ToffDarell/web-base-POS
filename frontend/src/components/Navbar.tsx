'use client';

import React from 'react';
import { useAppState } from '../context/AppStateContext';
import { RoleMode } from '../mock/sampleData';

interface NavbarProps {
  onOpenReceive: () => void;
  onOpenBadOrder: () => void;
  onOpenRemittance: () => void;
  pendingApprovals?: number;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenReceive,
  onOpenBadOrder,
  onOpenRemittance,
  pendingApprovals = 0,
  isCollapsed: controlledCollapsed,
  onToggleCollapse,
}) => {
  const { role, setRole, branches, activeBranch, setActiveBranch } = useAppState();
  const [internalCollapsed, setInternalCollapsed] = React.useState(false);

  const isControlled = controlledCollapsed !== undefined;
  const isCollapsed = isControlled ? controlledCollapsed : internalCollapsed;

  const handleToggle = () => {
    if (isControlled) {
      onToggleCollapse?.();
    } else {
      setInternalCollapsed((prev) => !prev);
    }
  };

  const roles: { id: RoleMode; label: string; icon: React.ReactNode; count?: number }[] = [
    {
      id: 'cashier',
      label: 'Point of Sale',
      icon: (
        <svg className="h-[18px] w-[18px] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
        </svg>
      ),
    },
    {
      id: 'consignment',
      label: 'Consignment Audit',
      icon: (
        <svg className="h-[18px] w-[18px] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      ),
    },
    {
      id: 'owner',
      label: 'Executive Dashboard',
      count: pendingApprovals,
      icon: (
        <svg className="h-[18px] w-[18px] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 5a1 1 0 011-1h4a1 1 0 011 1v5a1 1 0 01-1 1H5a1 1 0 01-1-1V5zm10 0a1 1 0 011-1h4a1 1 0 011 1v2a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM4 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1v-4zm10-3a1 1 0 011-1h4a1 1 0 011 1v7a1 1 0 01-1 1h-4a1 1 0 01-1-1v-7z" />
        </svg>
      ),
    },
  ];

  const actions = [
    {
      label: 'Receive Delivery',
      onClick: onOpenReceive,
      icon: (
        <svg className="h-[18px] w-[18px] shrink-0 text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
        </svg>
      ),
    },
    {
      label: 'Report Bad Order',
      onClick: onOpenBadOrder,
      icon: (
        <svg className="h-[18px] w-[18px] shrink-0 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
      ),
    },
    {
      label: 'Remit GCash',
      onClick: onOpenRemittance,
      icon: (
        <svg className="h-[18px] w-[18px] shrink-0 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
        </svg>
      ),
    },
  ];

  const itemClass =
    'cursor-pointer flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-400';

  return (
    <aside
      className={`flex w-full shrink-0 flex-col bg-[#0f1117] text-zinc-300 lg:sticky lg:top-0 lg:h-screen transition-all duration-300 border-r border-white/6 ${
        isCollapsed ? 'lg:w-[76px]' : 'lg:w-64'
      }`}
    >
      {/* Mobile Brand Bar */}
      <div className="flex items-center justify-between px-5 py-4 lg:hidden border-b border-white/6">
        <div>
          <span className="text-xl font-bold tracking-tight text-white">
            pasalubong<span className="text-emerald-400">.</span>
          </span>
          <span className="ml-2 text-xs text-zinc-400 font-normal">store hub</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-block h-2 w-2 rounded-full bg-emerald-400" />
          <span className="text-xs font-medium text-zinc-300">{activeBranch.name}</span>
        </div>
      </div>

      {/* Desktop Brand & Collapse Toggle */}
      <div className="hidden lg:block border-b border-white/6">
        {isCollapsed ? (
          <div className="flex flex-col items-center gap-3 px-2 py-5">
            <span className="text-2xl font-black text-white tracking-tight">
              p<span className="text-emerald-400">.</span>
            </span>
            <button
              type="button"
              onClick={handleToggle}
              title="Expand Sidebar"
              aria-label="Expand Sidebar"
              className="cursor-pointer flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-zinc-400 hover:bg-white/10 hover:text-white transition"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 5l7 7-7 7M5 5l7 7-7 7" />
              </svg>
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between px-5 py-5">
            <div>
              <div className="text-xl font-bold tracking-tight text-white">
                pasalubong<span className="text-emerald-400">.</span>
              </div>
              <div className="text-xs text-zinc-400 font-medium">Consignment POS & Hub</div>
            </div>
            <button
              type="button"
              onClick={handleToggle}
              title="Collapse Sidebar"
              aria-label="Collapse Sidebar"
              className="cursor-pointer flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-zinc-400 hover:bg-white/10 hover:text-white transition"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
              </svg>
            </button>
          </div>
        )}
      </div>

      {/* Branch Selector */}
      {!isCollapsed && (
        <div className="hidden lg:block px-4 pt-4 pb-2">
          <label htmlFor="branch-select" className="text-[11px] font-medium text-zinc-400 block mb-1.5">
            Active store
          </label>
          <div className="relative">
            <select
              id="branch-select"
              value={activeBranch.id}
              onChange={(e) => {
                const found = branches.find((b) => b.id === e.target.value);
                if (found) setActiveBranch(found);
              }}
              className="cursor-pointer w-full appearance-none rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-semibold text-white focus:border-emerald-400 focus:outline-none transition pr-8"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id} className="text-zinc-900 bg-white">
                  {b.name}
                </option>
              ))}
            </select>
            <svg
              className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </div>
        </div>
      )}

      {/* Collapsed Branch Indicator on Desktop */}
      {isCollapsed && (
        <div className="hidden lg:flex justify-center py-3">
          <div
            title={`Store: ${activeBranch.name}`}
            className="flex h-9 w-9 select-none items-center justify-center rounded-xl border border-white/10 bg-white/5 text-[11px] font-bold text-emerald-400 cursor-default"
          >
            {activeBranch.name.slice(0, 2).toUpperCase()}
          </div>
        </div>
      )}

      {/* Main Navigation Modes */}
      <div className="px-3 py-3">
        {!isCollapsed && (
          <div className="text-[11px] font-medium text-zinc-400 px-2 mb-1.5 hidden lg:block">
            Navigation
          </div>
        )}
        <nav
          aria-label="Main Navigation"
          className={`flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible ${
            isCollapsed ? 'items-center' : ''
          }`}
        >
          {roles.map((r) => {
            const active = role === r.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setRole(r.id)}
                aria-current={active ? 'page' : undefined}
                title={r.label}
                className={`${itemClass} ${isCollapsed ? 'lg:justify-center lg:px-0 lg:h-11 lg:w-11' : ''} ${
                  active
                    ? 'bg-white/10 text-white font-semibold'
                    : 'text-zinc-400 hover:bg-white/5 hover:text-white'
                } relative`}
              >
                {r.icon}
                {!isCollapsed && <span className="whitespace-nowrap">{r.label}</span>}
                {r.count ? (
                  isCollapsed ? (
                    <span className="hidden lg:flex absolute top-2 right-2 h-2 w-2 rounded-full bg-rose-600 ring-2 ring-[#0f1117]" />
                  ) : (
                    <span className="ml-auto rounded-full bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white">
                      {r.count}
                    </span>
                  )
                ) : null}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Store Quick Actions */}
      <div className={`hidden flex-1 flex-col gap-1 border-t border-white/6 pt-4 lg:flex ${isCollapsed ? 'items-center px-2' : 'px-3'}`}>
        {!isCollapsed && (
          <div className="text-[11px] font-medium text-zinc-400 px-2 mb-1 hidden lg:block">
            Quick actions
          </div>
        )}
        {actions.map((a) => (
          <button
            key={a.label}
            type="button"
            onClick={a.onClick}
            title={a.label}
            className={`${itemClass} ${isCollapsed ? 'justify-center px-0 h-11 w-11' : ''} text-zinc-400 hover:bg-white/5 hover:text-white`}
          >
            {a.icon}
            {!isCollapsed && (
              <>
                <span className="whitespace-nowrap">{a.label}</span>
                <svg
                  className="ml-auto h-3.5 w-3.5 text-zinc-600"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </>
            )}
          </button>
        ))}
      </div>

      {/* Cashier Footer Profile */}
      <div
        className={`hidden items-center border-t border-white/6 py-3.5 lg:flex ${
          isCollapsed ? 'justify-center px-2' : 'gap-3 px-4'
        }`}
      >
        <div
          title={`${activeBranch.cashier} (Cashier on Duty)`}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/25 text-xs font-bold text-emerald-300"
        >
          {activeBranch.cashier.slice(0, 2).toUpperCase()}
        </div>
        {!isCollapsed && (
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-white">{activeBranch.cashier}</div>
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <span>Shift Active</span>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
