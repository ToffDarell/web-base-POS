import type { ProductMasterRecord } from './pasarabu-data';

export type BranchInventory = Record<string, ProductMasterRecord[]>;

export function computeEndingBalance(product: ProductMasterRecord) {
  return product.beginningQty + product.deliveriesQty - product.salesQty - product.pulloutQty - product.returnQty + product.adjustmentQty + (product.transferInQty ?? 0) - (product.transferOutQty ?? 0);
}

export function transferInventory(inventory: BranchInventory, from: string, to: string, productId: string, qty: number): BranchInventory {
  if (from === to || !inventory[from] || !inventory[to]) throw new Error('Choose two different branches.');
  if (!Number.isFinite(qty) || qty <= 0) throw new Error('Enter a positive transfer quantity.');
  const product = inventory[from].find((item) => item.id === productId);
  if (!product || computeEndingBalance(product) < qty) throw new Error('Insufficient stock in the source branch.');
  const destination = inventory[to].find((item) => item.id === productId) ?? { ...product, beginningQty: 0, deliveriesQty: 0, salesQty: 0, pulloutQty: 0, returnQty: 0, adjustmentQty: 0, transferInQty: 0, transferOutQty: 0 };
  return {
    ...inventory,
    [from]: inventory[from].map((item) => item.id === productId ? { ...item, transferOutQty: (item.transferOutQty ?? 0) + qty } : item),
    [to]: [...inventory[to].filter((item) => item.id !== productId), { ...destination, transferInQty: (destination.transferInQty ?? 0) + qty }],
  };
}
