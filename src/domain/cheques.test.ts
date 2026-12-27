import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addMonths, bankNeed, checkNewCheque, daysBetween, fillBudgets, formatLakhs, formatRs, isBankClosed, lastValidDay,
  leadCheque, levelOf, matchesSearch, monthSummary, nextBankDay, notices, overview, stateOf, todayInColombo, type Cheque, type Status,
} from './cheques.ts';

const HOL = { '2026-12-25': 'Christmas Day' };
const TODAY = '2026-12-25';
const rs = (n: number) => n * 100;
const c = (chequeNo: string, chequeDate: string, amount: number, status: Status = 'given'): Cheque =>
  ({ id: chequeNo, chequeNo, dealerId: 'd', amountCents: rs(amount), chequeDate, status });

const BOOK = [
  c('004498', '2026-12-03', 210_000, 'paid'), c('004499', '2026-12-08', 165_000, 'paid'),
  c('004500', '2026-12-11', 320_000, 'paid'), c('004501', '2026-12-15', 140_000, 'paid'),
  c('004502', '2026-12-18', 185_000), c('004503', '2026-12-22', 95_000),
  c('004504', '2026-12-26', 240_000), c('004505', '2026-12-28', 130_000), c('004506', '2026-12-30', 180_000),
  c('004507', '2027-01-01', 150_000), c('004508', '2027-01-05', 275_000), c('004509', '2027-01-12', 200_000),
];
const BUD = { '2026-12': rs(2_000_000) };
const DEF = rs(2_000_000);

test('month summary: 20 lakh budget, 16.65 given, 3.35 left', () => {
  const s = monthSummary(BOOK, BUD, '2026-12', DEF);
  assert.equal(s.given, rs(1_665_000));
  assert.equal(s.paid, rs(835_000));
  assert.equal(s.unpaid, rs(830_000));
  assert.equal(s.left, rs(335_000));
  assert.equal(s.over, 0);
  assert.equal(levelOf(s), 'near');
});

test('ticking a cheque paid never changes what is left', () => {
  const after = BOOK.map((x) => (x.chequeNo === '004502' ? { ...x, status: 'paid' as const, paidOn: TODAY } : x));
  assert.equal(monthSummary(after, BUD, '2026-12', DEF).left, rs(335_000));
});

test('returned and cancelled cheques give the budget back', () => {
  for (const status of ['returned', 'cancelled'] as const) {
    const after = BOOK.map((x) => (x.chequeNo === '004502' ? { ...x, status } : x));
    assert.equal(monthSummary(after, BUD, '2026-12', DEF).left, rs(520_000));
  }
});

test('exactly on budget is not over; one cent more is', () => {
  assert.equal(checkNewCheque(BOOK, BUD, DEF, rs(335_000), '2026-12-29').level, 'near');
  const r = checkNewCheque(BOOK, BUD, DEF, rs(335_000) + 1, '2026-12-29');
  assert.equal(r.level, 'over');
  assert.equal(r.after.over, 1);
});

test('over budget says by how much', () => {
  const r = checkNewCheque(BOOK, BUD, DEF, rs(400_000), '2026-12-29');
  assert.equal(r.after.over, rs(65_000));
});

test('states around today', () => {
  const at = (d: string) => stateOf(c('1', d, 1), TODAY);
  assert.equal(at('2026-12-24'), 'waiting');
  assert.equal(at('2026-12-25'), 'today');
  assert.equal(at('2026-12-26'), 'soon');
  assert.equal(at('2026-12-31'), 'soon');
  assert.equal(at('2027-01-01'), 'coming');
  assert.equal(at('2026-06-25'), 'waiting');
  assert.equal(at('2026-06-24'), 'expired');
});

test('the 26 December example: still waiting on the 30th until ticked', () => {
  const x = c('004504', '2026-12-26', 240_000);
  assert.equal(stateOf(x, '2026-12-30'), 'waiting');
  assert.equal(stateOf({ ...x, status: 'paid', paidOn: '2026-12-30' }, '2026-12-30'), 'paid');
});

test('cashed in January still counts in December', () => {
  const x = { ...c('9', '2026-12-31', 100), status: 'paid' as const, paidOn: '2027-01-04' };
  assert.equal(monthSummary([x], {}, '2026-12', 0).given, rs(100));
  assert.equal(monthSummary([x], {}, '2027-01', 0).given, 0);
});

test('money to keep in the bank', () => {
  assert.deepEqual(bankNeed(BOOK, TODAY), { late: rs(280_000), upcoming: rs(550_000), total: rs(830_000) });
});

test('bank closed days', () => {
  assert.equal(isBankClosed('2026-12-25', HOL), true);
  assert.equal(nextBankDay('2026-12-25', HOL), '2026-12-28');
  assert.equal(nextBankDay('2026-12-29', HOL), '2026-12-29');
});

