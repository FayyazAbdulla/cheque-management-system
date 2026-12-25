import { expect, test, type Page } from '@playwright/test';

const left = (p: Page) => p.getByTestId('left');
const tapPaid = (p: Page, no: string) => p.getByRole('button', { name: `Mark cheque ${no} paid` }).first().tap();
const type = async (p: Page, keys: string[]) => { for (const k of keys) await p.locator('.pad').getByRole('button', { name: k, exact: true }).tap(); };
let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await expect(left(page)).toHaveText('Rs 335,000');
});
test.afterEach(() => expect(errors).toEqual([]));

test('paid in two taps, budget unchanged, undo puts it back', async ({ page }) => {
  await tapPaid(page, '004502');
  await page.getByRole('button', { name: 'Yes, mark paid' }).tap();
  await expect(page.locator('.toast')).toContainText('PAID');
  await expect(page.getByText('Waiting 7 days')).toHaveCount(0);
  await expect(left(page)).toHaveText('Rs 335,000');
  await page.getByRole('button', { name: 'Undo' }).tap();
  await expect(page.getByText('Waiting 7 days')).toHaveCount(1);
});
test('paid yesterday is recorded as yesterday', async ({ page }) => {
  await tapPaid(page, '004502');
  await page.getByRole('button', { name: 'Yesterday' }).tap();
  await page.getByRole('button', { name: 'Yes, mark paid' }).tap();
  await page.goto('/?s=cheques');
  await page.getByRole('button', { name: /^Paid/ }).tap();
  await expect(page.getByText('Paid 24 Dec')).toHaveCount(1);
});
test('same amount as last time takes four taps', async ({ page }) => {
  await page.getByRole('button', { name: 'Add a cheque' }).tap();
  await page.getByRole('button', { name: 'Perera Stores', exact: true }).tap();
  await page.getByRole('button', { name: /Last time/ }).tap();
  await page.getByRole('button', { name: 'Save cheque' }).tap();
  await expect(page.locator('.toast')).toContainText('Cheque 004510 saved');
  await expect(page.locator('.toast')).toContainText('January: Rs 1,135,000 left');
  await page.reload();
  await page.goto('/?s=cheques');
  await page.getByRole('searchbox').fill('004510');
  await expect(page.locator('article')).toHaveCount(1);
});
test('over budget warns and one tap moves it to January', async ({ page }) => {
  await page.getByRole('button', { name: 'Add a cheque' }).tap();
  await page.getByRole('button', { name: 'Lanka Rice Mills', exact: true }).tap();
  await page.getByLabel('Pick a date').fill('2026-12-29');
  await type(page, ['4', '0', '0', '000']);
  await expect(page.getByText('December is over by Rs 65,000')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save anyway' })).toBeEnabled();
  await page.screenshot({ path: 'test-results/over.png' });
  await page.getByRole('button', { name: /Use 1 Jan instead/ }).tap();
  await expect(page.getByText('January: Rs 975,000 left after this')).toBeVisible();
});
test('choosing the date first is not undone by choosing the dealer', async ({ page }) => {
  await page.goto('/?s=add');
  await page.getByLabel('Pick a date').fill('2026-12-29');
  await page.getByRole('button', { name: 'Lanka Rice Mills', exact: true }).tap();
  await expect(page.locator('.chip.on').filter({ hasText: '29 Dec' })).toBeVisible();
});
test('a used cheque number cannot be saved', async ({ page }) => {
  await page.goto('/?s=add');
  await page.getByRole('button', { name: /Cheque number/ }).tap();
  await page.getByLabel('Cheque number').fill('004504');
  await page.getByRole('button', { name: 'Perera Stores', exact: true }).tap();
  await type(page, ['5', '000']);
  await expect(page.locator('.live.late')).toContainText('Cheque 004504 is already in the diary');
  await expect(page.locator('.go')).toBeDisabled();
});
test('change a saved cheque', async ({ page }) => {
  await page.locator('.cb').filter({ hasText: 'Nimal Traders' }).first().tap();
  await page.getByRole('button', { name: 'Change dealer, amount or date' }).tap();
  await expect(page.getByTestId('amount')).toHaveText('Rs 185,000');
  await type(page, ['Delete', 'Delete', 'Delete', 'Delete', '0', '000']);
  await page.getByRole('button', { name: 'Save changes' }).tap();
  await expect(left(page)).toHaveText('Rs 340,000');
});
test('returned gives the budget back', async ({ page }) => {
  await page.locator('.cb').filter({ hasText: 'Nimal Traders' }).first().tap();
  await page.getByRole('button', { name: 'Bank returned it' }).tap();
  await expect(left(page)).toHaveText('Rs 520,000');
});
test('a lower budget shows over', async ({ page }) => {
  await page.getByRole('button', { name: 'Change budget' }).tap();
  await page.getByRole('button', { name: '15 lakhs' }).tap();
  await page.getByRole('button', { name: 'Save budget' }).tap();
  await expect(page.getByText('You are over budget by')).toBeVisible();
  await expect(left(page)).toHaveText('Rs 165,000');
});
test('dealer names are shown as plain text', async ({ page }) => {
  await page.goto('/?s=add');
  await page.getByRole('button', { name: 'New', exact: true }).tap();
  await page.getByLabel('Name').fill('<img src=x onerror=alert(1)>');
  await page.getByRole('button', { name: 'Add dealer' }).tap();
  await expect(page.locator('.chip.on').filter({ hasText: '<img' })).toBeVisible();
  await expect(page.locator('img')).toHaveCount(0);
});
test('search by dealer and by amount with commas', async ({ page }) => {
  await page.goto('/?s=cheques');
  await page.getByRole('searchbox').fill('sunrise');
  await expect(page.locator('article')).toHaveCount(4);
  await page.getByRole('searchbox').fill('185,000');
  await expect(page.locator('article')).toHaveCount(1);
});
test('calendar, months, dealer, back button and Escape', async ({ page }) => {
  await page.getByRole('button', { name: 'Sat 26 Dec, Rs 240,000, bank closed' }).tap();
  await expect(page.locator('article')).toHaveCount(1);
  for (const d of ['25', '26', '27']) await expect(page.getByRole('button', { name: new RegExp(`${d} Dec.*bank closed`) })).toHaveCount(1);
  await page.goBack();
  await expect(left(page)).toBeVisible();
  await page.getByRole('button', { name: 'Months', exact: true }).tap();
  await expect(page.getByText('Rs 150,000 over')).toBeVisible();
  await page.locator('.mrow').filter({ hasText: 'Lanka Rice Mills' }).tap();
  await expect(page.locator('.big')).toHaveText('Rs 275,000');
  await page.locator('.cb').first().tap();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
test('profile shows the account, the budget and every dealer', async ({ page }) => {
  await page.getByRole('button', { name: 'Profile' }).tap();
  await expect(page.getByRole('button', { name: /December budget/ })).toContainText('20 lakhs');
  await expect(page.getByRole('button', { name: /Cheques this month/ })).toContainText('9');
  await page.getByRole('button', { name: /^Hameed and Sons/ }).tap();
  await page.getByRole('button', { name: 'Change dealer' }).tap();
  await page.getByLabel('Hide from new cheques').check();
  await page.getByRole('button', { name: 'Save dealer' }).tap();
  await page.goBack();
  await expect(page.getByRole('button', { name: /^Hameed and Sons/ })).toContainText('Hidden');
  await page.goto('/?s=add');
  await expect(page.locator('.dl').getByText('Hameed and Sons')).toHaveCount(0);
});
test('opens again with no signal', async ({ page, context }) => {
  await page.locator('html[data-offline=ready]').waitFor({ state: 'attached' });
  await context.setOffline(true);
  await page.reload();
  await expect(left(page)).toHaveText('Rs 335,000');
  await expect(page.getByText('No signal.')).toBeVisible();
});
for (const [w, h] of [[375, 667], [390, 664], [390, 844], [430, 932]] as const) {
  test(`every screen fits ${w} x ${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const s of ['', '?s=add', '?s=cheques', '?s=calendar&d=2026-12-28', '?s=months', '?s=dealer&id=l', '?s=alerts', '?s=profile']) {
      await page.goto(`/${s}`);
      const box = page.locator('.scr');
      await expect(box).toBeVisible();
      expect(await box.evaluate((e) => e.scrollWidth - e.clientWidth), s).toBeLessThanOrEqual(0);
      if (s === '?s=add') expect(await box.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(0);
      if (w === 390 && h === 844) await page.screenshot({ path: `test-results/screen-${s.match(/s=(\w+)/)?.[1] ?? 'home'}.png` });
    }
  });
}
