'use client';

import React from 'react';

interface ShimmerButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  className?: string;
  variant?: 'primary' | 'secondary' | 'dark';
}

export const ShimmerButton: React.FC<ShimmerButtonProps> = ({
  children,
  className = '',
  variant = 'primary',
  disabled,
  ...props
}) => {
  const variantStyles = {
    primary:
      'bg-emerald-700 text-white hover:bg-emerald-800 border-emerald-600 shadow-2xs',
    dark:
      'bg-zinc-900 text-white hover:bg-zinc-800 border-zinc-800 shadow-2xs',
    secondary:
      'bg-white text-zinc-800 hover:bg-zinc-50 border-zinc-200 shadow-2xs',
  };

  return (
    <button
      disabled={disabled}
      className={`group relative inline-flex items-center justify-center rounded-xl border px-4 py-2.5 text-xs sm:text-sm font-semibold transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none ${variantStyles[variant]} ${className}`}
      {...props}
    >
      <span className="relative z-10 flex items-center justify-center gap-2">
        {children}
      </span>
    </button>
  );
};
