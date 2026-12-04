import {
  computeEndingBalance,
  type BranchInfo,
  type ProductMasterRecord,
  type SupplierRecord,
  type SupplierTerms
} from './pasarabu-data';

export type SupplierBranchScope = 'ALL_BRANCHES' | 'SELECTED_BRANCHES';
export type SupplierPaymentTiming =
  | 'ON_DELIVERY'
  | 'NET_DAYS'
  | 'WEEKLY'
  | 'BI_MONTHLY'
  | 'PDC'
  | 'CUSTOM';

export interface SupplierPatchPayload {
  name?: string;
  tinNo?: string;
  address?: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  terms?: SupplierTerms;
  branchScope?: SupplierBranchScope;
  branchIds?: string[];
  paymentTiming?: SupplierPaymentTiming;
  paymentNetDays?: number | null;
  paymentTermsNote?: string | null;
}

export const PAYMENT_TIMING_OPTIONS: { value: SupplierPaymentTiming; label: string }[] = [
  { value: 'ON_DELIVERY', label: 'Upon delivery' },
  { value: 'NET_DAYS', label: 'Net days (credit)' },
  { value: 'WEEKLY', label: 'Weekly cutoff' },
  { value: 'BI_MONTHLY', label: '15th & 30th cutoff' },
  { value: 'PDC', label: 'Post-dated check (PDC)' },
  { value: 'CUSTOM', label: 'Custom agreement' }
];

export function defaultTimingForTerms(terms: SupplierTerms): SupplierPaymentTiming {
  return terms === 'CONS' ? 'BI_MONTHLY' : 'ON_DELIVERY';
}

export function arrangementLabel(terms: SupplierTerms): string {
  return terms === 'CONS' ? 'Consignment' : 'Outright purchase';
}

export function paymentTimingLabel(
  supplier: Pick<SupplierRecord, 'terms' | 'paymentTiming' | 'paymentNetDays' | 'paymentTermsNote'>
): string {
  const timing = supplier.paymentTiming ?? defaultTimingForTerms(supplier.terms);
  switch (timing) {
    case 'ON_DELIVERY':
      return 'Upon delivery';
    case 'NET_DAYS':
      return supplier.paymentNetDays ? `Net ${supplier.paymentNetDays} days` : 'Net days';
    case 'WEEKLY':
      return supplier.paymentNetDays ? `Weekly (${supplier.paymentNetDays}d)` : 'Weekly cutoff';
    case 'BI_MONTHLY':
      return '15th & 30th cutoff';
    case 'PDC':
      return supplier.paymentNetDays
        ? `PDC (${supplier.paymentNetDays} days)`
        : 'Post-dated check';
    case 'CUSTOM':
      return supplier.paymentTermsNote?.trim()
        ? supplier.paymentTermsNote.trim().slice(0, 48) +
            (supplier.paymentTermsNote.trim().length > 48 ? '…' : '')
        : 'Custom agreement';
    default:
      return 'Upon delivery';
  }
}

export function supplierCoversBranch(
  supplier: Pick<SupplierRecord, 'branchScope' | 'branchIds'> | null | undefined,
  branchId: string
): boolean {
  if (!supplier || !branchId) return true;
  if (supplier.branchScope !== 'SELECTED_BRANCHES') return true;
  return Array.isArray(supplier.branchIds) && supplier.branchIds.includes(branchId);
}

export function branchCoverageLabel(
  supplier: Pick<SupplierRecord, 'branchScope' | 'branchIds'>,
  branches: Pick<BranchInfo, 'id' | 'name' | 'shortName'>[]
): string {
  if (supplier.branchScope !== 'SELECTED_BRANCHES') {
    return 'All branches';
  }
  const ids = supplier.branchIds ?? [];
  if (ids.length === 0) return 'No branches selected';
  const names = ids.map(
    (id) => branches.find((b) => b.id === id)?.shortName || branches.find((b) => b.id === id)?.name || id
  );
  if (names.length === 1) return `${names[0]} only`;
  if (names.length === 2) return `${names[0]} + ${names[1]}`;
  return `${names.length} selected branches`;
}

/**
 * True when a product is actively carried in `branchId`:
 * - Has shelf stock or movement history in this branch, OR
 * - Comes from a branch-dedicated supplier specifically covering this branch.
 */
export function productCarriedInBranch(
  product: ProductMasterRecord,
  supplier: Pick<SupplierRecord, 'branchScope' | 'branchIds'> | null | undefined,
  branchId: string
): boolean {
  const hasStockOrActivity =
    computeEndingBalance(product) > 0 ||
    product.beginningQty > 0 ||
    product.deliveriesQty > 0 ||
    product.salesQty > 0 ||
    product.pulloutQty > 0;
  if (hasStockOrActivity) return true;
  if (supplier && branchId && supplier.branchScope === 'SELECTED_BRANCHES') {
    return supplierCoversBranch(supplier, branchId);
  }
  return false;
}

/**
 * True when a product is allowed to be sold/ordered in `branchId`:
 * - Already has shelf stock or history here, OR
 * - Its supplier covers this branch (excludes other branches' dedicated local suppliers).
 */
export function productEligibleForBranch(
  product: ProductMasterRecord,
  supplier: Pick<SupplierRecord, 'branchScope' | 'branchIds'> | null | undefined,
  branchId: string
): boolean {
  if (productCarriedInBranch(product, supplier, branchId)) return true;
  return supplierCoversBranch(supplier, branchId);
}
