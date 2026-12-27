import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

// Needs the emulators: npm run test:e2e:synced. All data here is made up.
const app = initializeApp({ projectId: 'demo-cheque-diary' });
const db = getFirestore(app);
const PASSWORD = 'emulator-only';
const LIST = /token\.email in \[([^\]]+)\]/.exec(readFileSync('firestore.rules', 'utf8'))?.[1] ?? '';
const [OWNER = '', SECOND = ''] = [...LIST.matchAll(/'([^']+)'/g)].map((m) => m[1]);
const STRANGER = 'stranger@example.test';
const cheque = (no: string, date: string, amount: number) => ({
  chequeNo: no, dealerId: 'n', dealerName: 'Nimal Traders', amountCents: amount * 100, chequeDate: date, status: 'given', paidOn: null,
  createdAt: Timestamp.now(), createdBy: 'dad', updatedAt: Timestamp.now(), updatedBy: 'dad',
});
// The calendar script's own reading code, pointed at the emulator, so the real rules answer it.
const script = vm.createContext({ console, UrlFetchApp: { fetch(url: string, o: { headers: { Authorization: string }; payload?: string }) {
  const here = url.replace('https://firestore.googleapis.com', 'http://127.0.0.1:8080').replace('cheque-diary-c25eb1', 'demo-cheque-diary');
  const out = execFileSync('curl', ['-s', '-m', '10', '-w', '\n%{http_code}', '-H', `Authorization: ${o.headers.Authorization}`, '-H', 'Content-Type: application/json', ...(o.payload ? ['--data-binary', o.payload] : []), here]).toString();
  const cut = out.lastIndexOf('\n');
  return { getResponseCode: () => Number(out.slice(cut + 1)), getContentText: () => out.slice(0, cut) };
} } });
vm.runInContext(readFileSync('apps-script/cheque-calendar.js', 'utf8'), script);
const read = (script as unknown as { readCheques(token: string): object[] }).readCheques;
const calls: { cheques: string | null }[] = [];
let calendarDown = false;

async function phone(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.route('https://calendar.test/**', async (r) => {
    let cheques: string | null = null;
    try { cheques = JSON.stringify(read((r.request().postDataJSON() as { token: string }).token)); } catch { /* the rules said no */ }
    calls.push({ cheques });
    await r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ ok: !!cheques && !calendarDown }) });
  });
  await page.clock.setFixedTime(new Date('2026-12-25T06:00:00Z'));
  await page.goto('/');
  await page.getByRole('button', { name: 'Use password instead' }).tap();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).tap();
  return page;
}
test.beforeAll(async () => {
  await getAuth(app).createUser({ uid: 'dad', email: OWNER, emailVerified: true, password: PASSWORD });
  await getAuth(app).createUser({ uid: 'second', email: SECOND, emailVerified: true, password: PASSWORD });
  await getAuth(app).createUser({ uid: 'stranger', email: STRANGER, emailVerified: true, password: PASSWORD });
});

