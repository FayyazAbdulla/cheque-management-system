/**
 * Totals copied from the canteen system by the bookmark. Whole rupees, never mixed with the cheque budget.
 * Text from a link is never trusted: anything that is not exactly this shape is refused.
 */
export interface Flow { credit: number; paid: number }
export interface DayFlow extends Flow { day: string }
export interface MonthFlow extends Flow { month: string }
export interface YearFlow extends Flow { year: string }
export interface Dept { name: string; people: number; owed: number }
/** `paid` is the canteen's own mark for this month. */
export interface Person { id: string; name: string; dept: string; owed: number; paid: boolean }
/** One line of the last day: credit going out, or money coming back. */
export interface Entry { kind: 'out' | 'in'; id: string; name: string; time: string; amount: number }
export interface CanteenData {
  /** What customers owe now. The canteen calls it "Total Credit". */
  owed: number; notPaid: number;
  people: Person[]; entries: Entry[];
  depts: Dept[]; days: DayFlow[]; months: MonthFlow[]; years: YearFlow[];
}

const MAX_RS = 100_000_000_000;
type Row = Record<string, unknown>;
const whole = (v: unknown, min = 0, max = MAX_RS): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const text = (v: unknown, shape: RegExp): v is string => typeof v === 'string' && shape.test(v);
const rows = <T>(v: unknown, most: number, read: (r: Row) => T | null): T[] | null => {
  if (!Array.isArray(v) || v.length > most) return null;
  const out = v.map((r) => (r && typeof r === 'object' ? read(r as Row) : null));
  return out.includes(null) ? null : (out as T[]);
};
const flow = (r: Row): Flow | null => (whole(r.credit) && whole(r.paid) ? { credit: r.credit, paid: r.paid } : null);

/** Copies only the known fields, so nothing extra is ever kept. */
export function checkCanteen(v: unknown): CanteenData | null {
  if (!v || typeof v !== 'object') return null;
  const d = v as Row;
  // Figures saved before people were added have neither list.
  const id = /^\d{1,9}$/, name = /^[^<>]{1,80}$/;
  const people = rows<Person>(d.people ?? [], 1000, (r) => (text(r.id, id) && text(r.name, name) && text(r.dept, /^[^<>]{0,40}$/) && whole(r.owed, -MAX_RS) && typeof r.paid === 'boolean'
    ? { id: r.id, name: r.name, dept: r.dept, owed: r.owed, paid: r.paid } : null));
  const entries = rows<Entry>(d.entries ?? [], 1000, (r) => ((r.kind === 'out' || r.kind === 'in') && text(r.id, id) && text(r.name, name) && text(r.time, /^[\d: APMapm]{0,12}$/) && whole(r.amount)
    ? { kind: r.kind, id: r.id, name: r.name, time: r.time, amount: r.amount } : null));
  const depts = rows<Dept>(d.depts, 40, (r) => (text(r.name, /^[^<>]{1,40}$/) && whole(r.people, 0, 100_000) && whole(r.owed, -MAX_RS)
    ? { name: r.name, people: r.people, owed: r.owed } : null));
  const days = rows<DayFlow>(d.days, 31, (r) => { const f = flow(r); return f && text(r.day, /^20\d\d-\d\d-\d\d$/) ? { day: r.day, ...f } : null; });
  const months = rows<MonthFlow>(d.months, 24, (r) => { const f = flow(r); return f && text(r.month, /^20\d\d-(0[1-9]|1[0-2])$/) ? { month: r.month, ...f } : null; });
  const years = rows<YearFlow>(d.years, 15, (r) => { const f = flow(r); return f && text(r.year, /^20\d\d$/) ? { year: r.year, ...f } : null; });
  if (!whole(d.owed, -MAX_RS) || !whole(d.notPaid, 0, 1_000_000) || !people || !entries || !depts || !days || !months || !years) return null;
  return { owed: d.owed, notPaid: d.notPaid, people, entries, depts, days, months, years };
}
export function parseCanteen(json: string): CanteenData | null {
  try { return checkCanteen(JSON.parse(json)); } catch { return null; }
}

/** Rounded to a whole percent, or null when there is nothing to compare with. */
export const change = (now: number, before: number): number | null => (before > 0 ? Math.round(((now - before) / before) * 100) : null);

/** Biggest first. Anything the departments do not explain is shown, never hidden. */
export function owedByDept(d: CanteenData): Dept[] {
  const list = d.depts.filter((x) => x.people > 0 || x.owed !== 0).sort((a, b) => b.owed - a.owed);
  const rest = d.owed - list.reduce((n, x) => n + x.owed, 0);
  return rest ? [...list, { name: '', people: 0, owed: rest }] : list;
}

export type Level = 'bad' | 'warn' | 'good';
export interface Point {
  kind: 'notPaying' | 'again' | 'month' | 'today' | 'leaky' | 'few';
  level: Level; amount: number; count: number;
}
const add = <T>(l: T[], f: (x: T) => number) => l.reduce((n, x) => n + f(x), 0);

/** The people who owe money and are marked as having paid nothing this month. Biggest first. */
export const notPaying = (d: CanteenData): Person[] => d.people.filter((p) => !p.paid && p.owed > 0).sort((a, b) => b.owed - a.owed);

/** Where money is getting stuck, worst first. Only facts in the figures: no guesses about who will pay. */
export function points(d: CanteenData): Point[] {
  const out: Point[] = [];
  const late = notPaying(d);
  if (d.people.length) {
    out.push({ kind: 'notPaying', level: late.length ? 'bad' : 'good', amount: add(late, (p) => p.owed), count: late.length });
    const ids = new Set(late.map((p) => p.id));
    const again = d.entries.filter((e) => e.kind === 'out' && ids.has(e.id));
    if (again.length) out.push({ kind: 'again', level: 'bad', amount: add(again, (e) => e.amount), count: new Set(again.map((e) => e.id)).size });
  }
  const month = d.months.at(-1);
  if (month) out.push({ kind: 'month', level: month.credit > month.paid ? 'bad' : 'good', amount: Math.abs(month.credit - month.paid), count: 0 });
  const day = d.days.at(-1);
  if (day && day.credit !== day.paid) out.push({ kind: 'today', level: day.credit > day.paid ? 'warn' : 'good', amount: Math.abs(day.credit - day.paid), count: 0 });
  const year = month ? d.months.filter((m) => m.month.slice(0, 4) === month.month.slice(0, 4)) : [];
  const leaky = year.filter((m) => m.credit > m.paid);
  if (leaky.length) out.push({ kind: 'leaky', level: 'warn', amount: add(leaky, (m) => m.credit - m.paid), count: leaky.length });
  const top = [...d.people].sort((a, b) => b.owed - a.owed).slice(0, 10);
  if (d.people.length > 20 && d.owed > 0) out.push({ kind: 'few', level: 'warn', amount: add(top, (p) => p.owed), count: Math.round((add(top, (p) => p.owed) / d.owed) * 100) });
  const order: Level[] = ['bad', 'warn', 'good'];
  return out.sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level));
}

/** Red: more went out than came back this month, or a quarter of the debt is with people who are not paying. */
export function health(d: CanteenData): Level {
  const month = d.months.at(-1);
  const stuck = add(notPaying(d), (p) => p.owed);
  if ((month && month.credit > month.paid) || (d.owed > 0 && stuck / d.owed >= 0.25)) return 'bad';
  return points(d).some((p) => p.level === 'bad') ? 'warn' : 'good';
}
