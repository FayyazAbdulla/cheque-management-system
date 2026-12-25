import { expect, test, type BrowserContext, type Page } from '@playwright/test';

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
// A stand-in for the canteen system: same pages and labels, every number and name made up.
const side = '<h5>Daily Payback<input type="number" value="1200" readonly><div> Total Credit<input type="number" value="60000" readonly></div></h5><a href="Dailypaybackrep.php">Not Paid :-<div><b>7</b></div></a>';
const people = (list: [string, string, string][]) => `<table><tr><th>Customer name</th><th>CustomerID</th><th>Tel_no</th><th>Balance</th></tr>${list.map(([n, i, b]) => `<tr><td>${n}</td><td>${i}</td><td>0770000000</td><td>${b}</td></tr>`).join('')}<tr><td colspan="4"></td></tr></table>`;
const answer = (credit: number, paid: number) => `<tr><td>Total Credit :- </td><td>Rs. ${credit}</td></tr><tr><td>Total Payback :- </td><td>Rs. ${paid}</td></tr>`;
function canteenPage(url: URL): string {
  const q = url.searchParams;
  switch (url.pathname) {
    case '/subdept.php': return people(q.get('dep') === 'Workshop' ? [['Secret Name', '4', 'Rs. 30000/='], ['Other Name', '1', 'Rs. 12000/=']] : q.get('dep') === 'Office' ? [['Third Name', '5', 'Rs. 18000/=']] : []);
    case '/Daily%20report.php': return `<table><tr><th>Customer ID</th><th>Customer Name</th><th>Time</th><th>Amount</th></tr>${[['5', 'Third Name', 700], ['1', 'Other Name', 400], ['1', 'Other Name', 500]].map(([i, n, a]) => `<tr><td>${i}</td><td>${n}</td><td>10:00 am</td><td>Rs. ${a}</td></tr>`).join('')}<tr><td colspan="4">Total :- Rs. 1600</td></tr></table><table><tr><th>Customer ID</th><th>Customer Name</th><th>Time</th><th>Amount</th></tr><tr><td>4</td><td>Secret Name</td><td>08:00 AM</td><td>Rs. 1200</td></tr></table>`;
    case '/Dailypaybackrep.php': return '<table><tr><th>Customer ID</th><th>Customer Name</th><th>Status</th></tr><tr><td>4</td><td>Secret Name</td><td>Paid</td></tr><tr><td>1</td><td>Other Name</td><td>Not Paid</td></tr><tr><td>5</td><td>Third Name</td><td>Not Paid</td></tr><tr><td>5</td><td>Third Name</td><td>Paid</td></tr></table>';
    case '/filter_table3.php': return answer(Number(q.get('month')) * 1000 + (q.get('year') === '2026' ? 500 : 0), Number(q.get('month')) * 900);
    case '/filter_table4.php': return answer(q.get('year') === '2026' ? 84000 : 78000, 70200);
    case '/filter_table6.php': return q.get('start') === '2026-12-24' ? answer(0, 0).replace(/Rs\. 0/g, 'Rs. ') : answer(4321, 1200);
    case '/Annual_report.php': return `${side}<select name="yearManufactured"><option>Select Year</option><option value="2025">2025</option><option value="2026">2026</option></select>`;
    default: return `${side}<a href="subdept.php?dep=Workshop">Workshop</a><a href="subdept.php?dep=Office">Office</a><a href="subdept.php?dep=Empty">Empty</a><input type="password" value="secret-word">`;
  }
}
async function clickBookmark(page: Page, context: BrowserContext, body: (u: URL) => string) {
  await page.goto('/?s=canteen');
  const href = (await page.getByText('Update from canteen', { exact: true }).getAttribute('href')) ?? '';
  expect(href).toMatch(/^javascript:/);
  const canteen = await context.newPage();
  const methods = new Set<string>();
  await canteen.clock.setFixedTime(new Date('2026-12-25T06:00:00Z'));
  await canteen.route('http://canteen.test/**', (r) => { methods.add(r.request().method()); return r.fulfill({ contentType: 'text/html', body: body(new URL(r.request().url())) }); });
  await canteen.goto('http://canteen.test/report.php');
  const opened = context.waitForEvent('page');
  await canteen.evaluate(decodeURIComponent(href.slice('javascript:'.length)));
  return { canteen, diary: await opened, methods };
}
test('the bookmark collects the figures, no phone numbers or passwords, and saves only after a tap', async ({ page, context }) => {
  const { diary, methods } = await clickBookmark(page, context, canteenPage);
  await expect(diary.getByText('New figures from the canteen')).toBeVisible();
  expect([...methods]).toEqual(['GET']);
  const asked = decodeURIComponent(await diary.evaluate(() => performance.getEntriesByType('navigation')[0]?.name ?? ''));
  expect(asked).not.toMatch(/secret-word|0770000000/);
  expect(diary.url()).not.toContain('#');
  await expect(diary.locator('.mrow.soon')).toContainText('Rs 60,000');
  await diary.getByRole('button', { name: 'Save these figures' }).tap();
  await expect(diary.locator('.status')).toContainText('Rs 60,000');
  // Warnings say where the money is stuck, and lead to the people.
  const late = diary.locator('.point').filter({ hasText: '1 person has paid nothing this month' });
  await expect(late).toContainText('Rs 12,000');
  await expect(diary.locator('.point').filter({ hasText: '1 of them got more credit today' })).toContainText('Rs 900');
  await expect(diary.locator('.tick')).toHaveAttribute('aria-label', /Other Name owes Rs 12,000/);
  await expect(diary.locator('.pill')).toHaveText('Losing money');
  await late.tap();
  const ranks = diary.locator('.ranks li');
  await expect(ranks).toHaveCount(1);
  await expect(ranks.first()).toContainText('Other Name');
  await expect(ranks.first()).toContainText('Not paid');
  await diary.getByRole('button', { name: 'Paid 2', exact: true }).tap();
  await expect(ranks.first()).toContainText('Secret Name');
  await diary.getByRole('searchbox').fill('office');
  await expect(ranks).toHaveCount(1);
  // Every credit and payment of the day.
  await expect(diary.locator('.entry')).toHaveCount(4);
  await diary.getByRole('button', { name: 'Paid back 1', exact: true }).tap();
  await expect(diary.locator('.entry')).toHaveCount(1);
  await expect(diary.locator('.entry')).toContainText('Rs 1,200');
  await expect(diary.locator('.nums').first()).toContainText('25 DecRs 4,321Rs 1,200');
  await diary.getByRole('button', { name: /^March: More went out Rs 800/ }).tap();
  await expect(diary.getByRole('group', { name: 'Month by month' })).toBeHidden();
  await diary.getByText('More details').tap();
  await expect(diary.getByText('Up 8% on the same months of 2025')).toBeVisible();
  // Tapping a column shows its exact numbers; the other year has its own.
  const months = diary.getByRole('group', { name: 'Month by month' });
  await expect(months.getByRole('button')).toHaveCount(12);
  await months.getByRole('button', { name: /^March 2026/ }).tap();
  await expect(diary.locator('.more .pick').first()).toContainText('Rs 3,500');
  await diary.getByRole('button', { name: '2025', exact: true }).tap();
  await months.getByRole('button', { name: /^March 2025/ }).tap();
  await expect(diary.locator('.more .pick').first()).toContainText('Rs 3,000');
  await expect(diary.getByRole('group', { name: 'Last 14 days' }).getByRole('button', { name: /^24 Dec: Credit sales Rs 0,/ })).toHaveCount(1);
  await expect(diary.locator('.more .dept')).toHaveCount(2);
  await expect(diary.locator('.more .dept').first()).toContainText('2 people, 70% of the total');
  expect(await diary.locator('.scr').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  await diary.getByRole('button', { name: 'Home', exact: true }).tap();
  await expect(diary.locator('.mrow.coming')).toContainText('Rs 60,000');
  await expect(left(diary)).toHaveText('Rs 335,000');
});
test('signed out of the canteen, the bookmark says so and keeps nothing', async ({ page, context }) => {
  const said = new Promise<string>((r) => context.on('dialog', (d) => { r(d.message()); void d.accept(); }));
  const { diary } = await clickBookmark(page, context, () => '<h1>Login</h1>');
  expect(await said).toContain('Sign in to the canteen system');
  await expect.poll(() => diary.isClosed()).toBe(true);
});
test('a made-up link with bad figures saves nothing', async ({ page }) => {
  await page.goto('/?s=canteen#canteen=%7B%22owed%22%3A%22%3Cb%3E%22%7D');
  await expect(page.getByText('nothing was saved')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save these figures' })).toHaveCount(0);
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
    for (const s of ['', '?s=add', '?s=cheques', '?s=calendar&d=2026-12-28', '?s=months', '?s=dealer&id=l', '?s=alerts', '?s=profile', '?s=canteen']) {
      await page.goto(`/${s}`);
      const box = page.locator('.scr');
      await expect(box).toBeVisible();
      expect(await box.evaluate((e) => e.scrollWidth - e.clientWidth), s).toBeLessThanOrEqual(0);
      if (s === '?s=add') expect(await box.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(0);
      if (w === 390 && h === 844) await page.screenshot({ path: `test-results/screen-${s.match(/s=(\w+)/)?.[1] ?? 'home'}.png` });
    }
  });
}
