import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { calendarRunner } from './calendar-runner.ts';

/** Lets promises finish. setImmediate is left real. */
const settle = () => new Promise((r) => setImmediate(r));
function start(t: TestContext, answers: boolean[]) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const calls = { n: 0 };
  const runner = calendarRunner(async () => { if (!(answers[calls.n++] ?? true)) throw new Error('calendar'); });
  const pass = async (seconds: number) => { t.mock.timers.tick(seconds * 1000); await settle(); };
  return { runner, calls, pass };
}

test('a failed update is tried again by itself, and stops once it works', async (t) => {
  const { runner, calls, pass } = start(t, [false, false, true]);
  runner.now(); await settle();
  assert.deepEqual([calls.n, runner.get().state], [1, 'bad']);
  await pass(29); assert.equal(calls.n, 1);
  await pass(1); assert.deepEqual([calls.n, runner.get().state], [2, 'bad']);
  await pass(59); assert.equal(calls.n, 2); // waits longer each time
  await pass(1); assert.deepEqual([calls.n, runner.get().state], [3, 'ok']);
  await pass(3600); assert.equal(calls.n, 3);
});
test('it never waits more than five minutes, and starts from a short wait after a success', async (t) => {
  const { runner, calls, pass } = start(t, [false, false, false, false, false, false, true, false, true]);
  runner.now(); await settle();
  for (const s of [30, 60, 120, 240, 300, 300]) await pass(s);
  assert.deepEqual([calls.n, runner.get().state], [7, 'ok']);
  runner.now(); await settle();
  assert.equal(runner.get().state, 'bad');
  await pass(30);
  assert.deepEqual([calls.n, runner.get().state], [9, 'ok']);
});
test('a save or "Update now" during the wait takes its place, so nothing runs twice', async (t) => {
  const { runner, calls, pass } = start(t, [false, true]);
  runner.now(); await settle();
  runner.soon(); await pass(2);
  assert.deepEqual([calls.n, runner.get().state], [2, 'ok']);
  await pass(3600); assert.equal(calls.n, 2);
});
