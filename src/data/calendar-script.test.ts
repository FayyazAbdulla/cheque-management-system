import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Runs the real Apps Script file against a stand-in for Google. Every cheque here is made up.
type Ev = { id: string; summary: string; start: { dateTime: string }; reminders: { overrides: { minutes: number }[] }; extendedProperties?: { private: { app: string; version: string } } };
type Row = [no: string, dealerId: string, rs: number, date: string];
const NOW = Date.now();
const token = (claims: object) => `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`;
const good = (email = 'one@example.test') => token({ aud: 'cheque-diary-c25eb1', exp: NOW / 1000 + 900, email, sub: 'uid-1' });
const fail = (code: number) => Object.assign(new Error('api'), { details: { code } });

function google() {
  const g = {
    rows: [] as Row[], dealers: { n: 'Nimal Traders', p: 'Perera Stores' } as Record<string, string>, code: 200, strange: false, free: true,
    events: new Map<string, Ev>(), gone: new Set<string>(), shared: [] as string[], calendars: 0, kept: new Map<string, string>(), writes: 0, calendarCode: 0,
    person: 404 as number | { emails: boolean }, today: '2026-12-27', mails: [] as { to: string; subject: string; body: string }[], badAddress: '', triggers: [] as string[],
  };
  const reply = (code: number, body: unknown) => ({ getResponseCode: () => code, getContentText: () => JSON.stringify(body) });
  const box = vm.createContext({
    console: { log() {}, error() {} },
    Utilities: {
      base64DecodeWebSafe: (s: string) => { assert.equal(s.length % 4, 0); return Buffer.from(s, 'base64url'); },
      newBlob: (b: Buffer) => ({ getDataAsString: () => b.toString() }), formatDate: () => g.today,
    },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s: string) => ({ text: s, setMimeType() { return this; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => g.free, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => g.kept.get(k) ?? null, setProperty: (k: string, v: string) => { g.kept.set(k, v); }, getProperties: () => Object.fromEntries(g.kept) }) },
    UrlFetchApp: { fetch: (url: string, o: { headers: { Authorization: string } }) => {
      assert.match(o.headers.Authorization, /^Bearer h\./);
      if (g.code !== 200) return reply(g.code, {});
      if (g.strange) return reply(200, { surprise: true });
      if (url.includes('/people/')) {
        assert.ok(url.endsWith('/people/uid-1'));
        return typeof g.person === 'number' ? reply(g.person, {}) : reply(200, { fields: { emails: { booleanValue: g.person.emails } } });
      }
      if (url.includes(':runQuery')) {
        return reply(200, g.rows.length ? g.rows.map(([no, d, rs, date]) => ({ readTime: 'x', document: { name: `a/${no}`, fields: {
          chequeNo: { stringValue: no }, dealerId: { stringValue: d }, dealerName: { stringValue: 'Old name' }, amountCents: { integerValue: String(rs * 100) }, chequeDate: { stringValue: date } } } })) : [{ readTime: 'x' }]);
      }
      // Two pages, to prove that both are read.
      const all = Object.entries(g.dealers).map(([id, name]) => ({ name: `x/dealers/${id}`, fields: { name: { stringValue: name } } }));
      return reply(200, url.includes('pageToken=2') ? { documents: all.slice(1) } : { documents: all.slice(0, 1), nextPageToken: '2' });
    } },
    MailApp: { sendEmail: (m: { to: string; subject: string; body: string }) => { if (m.to === g.badAddress) throw new Error('bad address'); g.mails.push(m); } },
    ScriptApp: {
      getProjectTriggers: () => g.triggers.map((name) => ({ getHandlerFunction: () => name })),
      deleteTrigger: (x: { getHandlerFunction(): string }) => { g.triggers.splice(g.triggers.indexOf(x.getHandlerFunction()), 1); },
      newTrigger: (name: string) => {
        const made = { timeBased: () => made, atHour: (h: number) => { assert.equal(h, 7); return made; }, everyDays: () => made, inTimezone: (z: string) => { assert.equal(z, 'Asia/Colombo'); return made; }, create: () => { g.triggers.push(name); } };
        return made;
      },
    },
    Calendar: {
      Calendars: {
        get: (id: string) => { if (g.calendarCode) throw fail(g.calendarCode); return { id }; },
        insert: () => { g.calendars++; return { id: `cal${g.calendars}` }; },
      },
      Acl: {
        list: () => ({ items: [{ role: 'owner', scope: { type: 'user', value: 'one@example.test' } }] }),
        insert: (r: { role: string; scope: { value: string } }) => { g.shared.push(`${r.role} ${r.scope.value}`); },
      },
      Events: {
        list: (_: string, o: { privateExtendedProperty: string }) => ({ items: [...g.events.values()].filter((e) => e.extendedProperties && `app=${e.extendedProperties.private.app}` === o.privateExtendedProperty) }),
        insert: (e: Ev) => { g.writes++; if (g.events.has(e.id) || g.gone.has(e.id)) throw fail(409); assert.match(e.id, /^[a-v0-9]{5,}$/); g.events.set(e.id, e); },
        update: (e: Ev, _: string, id: string) => { g.writes++; g.gone.delete(id); g.events.set(id, e); },
        remove: (_: string, id: string) => { g.writes++; g.events.delete(id); g.gone.add(id); },
      },
    },
  });
  vm.runInContext(readFileSync(new URL('../../apps-script/cheque-calendar.js', import.meta.url), 'utf8'), box);
  const call = box as unknown as { doPost(e: object): { text: string }; tryIt(): void; morning(): void; startEmails(): void };
  return { g, tryIt: () => call.tryIt(), morning: () => call.morning(), startEmails: () => call.startEmails(), post: (t: unknown = good()) => JSON.parse(call.doPost({ postData: { contents: JSON.stringify({ token: t }) } }).text) as Record<string, unknown> };
}
const own: Ev = { id: 'birthday', summary: 'Not ours', start: { dateTime: '' }, reminders: { overrides: [] } };

