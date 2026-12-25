import { test } from 'node:test';
import assert from 'node:assert/strict';
import { change, checkCanteen, health, notPaying, owedByDept, parseCanteen, points, type CanteenData } from './canteen.ts';

const good: CanteenData = {
  owed: 5000, notPaid: 3, people: [{ id: '1', name: 'X', dept: 'A', owed: 900, paid: true }], entries: [{ kind: 'out', id: '1', name: 'X', time: '07:06 AM', amount: 50 }], depts: [{ name: 'A', people: 2, owed: 1000 }, { name: 'B', people: 5, owed: 3500 }, { name: 'Empty', people: 0, owed: 0 }],
  days: [{ day: '2026-12-25', credit: 10, paid: 0 }], months: [{ month: '2026-12', credit: 10, paid: 5 }], years: [{ year: '2026', credit: 10, paid: 5 }],
};
test('canteen figures are accepted only in the exact shape, and extras are dropped', () => {
  assert.deepEqual(parseCanteen(JSON.stringify(good)), good);
  assert.deepEqual(checkCanteen({ ...good, names: ['x'], depts: [{ ...good.depts[0], phone: '1' }] }), { ...good, depts: [good.depts[0]] });
  const bad: unknown[] = [
    null, [], {}, 'x', { ...good, owed: '5000' }, { ...good, notPaid: 1.5 }, { ...good, days: [{ day: '25/12', credit: 1, paid: 1 }] },
    { ...good, months: [{ month: '2026-13', credit: 1, paid: 1 }] }, { ...good, years: [{ year: '2026', credit: -1, paid: 1 }] },
    { ...good, depts: [{ name: '<b>', people: 1, owed: 1 }] }, { ...good, depts: [null] }, { ...good, months: Array(25).fill(good.months[0]) },
  ];
  for (const b of bad) assert.equal(parseCanteen(JSON.stringify(b)), null, JSON.stringify(b));
  assert.equal(parseCanteen('nonsense'), null);
  assert.equal(checkCanteen({ ...good, people: [{ ...good.people[0], name: '<i>' }] }), null);
  assert.equal(checkCanteen({ ...good, entries: [{ ...good.entries[0], kind: 'gift' }] }), null);
  const older = Object.fromEntries(Object.entries(good).filter(([k]) => k !== 'people' && k !== 'entries'));
  assert.deepEqual(checkCanteen(older), { ...good, people: [], entries: [] });
});
test('departments: biggest first, empty ones left out, any gap shown', () => {
  assert.deepEqual(owedByDept(good).map((d) => [d.name, d.owed]), [['B', 3500], ['A', 1000], ['', 500]]);
  assert.equal(owedByDept({ ...good, owed: 4500 }).length, 2);
});
test('change against last year', () => {
  assert.equal(change(133, 100), 33);
  assert.equal(change(90, 100), -10);
  assert.equal(change(5, 0), null);
});

const person = (id: string, owed: number, paid: boolean) => ({ id, name: `P${id}`, dept: 'A', owed, paid });
const shop: CanteenData = {
  ...good, owed: 1000, people: [person('1', 700, true), person('2', 200, false), person('3', 100, false), person('4', 0, false)],
  entries: [{ kind: 'out', id: '2', name: 'P2', time: '', amount: 30 }, { kind: 'out', id: '2', name: 'P2', time: '', amount: 20 }, { kind: 'out', id: '1', name: 'P1', time: '', amount: 5 }, { kind: 'in', id: '3', name: 'P3', time: '', amount: 9 }],
  months: [{ month: '2025-12', credit: 999, paid: 1 }, { month: '2026-11', credit: 500, paid: 400 }, { month: '2026-12', credit: 100, paid: 150 }],
  days: [{ day: '2026-12-25', credit: 55, paid: 9 }],
};
test('people who owe and paid nothing this month, biggest first', () => {
  assert.deepEqual(notPaying(shop).map((p) => p.id), ['2', '3']);
});
test('the warning points, worst first', () => {
  const p = points(shop);
  assert.deepEqual(p.map((x) => [x.kind, x.level, x.amount, x.count]), [
    ['notPaying', 'bad', 300, 2], ['again', 'bad', 50, 1], ['today', 'warn', 46, 0], ['leaky', 'warn', 100, 1], ['month', 'good', 50, 0],
  ]);
});
test('overall colour', () => {
  assert.equal(health(shop), 'bad'); // 300 of 1000 is stuck
  assert.equal(health({ ...shop, owed: 5000 }), 'warn');
  assert.equal(health({ ...shop, owed: 5000, people: [person('1', 5000, true)] }), 'good');
  assert.equal(health({ ...shop, owed: 5000, months: [{ month: '2026-12', credit: 2, paid: 1 }] }), 'bad');
});
