'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { addMonths, fillBudgets, formatRs, monthOf, todayInColombo, type Budgets, type Status } from '@/domain/cheques';
import { calendarRunner, type CalendarStatus } from '@/data/calendar-runner';
import { SAMPLE_TODAY } from '@/data/sample';
import { seen } from '@/data/seen';
import type { Dealer, DiaryCheque, DiaryData, Canteen, Person, Prefs, SavedNotice, Store } from '@/data/types';
import { t } from '@/i18n/en';
import { play, setSound, soundOn } from './sound';
import { setTheme, theme } from './theme';

export type Screen = 'home' | 'add' | 'cheques' | 'calendar' | 'months' | 'dealer' | 'alerts' | 'profile' | 'settings' | 'canteen';
export type SheetState =
  | { kind: 'paid'; id: string } | { kind: 'cheque'; id: string }
  | { kind: 'budget'; month: string } | { kind: 'dealer'; dealer?: Dealer; name?: string; onSaved?: (d: Dealer) => void }
  | { kind: 'pick-dealer'; dealerId: string | null; onPick: (id: string) => void }
  | { kind: 'pick-date'; date: string; onPick: (d: string) => void }
  | { kind: 'confirm'; cheque: DiaryCheque; warning: string | null; editing: boolean; onYes: () => void };
export interface Toast { title: string; sub?: string; stamp?: boolean; bad?: boolean; action?: { label: string; run: () => void } }
export interface Draft { chequeNo: string; dealerId: string | null; amountCents: number; chequeDate: string }

interface Diary {
  store: Store; today: string; month: string;
  cheques: DiaryCheque[]; dealers: Dealer[];
  /** Gaps filled. Empty until the first budget is set. */
  budgets: Budgets; hasBudget: boolean; canteen: Canteen | null;
  dealerName(c: DiaryCheque): string;
  /** Null when there is nothing older to look for. */
  loadOlder: (() => void) | null; ensureMonth(month: string): void; from: string;
  sheet: SheetState | null; openSheet(s: SheetState | null): void;
  toast: Toast | null; showToast(x: Toast | null): void;
  /** Never awaited by a screen. Shows "Not saved" if the server refuses. */
  send(p: Promise<void>, retry?: () => void): void;
  changeStatus(c: DiaryCheque, status: Status, paidOn: string | null, message: string): void;
  person: Person; leave(): Promise<boolean>;
  calendar: CalendarStatus; updateCalendar(): void;
  /** Null until the database has answered. */
  prefs: Prefs | null; news: SavedNotice[] | null;
  /** Keeps a choice with the account. This phone has it already. `quiet`: not something he chose, so say nothing if refused. */
  savePrefs(p: Prefs, quiet?: boolean): void;
}
/** What was typed, kept for "Try again" when the server refuses a cheque. */
let keptDraft: Draft | null = null;
export const keepDraft = (d: Draft | null) => { keptDraft = d; };
export const readDraft = () => keptDraft;

const Ctx = createContext<Diary | null>(null);
export function useDiary(): Diary {
  const d = useContext(Ctx);
  if (!d) throw new Error('useDiary outside the diary');
  return d;
}

/** Screens are ?s=name on one page, so changing screen never waits for the network. */
export function go(s: Screen, extra: Record<string, string> = {}, replace = false) {
  const q = new URLSearchParams({ ...(s === 'home' ? {} : { s }), ...extra }).toString();
  window.history[replace ? 'replaceState' : 'pushState'](null, '', q ? `/?${q}` : '/');
}
export function useRoute() {
  const p = useSearchParams();
  return { screen: (p.get('s') ?? 'home') as Screen, id: p.get('id'), day: p.get('d') };
}

function useToday(practice: boolean): string {
  const [today, setToday] = useState(() => (practice ? SAMPLE_TODAY : todayInColombo()));
  useEffect(() => {
    if (practice) return;
    const check = () => setToday(todayInColombo());
    const timer = setInterval(check, 30_000);
    document.addEventListener('visibilitychange', check);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', check); };
  }, [practice]);
  return today;
}

