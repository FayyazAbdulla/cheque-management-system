import type { DiaryCheque, DiaryData, Dealer } from './types';
import type { Status } from '@/domain/cheques';

/** Made-up data for practice mode and tests. It matches the worked example in docs/03-business-rules.md. */
export const SAMPLE_TODAY = '2026-12-25';

const dealers: Dealer[] = ([
  ['n', 'Nimal Traders', 30, 150_000], ['p', 'Perera Stores', 15, 240_000], ['l', 'Lanka Rice Mills', 30, 275_000],
  ['s', 'Sunrise Distributors', 15, 130_000], ['c', 'City Wholesale', 15, 180_000], ['h', 'Hameed and Sons', 7, 95_000],
] as const).map(([id, name, creditDays, last]) => ({ id, name, creditDays, lastAmountCents: last * 100, hidden: false }));

const rows: [string, string, string, number, Status?, string?][] = [
  ['004478', '2026-08-06', 'l', 410_000, 'paid', '2026-08-06'], ['004479', '2026-08-14', 'c', 385_000, 'paid', '2026-08-17'],
  ['004480', '2026-08-25', 's', 520_000, 'paid', '2026-08-26'], ['004482', '2026-09-07', 'n', 460_000, 'paid', '2026-09-08'],
  ['004483', '2026-09-16', 'p', 390_000, 'paid', '2026-09-16'], ['004484', '2026-09-28', 'l', 610_000, 'paid', '2026-09-30'],
  ['004486', '2026-10-05', 's', 540_000, 'paid', '2026-10-05'], ['004487', '2026-10-15', 'c', 480_000, 'paid', '2026-10-19'],
  ['004488', '2026-10-27', 'l', 700_000, 'paid', '2026-10-28'], ['004492', '2026-11-04', 'p', 520_000, 'paid', '2026-11-05'],
  ['004493', '2026-11-12', 'n', 630_000, 'paid', '2026-11-12'], ['004494', '2026-11-19', 'h', 90_000, 'returned'],
  ['004495', '2026-11-26', 'l', 800_000, 'paid', '2026-11-30'], ['004498', '2026-12-03', 'l', 210_000, 'paid', '2026-12-03'],
  ['004499', '2026-12-08', 'c', 165_000, 'paid', '2026-12-09'], ['004500', '2026-12-11', 's', 320_000, 'paid', '2026-12-14'],
  ['004501', '2026-12-15', 'p', 140_000, 'paid', '2026-12-15'], ['004502', '2026-12-18', 'n', 185_000],
  ['004503', '2026-12-22', 'h', 95_000], ['004504', '2026-12-26', 'p', 240_000], ['004505', '2026-12-28', 's', 130_000],
  ['004506', '2026-12-30', 'c', 180_000], ['004507', '2027-01-01', 'n', 150_000], ['004508', '2027-01-05', 'l', 275_000],
  ['004509', '2027-01-12', 'c', 200_000],
];

export function sampleDiary(): DiaryData {
  const cheques: DiaryCheque[] = rows.map(([no, date, dealerId, amount, status = 'given', paidOn], i) => ({
    id: no, chequeNo: no, chequeDate: date, dealerId, dealerName: dealers.find((d) => d.id === dealerId)?.name ?? '',
    amountCents: amount * 100, status, paidOn: paidOn ?? null, createdAt: i,
  }));
  return {
    canteen: null, prefs: {}, news: [], cheques, dealers: dealers.map((d) => ({ ...d })),
    budgets: {
      '2026-08': 150_000_000, '2026-09': 150_000_000, '2026-10': 180_000_000,
      '2026-11': 180_000_000, '2026-12': 200_000_000, '2027-01': 200_000_000,
    },
  };
}
