export type RoleMode = 'cashier' | 'consignment' | 'owner';

export interface Product {
  id: string;
  name: string;
  supplier: string;
  category: string;
  price: number;
  delivered: number;
  remaining: number;
  badOrder: number;
  expiryDays: number;
}

export interface Branch {
  id: string;
  name: string;
  cashier: string;
}

export interface BadOrderItem {
  id: string;
  productId: string;
  productName: string;
  qty: number;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
}

export interface RemittanceItem {
  id: string;
  branchName: string;
  cashier: string;
  amount: number;
  gcashRef: string;
  status: 'PENDING' | 'VERIFIED' | 'REJECTED';
}

export const INITIAL_BRANCHES: Branch[] = [
  { id: 'b1', name: 'SLEX Mamplasan', cashier: 'Marites' },
  { id: 'b2', name: 'Tagaytay Rotonda', cashier: 'Jomar' },
  { id: 'b3', name: 'NLEX Pampanga', cashier: 'Clarissa' },
];

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'p1',
    name: 'Los Baños Buko Pie',
    supplier: 'Orient Kitchen',
    category: 'Pies & Kakanin',
    price: 320,
    delivered: 50,
    remaining: 12,
    badOrder: 2,
    expiryDays: 1, // Expires in 1 day (shows in Expiry Watchdog)
  },
  {
    id: 'p2',
    name: 'Pagsanjan Espasol',
    supplier: 'Aling Puring',
    category: 'Pies & Kakanin',
    price: 135,
    delivered: 60,
    remaining: 18,
    badOrder: 1,
    expiryDays: 2, // Expires in 2 days (shows in Expiry Watchdog)
  },
  {
    id: 'p3',
    name: 'Baguio Ube Halaya',
    supplier: 'Good Shepherd',
    category: 'Jars & Spreads',
    price: 390,
    delivered: 40,
    remaining: 25,
    badOrder: 0,
    expiryDays: 7,
  },
  {
    id: 'p4',
    name: 'Dumaguete Silvanas',
    supplier: 'Sans Rival',
    category: 'Biscuits & Tarts',
    price: 340,
    delivered: 35,
    remaining: 20,
    badOrder: 0,
    expiryDays: 12,
  },
  {
    id: 'p5',
    name: 'Tagaytay Pineapple Tart',
    supplier: 'Ridge Bakers',
    category: 'Biscuits & Tarts',
    price: 165,
    delivered: 50,
    remaining: 32,
    badOrder: 1,
    expiryDays: 10,
  },
  {
    id: 'p6',
    name: 'Bulacan Chicharon',
    supplier: 'Daboy & Sons',
    category: 'Savory Snacks',
    price: 220,
    delivered: 45,
    remaining: 9,
    badOrder: 0,
    expiryDays: 3, // Expires in 3 days (shows in Expiry Watchdog)
  },
];

export const INITIAL_BAD_ORDERS: BadOrderItem[] = [
  {
    id: 'bo1',
    productId: 'p1',
    productName: 'Los Baños Buko Pie',
    qty: 2,
    reason: 'Crushed box',
    status: 'PENDING',
  },
  {
    id: 'bo2',
    productId: 'p2',
    productName: 'Pagsanjan Espasol',
    qty: 1,
    reason: 'Expired on shelf',
    status: 'PENDING',
  },
];

export const INITIAL_REMITTANCES: RemittanceItem[] = [
  {
    id: 'rem1',
    branchName: 'SLEX Mamplasan',
    cashier: 'Marites',
    amount: 14820,
    gcashRef: 'GC-9048-2219',
    status: 'PENDING',
  },
  {
    id: 'rem2',
    branchName: 'Tagaytay Rotonda',
    cashier: 'Jomar',
    amount: 11350,
    gcashRef: 'GC-7712-0943',
    status: 'PENDING',
  },
];