export function DiaryProvider({ store, person, leave, waiting, failed, children }: {
  store: Store; person: Person; leave: () => Promise<boolean>; waiting: ReactNode; failed: ReactNode; children: ReactNode;
}) {
  const today = useToday(store.practice);
  const month = monthOf(today);
  const [from, setFrom] = useState(() => addMonths(month, -6));
  const [data, setData] = useState<DiaryData | null>(null);
  const [broken, setBroken] = useState(false);
  const [sheet, openSheet] = useState<SheetState | null>(null);
  const [toast, showToast] = useState<Toast | null>(null);

  const [runner] = useState(() => calendarRunner(store.syncCalendar));
  const calendar = useSyncExternalStore(runner.subscribe, runner.get, runner.get);
  useEffect(() => {
    runner.now();
    const front = () => { if (document.visibilityState === 'visible') runner.wake(); };
    document.addEventListener('visibilitychange', front);
    window.addEventListener('online', runner.soon);
    return () => { document.removeEventListener('visibilitychange', front); window.removeEventListener('online', runner.soon); };
  }, [runner]);

  useEffect(() => store.subscribe(from, setData, () => setBroken(true)), [store, from]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => showToast(null), 8000);
    return () => clearTimeout(timer);
  }, [toast]);
  const send = useCallback((p: Promise<void>, retry?: () => void) => {
    p.then(runner.soon, () => { play('bad'); showToast({ title: t.notSaved, sub: t.notSavedWhy, bad: true, ...(retry ? { action: { label: t.tryAgain, run: retry } } : {}) }); });
  }, [runner]);

  const savePrefs = useCallback((p: Prefs, quiet = false) => {
    store.savePrefs(p).then(
      () => { if (p.emails !== undefined) runner.soon(); }, // the script sends the emails, so it must hear of it
      () => { if (!quiet) { play('bad'); showToast({ title: t.notSaved, sub: t.notSavedWhy, bad: true }); } },
    );
  }, [runner, store]);
  // The account's choices win over this phone's. What the account does not have yet is taken from this phone.
  const prefs = data?.prefs ?? null;
  useEffect(() => {
    if (!prefs) return;
    if (prefs.theme && prefs.theme !== theme()) setTheme(prefs.theme);
    if (prefs.soundButtons !== undefined) setSound('buttons', prefs.soundButtons);
    if (prefs.soundResults !== undefined) setSound('results', prefs.soundResults);
    if (prefs.seen) seen.set(prefs.seen);
    if (!prefs.theme || prefs.soundButtons === undefined || prefs.soundResults === undefined || !prefs.seen) {
      savePrefs({ theme: prefs.theme ?? theme(), soundButtons: prefs.soundButtons ?? soundOn('buttons'), soundResults: prefs.soundResults ?? soundOn('results'), seen: prefs.seen ?? seen.now() }, true);
    }
  }, [prefs, savePrefs]);

  const value = useMemo<Diary | null>(() => {
    if (!data) return null;
    const names = new Map(data.dealers.map((d) => [d.id, d.name]));
    const dealerName = (c: DiaryCheque) => names.get(c.dealerId) ?? c.dealerName;
    const lastMonth = data.cheques.reduce((m, c) => (monthOf(c.chequeDate) > m ? monthOf(c.chequeDate) : m), addMonths(month, 12));
    // Keep offering older months while the oldest stretch we loaded still has something in it.
    const more = !store.practice && data.cheques.some((c) => c.status !== 'given' && monthOf(c.chequeDate) < addMonths(from, 6));
    return {
      store, today, month, from, person, leave, calendar, updateCalendar: runner.now, cheques: data.cheques, dealers: data.dealers, canteen: data.canteen, prefs: data.prefs, news: data.news, savePrefs, dealerName,
      budgets: fillBudgets(data.budgets, from, lastMonth), hasBudget: Object.keys(data.budgets).length > 0,
      loadOlder: more ? () => setFrom(addMonths(from, -6)) : null,
      ensureMonth: (m) => { if (m < from) setFrom(m); },
      sheet, openSheet, toast, showToast, send,
      changeStatus(c, status, paidOn, message) {
        send(store.setStatus(c.id, status, paidOn));
        openSheet(null);
        play('done');
        showToast({
          title: status === 'paid' ? formatRs(c.amountCents) : message, sub: dealerName(c), stamp: status === 'paid',
          action: { label: t.undo, run: () => { showToast(null); send(store.setStatus(c.id, c.status, c.paidOn ?? null)); } },
        });
      },
    };
  }, [calendar, data, from, leave, month, person, runner, savePrefs, send, sheet, store, toast, today]);

  if (broken) return failed;
  if (!value) return waiting;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
