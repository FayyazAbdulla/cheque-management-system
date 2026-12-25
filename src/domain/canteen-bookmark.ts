/**
 * The bookmark. It runs on any page of the canteen system while the person is signed in there, and asks for the
 * same report pages the system's own screens use. It only reads (GET). It keeps totals, each customer's
 * name and balance, and today's entries. It never keeps phone numbers and never looks at a password. It must stay self-contained: it is turned into text for the bookmark.
 */
async function collect(diary: string) {
  // Opened first, because browsers allow a new tab only at the moment of the click.
  const tab = window.open('', '_blank');
  if (!tab) { window.alert('Allow pop-ups for this site, then click the bookmark again.'); return; }
  tab.document.title = 'Collecting';
  tab.document.body.textContent = 'Collecting the canteen totals. This takes about 15 seconds. Keep this tab open.';
  try {
    const page = async (path: string) => {
      const r = await fetch(path, { credentials: 'same-origin' });
      if (!r.ok) throw new Error(path);
      return new DOMParser().parseFromString(await r.text(), 'text/html');
    };
    const num = (s: string | null | undefined) => {
      const m = /-?\d[\d,]*(\.\d+)?/.exec(s ?? '');
      if (!m) throw new Error('number');
      return Math.round(Number(m[0].replace(/,/g, '')));
    };
    // Four at a time, to be gentle with the canteen's server.
    const all = async <A, B>(list: A[], f: (a: A) => Promise<B>) => {
      const out: B[] = [];
      for (let i = 0; i < list.length; i += 4) out.push(...(await Promise.all(list.slice(i, i + 4).map(f))));
      return out;
    };
    const totals = async (path: string) => {
      const r = await fetch(path, { credentials: 'same-origin' });
      if (!r.ok) throw new Error(path);
      const d = new DOMParser().parseFromString(`<table>${await r.text()}</table>`, 'text/html');
      const get = (label: string) => {
        const row = Array.from(d.querySelectorAll('tr')).find((x) => (x.children[0]?.textContent ?? '').trim().startsWith(label));
        if (!row) throw new Error(label);
        const cell = row.children[1]?.textContent ?? '';
        return /\d/.test(cell) ? num(cell) : 0; // blank means nothing that day
      };
      return { credit: get('Total Credit'), paid: get('Total Payback') };
    };
    const clean = (s: string | null | undefined) => (s ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
    const two = (n: number) => String(n).padStart(2, '0');
    const now = new Date(Date.now() + 5.5 * 3_600_000); // Sri Lanka
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth() + 1;

    const main = await page('Department.php');
    const box = Array.from(main.querySelectorAll('input[type=number]')).find((x) => (x.previousSibling?.textContent ?? '').trim() === 'Total Credit');
    if (!box) throw new Error('signed out');
    const owed = num(box.getAttribute('value'));
    const notPaid = num(main.querySelector('a[href="Dailypaybackrep.php"] b')?.textContent);
    const found = await all(Array.from(main.querySelectorAll('a[href^="subdept.php"]')), async (a) => {
      const d = await page(a.getAttribute('href') ?? '');
      const dept = clean(a.textContent);
      const people = Array.from(d.querySelectorAll('table tr')).filter((r) => r.children.length >= 4 && r.querySelector('td'))
        .map((r) => ({ id: clean(r.children[1]?.textContent), name: clean(r.children[0]?.textContent) || '?', dept, owed: num(r.children[3]?.textContent) }));
      return { name: dept, people };
    });
    const depts = found.map((d) => ({ name: d.name, people: d.people.length, owed: d.people.reduce((n, p) => n + p.owed, 0) }));
    // The canteen marks each customer Paid or Not Paid for this month. A few are listed twice: one Paid is enough.
    const paid = new Set(Array.from((await page('Dailypaybackrep.php')).querySelectorAll('table tr'))
      .filter((r) => r.children.length >= 3 && clean(r.children[2]?.textContent) === 'Paid').map((r) => clean(r.children[0]?.textContent)));
    const people = found.flatMap((d) => d.people).map((p) => ({ ...p, paid: paid.has(p.id) }));
    const daily = Array.from((await page('Daily report.php')).querySelectorAll('table')).slice(0, 2);
    const entries = daily.flatMap((table, i) => Array.from(table.querySelectorAll('tr')).filter((r) => r.children.length === 4 && r.querySelector('td'))
      .map((r) => ({
        kind: i ? 'in' : 'out', id: clean(r.children[0]?.textContent), name: clean(r.children[1]?.textContent) || '?',
        time: clean(r.children[2]?.textContent), amount: num(r.children[3]?.textContent),
      })));
    const days = await all(Array.from({ length: 14 }, (_, i) => new Date(now.getTime() - (13 - i) * 86_400_000).toISOString().slice(0, 10)),
      async (day) => ({ day, ...(await totals(`filter_table6.php?start=${day}&end=${day}`)) }));
    const wanted = Array.from({ length: 12 + month }, (_, i) => ({ y: i < 12 ? year - 1 : year, m: (i % 12) + 1 }));
    const months = await all(wanted, async ({ y, m }) => ({ month: `${y}-${two(m)}`, ...(await totals(`filter_table3.php?month=${m}&year=${y}`)) }));
    const listed = Array.from((await page('Annual_report.php')).querySelectorAll('select[name=yearManufactured] option'))
      .map((o) => Number(o.getAttribute('value'))).filter((y) => y >= 2000 && y <= year);
    const years = await all(listed, async (y) => ({ year: String(y), ...(await totals(`filter_table4.php?year=${y}`)) }));
    // After the # so the figures stay in the browser and are not sent to any server.
    tab.location.href = `${diary}/?s=canteen#canteen=${encodeURIComponent(JSON.stringify({ owed, notPaid, people, entries, depts, days, months, years }))}`;
  } catch {
    tab.close();
    window.alert('The canteen totals could not be read. Sign in to the canteen system, open its Dashboard, then click the bookmark again.');
  }
}

export const bookmarkFor = (diary: string): string =>
  `javascript:${encodeURIComponent(`void (${collect.toString()})(${JSON.stringify(diary)})`)}`;
