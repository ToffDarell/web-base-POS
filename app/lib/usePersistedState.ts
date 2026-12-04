'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export function usePersistedState<T extends string>(
  storageKey: string,
  defaultValue: T,
  allowedValues?: readonly T[],
  urlParam?: string
): [T, (next: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(defaultValue);
  const shouldSyncRef = useRef(false);

  const isValid = useCallback(
    (candidate: string | null): candidate is T => {
      if (!candidate) return false;
      if (allowedValues && !allowedValues.includes(candidate as T)) return false;
      return true;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [storageKey]
  );

  // Hydrate after mount so SSR HTML matches client initial render (zero hydration mismatch)
  useEffect(() => {
    try {
      const fromUrl = urlParam
        ? new URLSearchParams(window.location.search).get(urlParam)
        : null;
      if (isValid(fromUrl)) {
        setValue(fromUrl);
        window.localStorage.setItem(storageKey, fromUrl);
        return;
      }
      const saved = window.localStorage.getItem(storageKey);
      if (isValid(saved)) {
        setValue(saved);
        if (urlParam) {
          const url = new URL(window.location.href);
          if (url.searchParams.get(urlParam) !== saved) {
            url.searchParams.set(urlParam, saved);
            window.history.replaceState(null, '', url.toString());
          }
        }
      }
    } catch {
      // Ignore storage access errors in restricted browsers
    }
  }, [storageKey, urlParam, isValid]);

  // Persist user-driven changes after commit so Next.js's patched history.replaceState
  // is never invoked inside a React state updater / render pass.
  useEffect(() => {
    if (!shouldSyncRef.current) return;
    try {
      window.localStorage.setItem(storageKey, value);
      if (urlParam) {
        const url = new URL(window.location.href);
        if (url.searchParams.get(urlParam) !== value) {
          url.searchParams.set(urlParam, value);
          window.history.replaceState(null, '', url.toString());
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, [value, storageKey, urlParam]);

  const setPersisted = useCallback((next: T | ((prev: T) => T)) => {
    shouldSyncRef.current = true;
    setValue(next);
  }, []);

  return [value, setPersisted];
}
