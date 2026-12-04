'use client';

import React from 'react';
import type { BranchInfo, SupplierTerms } from '../../lib/pasarabu-data';
import {
  PAYMENT_TIMING_OPTIONS,
  defaultTimingForTerms,
  type SupplierBranchScope,
  type SupplierPaymentTiming
} from '../../lib/supplier-formatting';

export interface SupplierCoverageTermsValue {
  terms: SupplierTerms;
  branchScope: SupplierBranchScope;
  branchIds: string[];
  paymentTiming: SupplierPaymentTiming;
  paymentNetDays: string;
  paymentTermsNote: string;
}

export function validateSupplierCoverageTerms(
  val: SupplierCoverageTermsValue,
  canManageCoverage: boolean
): {
  error: string | null;
  payload: {
    terms: SupplierTerms;
    branchScope: SupplierBranchScope;
    branchIds: string[];
    paymentTiming: SupplierPaymentTiming;
    paymentNetDays: number | null;
    paymentTermsNote: string | null;
  };
} {
  if (canManageCoverage && val.branchScope === 'SELECTED_BRANCHES' && val.branchIds.length === 0) {
    return {
      error: 'Select at least one branch for Selected branches coverage.',
      payload: {
        terms: val.terms,
        branchScope: val.branchScope,
        branchIds: [],
        paymentTiming: val.paymentTiming,
        paymentNetDays: null,
        paymentTermsNote: null
      }
    };
  }

  let netDays: number | null = null;
  if (val.paymentNetDays.trim() !== '') {
    const parsed = Number(val.paymentNetDays);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 3650) {
      return {
        error: 'Payment days must be a whole number between 1 and 3650.',
        payload: {
          terms: val.terms,
          branchScope: val.branchScope,
          branchIds: val.branchIds,
          paymentTiming: val.paymentTiming,
          paymentNetDays: null,
          paymentTermsNote: null
        }
      };
    }
    netDays = parsed;
  }

  if (val.paymentTiming === 'NET_DAYS' && netDays === null) {
    return {
      error: 'Enter the number of net days (e.g. 15 or 30).',
      payload: {
        terms: val.terms,
        branchScope: val.branchScope,
        branchIds: val.branchIds,
        paymentTiming: val.paymentTiming,
        paymentNetDays: null,
        paymentTermsNote: null
      }
    };
  }

  const note = val.paymentTermsNote.trim() || null;
  if (val.paymentTiming === 'CUSTOM' && !note) {
    return {
      error: 'Enter a description for the custom payment agreement.',
      payload: {
        terms: val.terms,
        branchScope: val.branchScope,
        branchIds: val.branchIds,
        paymentTiming: val.paymentTiming,
        paymentNetDays: netDays,
        paymentTermsNote: null
      }
    };
  }

  return {
    error: null,
    payload: {
      terms: val.terms,
      branchScope: val.branchScope,
      branchIds: val.branchScope === 'ALL_BRANCHES' ? [] : val.branchIds,
      paymentTiming: val.paymentTiming,
      paymentNetDays: netDays,
      paymentTermsNote: note
    }
  };
}

interface SupplierCoverageTermsFieldsProps {
  value: SupplierCoverageTermsValue;
  onChange: (next: SupplierCoverageTermsValue) => void;
  branches: Pick<BranchInfo, 'id' | 'code' | 'name' | 'shortName'>[];
  canManageCoverage: boolean;
  lockedBranchName?: string;
  compact?: boolean;
  syncTimingOnArrangementChange?: boolean;
}