test('first use, two phones, no signal, refused save, stranger, sign out', async ({ browser }) => {
  test.setTimeout(60_000);
  const dad = await phone(browser, OWNER);
  await test.step('first use', async () => {
    await dad.getByRole('button', { name: 'Set December budget' }).tap();
    await dad.getByRole('button', { name: '20 lakhs' }).tap();
    await dad.getByRole('button', { name: 'Save budget' }).tap();
    await dad.getByRole('button', { name: 'Add your first cheque' }).tap();
    await dad.getByLabel('Cheque number').fill('000101');
    await dad.getByRole('button', { name: /^Dealer/ }).tap();
    await dad.getByRole('button', { name: 'New dealer' }).tap();
    await dad.getByLabel('Name').fill('Nimal Traders');
    await dad.getByRole('button', { name: 'Add dealer' }).tap();
    for (const k of ['5', '0', '000']) await dad.locator('.pad').getByRole('button', { name: k, exact: true }).tap();
    await dad.getByRole('button', { name: /^Cheque date/ }).tap();
    await dad.getByRole('button', { name: /^Sat 26 Dec/ }).tap();
    await dad.getByRole('button', { name: 'Save cheque' }).tap();
    await dad.getByRole('button', { name: 'Yes, save' }).tap();
    await expect(dad.getByTestId('left')).toHaveText('Rs 1,950,000');
    await expect.poll(async () => (await db.doc('cheques/000101').get()).data()?.amountCents).toBe(5_000_000);
  });
  await test.step('the calendar is told after a save, on coming back, and says so when it fails', async () => {
    await expect.poll(() => calls.at(-1)?.cheques, { timeout: 10_000 }).toBe('[{"no":"000101","dealer":"Nimal Traders","cents":5000000,"date":"2026-12-26"}]');
    await dad.goto('/?s=settings');
    await expect(dad.getByText(/^Up to date/)).toBeVisible();
    const comeBack = () => dad.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    const before = calls.length;
    await comeBack();
    await dad.waitForTimeout(300);
    expect(calls.length).toBe(before); // just done, so not again
    await dad.clock.setFixedTime(new Date('2026-12-25T06:02:00Z'));
    calendarDown = true;
    await comeBack();
    await expect(dad.getByText('Could not update.')).toBeVisible();
    expect(calls.length).toBe(before + 1);
    calendarDown = false;
    await dad.getByRole('button', { name: 'Update now' }).tap();
    await expect(dad.getByText(/^Up to date/)).toBeVisible();
    await dad.goto('/');
  });
  await test.step('settings and read notifications follow the person to another phone', async () => {
    await dad.goto('/?s=settings');
    await dad.getByRole('button', { name: 'Dark', exact: true }).tap();
    await dad.getByRole('switch', { name: 'Button taps' }).tap();
    const before = calls.length;
    await dad.getByRole('switch', { name: 'Morning email' }).tap();
    await expect.poll(() => calls.length, { timeout: 10_000 }).toBeGreaterThan(before); // the script hears of it
    await expect.poll(async () => (await db.doc('people/dad').get()).data()).toMatchObject({ theme: 'dark', soundButtons: false, emails: false });
    await dad.screenshot({ path: 'test-results/settings.png', fullPage: true });
    await dad.goto('/?s=alerts');
    await expect(dad.locator('.news')).toHaveCount(1);
    await expect.poll(async () => (await db.doc('people/dad').get()).data()?.seen).toEqual(['tomorrow:000101:2026-12-26']);
    await expect.poll(async () => (await db.doc('notifications/tomorrow:000101:2026-12-26').get()).data()).toMatchObject({ kind: 'tomorrow', chequeId: '000101', days: 1, createdBy: 'dad' });
    const other = await phone(browser, OWNER);
    await expect(other.getByRole('button', { name: 'Notifications 0' })).toBeVisible();
    await expect(other.locator('html')).toHaveAttribute('data-theme', 'dark');
    // Nothing of his is in local storage: both phones have it from the database.
    for (const p of [dad, other]) expect(await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('cheque-diary')))).toEqual([]);
    await other.waitForTimeout(2200);
    await expect(other.locator('.pop')).toHaveCount(0);
    await other.context().close();
    await dad.goto('/');
  });
  const second = await phone(browser, SECOND);
  await test.step('the second person has their own settings and their own pop-up', async () => {
    await expect(second.locator('.pop')).toContainText('Nimal Traders, Rs 50,000');
    await expect(second.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(second.getByRole('button', { name: 'Notifications 1' })).toBeVisible();
    expect((await db.collection('notifications').get()).size).toBeGreaterThan(0);
    expect((await db.doc('notifications/tomorrow:000101:2026-12-26').get()).data()?.createdBy).toBe('dad');
    await second.locator('.pop').getByRole('button', { name: 'Close' }).tap();
    await expect.poll(async () => (await db.doc('people/second').get()).data()?.popped).toEqual(['tomorrow:000101:2026-12-26']);
    await second.reload();
    await expect(second.getByRole('button', { name: 'Notifications 1' })).toBeVisible();
    await second.waitForTimeout(2200);
    await expect(second.locator('.pop')).toHaveCount(0); // once is enough
  });
  await test.step('the second phone sees it, and a tick with no signal arrives later', async () => {
    await expect(second.getByTestId('left')).toHaveText('Rs 1,950,000');
    await dad.context().setOffline(true);
    await dad.getByRole('button', { name: 'Mark cheque 000101 paid' }).first().tap();
    await dad.getByRole('button', { name: 'Yes, mark paid' }).tap();
    await expect(dad.locator('.toast')).toContainText('PAID', { timeout: 1000 });
    await expect(dad.getByRole('button', { name: 'Mark cheque 000101 paid' })).toHaveCount(0);
    expect((await db.doc('cheques/000101').get()).data()?.status).toBe('given');
    await dad.context().setOffline(false);
    await expect(second.getByRole('button', { name: 'Mark cheque 000101 paid' })).toHaveCount(0, { timeout: 20_000 });
    expect((await db.doc('cheques/000101').get()).data()).toMatchObject({ status: 'paid', paidOn: '2026-12-25', updatedBy: 'dad' });
  });
  await test.step('an old number outside the loaded months is refused, and nothing typed is lost', async () => {
    await db.doc('cheques/000102').set({ ...cheque('000102', '2025-01-10', 7000), status: 'paid', paidOn: '2025-01-10' });
    await dad.getByRole('button', { name: 'Add a cheque' }).tap();
    await dad.getByLabel('Cheque number').fill('000102');
    await dad.getByRole('button', { name: /^Cheque date/ }).tap();
    await dad.getByRole('button', { name: /^Mon 28 Dec/ }).tap();
    await dad.getByRole('button', { name: /^Dealer/ }).tap();
    await dad.getByRole('button', { name: 'Nimal Traders', exact: true }).tap();
    await dad.getByRole('button', { name: /Last time/ }).tap();
    await dad.getByRole('button', { name: 'Save cheque' }).tap();
    await dad.getByRole('button', { name: 'Yes, save' }).tap();
    await expect(dad.locator('.toast')).toContainText('Not saved');
    await dad.getByRole('button', { name: 'Try again' }).tap();
    await expect(dad.getByTestId('amount')).toHaveText('Rs 50,000');
    expect((await db.doc('cheques/000102').get()).data()?.amountCents).toBe(700_000);
  });
  await test.step('a stranger sees nothing', async () => {
    const x = await phone(browser, STRANGER);
    await expect(x.getByText('This Google account cannot open the diary')).toBeVisible();
    await expect(x.getByText('Nimal Traders')).toHaveCount(0);
    const token = await x.evaluate(async () => {
      const dbs = await new Promise<IDBDatabase>((ok, no) => { const q = indexedDB.open('firebaseLocalStorageDb'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
      const all = await new Promise<{ value: { stsTokenManager: { accessToken: string } } }[]>((ok) => { const q = dbs.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll(); q.onsuccess = () => ok(q.result); });
      return all[0]?.value.stsTokenManager.accessToken ?? '';
    });
    expect(token).not.toBe('');
    expect(() => read(token)).toThrow(/database said 403/);
    await x.getByRole('button', { name: 'Use another account' }).tap();
    await expect(x.getByRole('button', { name: 'Continue with Google' })).toBeVisible({ timeout: 10_000 });
  });
  await test.step('sign out', async () => {
    await second.getByRole('button', { name: 'Profile' }).tap();
    await expect(second.getByText(SECOND)).toBeVisible();
    await second.getByRole('button', { name: 'Sign out' }).tap();
    await expect(second.getByRole('button', { name: 'Continue with Google' })).toBeVisible({ timeout: 10_000 });
  });
});
