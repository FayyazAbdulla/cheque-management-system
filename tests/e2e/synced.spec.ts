import { readFileSync } from 'node:fs';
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
async function phone(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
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
    await dad.getByRole('button', { name: 'New', exact: true }).tap();
    await dad.getByLabel('Name').fill('Nimal Traders');
    await dad.getByRole('button', { name: '7 days' }).last().tap();
    await dad.getByRole('button', { name: 'Add dealer' }).tap();
    for (const k of ['5', '0', '000']) await dad.locator('.pad').getByRole('button', { name: k, exact: true }).tap();
    await dad.getByLabel('Pick a date').fill('2026-12-26');
    await dad.getByRole('button', { name: 'Save cheque' }).tap();
    await expect(dad.getByTestId('left')).toHaveText('Rs 1,950,000');
    await expect.poll(async () => (await db.doc('cheques/000101').get()).data()?.amountCents).toBe(5_000_000);
  });
  const second = await phone(browser, SECOND);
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
    await dad.getByRole('button', { name: 'Nimal Traders', exact: true }).tap();
    await dad.getByRole('button', { name: /Last time/ }).tap();
    await dad.getByRole('button', { name: 'Save cheque' }).tap();
    await expect(dad.locator('.toast')).toContainText('Not saved');
    await dad.getByRole('button', { name: 'Try again' }).tap();
    await expect(dad.getByTestId('amount')).toHaveText('Rs 50,000');
    expect((await db.doc('cheques/000102').get()).data()?.amountCents).toBe(700_000);
  });
  await test.step('a stranger sees nothing', async () => {
    const x = await phone(browser, STRANGER);
    await expect(x.getByText('This Google account cannot open the diary')).toBeVisible();
    await expect(x.getByText('Nimal Traders')).toHaveCount(0);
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