export function SupplierCoverageTermsFields({
  value,
  onChange,
  branches,
  canManageCoverage,
  lockedBranchName,
  compact = false,
  syncTimingOnArrangementChange = false
}: SupplierCoverageTermsFieldsProps) {
  const inputCls = compact
    ? 'h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus:border-primary focus:outline-hidden'
    : 'h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-hidden';

  const labelCls = compact
    ? 'block text-[11px] font-medium text-muted-foreground'
    : 'block text-xs font-medium text-muted-foreground';

  const toggleBranch = (branchId: string) => {
    const exists = value.branchIds.includes(branchId);
    const nextIds = exists
      ? value.branchIds.filter((id) => id !== branchId)
      : [...value.branchIds, branchId];
    onChange({ ...value, branchIds: nextIds });
  };

  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-4'}>
      {/* 1. Purchase arrangement + Payment timing */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="space-y-1">
          <label className={labelCls}>Purchase arrangement</label>
          <select
            aria-label="Purchase arrangement"
            value={value.terms}
            onChange={(e) => {
              const nextTerms = e.target.value as SupplierTerms;
              onChange({
                ...value,
                terms: nextTerms,
                ...(syncTimingOnArrangementChange
                  ? { paymentTiming: defaultTimingForTerms(nextTerms) }
                  : {})
              });
            }}
            className={inputCls}
          >
            <option value="CONS">Consignment</option>
            <option value="COD">Outright purchase</option>
          </select>
        </div>

        <div className="space-y-1">
          <label className={labelCls}>Payment timing</label>
          <select
            aria-label="Payment timing"
            value={value.paymentTiming}
            onChange={(e) => {
              const nextTiming = e.target.value as SupplierPaymentTiming;
              onChange({
                ...value,
                paymentTiming: nextTiming,
                paymentNetDays:
                  nextTiming === 'NET_DAYS' && !value.paymentNetDays ? '30' : value.paymentNetDays
              });
            }}
            className={inputCls}
          >
            {PAYMENT_TIMING_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Conditional Net Days / Optional Reminder Days + Custom Note */}
      {(value.paymentTiming === 'NET_DAYS' ||
        value.paymentTiming === 'PDC' ||
        value.paymentTiming === 'CUSTOM') && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {(value.paymentTiming === 'NET_DAYS' || value.paymentTiming === 'PDC') && (
            <div className="space-y-1">
              <label className={labelCls}>
                {value.paymentTiming === 'NET_DAYS' ? 'Net days (required)' : 'PDC days (optional)'}
              </label>
              <input
                type="number"
                min={1}
                max={3650}
                step={1}
                value={value.paymentNetDays}
                onChange={(e) => onChange({ ...value, paymentNetDays: e.target.value })}
                placeholder="e.g. 30"
                className={`${inputCls} font-mono`}
              />
            </div>
          )}

          <div
            className={`space-y-1 ${
              value.paymentTiming === 'CUSTOM' ? 'sm:col-span-3' : 'sm:col-span-2'
            }`}
          >
            <label className={labelCls}>
              {value.paymentTiming === 'CUSTOM'
                ? 'Custom payment agreement (required)'
                : 'Agreement note (optional)'}
            </label>
            <input
              type="text"
              maxLength={2000}
              value={value.paymentTermsNote}
              onChange={(e) => onChange({ ...value, paymentTermsNote: e.target.value })}
              placeholder={
                value.paymentTiming === 'CUSTOM'
                  ? 'e.g. 50% on delivery, 50% after 15 days'
                  : 'Optional payment note'
              }
              className={inputCls}
            />
          </div>
        </div>
      )}

      {/* 2. Branch Delivery Coverage */}
      <div className="space-y-1.5">
        <span className={labelCls}>Branch delivery coverage</span>
        {canManageCoverage ? (
          <div className="space-y-2">
            <div
              role="group"
              aria-label="Branch coverage mode"
              className="inline-flex rounded-lg border border-border bg-secondary p-0.5 text-xs"
            >
              <button
                type="button"
                aria-pressed={value.branchScope === 'ALL_BRANCHES'}
                onClick={() => onChange({ ...value, branchScope: 'ALL_BRANCHES', branchIds: [] })}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                  value.branchScope === 'ALL_BRANCHES'
                    ? 'bg-card text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                All branches
              </button>
              <button
                type="button"
                aria-pressed={value.branchScope === 'SELECTED_BRANCHES'}
                onClick={() =>
                  onChange({
                    ...value,
                    branchScope: 'SELECTED_BRANCHES',
                    branchIds:
                      value.branchIds.length > 0
                        ? value.branchIds
                        : branches[0]
                          ? [branches[0].id]
                          : []
                  })
                }
                className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                  value.branchScope === 'SELECTED_BRANCHES'
                    ? 'bg-card text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Selected branches
              </button>
            </div>

            {value.branchScope === 'SELECTED_BRANCHES' && (
              <div
                className={`grid grid-cols-1 gap-2 rounded-lg border border-border bg-background p-2.5 ${
                  compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'
                }`}
              >
                {branches.map((branch) => {
                  const checked = value.branchIds.includes(branch.id);
                  return (
                    <label
                      key={branch.id}
                      className={`flex min-w-0 items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                        checked
                          ? 'border-emerald-700/40 bg-emerald-50/70 dark:bg-emerald-500/15 text-foreground font-medium'
                          : 'border-border bg-card text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleBranch(branch.id)}
                        className="h-3.5 w-3.5 shrink-0 rounded border-input accent-emerald-700"
                      />
                      <span className="truncate">{branch.shortName || branch.name}</span>
                    </label>
                  );
                })}
                {value.branchIds.length === 0 && (
                  <p
                    className={`text-[11px] font-medium text-rose-700 dark:text-rose-400 ${
                      compact ? 'sm:col-span-2' : 'sm:col-span-2 lg:col-span-3'
                    }`}
                  >
                    Select at least one branch.
                  </p>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-lg border border-border bg-secondary/50 px-3 py-2 text-xs text-muted-foreground">
            Locked to <strong className="text-foreground">{lockedBranchName || 'your assigned branch'}</strong> only.
            Wider multi-branch coverage can be updated by an Administrator.
          </div>
        )}
      </div>
    </div>
  );
}
