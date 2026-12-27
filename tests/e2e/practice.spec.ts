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
const pickDealer = async (p: Page, name: string) => {
  await p.getByRole('button', { name: /^Dealer/ }).tap();
  await p.getByRole('dialog').getByRole('button', { name, exact: true }).first().tap();
};
const pickDate = async (p: Page, day: string, monthsOn = 0) => {
  await p.getByRole('button', { name: /^Cheque date/ }).tap();
  for (let i = 0; i < monthsOn; i++) await p.getByRole('button', { name: 'Next month' }).tap();
  await p.getByRole('button', { name: new RegExp(`^\\w+ ${day}(,|$)`) }).tap();
};
test('a new cheque starts empty, asks for each thing, and saves only after a yes', async ({ page }) => {
  await page.getByRole('button', { name: 'Add a cheque' }).tap();
  const no = page.getByLabel('Cheque number');
  await expect(no).toHaveValue('');
  await expect(page.locator('.go')).toHaveText('Enter the cheque number');
  await expect(page.locator('.go')).toBeDisabled();
  await no.fill('00x4510');
  await expect(no).toHaveValue('004510');
  await expect(page.locator('.go')).toHaveText('Choose the cheque date');
  await pickDate(page, '11 Jan', 1);
  await expect(page.locator('.go')).toHaveText('Choose a dealer');
  await pickDealer(page, 'Perera Stores');
  await expect(page.getByRole('button', { name: /^Cheque date/ })).toContainText('Mon 11 Jan');
  await expect(page.locator('.go')).toHaveText('Enter the amount');
  await page.getByRole('button', { name: /Last time/ }).tap();
  await page.getByRole('button', { name: 'Save cheque' }).tap();
  const sure = page.getByRole('dialog', { name: 'Save this cheque?' });
  await expect(sure).toContainText('Perera Stores');
  await expect(sure).toContainText('Rs 240,000');
  await expect(sure).toContainText('Cheque 004510, dated 11 Jan');
  await page.screenshot({ path: 'test-results/confirm.png' });
  await sure.getByRole('button', { name: 'Go back' }).tap();
  await expect(no).toHaveValue('004510');
  await page.getByRole('button', { name: 'Save cheque' }).tap();
  await page.getByRole('button', { name: 'Yes, save' }).tap();
  await expect(page.locator('.toast')).toContainText('Cheque 004510 saved');
  await expect(page.locator('.toast')).toContainText('January: Rs 1,135,000 left');
  await page.getByRole('button', { name: 'Add a cheque' }).tap();
  await expect(page.getByLabel('Cheque number')).toHaveValue('');
  await page.reload();
  await page.goto('/?s=cheques');
  await page.getByRole('searchbox').fill('004510');
  await expect(page.locator('article')).toHaveCount(1);
});
test('over budget warns, offers no other date, and can still be saved', async ({ page }) => {
  await page.goto('/?s=add');
  await page.getByLabel('Cheque number').fill('004510');
  await pickDealer(page, 'Lanka Rice Mills');
  await pickDate(page, '29 Dec');
  await type(page, ['4', '0', '0', '000']);
  await expect(page.getByText('December is over by Rs 65,000')).toBeVisible();
  await expect(page.getByText(/instead/)).toHaveCount(0);
  await page.screenshot({ path: 'test-results/over.png' });
  await page.getByRole('button', { name: 'Save anyway' }).tap();
  await expect(page.getByRole('dialog')).toContainText('December is over by Rs 65,000');
  await page.getByRole('button', { name: 'Yes, save' }).tap();
  await expect(left(page)).toHaveText('Rs 65,000');
});
test('many dealers: used most first, search, and add one by the name typed', async ({ page }) => {
  await page.goto('/?s=profile');
  await page.getByRole('button', { name: 'New', exact: true }).tap();
  await page.getByLabel('Name').fill('First Extra');
  await page.getByRole('button', { name: 'Add dealer' }).tap();
  await page.evaluate(() => {
    const key = 'cheque-diary-practice';
    const d = JSON.parse(localStorage.getItem(key) ?? '{}') as { dealers: object[] };
    for (let i = 1; i <= 80; i++) d.dealers.push({ id: `x${i}`, name: `Shop ${String(i).padStart(2, '0')} and a rather long trading name`, creditDays: 0, lastAmountCents: 0, hidden: false });
    localStorage.setItem(key, JSON.stringify(d));
  });
  await page.goto('/?s=add');
  await page.getByRole('button', { name: /^Dealer/ }).tap();
  const box = page.getByRole('dialog');
  await expect(box.locator('.often button')).toHaveCount(4);
  await expect(box.locator('.often button').first()).toHaveText('Lanka Rice Mills');
  expect(await box.locator('.sheet-in').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: 'test-results/dealers.png' });
  await box.getByRole('searchbox').fill('shop 77');
  await expect(box.locator('.names .act')).toHaveCount(1);
  await box.getByRole('searchbox').fill('Brand  New Shop');
  await expect(box).toContainText('No dealer with that name.');
  await box.getByRole('button', { name: 'Add "Brand New Shop"' }).tap();
  await expect(page.getByLabel('Name')).toHaveValue('Brand New Shop');
  await expect(page.getByRole('dialog')).not.toContainText(/days/i);
  await page.getByRole('button', { name: 'Add dealer' }).tap();
  await expect(page.getByRole('button', { name: /^Dealer/ })).toContainText('Brand New Shop');
});
test('the date picker marks closed days and keeps the date when the dealer changes', async ({ page }) => {
  await page.goto('/?s=add');
  await page.getByRole('button', { name: /^Cheque date/ }).tap();
  await expect(page.getByRole('button', { name: 'Sat 26 Dec, bank closed' })).toBeVisible();
  await page.screenshot({ path: 'test-results/date.png' });
  await page.getByRole('button', { name: 'Sat 26 Dec, bank closed' }).tap();
  await expect(page.getByText('Earliest cash day is')).toContainText('Mon 28 Dec');
  await pickDealer(page, 'Lanka Rice Mills');
  await expect(page.getByRole('button', { name: /^Cheque date/ })).toContainText('Sat 26 Dec');
});
test('a used cheque number cannot be saved', async ({ page }) => {
  await page.goto('/?s=add');
  await page.getByLabel('Cheque number').fill('004504');
  await pickDealer(page, 'Perera Stores');
  await pickDate(page, '29 Dec');
  await type(page, ['5', '000']);
  await expect(page.locator('.live.late')).toContainText('Cheque 004504 is already in the diary');
  await expect(page.locator('.go')).toBeDisabled();
});
test('a budget for a future month leaves this month alone', async ({ page }) => {
  await page.getByRole('button', { name: 'Change budget' }).tap();
  const months = page.getByRole('group', { name: 'Month', exact: true }).getByRole('button');
  await expect(months).toHaveCount(12);
  await months.filter({ hasText: 'Mar' }).tap();
  await expect(page.getByRole('dialog')).toContainText('March 2027 budget');
  await page.getByRole('button', { name: '30 lakhs' }).tap();
  await page.screenshot({ path: 'test-results/budget.png' });
  await page.getByRole('button', { name: 'Save budget' }).tap();
  await expect(page.locator('.toast')).toContainText('March 2027 budget saved');
  await expect(left(page)).toHaveText('Rs 335,000');
  await page.goto('/?s=calendar&d=2027-02-01');
  await expect(page.locator('.calsum')).toContainText('Rs 2,000,000 left');
  await page.goto('/?s=calendar&d=2027-03-01');
  await expect(page.locator('.calsum')).toContainText('Rs 3,000,000 left');
});
test('sounds: a tap, a tune of its own for a new cheque, and switches in Settings', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { notes: number[] };
    w.notes = [];
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (at) { w.notes.push(this.frequency.value); start.call(this, at); };
  });
  const notes = () => page.evaluate(() => (window as unknown as { notes: number[] }).notes.splice(0));
  const add = async (no: string) => {
    await page.goto('/?s=add');
    await page.getByLabel('Cheque number').fill(no);
    await pickDate(page, '29 Dec');
    await pickDealer(page, 'Perera Stores');
    await type(page, ['5', '000']);
    await page.getByRole('button', { name: 'Save cheque' }).tap();
    await notes();
    await page.getByRole('button', { name: 'Yes, save' }).tap();
    await expect(page.locator('.toast')).toContainText(`Cheque ${no} saved`);
    return notes();
  };
  expect(await add('004510')).toEqual([720, 523, 659, 784, 1047]);
  await page.getByRole('button', { name: 'Profile' }).tap();
  await page.getByRole('button', { name: 'Settings' }).tap();
  await page.getByRole('switch', { name: /Button taps/ }).tap();
  await notes();
  expect(await add('004511')).toEqual([523, 659, 784, 1047]);
  await page.goto('/?s=settings');
  await expect(page.getByRole('switch', { name: /Button taps/ })).toHaveAttribute('aria-checked', 'false');
  await page.getByRole('switch', { name: /Saved, paid/ }).tap();
  expect(await add('004512')).toEqual([]);
});
test('light by default; dark is chosen in Settings and stays, with no white flash', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/?s=settings');
  const paper = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--paper').trim().toLowerCase());
  expect(await paper()).toBe('#fff');
  await page.getByRole('button', { name: 'Dark' }).tap();
  expect(await paper()).toBe('#2d2e31');
  // The page alone, before any of the app's code runs, is already dark.
  await page.route('**/_next/static/**/*.js', (r) => r.abort());
  await page.goto('/', { waitUntil: 'commit' });
  await expect.poll(paper).toBe('#2d2e31');
  await page.unroute('**/_next/static/**/*.js');
  await page.goto('/?s=settings');
  await page.getByRole('button', { name: 'Light' }).tap();
  expect(await paper()).toBe('#fff');
});
test('the opening screen shows moving bars until the diary is ready', async ({ browser }) => {
  // A first visit: nothing kept on the phone yet.
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  let release = () => {};
  const held = new Promise<void>((r) => { release = r; });
  await page.route('**/_next/static/**/*.js', async (r) => { await held; await r.continue(); });
  await page.goto('http://127.0.0.1:4311/', { waitUntil: 'commit' });
  const bars = page.locator('.loading-bar');
  await expect(bars).toHaveCount(4);
  await expect(page.getByRole('status')).toHaveText('Opening the diary');
  const height = () => bars.first().evaluate((e) => e.getBoundingClientRect().height);
  await expect.poll(height, { intervals: [40] }).toBeGreaterThan(40);
  await page.screenshot({ path: 'test-results/opening.png' });
  await expect.poll(height, { intervals: [40] }).toBeLessThan(20);
  release();
  await expect(left(page)).toHaveText('Rs 335,000');
  await expect(bars).toHaveCount(0);
  await context.close();
});
test('with no budget the dashboard still shows every total', async ({ page }) => {
  await page.goto('/?s=add');
  await page.getByLabel('Cheque number').fill('004510');
  await pickDate(page, '31 Dec');
  await pickDealer(page, 'Perera Stores');
  await type(page, ['5', '000']);
  await page.getByRole('button', { name: 'Save cheque' }).tap();
  await page.getByRole('button', { name: 'Yes, save' }).tap();
  await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('cheque-diary-practice') ?? '{}') as { budgets: object };
    localStorage.setItem('cheque-diary-practice', JSON.stringify({ ...d, budgets: {} }));
  });
  await page.reload();
  await expect(page.getByTestId('given')).toHaveText('Rs 1,670,000');
  await expect(page.getByRole('button', { name: 'Set December budget' })).toBeVisible();
  const totals = page.getByRole('region', { name: 'Totals' });
  await expect(totals.locator('.flow').nth(0)).toContainText('Rs 1,670,000');
  await expect(totals.locator('.flow').nth(0)).toContainText('10 cheques');
  await expect(totals.locator('.flow').nth(1)).toContainText('Rs 835,000');
  await expect(totals.locator('.flow').nth(2)).toContainText('Rs 1,460,000');
  await expect(totals.locator('.flow').nth(3)).toContainText('This month is 14% less');
  await expect(totals.getByRole('group').getByRole('button')).toHaveCount(6);
  await page.screenshot({ path: 'test-results/no-budget.png', fullPage: true });
  await page.getByRole('button', { name: 'Months', exact: true }).tap();
  await expect(page.getByText(/ over$/)).toHaveCount(0);
  await expect(page.getByText('Gave 16.7 lakhs', { exact: true })).toBeVisible();
});
test('notifications: counted until opened, and a cheque can be ticked from there', async ({ page }) => {
  const bell = page.getByRole('button', { name: /^Notifications \d/ });
  await expect(bell).toHaveAccessibleName('Notifications 6');
  await bell.tap();
  const news = page.locator('.news');
  await expect(news).toHaveCount(6);
  await expect(news.first()).toContainText('Nimal Traders');
  await expect(news.first()).toContainText('Dated 18 Dec. Waiting 7 days');
  await expect(news.nth(2)).toContainText('Due tomorrow');
  await expect(page.locator('.fresh')).toHaveCount(6);
  await page.getByRole('button', { name: 'Back' }).tap();
  await expect(bell).toHaveAccessibleName('Notifications 0');
  await bell.tap();
  await expect(page.locator('.fresh')).toHaveCount(0);
  await tapPaid(page, '004502');
  await page.getByRole('button', { name: 'Yes, mark paid' }).tap();
  await expect(news).toHaveCount(5);
});
test('Cheques opens on All; calendar amounts are coloured by what they need', async ({ page }) => {
  await page.getByRole('button', { name: 'Cheques', exact: true }).tap();
  await expect(page.locator('.filters .on')).toHaveText('All 25');
  await expect(page.locator('article')).toHaveCount(25);
  await page.goto('/?s=calendar&d=2026-12-01');
  const amount = (day: string) => page.locator('.cd', { hasText: day }).first().locator('u').evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(await amount('18')).toBe('rgb(197, 34, 31)');
  expect(await amount('28')).toBe('rgb(251, 188, 4)');
  expect(await amount('15')).toBe('rgb(19, 115, 51)');
  await expect(page.getByRole('button', { name: 'Fri 18 Dec, Rs 185,000, Waiting' })).toHaveCount(1);
  await page.goto('/?s=calendar&d=2027-01-05');
  expect(await amount('12')).toBe('rgb(25, 103, 210)');
});
test('change a saved cheque', async ({ page }) => {
  await page.locator('.cb').filter({ hasText: 'Nimal Traders' }).first().tap();
  await page.getByRole('button', { name: 'Change dealer, amount or date' }).tap();
  await expect(page.getByTestId('amount')).toHaveText('Rs 185,000');
  await type(page, ['Delete', 'Delete', 'Delete', 'Delete', '0', '000']);
  await page.getByRole('button', { name: 'Save changes' }).tap();
  await page.getByRole('button', { name: 'Yes, save' }).tap();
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
  await page.getByRole('button', { name: /^Dealer/ }).tap();
  await page.getByRole('button', { name: 'New dealer' }).tap();
  await page.getByLabel('Name').fill('<img src=x onerror=alert(1)>');
  await page.getByRole('button', { name: 'Add dealer' }).tap();
  await expect(page.getByRole('button', { name: /^Dealer/ }).filter({ hasText: '<img' })).toBeVisible();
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
  await page.getByRole('button', { name: /^Dealer/ }).tap();
  await expect(page.getByRole('dialog').getByText('Nimal Traders')).toBeVisible();
  await expect(page.getByRole('dialog').getByText('Hameed and Sons')).toHaveCount(0);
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
    for (const s of ['', '?s=add', '?s=cheques', '?s=calendar&d=2026-12-28', '?s=months', '?s=dealer&id=l', '?s=alerts', '?s=profile', '?s=settings', '?s=canteen']) {
      await page.goto(`/${s}`);
      const box = page.locator('.scr');
      await expect(box).toBeVisible();
      expect(await box.evaluate((e) => e.scrollWidth - e.clientWidth), s).toBeLessThanOrEqual(0);
      if (s === '?s=add') expect(await box.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(0);
      if (w !== 390 || h !== 844) continue;
      const shot = (x: string) => page.screenshot({ path: `test-results/${x}-${s.match(/s=(\w+)/)?.[1] ?? 'home'}.png` });
      await shot('screen');
      await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
      await shot('dark');
    }
  });
}