test('dates across month ends, leap years and time zones', () => {
  assert.equal(lastValidDay('2026-08-31'), '2027-02-28');
  assert.equal(lastValidDay('2027-08-31'), '2028-02-29');
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(daysBetween('2026-12-31', '2027-01-01'), 1);
  assert.equal(todayInColombo(new Date('2026-12-25T18:29:59Z')), '2026-12-25');
  assert.equal(todayInColombo(new Date('2026-12-25T18:30:00Z')), '2026-12-26');
});

test('numbers and formats', () => {
  assert.equal(formatRs(rs(2_000_000)), 'Rs 2,000,000');
  assert.equal(formatRs(12_345), 'Rs 123.45');
  assert.equal(formatLakhs(rs(185_000)), '1.85 lakhs');
  assert.equal(formatLakhs(rs(100_000)), '1 lakh');
  assert.equal(formatLakhs(rs(1_000_000)), '10 lakhs');
  assert.equal(formatLakhs(rs(95_000)), 'Rs 95,000');
});

test('a month without its own budget uses the latest earlier one', () => {
  const f = fillBudgets({ '2026-11': rs(1_800_000), '2027-01': rs(2_500_000) }, '2026-10', '2027-03');
  assert.equal(f['2026-10'], rs(1_800_000));
  assert.equal(f['2026-12'], rs(1_800_000));
  assert.equal(f['2027-01'], rs(2_500_000));
  assert.equal(f['2027-03'], rs(2_500_000));
  assert.deepEqual(fillBudgets({}, '2026-10', '2027-03'), {});
});

test('search by dealer, number, and amount with or without commas', () => {
  const x = c('004502', '2026-12-18', 185_000);
  for (const q of ['', 'nimal', '4502', '185000', '185,000', 'Rs 185,000']) assert.equal(matchesSearch(x, 'Nimal Traders', q), true, q);
  for (const q of ['perera', '999', '186,000']) assert.equal(matchesSearch(x, 'Nimal Traders', q), false, q);
});

test('dashboard totals work with no budget', () => {
  const o = overview([
    c('1', '2026-12-03', 200_000, 'paid'), c('2', '2026-12-28', 100_000), c('3', '2027-01-05', 50_000),
    c('4', '2026-11-10', 400_000, 'paid'), c('5', '2026-12-05', 999_000, 'cancelled'), c('6', '2026-06-01', 70_000),
  ], '2026-12', TODAY);
  assert.deepEqual(o, {
    given: rs(300_000), count: 2, paid: rs(200_000), paidCount: 1, open: rs(150_000), openCount: 2, lastGiven: rs(400_000), changePct: -25,
  });
  assert.equal(overview([], '2026-12', TODAY).changePct, null);
});

test('notifications: most urgent first, and announced again when the news changes', () => {
  const list = [
    c('soon', '2026-12-30', 1), c('late', '2026-12-18', 1), c('later', '2026-12-10', 1), c('today', TODAY, 1), c('tom', '2026-12-26', 1),
    c('old', '2026-06-01', 1), c('far', '2027-01-20', 1), c('done', '2026-12-20', 1, 'paid'), c('off', '2026-12-26', 1, 'cancelled'),
  ];
  const n = notices(list, {}, TODAY);
  assert.deepEqual(n.map((x) => x.chequeId ?? x.kind), ['later', 'late', 'today', 'tom', 'old', 'soon', 'no-budget']);
  assert.equal(n[0]?.days, 15);
  const id = (day: string, no: string) => notices(list, {}, day).find((x) => x.chequeId === no)?.id;
  assert.notEqual(id(TODAY, 'tom'), id('2026-12-26', 'tom'));
  assert.equal(id('2026-12-19', 'late'), id('2026-12-24', 'late'));
  assert.notEqual(id('2026-12-24', 'late'), id('2026-12-25', 'late'));
});

test('notifications about the budget: near, over, and future months', () => {
  const near = notices([c('a', '2026-12-31', 80)], { '2026-12': rs(100) }, '2026-12-01');
  assert.deepEqual(near.map((x) => [x.kind, x.amountCents]), [['near', rs(20)]]);
  const over = notices([c('a', '2027-02-20', 130), c('b', '2026-11-20', 500, 'paid')], { '2026-11': rs(100), '2027-02': rs(100) }, '2026-12-01');
  assert.deepEqual(over.map((x) => [x.kind, x.month, x.amountCents]), [['over', '2027-02', rs(30)]]);
});

test('a mixed day takes the colour of the cheque that needs him most', () => {
  assert.equal(leadCheque([c('p', '2026-12-18', 1, 'paid'), c('w', '2026-12-18', 1)], TODAY)?.id, 'w');
  assert.equal(leadCheque([], TODAY), undefined);
});
