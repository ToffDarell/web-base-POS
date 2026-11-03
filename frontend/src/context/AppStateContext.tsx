'use client';

import React, { createContext, useContext, useState } from 'react';
import {
  RoleMode,
  Product,
  Branch,
  BadOrderItem,
  RemittanceItem,
  INITIAL_BRANCHES,
  INITIAL_PRODUCTS,
  INITIAL_BAD_ORDERS,
  INITIAL_REMITTANCES,
} from '../mock/sampleData';

export interface CartItem {
  product: Product;
  qty: number;
}

interface AppStateContextType {
  role: RoleMode;
  setRole: (role: RoleMode) => void;
  branches: Branch[];
  activeBranch: Branch;
  setActiveBranch: (branch: Branch) => void;
  products: Product[];
  cart: CartItem[];
  badOrders: BadOrderItem[];
  remittances: RemittanceItem[];
  notice: string | null;

  // Actions
  addToCart: (product: Product) => void;
  changeCartQty: (productId: string, delta: number) => void;
  clearCart: () => void;
  checkout: (paymentMethod: 'CASH' | 'GCASH') => void;
  receiveStock: (productId: string, qty: number, expiryDays: number) => void;
  reportBadOrder: (productId: string, qty: number, reason: string) => void;
  submitRemittance: (amount: number, gcashRef: string) => void;
  updateRemainingCount: (productId: string, newRemaining: number) => void;
  handleBadOrderDecision: (id: string, status: 'APPROVED' | 'REJECTED') => void;
  handleRemittanceDecision: (id: string, status: 'VERIFIED' | 'REJECTED') => void;
}

const AppStateContext = createContext<AppStateContextType | undefined>(undefined);

export const AppStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [role, setRole] = useState<RoleMode>('cashier');
  const [branches] = useState<Branch[]>(INITIAL_BRANCHES);
  const [activeBranch, setActiveBranch] = useState<Branch>(INITIAL_BRANCHES[0]);
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [cart, setCart] = useState<CartItem[]>([
    { product: INITIAL_PRODUCTS[0], qty: 1 },
  ]);
  const [badOrders, setBadOrders] = useState<BadOrderItem[]>(INITIAL_BAD_ORDERS);
  const [remittances, setRemittances] = useState<RemittanceItem[]>(INITIAL_REMITTANCES);
  const [notice, setNotice] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  // 1. Add item to cart
  const addToCart = (product: Product) => {
    if (product.remaining <= 0) return;
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        if (existing.qty + 1 > product.remaining) return prev;
        return prev.map((item) =>
          item.product.id === product.id ? { ...item, qty: item.qty + 1 } : item
        );
      }
      return [...prev, { product, qty: 1 }];
    });
  };

  // 2. Change quantity in cart (+1 or -1)
  const changeCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item;
          const nextQty = item.qty + delta;
          if (nextQty <= 0) return null;
          if (nextQty > item.product.remaining) return item;
          return { ...item, qty: nextQty };
        })
        .filter(Boolean) as CartItem[]
    );
  };

  const clearCart = () => setCart([]);

  // 3. Checkout & deduct stock
  const checkout = (paymentMethod: 'CASH' | 'GCASH') => {
    if (cart.length === 0) return;
    const total = cart.reduce((sum, item) => sum + item.product.price * item.qty, 0);

    setProducts((prev) =>
      prev.map((prod) => {
        const inCart = cart.find((c) => c.product.id === prod.id);
        if (!inCart) return prod;
        return { ...prod, remaining: Math.max(0, prod.remaining - inCart.qty) };
      })
    );

    setCart([]);
    showNotice(`Sale complete! ₱${total.toLocaleString()} paid via ${paymentMethod}. Stock updated.`);
  };

  // 4. Receive new stock batch
  const receiveStock = (productId: string, qty: number, expiryDays: number) => {
    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId
          ? {
              ...p,
              delivered: p.delivered + qty,
              remaining: p.remaining + qty,
              expiryDays: Math.min(p.expiryDays, expiryDays),
            }
          : p
      )
    );
    showNotice(`Added +${qty} boxes to inventory.`);
  };

  // 5. Report Bad Order (damaged/expired)
  const reportBadOrder = (productId: string, qty: number, reason: string) => {
    const target = products.find((p) => p.id === productId);
    if (!target) return;

    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId
          ? {
              ...p,
              remaining: Math.max(0, p.remaining - qty),
              badOrder: p.badOrder + qty,
            }
          : p
      )
    );

    const newBo: BadOrderItem = {
      id: `bo-${Date.now()}`,
      productId,
      productName: target.name,
      qty,
      reason,
      status: 'PENDING',
    };

    setBadOrders((prev) => [newBo, ...prev]);
    showNotice(`Bad Order logged (${qty}x ${target.name}). Sent to Owner for approval.`);
  };

  // 6. Submit End-of-Day GCash Remittance
  const submitRemittance = (amount: number, gcashRef: string) => {
    const newRem: RemittanceItem = {
      id: `rem-${Date.now()}`,
      branchName: activeBranch.name,
      cashier: activeBranch.cashier,
      amount,
      gcashRef,
      status: 'PENDING',
    };
    setRemittances((prev) => [newRem, ...prev]);
    showNotice(`Remittance ₱${amount.toLocaleString()} (${gcashRef}) sent to Owner Queue.`);
  };

  // 7. Consignment 60-Second Audit: update remaining count on shelf
  const updateRemainingCount = (productId: string, newRemaining: number) => {
    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId
          ? { ...p, remaining: Math.max(0, Math.min(p.delivered, newRemaining)) }
          : p
      )
    );
  };

  // 8. Owner approves or rejects Bad Order
  const handleBadOrderDecision = (id: string, status: 'APPROVED' | 'REJECTED') => {
    const target = badOrders.find((b) => b.id === id);
    setBadOrders((prev) => prev.map((b) => (b.id === id ? { ...b, status } : b)));

    // If rejected, put stock back on the shelf
    if (status === 'REJECTED' && target) {
      setProducts((prev) =>
        prev.map((p) =>
          p.id === target.productId
            ? {
                ...p,
                remaining: p.remaining + target.qty,
                badOrder: Math.max(0, p.badOrder - target.qty),
              }
            : p
        )
      );
    }
    showNotice(`Bad Order marked as ${status}.`);
  };

  // 9. Owner verifies or rejects GCash Remittance
  const handleRemittanceDecision = (id: string, status: 'VERIFIED' | 'REJECTED') => {
    setRemittances((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
    showNotice(`GCash Remittance marked as ${status}.`);
  };

  return (
    <AppStateContext.Provider
      value={{
        role,
        setRole,
        branches,
        activeBranch,
        setActiveBranch,
        products,
        cart,
        badOrders,
        remittances,
        notice,
        addToCart,
        changeCartQty,
        clearCart,
        checkout,
        receiveStock,
        reportBadOrder,
        submitRemittance,
        updateRemainingCount,
        handleBadOrderDecision,
        handleRemittanceDecision,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
};

export const useAppState = () => {
  const context = useContext(AppStateContext);
  if (!context) {
    throw new Error('useAppState must be used inside AppStateProvider');
  }
  return context;
};
