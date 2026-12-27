/** Decides when to update the Google calendar, so that no screen has to. The diary never waits for it. */
export interface CalendarStatus { state: 'off' | 'busy' | 'ok' | 'bad'; at: number }
export interface CalendarRunner {
  get(): CalendarStatus; subscribe(cb: () => void): () => void;
  now(): void; /** Something was saved. Several saves in a row make one update. */ soon(): void;
  /** The diary came to the front. At most once a minute, unless the last try failed. */ wake(): void;
}
const MINUTE = 60_000;
/** After a failure: half a minute, then twice as long each time, up to five minutes. */
const retryIn = (failures: number) => Math.min(MINUTE / 2 * 2 ** (failures - 1), 5 * MINUTE);

export function calendarRunner(update: (() => Promise<void>) | undefined): CalendarRunner {
  let status: CalendarStatus = { state: update ? 'busy' : 'off', at: 0 };
  let running = false;
  let again = false;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();
  const set = (state: CalendarStatus['state']) => { status = { state, at: Date.now() }; listeners.forEach((l) => l()); };
  async function now() {
    clearTimeout(timer);
    clearTimeout(retry);
    if (!update) return;
    if (running) { again = true; return; }
    running = true;
    set('busy');
    let good = true;
    do {
      again = false;
      good = await update().then(() => true, () => false);
    } while (again);
    running = false;
    failures = good ? 0 : failures + 1;
    if (!good) retry = setTimeout(() => void now(), retryIn(failures));
    set(good ? 'ok' : 'bad');
  }
  return {
    get: () => status,
    subscribe: (cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    now: () => void now(),
    soon: () => { clearTimeout(timer); timer = setTimeout(() => void now(), 1500); },
    wake: () => { if (!running && (status.state !== 'ok' || Date.now() - status.at > MINUTE)) void now(); },
  };
}
