'use client';

import React, { useEffect, useState } from 'react';

export function formatCommaNumber(
  raw: string,
  options?: { allowDecimal?: boolean; allowNegative?: boolean }
): string {
  const allowDecimal = options?.allowDecimal ?? true;
  const allowNegative = options?.allowNegative ?? false;
  if (!raw) return '';

  const trimmed = raw.trim();
  const isNeg = allowNegative && trimmed.startsWith('-');
  const pattern = allowDecimal ? /[^0-9.]/g : /[^0-9]/g;
  const cleaned = trimmed.replace(pattern, '');
  if (!cleaned) return isNeg ? '-' : '';

  if (allowDecimal) {
    const parts = cleaned.split('.');
    const intRaw = (parts[0] || '').replace(/^0+(?=\d)/, '');
    const withCommas = intRaw.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    if (parts.length > 1) {
      const dec = parts.slice(1).join('');
      return `${isNeg ? '-' : ''}${withCommas || '0'}.${dec}`;
    }
    return `${isNeg ? '-' : ''}${withCommas}`;
  }

  const intRaw = cleaned.replace(/^0+(?=\d)/, '');
  return `${isNeg ? '-' : ''}${intRaw.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

export function stripNumberCommas(val: string): string {
  return val.replace(/,/g, '');
}

export interface NumericInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  value: number | undefined | null;
  onValueChange: (value: number) => void;
  onEmpty?: () => void;
  emptyValue?: number;
  allowDecimal?: boolean;
  allowNegative?: boolean;
}

/**
 * Controlled numeric input bound to a `number` state.
 * Displays live thousands commas for 4+ digit numbers (e.g. 1,500.00)
 * and lets users backspace all digits cleanly without snapping back to "0".
 */
export function NumericInput({
  value,
  onValueChange,
  onEmpty,
  emptyValue = 0,
  allowDecimal,
  allowNegative = false,
  step,
  onFocus,
  onBlur,
  ...rest
}: NumericInputProps) {
  const isDecimal = allowDecimal ?? (step !== 1 && step !== '1');
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState<string>(() =>
    value === undefined || value === null || Number.isNaN(value)
      ? ''
      : formatCommaNumber(String(value), { allowDecimal: isDecimal, allowNegative })
  );

  useEffect(() => {
    if (focused) return;
    const nextText =
      value === undefined || value === null || Number.isNaN(value)
        ? ''
        : formatCommaNumber(String(value), { allowDecimal: isDecimal, allowNegative });
    setText(nextText);
  }, [value, focused, isDecimal, allowNegative]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatCommaNumber(e.target.value, {
      allowDecimal: isDecimal,
      allowNegative
    });
    setText(formatted);

    const raw = stripNumberCommas(formatted);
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
      type="text"
      inputMode={isDecimal ? 'decimal' : 'numeric'}
      value={text}
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        if (text === '' && !onEmpty && !rest.required) {
          setText(
            formatCommaNumber(String(emptyValue), { allowDecimal: isDecimal, allowNegative })
          );
        }
        onBlur?.(e);
      }}
      onChange={handleChange}
    />
  );
}

export interface FormattedNumberInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  value: string;
  onValueChange: (rawValueWithoutCommas: string) => void;
  allowDecimal?: boolean;
  allowNegative?: boolean;
}

/**
 * Controlled string-state numeric input that displays thousands commas visually
 * (e.g. 12,500.50) while emitting a clean comma-free numeric string to `onValueChange`
 * so existing `Number(...)` / `parseFloat(...)` logic works without NaN.
 */
export function FormattedNumberInput({
  value,
  onValueChange,
  allowDecimal,
  allowNegative = false,
  step,
  ...rest
}: FormattedNumberInputProps) {
  const isDecimal = allowDecimal ?? (step !== 1 && step !== '1');
  const displayValue = formatCommaNumber(value, { allowDecimal: isDecimal, allowNegative });

  return (
    <input
      {...rest}
      type="text"
      inputMode={isDecimal ? 'decimal' : 'numeric'}
      value={displayValue}
      onChange={(e) => {
        const formatted = formatCommaNumber(e.target.value, {
          allowDecimal: isDecimal,
          allowNegative
        });
        onValueChange(stripNumberCommas(formatted));
      }}
    />
  );
}

export interface UncontrolledCommaInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'defaultValue' | 'name'> {
  name: string;
  defaultValue?: string | number;
  allowDecimal?: boolean;
}

/**
 * Drop-in replacement for uncontrolled `<input name="..." type="number" />` inside FormData forms.
 * Displays commas visually while submitting a clean comma-free numeric value under `name`.
 */
export function UncontrolledCommaInput({
  name,
  defaultValue = '',
  allowDecimal,
  step,
  required,
  ...rest
}: UncontrolledCommaInputProps) {
  const isDecimal = allowDecimal ?? (step !== 1 && step !== '1');
  const [raw, setRaw] = useState<string>(() =>
    defaultValue === '' || defaultValue === undefined ? '' : stripNumberCommas(String(defaultValue))
  );
  const displayValue = formatCommaNumber(raw, { allowDecimal: isDecimal });

  return (
    <>
      <input
        {...rest}
        type="text"
        inputMode={isDecimal ? 'decimal' : 'numeric'}
        required={required}
        value={displayValue}
        onChange={(e) => {
          const formatted = formatCommaNumber(e.target.value, { allowDecimal: isDecimal });
          setRaw(stripNumberCommas(formatted));
        }}
      />
      <input type="hidden" name={name} value={raw} />
    </>
  );
}