test('a new notification pops up once, opens the list, and stays in Earlier when it is over', async ({ page }) => {
  const pop = page.locator('.pop');
  await expect(pop).toContainText('6 new notifications');
  await expect(pop).toContainText('Nimal Traders: Dated 18 Dec. Waiting 7 days');
  await page.screenshot({ path: 'test-results/pop.png' });
  await page.reload();
  await expect(left(page)).toBeVisible();
  await page.waitForTimeout(2200);
  await expect(pop).toHaveCount(0); // shown already
  await expect(page.getByRole('button', { name: 'Notifications 6' })).toBeVisible(); // but not read
  await page.evaluate(() => localStorage.removeItem('cheque-diary-popped'));
  await page.reload();
  await pop.locator('.popgo').tap();
  await expect(page.getByRole('heading', { name: 'Notifications' })).toBeVisible();
  await expect(pop).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Earlier' })).toHaveCount(0);
  await tapPaid(page, '004502');
  await page.getByRole('button', { name: 'Yes, mark paid' }).tap();
  await expect(page.getByRole('heading', { name: 'Earlier' })).toBeVisible();
  await expect(page.locator('.line', { hasText: 'Had waited 7 days' })).toContainText('Nimal Traders, Rs 185,000');
  await page.locator('.toast').waitFor({ state: 'detached', timeout: 12_000 });
  await page.screenshot({ path: 'test-results/earlier.png', fullPage: true });
});
test('a pop-up can be closed, and never covers a cheque being typed', async ({ page }) => {
  await page.getByRole('button', { name: 'Add a cheque' }).tap();
  await page.waitForTimeout(2200);
  await expect(page.locator('.pop')).toHaveCount(0);
  await page.goBack();
  await expect(page.locator('.pop')).toBeVisible();
  await page.locator('.pop').getByRole('button', { name: 'Close' }).tap();
  await expect(page.locator('.pop')).toHaveCount(0);
});