test('open cheques are added once, with the newest dealer name and both reminders', () => {
  const { g, post } = google();
  g.rows = [['004510', 'n', 240_000, '2027-01-11'], ['7', 'p', 5000, '2027-02-01']];
  assert.deepEqual(post(), { ok: true, added: 2, changed: 0, removed: 0, more: false });
  const e = g.events.get('cheque004510');
  assert.equal(e?.summary, 'Cheque: Nimal Traders, Rs 240,000');
  assert.equal(e?.start.dateTime, '2027-01-11T08:00:00');
  assert.equal(e?.reminders.overrides.map((x) => x.minutes).join(), '0,1380,2880,10080');
  assert.equal(g.events.get('cheque7')?.summary, 'Cheque: Perera Stores, Rs 5,000');
  g.writes = 0;
  assert.equal(post().added, 0);
  assert.equal(g.writes, 0);
  assert.equal(g.calendars, 1);
});

test('a change moves the reminder; paid removes it; changed back returns it; other events stay', () => {
  const { g, post } = google();
  g.events.set(own.id, own);
  g.rows = [['004510', 'n', 240_000, '2027-01-11']];
  post();
  g.rows = [['004510', 'n', 240_000, '2027-01-20']];
  assert.equal(post().changed, 1);
  assert.equal(g.events.get('cheque004510')?.start.dateTime, '2027-01-20T08:00:00');
  g.rows = [];
  assert.equal(post().removed, 1);
  assert.deepEqual([...g.events.keys()], ['birthday']);
  g.rows = [['004510', 'n', 240_000, '2027-01-20']];
  assert.equal(post().added, 1);
  assert.equal(g.events.size, 2);
});

test('a reminder made with older alert times gets the new ones, once', () => {
  const { g, post } = google();
  g.rows = [['004510', 'n', 240_000, '2027-01-11']];
  post();
  const e = g.events.get('cheque004510');
  assert.ok(e?.extendedProperties);
  e.reminders.overrides = [{ minutes: 0 }];
  e.extendedProperties.private.version = '2027-01-11|Cheque: Nimal Traders, Rs 240,000';
  assert.equal(post().changed, 1);
  assert.equal(g.events.get('cheque004510')?.reminders.overrides.length, 4);
  assert.equal(post().changed, 0);
});

test('refused, broken or busy answers never touch the calendar', () => {
  const { g, post } = google();
  g.rows = [['004510', 'n', 1, '2027-01-11']];
  post();
  g.writes = 0;
  g.code = 403; assert.deepEqual(post(), { ok: false });
  g.code = 200; g.strange = true; assert.deepEqual(post(), { ok: false });
  g.strange = false; g.free = false; assert.deepEqual(post(), { ok: false });
  g.free = true; g.calendarCode = 500; assert.deepEqual(post(), { ok: false });
  for (const bad of [null, 'x', 'a.b.c', token({ aud: 'another-app', exp: NOW, email: 'a@b.c' }), token({ aud: 'cheque-diary-c25eb1', exp: 1, email: 'a@b.c' })]) assert.deepEqual(post(bad), { ok: false });
  assert.equal(g.writes, 0);
  assert.equal(g.calendars, 1);
  g.calendarCode = 404; assert.equal(post().ok, true);
  assert.equal(g.calendars, 2);
});

