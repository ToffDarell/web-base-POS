import type { Prisma, Supplier, SupplierBranch } from '@prisma/client';

export type CoveredSupplier = Supplier & { branches: SupplierBranch[] };
const invalid = (message: string): never => { throw Object.assign(new Error(message), { status: 400 }); };

export function supplierFields(supplier: CoveredSupplier) {
  return { branchScope: supplier.branchScope, branchIds: supplier.branches.map(b => b.branchId).sort(), paymentTiming: supplier.paymentTiming, paymentNetDays: supplier.paymentNetDays, paymentTermsNote: supplier.paymentTermsNote };
}

export function supplierPolicy(data: Record<string, unknown>, existing?: CoveredSupplier) {
  const terms = data.terms === undefined ? existing?.terms ?? 'CONS' : data.terms;
  if (terms !== 'CONS' && terms !== 'COD') return invalid('terms must be CONS (consignment) or COD (outright purchase).');
  const branchScope = data.branchScope === undefined ? existing?.branchScope ?? 'ALL_BRANCHES' : data.branchScope;
  if (branchScope !== 'ALL_BRANCHES' && branchScope !== 'SELECTED_BRANCHES') return invalid('Invalid branchScope.');
  const rawIds = data.branchIds === undefined ? (branchScope === 'ALL_BRANCHES' ? [] : existing?.branches.map(b => b.branchId) ?? []) : data.branchIds;
  if (!Array.isArray(rawIds) || rawIds.some(id => typeof id !== 'string' || !id.trim()) || rawIds.length > 1000) return invalid('branchIds must be an array of branch IDs.');
  const branchIds = [...new Set(rawIds as string[])];
  if (branchScope === 'SELECTED_BRANCHES' && !branchIds.length) return invalid('Select at least one branch.');
  if (branchScope === 'ALL_BRANCHES' && branchIds.length) return invalid('ALL_BRANCHES requires an empty branchIds array.');
  const timing = data.paymentTiming === undefined ? existing?.paymentTiming ?? (terms === 'CONS' ? 'BI_MONTHLY' : 'ON_DELIVERY') : data.paymentTiming;
  if (!['ON_DELIVERY', 'NET_DAYS', 'WEEKLY', 'BI_MONTHLY', 'PDC', 'CUSTOM'].includes(timing as string)) return invalid('Invalid paymentTiming.');
  const days = data.paymentNetDays === undefined ? existing?.paymentNetDays ?? null : data.paymentNetDays;
  if (days !== null && (typeof days !== 'number' || !Number.isInteger(days) || days < 1 || days > 3650)) return invalid('paymentNetDays must be an integer from 1 to 3650 or null.');
  if (timing === 'NET_DAYS' && days === null) return invalid('NET_DAYS requires paymentNetDays.');
  const rawNote = data.paymentTermsNote === undefined ? existing?.paymentTermsNote ?? null : data.paymentTermsNote;
  if (rawNote !== null && (typeof rawNote !== 'string' || rawNote.length > 2000)) return invalid('paymentTermsNote must be text of at most 2000 characters or null.');
  const note = typeof rawNote === 'string' ? rawNote.trim() || null : null;
  if (timing === 'CUSTOM' && !note) return invalid('CUSTOM requires paymentTermsNote.');
  return { terms: terms as Supplier['terms'], branchScope: branchScope as Supplier['branchScope'], branchIds, paymentTiming: timing as Supplier['paymentTiming'], paymentNetDays: days as number | null, paymentTermsNote: note };
}

export async function validateCoverageBranches(tx: Prisma.TransactionClient, ids: string[]) {
  if (await tx.branch.count({ where: { id: { in: ids }, isActive: true } }) !== ids.length) invalid('Coverage must use existing active branches.');
}

export async function requireSupplierCoverage(tx: Prisma.TransactionClient, supplierId: string, branchId: string) {
  // Serialize coverage edits and new movements on the same supplier.
  await tx.$queryRaw`SELECT id FROM "Supplier" WHERE id = ${supplierId} FOR UPDATE`;
  const supplier = await tx.supplier.findUnique({ where: { id: supplierId }, include: { branches: true } });
  const branch = await tx.branch.findFirst({ where: { id: branchId, isActive: true } });
  if (!branch || !supplier?.isActive || (supplier.branchScope === 'SELECTED_BRANCHES' && !supplier.branches.some(b => b.branchId === branchId))) {
    throw Object.assign(new Error('Supplier does not actively cover this branch.'), { status: 403 });
  }
}

export function supplierVisibleBranches(supplierId: string, allBranches: boolean): Prisma.BranchWhereInput {
  return { OR: [
    { isActive: true, supplierBranches: { some: { supplierId } } },
    ...(allBranches ? [{ isActive: true }] : []),
    { inventory: { some: { product: { supplierId }, OR: [{ currentStock: { not: 0 } }, { beginningQty: { not: 0 } }, { lastPhysicalCount: { not: null } }] } } },
    { receivings: { some: { supplierId } } }, { pullouts: { some: { supplierId } } },
    { orders: { some: { items: { some: { product: { supplierId } } } } } },
    { settlements: { some: { supplierId } } },
  ] };
}
