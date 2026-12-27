import { useSyncExternalStore } from 'react';

/** Short lists of notifications kept on this phone, so the bell is right before the database answers. */
function phoneList(key: string) {
  let kept = '';
  const listeners = new Set<() => void>();
  const read = () => { try { return localStorage.getItem(key) ?? kept; } catch { return kept; } };
  const watch = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
  const list = (s: string) => s.split('|').filter(Boolean);
  return {
    now: () => list(read()),
    use: () => list(useSyncExternalStore(watch, read, () => '')),
    /** Give only the current ones, so the list never grows. */
    set(ids: string[]) {
      const next = ids.join('|');
      if (next === read()) return;
      kept = next;
      try { localStorage.setItem(key, next); } catch { /* private browsing */ }
      listeners.forEach((l) => l());
    },
  };
}
/** Opened by this person. The account has the same list, so it follows them to another phone. */
export const seen = phoneList('cheque-diary-seen');
/** Already popped up on this phone. */
export const popped = phoneList('cheque-diary-popped');