test('the second person gets to see the calendar once; the owner needs nothing; a refused one gets nothing', () => {
  const { g, post } = google();
  post(); post(good('two@example.test')); post(good('two@example.test'));
  assert.deepEqual(g.shared, ['reader two@example.test']);
  g.code = 403; post(good('stranger@example.test'));
  assert.equal(g.shared.length, 1);
});

test('the made-up try-out reminder goes away at the first real update', () => {
  const { g, tryIt, post } = google();
  tryIt();
  assert.equal(g.events.get('cheque000000')?.summary, 'Cheque: Test dealer, Rs 1,000');
  assert.equal(post().removed, 1);
  assert.equal(g.events.size, 0);
});

test('morning email: today, tomorrow, 2 days, a week and past ones, to everyone who opened the diary, once a day', () => {
  const { g, post, morning } = google();
  g.rows = [['1', 'n', 100, '2026-12-20'], ['2', 'p', 200, '2026-12-27'], ['3', 'n', 300, '2026-12-28'], ['4', 'n', 400, '2026-12-29'], ['5', 'n', 500, '2026-12-31'], ['6', 'p', 600, '2027-01-03'], ['7', 'p', 700, '2027-01-04']];
  morning();
  assert.equal(g.mails.length, 0); // nobody has opened the diary yet
  post(); post(good('Two@example.test'));
  morning();
  assert.deepEqual(g.mails.map((m) => m.to), ['one@example.test', 'two@example.test']);
  assert.equal(g.mails[0]?.body, [
    'Past the date and not marked paid', '- Nimal Traders, Rs 100. Cheque 1, dated 20 Dec 2026', '',
    'Today', '- Perera Stores, Rs 200. Cheque 2, dated 27 Dec 2026', '',
    'Tomorrow', '- Nimal Traders, Rs 300. Cheque 3, dated 28 Dec 2026', '',
    'In 2 days', '- Nimal Traders, Rs 400. Cheque 4, dated 29 Dec 2026', '',
    'In a week', '- Perera Stores, Rs 600. Cheque 6, dated 3 Jan 2027', '',
    'Open the diary to mark a cheque paid: https://cheque-diary-c25eb1.web.app/', 'To stop these emails: Settings, Morning email.',
  ].join('\n'));
  assert.equal(g.mails[0]?.subject, 'Cheques: 1 today, 1 tomorrow, 1 in 2 days, 1 in a week, 1 waiting');
  morning();
  assert.equal(g.mails.length, 2);
  g.today = '2026-12-28'; morning();
  assert.equal(g.mails.length, 4);
});

test('no morning email on a quiet day, or to someone who switched it off', () => {
  const { g, post, morning } = google();
  g.rows = [['5', 'n', 500, '2026-12-31']];
  post(); morning();
  assert.equal(g.mails.length, 0);
  g.rows = [['2', 'p', 200, '2026-12-27']];
  g.person = { emails: false }; assert.equal(post().ok, true); morning();
  assert.equal(g.mails.length, 0);
  g.person = 403; assert.equal(post().ok, true); morning(); // cannot tell, so the last choice stays
  assert.equal(g.mails.length, 0);
  g.person = { emails: true }; post(); morning();
  assert.equal(g.mails.length, 1);
});

test('one bad address does not stop the other person, and is tried again', () => {
  const { g, post, morning } = google();
  g.rows = [['2', 'p', 200, '2026-12-27']];
  post(); post(good('two@example.test'));
  g.badAddress = 'one@example.test';
  assert.throws(morning, /1 email/);
  assert.deepEqual(g.mails.map((m) => m.to), ['two@example.test']);
  g.badAddress = ''; morning();
  assert.deepEqual(g.mails.map((m) => m.to), ['two@example.test', 'one@example.test']);
});

test('switching the emails on by hand sends one test to the owner only, and never makes two timers', () => {
  const { g, startEmails } = google();
  g.triggers = ['other'];
  startEmails(); startEmails();
  assert.deepEqual(g.triggers, ['other', 'morning']);
  assert.deepEqual([...new Set(g.mails.map((m) => m.to))], ['one@example.test']);
  assert.match(g.mails[0]?.subject ?? '', /^Test: /);
});
