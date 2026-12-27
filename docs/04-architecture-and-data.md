# 4. Architecture and data

## Shape

```
 iPhone (Safari or Home Screen icon)
   Next.js app, exported as static files
   |  src/domain      money and date rules, no Firebase
   |  src/data        reads and writes
   |  phone cache     opens and saves with weak signal
   v
 Firebase, free Spark plan
   Hosting            serves the files. No data in them
   Authentication     Google, plus password as a fallback
   Firestore          the data, locked by firestore.rules

 Developer's computer only
   scripts/ with the Admin SDK: back up
```

## Why there is no server, and where Firebase Admin fits

The original idea was Next.js with Firebase Admin. This plan keeps both but puts Admin in `scripts/` only.

| | Admin SDK behind a server | Client SDK with rules (chosen) |
|---|---|---|
| Tapping "Yes, mark paid" | Waits for a server round trip | Shows at once, syncs after |
| Weak signal | Fails | Saved on the phone, sent later |
| Protection | Admin skips the rules, so every route needs its own check | One rules file guards everything |
| Hosting | Needs a server | Static files, free |

Phase 6 may add one small server function. That is the first point where Admin belongs online.

## Stack

| Part | Choice |
|---|---|
| Framework | Next.js 16, App Router, `output: 'export'`. Use the newest patched 16.x |
| Language | TypeScript, `strict` and `noUncheckedIndexedAccess` |
| Styling | Tailwind or CSS modules, fed by `tokens.css` |
| Data | `firebase` web SDK with `persistentLocalCache` |
| Icons | `lucide-react` |
| Tests | Node test runner for the domain, Firestore emulator for rules, Playwright for flows |

Static export has no request-time server features and no unknown dynamic routes. Use `/dealer?id=...`, not `/dealer/[id]`.

## Folders

```
src/
  app/            layout, page (Home), add, cheques, calendar, months, dealer, alerts, sign-in
  components/     ChequeSlip, PaidSheet, BudgetBar, Ticker, WeekStrip, NumberPad, BottomBar, Toast
  domain/         cheques.ts and its test   (copied from starter)
  data/           firebase.ts, useDiary.ts, actions.ts, bank-holidays.json
  i18n/           en.ts
  styles/         tokens.css
scripts/          backup.ts
tests/            firestore.rules.test.mjs, e2e/
firestore.rules   firebase.json
```

Components may import `domain` and `data`. `domain` imports nothing from the app.

The app is one page. Screens are `/?s=cheques`, `/?s=add` and so on, so moving between them never waits for the network. `public/sw.js` keeps the app's own files so it opens with no signal.

With no Firebase project in `.env.local` the app runs in **practice mode** (`src/data/practice-store.ts`): made-up cheques, date fixed at 25 December 2026.

## Data model

**`cheques/{chequeNo}`**: the document id is the cheque number, which makes duplicates impossible.

| Field | Type | Note |
|---|---|---|
| `chequeNo` | string | `"004510"`, same as the id |
| `dealerId` | string | |
| `dealerName` | string | Copied so lists need no second read |
| `amountCents` | integer | 24000000 is Rs 240,000 |
| `chequeDate` | string | `"2026-12-26"` |
| `status` | string | `given`, `paid`, `returned`, `cancelled` |
| `paidOn` | string or null | Set only when paid |
| `note` | string, optional | Up to 200 characters |
| `createdAt`, `updatedAt` | server time | |
| `createdBy`, `updatedBy` | user id | |

**`dealers/{id}`**: `name`, `creditDays`, `lastAmountCents`, `hidden`, `updatedAt`

**`budgets/{YYYY-MM}`**: `budgetCents`, `updatedAt`, `updatedBy`

**`people/{user id}`**: one person's own choices: `theme`, `soundButtons`, `soundResults`, `emails`, `seen` (notifications opened), `popped` (notifications that popped up), `updatedAt`. Only that person can read it. Nothing of it is in local storage. The diary waits up to 2 seconds for it when opening, then opens without it. With no signal it comes from Firestore's own offline copy, like the cheques, which sign-out clears.

**`notifications/{kind:cheque:date}`**: what was announced: `kind`, `chequeId`, `month`, `days`, `createdAt`, `createdBy`. Shared, made once by whichever phone is first, never changed. No amounts, because those are always worked out from the cheques. What needs attention now still comes from `notices` in the domain, not from here.

**`settings/app`**: reserved for later. The app does not use it yet

**`canteen/analytics`**: `owed`, `notPaid`, `people` (number, name, department, balance, and the canteen's own Paid mark for this month), `entries` (every credit and payment of the last day), `depts` (name, people, owed), `days` (last 14), `months` (last year and this year), `years`, `updatedAt`, `updatedBy`. Whole rupees.

The canteen system has no open API, but its report screens fetch small pages while someone is signed in: `filter_table3.php` (month), `filter_table4.php` (year) and `filter_table6.php` (date range). The bookmark (`src/domain/canteen-bookmark.ts`) runs inside the canteen system, reads those and the department pages with GET only, and passes totals to the diary after the `#` in the address. Nothing is saved until a tap. Customers' names and balances are passed on, never phone numbers or passwords. The warning points are worked out in `src/domain/canteen.ts` and only state facts in the figures, and these figures never touch the cheque budget. `src/domain/canteen.ts` checks every field on the way in and again when read. If the canteen's pages or labels change, the bookmark must change too, and be dragged to the bookmarks bar again.

Who may open the diary is one list of addresses in `firestore.rules`. It is not stored in the database.

If he later uses a second bank account whose numbers can overlap, the id must become `account-number`. Do not build that now.

## Reading

`useDiary()` is one hook, mounted once after sign-in:

1. Live listener: `status == 'given'`. Every open cheque, however old.
2. Live listener: `chequeDate >=` the first day of the month six months ago.
3. Live listeners: `dealers`, `budgets`.

Merge 1 and 2 by id. All totals come from the domain functions in memory. Older months load once when opened. Neither query needs a composite index.

At an assumed 30 cheques a month this is a few hundred documents per fresh load, against a free limit of 50,000 reads and 20,000 writes a day.

## Saving fast

```ts
// data/actions.ts, the pattern for every change
export function markPaid(c: Cheque, paidOn: string, uid: string, onRefused: (e: unknown) => void) {
  // Do not await before updating the screen. The local listener fires at once.
  updateDoc(doc(db, 'cheques', c.id), {
    status: 'paid', paidOn, updatedAt: serverTimestamp(), updatedBy: uid,
  }).catch(onRefused); // Firestore rolls the screen back; show "Not saved"
  return () => reopen(c, uid, onRefused); // for Undo
}
```

- With no signal, the promise simply stays pending. Never show a spinner that waits for it.
- Saving a cheque and updating the dealer's last amount go in one `writeBatch`.
- Before creating, check the loaded cheques for the number. The rules are the final guard.
- If both people edit the same cheque at once, the last save wins. That is acceptable for two people, and `updatedBy` shows who.

## Dates

- `todayInColombo()` is the only source of "today". Recalculate when the app returns to the front and at midnight.
- Dates sort and compare as plain strings.
- The date picker already returns `YYYY-MM-DD`. Store it unchanged.

## Home Screen icon

Add a web manifest, a 180px Apple touch icon, `display: standalone` and theme colour `#1B2A78`. An icon opened from the Home Screen may keep its own sign-in, separate from Safari, so expect to sign in once there.
