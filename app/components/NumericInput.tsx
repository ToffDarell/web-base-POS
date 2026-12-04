'use client';

import React, { useEffect, useState } from 'react';

export interface NumericInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  value: number | undefined | null;
  onValueChange: (value: number) => void;
  onEmpty?: () => void;
  emptyValue?: number;
}

/**
 * Controlled numeric input that lets users backspace all digits cleanly
 * without snapping back to "0" or producing leading zeros like "0121".
 */
export function NumericInput({
  value,
  onValueChange,
  onEmpty,
  emptyValue = 0,
  onFocus,
  onBlur,
  ...rest
}: NumericInputProps) {
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState<string>(() =>
    value === undefined || value === null || Number.isNaN(value) ? '' : String(value)
  );

  // Sync external value changes when not actively typing
  useEffect(() => {
    if (focused) return;
    const nextText =
      value === undefined || value === null || Number.isNaN(value) ? '' : String(value);
    setText(nextText);
  }, [value, focused]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let raw = e.target.value;

    // Strip redundant leading zeros like "0121" -> "121" while preserving "0" and "0.5"
    if (/^0\d+/.test(raw)) {
      raw = raw.replace(/^0+(?=\d)/, '');
    }

    setText(raw);

    if (raw === '' || raw === '-' || raw === '.') {
      if (onEmpty) {
        onEmpty();
      } else {
        onValueChange(emptyValue);
      }
      return;
    }

    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      onValueChange(parsed);
    }
  };

  return (
    <input
      {...rest}
      type="number"
      value={text}
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        if (text === '' && !onEmpty) {
          if (!rest.required) {
            setText(String(emptyValue));
          }
        }
        onBlur?.(e);
      }}
      onChange={handleChange}
    />
  );
}
