/**
 * All money and date rules for the cheque diary. No React, no Firebase.
 * Money: whole integer cents. Dates: 'YYYY-MM-DD' strings in Asia/Colombo.
 * Explained in docs/03-business-rules.md. Tested in cheques.test.ts.
 */
export type Status = 'given' | 'paid' | 'returned' | 'cancelled';
export type State = 'waiting' | 'today' | 'soon' | 'coming' | 'expired' | 'paid' | 'returned' | 'cancelled';

export interface Cheque {
  id: string;
  chequeNo: string;
  dealerId: string;
  amountCents: number;
  chequeDate: string;
  status: Status;
  paidOn?: string | null;
}

export type Budgets = Record<string, number>;

const DAY = 86_400_000;
const toUtc = (d: string): number => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const fromUtc = (n: number): string => new Date(n).toISOString().slice(0, 10);

/** Today's date in Sri Lanka, whatever the phone's time zone is. */
export function todayInColombo(now: Date = new Date()): string {
  // Sri Lanka is UTC+05:30 all year.
  return new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

export const monthOf = (d: string): string => d.slice(0, 7);
export const addDays = (d: string, n: number): string => fromUtc(toUtc(d) + n * DAY);
export const daysBetween = (from: string, to: string): number => Math.round((toUtc(to) - toUtc(from)) / DAY);
export const weekday = (d: string): number => new Date(toUtc(d)).getUTCDay();

export function addMonths(month: string, n: number): string {
  const i = +month.slice(0, 4) * 12 + (+month.slice(5, 7) - 1) + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}

/** Last day the bank should accept the cheque: six months after its date, clamped to month end. */
export function lastValidDay(chequeDate: string): string {
  const m = addMonths(monthOf(chequeDate), 6);
  const lastDay = daysBetween(`${m}-01`, `${addMonths(m, 1)}-01`);
  return `${m}-${String(Math.min(+chequeDate.slice(8, 10), lastDay)).padStart(2, '0')}`;
}

/** Saturdays, Sundays and gazetted bank holidays. */
export const isBankClosed = (d: string, holidays: Record<string, string>): boolean =>
  weekday(d) === 0 || weekday(d) === 6 || d in holidays;

export function nextBankDay(d: string, holidays: Record<string, string>): string {
  let x = d;
  while (isBankClosed(x, holidays)) x = addDays(x, 1);
  return x;
}

/** What the person sees. Only `status` is stored; this is worked out every time. */
export function stateOf(c: Cheque, today: string): State {
  if (c.status !== 'given') return c.status;
  if (today > lastValidDay(c.chequeDate)) return 'expired';
  const d = daysBetween(today, c.chequeDate);
  if (d < 0) return 'waiting';
  if (d === 0) return 'today';
  return d <= 6 ? 'soon' : 'coming';
}

/** Paid and unpaid cheques both use budget. Returned and cancelled ones do not. */
export const usesBudget = (c: Cheque): boolean => c.status === 'given' || c.status === 'paid';

const sum = (cs: Cheque[]): number => cs.reduce((t, c) => t + c.amountCents, 0);

export interface MonthSummary {
  month: string; budget: number; given: number; paid: number; unpaid: number; left: number; over: number; usedPct: number;
}

/** A cheque belongs to the month printed on it, even if it is cashed in a later month. */
export function monthSummary(cs: Cheque[], budgets: Budgets, month: string, defaultBudget: number): MonthSummary {
  const mine = cs.filter((c) => usesBudget(c) && monthOf(c.chequeDate) === month);
  const budget = budgets[month] ?? defaultBudget;
  const given = sum(mine);
  const paid = sum(mine.filter((c) => c.status === 'paid'));
  return {
    month, budget, given, paid, unpaid: given - paid,
    left: Math.max(0, budget - given), over: Math.max(0, given - budget),
    usedPct: budget > 0 ? Math.round((given / budget) * 100) : given > 0 ? 100 : 0,
  };
}

export type BudgetLevel = 'ok' | 'near' | 'over';
export const levelOf = (s: MonthSummary): BudgetLevel => (s.over > 0 ? 'over' : s.usedPct >= 80 ? 'near' : 'ok');

export interface NewChequeCheck { after: MonthSummary; level: BudgetLevel }

/** Live check while typing. Over budget warns; it never blocks saving. */
export function checkNewCheque(cs: Cheque[], budgets: Budgets, defaultBudget: number, amountCents: number, chequeDate: string): NewChequeCheck {
  const draft: Cheque = { id: '_', chequeNo: '', dealerId: '', amountCents, chequeDate, status: 'given' };
  const after = monthSummary([...cs, draft], budgets, monthOf(chequeDate), defaultBudget);
  return { after, level: levelOf(after) };
}

/** Money to keep in the bank: every uncashed cheque already due, plus the next `days` days counting today. */
export function bankNeed(cs: Cheque[], today: string, days = 7): { late: number; upcoming: number; total: number } {
  const end = addDays(today, days - 1);
  const open = cs.filter((c) => c.status === 'given' && stateOf(c, today) !== 'expired');
  const late = sum(open.filter((c) => c.chequeDate < today));
  const upcoming = sum(open.filter((c) => c.chequeDate >= today && c.chequeDate <= end));
  return { late, upcoming, total: late + upcoming };
}

export function formatRs(cents: number): string {
  const whole = Math.floor(cents / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const c = cents % 100;
  return `Rs ${whole}${c ? '.' + String(c).padStart(2, '0') : ''}`;
}

/** Rs 185,000 becomes "1.85 lakhs". Amounts under one lakh stay in rupees. */
export function formatLakhs(cents: number): string {
  const l = cents / 10_000_000;
  if (l < 1) return formatRs(cents);
  const n = l.toFixed(2).replace(/\.?0+$/, '');
  return `${n} ${n === '1' ? 'lakh' : 'lakhs'}`;
}

/**
 * Budgets with the gaps filled. A month with no budget of its own uses the latest earlier one,
 * so changing this month never rewrites the past. Months before the first budget use the first.
 */
export function fillBudgets(budgets: Budgets, from: string, to: string): Budgets {
  const set = Object.keys(budgets).sort();
  const first = set[0];
  if (!first) return {};
  const out: Budgets = { ...budgets };
  for (let m = from; m <= to; m = addMonths(m, 1)) {
    const source = set.filter((k) => k <= m).at(-1) ?? first;
    out[m] = budgets[source] ?? 0;
  }
  return out;
}

/** Search by dealer name, cheque number, or amount with or without commas. */
export function matchesSearch(c: Cheque, dealerName: string, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const digits = q.replace(/^rs\.?\s*/, '').replace(/[,\s]/g, '');
  return dealerName.toLowerCase().includes(q)
    || (/^[\d.]+$/.test(digits) && (c.chequeNo.includes(digits) || String(c.amountCents / 100).includes(digits)));
}

export interface Overview {
  given: number; count: number; paid: number; paidCount: number;
  /** Every cheque the bank can still cash, whatever its month. */
  open: number; openCount: number;
  lastGiven: number; /** Against last month. Null when last month had nothing. */ changePct: number | null;
}
/** The dashboard's totals. They do not need a budget. */
export function overview(cs: Cheque[], month: string, today: string): Overview {
  const mine = cs.filter((c) => usesBudget(c) && monthOf(c.chequeDate) === month);
  const cashed = mine.filter((c) => c.status === 'paid');
  const open = cs.filter((c) => c.status === 'given' && stateOf(c, today) !== 'expired');
  const given = sum(mine);
  const lastGiven = monthSummary(cs, {}, addMonths(month, -1), 0).given;
  return {
    given, count: mine.length, paid: sum(cashed), paidCount: cashed.length, open: sum(open), openCount: open.length,
    lastGiven, changePct: lastGiven ? Math.round(((given - lastGiven) / lastGiven) * 100) : null,
  };
}

export type NoticeKind = 'over' | 'waiting' | 'today' | 'tomorrow' | 'expired' | 'near' | 'soon' | 'no-budget';
/** `days`: how long it has waited, or how many days are left. */
export interface Notice { id: string; kind: NoticeKind; chequeId: string | null; month: string; amountCents: number; days: number }
const URGENT: NoticeKind[] = ['over', 'waiting', 'today', 'tomorrow', 'expired', 'near', 'soon', 'no-budget'];

/**
 * What he should know now, most urgent first. Worked out every time, never stored.
 * The id changes when the news changes, so a cheque is announced again on its day, and once a week while it waits.
 */
export function notices(cs: Cheque[], budgets: Budgets, today: string): Notice[] {
  const now = monthOf(today);
  const out: Notice[] = [];
  for (const c of cs) {
    if (c.status !== 'given') continue;
    const state = stateOf(c, today);
    const left = daysBetween(today, c.chequeDate);
    const kind: NoticeKind | null = state === 'soon' ? (left === 1 ? 'tomorrow' : 'soon') : state === 'waiting' || state === 'today' || state === 'expired' ? state : null;
    if (!kind) continue;
    const week = kind === 'waiting' ? `:${Math.floor(-left / 7)}` : '';
    out.push({ id: `${kind}:${c.id}:${c.chequeDate}${week}`, kind, chequeId: c.id, month: monthOf(c.chequeDate), amountCents: c.amountCents, days: Math.abs(left) });
  }
  if (!Object.keys(budgets).length) out.push({ id: `no-budget:${now}`, kind: 'no-budget', chequeId: null, month: now, amountCents: 0, days: 0 });
  else {
    for (const m of new Set(cs.filter(usesBudget).map((c) => monthOf(c.chequeDate)).filter((x) => x >= now))) {
      const s = monthSummary(cs, budgets, m, 0);
      const level = levelOf(s);
      if (level !== 'ok') out.push({ id: `${level}:${m}`, kind: level, chequeId: null, month: m, amountCents: level === 'over' ? s.over : s.left, days: 0 });
    }
  }
  return out.sort((a, b) => URGENT.indexOf(a.kind) - URGENT.indexOf(b.kind)
    || (a.kind === 'waiting' || a.kind === 'expired' ? b.days - a.days : a.days - b.days) || a.id.localeCompare(b.id));
}

/** One colour for a day with several cheques: the one that needs him most. */
export function leadCheque<T extends Cheque>(day: T[], today: string): T | undefined {
  const order: State[] = ['waiting', 'today', 'soon', 'expired', 'coming', 'paid'];
  return [...day].sort((a, b) => order.indexOf(stateOf(a, today)) - order.indexOf(stateOf(b, today)))[0];
}
