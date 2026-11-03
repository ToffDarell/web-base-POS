'use client';

import React, { useMemo, useState, useRef, useEffect } from 'react';
import { useAppState } from '../../context/AppStateContext';
import { SpotlightCard } from '../ui/SpotlightCard';

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  All: (
    <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
    </svg>
  ),
  'Pies & Kakanin': (
    <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V5.5A2.5 2.5 0 109.5 8H12zm-7 4h14M5 12a2 2 0 110-4h14a2 2 0 110 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7" />
    </svg>
  ),
  'Jars & Spreads': (
    <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
    </svg>
  ),
  'Biscuits & Tarts': (
    <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 10h.01M15 10h.01M12 14h.01M8 14h.01M16 14h.01" />
    </svg>
  ),
  'Savory Snacks': (
    <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
    </svg>
  ),
};

export const ProductCatalog: React.FC = () => {
  const { products, cart, addToCart, changeCartQty } = useAppState();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const searchInputRef = useRef<HTMLInputElement>(null);

  const categories = useMemo(() => ['All', ...Array.from(new Set(products.map((p) => p.category)))], [products]);

  const list = products.filter(
    (p) =>
      (category === 'All' || p.category === category) &&
      (p.name + p.supplier).toLowerCase().includes(query.toLowerCase())
  );

  // Keyboard shortcut '/' to focus search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement !== searchInputRef.current) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <section className="min-w-0 space-y-4">
      {/* 1. Category Filter Chips (Modern, calm, no AI-slop gradients) */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {categories.map((c) => {
          const active = category === c;
          const icon = CATEGORY_ICONS[c] || CATEGORY_ICONS.All;
          return (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              aria-pressed={active}
              className={`cursor-pointer group flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold whitespace-nowrap transition-all duration-150 active:scale-95 ${
                active
                  ? 'bg-zinc-900 text-white shadow-xs'
                  : 'border border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900'
              }`}
            >
              <span className={active ? 'text-emerald-400' : 'text-zinc-400 group-hover:text-zinc-600'}>
                {icon}
              </span>
              <span>{c === 'All' ? 'All Products' : c}</span>
            </button>
          );
        })}
      </div>

      {/* 2. Refined Search Input */}
      <div className="relative">
        <svg
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <input
          ref={searchInputRef}
          type="search"
          aria-label="Search catalog products"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search product name, brand, or supplier... (Press / to focus)"
          className="w-full rounded-xl border border-zinc-200/90 bg-white py-2.5 pl-10 pr-20 text-xs sm:text-sm text-zinc-900 placeholder:text-zinc-500 shadow-2xs focus:border-zinc-900 focus:outline-none transition"
        />
        {query ? (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="cursor-pointer absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-700"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        ) : (
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[11px] font-mono font-medium text-zinc-500">
            /
          </span>
        )}
      </div>

      {/* 3. Products Grid */}
      {list.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-200 bg-white p-12 text-center">
          <svg className="mx-auto h-8 w-8 text-zinc-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
          </svg>
          <div className="mt-3 text-sm font-semibold text-zinc-800">No matching products</div>
          <p className="mt-1 text-xs text-zinc-500">Try clearing your search query or selecting another category.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4">
          {list.map((p) => {
            const inCart = cart.find((c) => c.product.id === p.id);
            const qty = inCart?.qty ?? 0;
            const isOutOfStock = p.remaining <= 0;
            const isExpiringSoon = p.expiryDays <= 3;
            const idx = products.indexOf(p) + 1;

            return (
              <SpotlightCard
                key={p.id}
                className={`group flex flex-col justify-between overflow-hidden rounded-2xl border bg-white p-3 shadow-2xs transition-all duration-150 ${
                  qty > 0
                    ? 'border-emerald-600 bg-emerald-50/10'
                    : 'border-zinc-200/80 hover:border-zinc-300 hover:shadow-xs'
                } ${isOutOfStock ? 'opacity-55' : ''}`}
              >
                <div>
                  {/* Product Visual Container */}
                  <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-zinc-50/80 flex items-center justify-center p-4">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/products/p${idx}.jpg`}
                      alt={p.name}
                      className="h-full w-full object-contain transition duration-200 group-hover:scale-105"
                      loading="lazy"
                    />

                    {/* Expiry Pill */}
                    {isExpiringSoon && !isOutOfStock && (
                      <span className="absolute left-2.5 top-2.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 shadow-2xs">
                        {p.expiryDays}d left
                      </span>
                    )}

                    {/* Stock Pill */}
                    {isOutOfStock ? (
                      <span className="absolute right-2.5 top-2.5 rounded-md bg-zinc-900/80 px-2 py-0.5 text-[11px] font-bold text-white backdrop-blur-xs">
                        Sold Out
                      </span>
                    ) : p.remaining <= 10 ? (
                      <span className="absolute right-2.5 top-2.5 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                        {p.remaining} left
                      </span>
                    ) : null}
                  </div>

                  {/* Product Details */}
                  <div className="mt-3">
                    <h3 className="truncate text-sm sm:text-base font-bold text-zinc-900 group-hover:text-emerald-700 transition">
                      {p.name}
                    </h3>
                    <p className="mt-0.5 truncate text-xs text-zinc-600 font-medium">{p.supplier}</p>
                  </div>
                </div>

                {/* Price and Cart Controls */}
                <div className="mt-3 pt-3 border-t border-zinc-100 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-sm sm:text-base font-extrabold text-zinc-900">
                      ₱{p.price}
                    </span>
                    {!isOutOfStock && p.remaining > 10 && (
                      <span className="block text-[11px] text-zinc-500 font-medium">
                        {p.remaining} in stock
                      </span>
                    )}
                  </div>

                  {/* Quantity Stepper or Add Button */}
                  {qty > 0 ? (
                    <div className="flex items-center rounded-xl border border-emerald-600 bg-emerald-50/80 p-0.5 shadow-2xs">
                      <button
                        type="button"
                        aria-label={`Decrease ${p.name}`}
                        onClick={() => changeCartQty(p.id, -1)}
                        className="cursor-pointer flex h-7 w-7 items-center justify-center rounded-lg text-emerald-800 font-bold hover:bg-emerald-200/70 active:scale-90 transition"
                      >
                        <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M20 12H4" />
                        </svg>
                      </button>
                      <span className="font-mono text-xs font-black text-emerald-950 px-2">
                        {qty}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase ${p.name}`}
                        onClick={() => changeCartQty(p.id, 1)}
                        disabled={qty >= p.remaining}
                        className="cursor-pointer flex h-7 w-7 items-center justify-center rounded-lg text-emerald-800 font-bold hover:bg-emerald-200/70 active:scale-90 transition disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                        </svg>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isOutOfStock}
                      onClick={() => addToCart(p)}
                      aria-label={`Add ${p.name} to order`}
                      className="cursor-pointer flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-zinc-800 active:scale-95 transition disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-400"
                    >
                      <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                      </svg>
                      <span>Add</span>
                    </button>
                  )}
                </div>
              </SpotlightCard>
            );
          })}
        </div>
      )}
    </section>
  );
};
