# AGENTS.md

Rules for every coding agent working in this repository. Read this file first, then only the docs your phase names.

## What this is

A private cheque diary for one family business in Sri Lanka. The owner gives post-dated cheques to wholesale dealers. The app tells him how much he can still give this month, what is coming in the next 7 days, and which cheques have not been cashed yet. Two people use it, on iPhones. It will never be sold or opened to the public.

## The three things that matter most

1. **The money is right.** Every total comes from `src/domain/cheques.ts`. Never write a second version of a calculation in a component.
2. **It is fast.** Marking a cheque paid is exactly two taps: the round button, then "Yes, mark paid". Never add a step, a page change or a spinner to that path.
3. **It is private.** `firestore.rules` is the lock. Hiding a screen is not security.

## Where to look

| Question | File |
|---|---|
| What are we building, and what are we not building? | `docs/01-product-blueprint.md` |
| How does it look, move and read? | `docs/02-ui-ux-spec.md`, `design/screens/`, `design/prototype.html` |
| How is a number worked out? | `docs/03-business-rules.md`, `src/domain/cheques.ts` |
| Folders, data, Firebase | `docs/04-architecture-and-data.md` |
| Sign-in, rules, setup, backup | `docs/05-security-and-setup.md` |
| What do I do next? | `docs/06-build-plan.md` |
| How do I prove it works? | `docs/07-test-plan.md` |
| How do cheques get into Google Calendar? | `docs/09-google-calendar.md` |
| Later ideas. Do not build these unless asked | `docs/08-later-ideas.md` |

If two files disagree: `03-business-rules.md` wins on numbers, `05-security-and-setup.md` wins on access, `02-ui-ux-spec.md` wins on look. Report the conflict.

## Fixed decisions

- Next.js App Router with TypeScript `strict`, exported as static files (`output: 'export'`).
- Firebase Hosting, Authentication and Firestore on the free Spark plan.
- The app uses the Firebase **client** SDK. The **Admin** SDK is used only in `scripts/`, run from a developer's computer.
- Money is integer cents. Dates are `YYYY-MM-DD` strings in Sri Lanka time.
- Totals are computed, never stored.
- Cheques are cancelled, never deleted.
- Light theme by default. Dark is chosen in Settings and lives in `tokens.css`; never write a colour in `app.css`. Icons come from `lucide-react`.

To change one of these, stop and ask the owner of the repository.

## Do not

- Add a server, API route, `proxy.ts`, Server Action, Cloud Function or paid service in phases 0 to 5. One exception, agreed by the owner: `apps-script/cheque-calendar.js`, which runs free in their own Google account (`docs/09-google-calendar.md`).
- Import `firebase-admin` anywhere under `src/`.
- Loosen `firestore.rules` to make an error go away.
- Use `new Date('YYYY-MM-DD')` or `toLocaleDateString()` for logic. Use the domain helpers.
- Use floating-point rupees.
- Block a save because the budget is exceeded. Warn, and let him decide.
- Commit `.env.local`, service account keys, real dealer names or real cheque numbers.
- Add a UI kit, state library or chart library. The bars are plain `div`s.

## How to work

1. Do one phase of `docs/06-build-plan.md` at a time, in order.
2. Before editing, read the current code and say in two or three lines what you will change.
3. Write or extend the test first for anything in `src/domain` or `firestore.rules`.
4. Run the checks below. Paste the real output in your report. If a check could not run, say so. Never report it as passed.
5. Compare each screen you touched with its picture in `design/screens/` at 390 x 844.

## Checks

```bash
npm run typecheck
npm run lint
npm test                                          # money and date rules
npm run test:rules                                # access rules, needs Java 21
npm run build
npm run build:practice && npm run test:e2e        # tapped flows, needs Chrome
npm run build:emulator && npm run test:e2e:synced # two phones, needs Java 21
```

## Report format

- **Done:** what now works, in the user's words
- **Proof:** commands run, with results
- **Not verified:** anything untested, especially on a real iPhone
- **Decisions:** anything you chose that the docs did not say

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
