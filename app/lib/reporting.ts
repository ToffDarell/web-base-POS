import type { SalesInvoiceRecord } from './pasarabu-data';

export type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly';
export const cents = (amount: number) => Math.round((amount + Number.EPSILON) * 100);
export const money = (amount: number) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);
export const num = (amount: number) => new Intl.NumberFormat('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);

export function periodRange(date: string, period: ReportPeriod) {
  const start = new Date(`${date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(start.getTime()) || start.toISOString().slice(0, 10) !== date) throw new Error('Choose a valid date.');
  const end = new Date(start);
  if (period === 'weekly') {
    start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7);
    end.setTime(start.getTime());
    end.setUTCDate(end.getUTCDate() + 6);
  }
  if (period === 'monthly') {
    start.setUTCDate(1);
    end.setUTCMonth(end.getUTCMonth() + 1, 0);
  }
  if (period === 'yearly') {
    start.setUTCMonth(0, 1);
    end.setUTCMonth(11, 31);
  }
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
}

export function specialDiscount(subtotal: number, kind: 'PESO' | 'PERCENT', value: number) {
  if (!Number.isFinite(value) || value < 0 || !Number.isFinite(subtotal) || subtotal < 0) throw new Error('Enter a valid discount.');
  if (kind === 'PERCENT' && value > 100) throw new Error('Percentage cannot exceed 100%.');
  const discount = kind === 'PERCENT' ? Math.round(cents(subtotal) * value / 100) : cents(value);
  if (discount > cents(subtotal)) throw new Error('Discount cannot exceed the subtotal.');
  return discount / 100;
}

export function rankedItems(invoices: SalesInvoiceRecord[]) {
  const items = new Map<string, { barcode: string; name: string; qty: number; grossCents: number }>();
  for (const invoice of invoices.filter((sale) => sale.status === 'COMPLETED')) {
    for (const line of invoice.items) {
      const item = items.get(line.barcode) ?? { barcode: line.barcode, name: line.itemName, qty: 0, grossCents: 0 };
      item.qty += line.qty;
      item.grossCents += cents(line.lineTotal);
      items.set(line.barcode, item);
    }
  }
  return [...items.values()].sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name));
}
