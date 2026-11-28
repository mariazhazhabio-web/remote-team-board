import { useEffect, useState } from "react";

/** The current time, refreshed at the start of every minute (so clocks change exactly on the minute). */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      setNow(new Date());
      timer = setTimeout(tick, 60_000 - (Date.now() % 60_000));
    };
    timer = setTimeout(tick, 60_000 - (Date.now() % 60_000));
    return () => clearTimeout(timer);
  }, []);
  return now;
}

/** `value`, but only after it has stopped changing for `ms` milliseconds (used to avoid a request per keystroke). */
export function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

/**
 * State that survives a page reload, stored in localStorage as JSON. `validate` checks what was stored, because
 * anything in localStorage may be old, edited by hand or from another version of the app.
 * Storage can be unavailable (private mode, blocked cookies): the app then simply works without saving.
 */
export function usePersistentState<T>(key: string, fallback: T, validate: (raw: unknown) => T | null) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : validate(JSON.parse(raw)) ?? fallback;
    } catch {
      return fallback;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage unavailable: keep working in memory */
    }
  }, [key, value]);
  return [value, setValue] as const;
}
