import { daysBetween, nextBankDay, stateOf } from '@/domain/cheques';
import type { DiaryCheque } from '@/data/types';
import holidays from '@/data/bank-holidays.json';
import { t } from '@/i18n/en';

/** "25 Dec, 9:40 PM" in Sri Lanka time. */
export function savedText(ms: number): string {
  const d = new Date(ms + 5.5 * 3_600_000);
  const h = d.getUTCHours();
  return `${shortDate(d.toISOString().slice(0, 10))}, ${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

export const HOLIDAYS: Record<string, string> = holidays;
export const holidaysKnown = (year: string) => Object.keys(HOLIDAYS).some((d) => d.startsWith(year));

export const monthName = (m: string) => t.months[+m.slice(5, 7) - 1] ?? '';
export const shortDate = (d: string) => `${+d.slice(8)} ${monthName(d).slice(0, 3)}`;
/** Tight spots only: 2.4L, 95k. */
export const tiny = (c: number) =>
  c >= 10_000_000 ? `${(c / 10_000_000).toFixed(2).replace(/\.?0+$/, '')}L` : c >= 100_000 ? `${Math.round(c / 100_000)}k` : String(Math.round(c / 100));

export type Tone = 'late' | 'soon' | 'coming' | 'paid' | 'off';
export type Mark = 'clock' | 'cal' | 'check' | 'ban' | 'back';

/** Colour, icon and words always travel together. */
export function look(c: DiaryCheque, today: string): { tone: Tone; mark: Mark; words: string } {
  const n = daysBetween(today, c.chequeDate);
  switch (stateOf(c, today)) {
    case 'waiting': return { tone: 'late', mark: 'clock', words: t.waiting(-n) };
    case 'expired': return { tone: 'off', mark: 'ban', words: t.expired };
    case 'paid': return { tone: 'paid', mark: 'check', words: t.paidOn(shortDate(c.paidOn ?? c.chequeDate)) };
    case 'returned': return { tone: 'off', mark: 'back', words: t.returned };
    case 'cancelled': return { tone: 'off', mark: 'ban', words: t.cancelled };
    default: {
      const open = nextBankDay(c.chequeDate, HOLIDAYS);
      const when = n === 0 ? t.today : n === 1 ? t.tomorrow : t.inDays(n);
      return { tone: n <= 6 ? 'soon' : 'coming', mark: 'cal', words: open === c.chequeDate ? when : t.bankOpens(shortDate(open)) };
    }
  }
}
export const byDate = (a: DiaryCheque, b: DiaryCheque) =>
  a.chequeDate.localeCompare(b.chequeDate) || a.chequeNo.localeCompare(b.chequeNo);
