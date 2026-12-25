# 6. Build plan

One phase at a time. A phase is finished only when its checks pass and the report shows the proof.

## Phase 0: Skeleton

**Build:** Next.js app with TypeScript strict and static export. Copy `starter/` into place. Add `package.json` scripts for every check in `AGENTS.md`. Font, tokens, bottom bar, empty screens, `.gitignore`.

**Done when**
- [ ] Typecheck, lint, tests and build pass, with 16 domain tests
- [ ] `out/` opens from a plain file server
- [ ] The five main tabs open at 390 x 844 with no sideways scroll

## Phase 1: Lock the door

**Build:** Firebase setup, sign-in, "not on the family list" screen, rules, `add-member.ts`, first deploy with no data.

**Done when**
- [ ] `npm run test:rules` passes. 9 of 9 pass on the local emulator
- [ ] An unapproved Google account sees nothing
- [ ] Sign-in works on a real iPhone, in Safari and from the Home Screen icon
- [ ] `grep -r firebase-admin src` finds nothing

## Phase 2: Add a cheque and see the budget

**Build:** `useDiary`, month budget sheet, New cheque screen, Home header and bar, over-budget warning with the "use next month" button.

**Done when**
- [ ] The worked example in `03-business-rules.md`, entered as test data, shows 335,000 left
- [ ] 400,000 on 29 December shows "over by Rs 65,000", and one tap moves it to 1 January
- [ ] Known dealer, last amount: 4 taps from Home
- [ ] Save works in airplane mode and syncs afterwards
- [ ] A repeated cheque number is refused with a clear message

## Phase 3: Two-tap paid

**Build:** cheque slip, confirm sheet, PAID stamp, Undo, waiting list, next 7 days, coming up, ticker.

**Done when**
- [ ] Marking paid is exactly 2 taps and the screen updates without waiting for the network
- [ ] Undo puts back the exact earlier state
- [ ] Money left does not change when ticking
- [ ] Home matches `design/screens/02-home.png`
- [ ] Reduce Motion stops all movement

**Give it to him here.** Let him use it for a week beside his paper diary before going on. What he struggles with matters more than phases 4 and 5.

## Phase 4: Look back and ahead

**Build:** Cheques with search, details, edit, returned, cancelled, Calendar, Months, Dealer, Alerts without the bank card.

**Done when**
- [ ] Search finds by dealer, amount with or without commas, and number
- [ ] Returned and cancelled give the budget back
- [ ] December 25, 26 and 27, 2026 show as bank closed
- [ ] Past months show correctly against their own budgets

## Phase 5: Ready for daily use

**Build:** Home Screen icon, no-signal line, first-use steps, backup script, labels in his language if wanted.

**Done when**
- [ ] The iPhone checklist in `07-test-plan.md` is complete on his phone
- [ ] A backup is made and its cheque count matches the app
- [ ] The security checklist in `05-security-and-setup.md` is complete
- [ ] Paper diary and app totals match for one full month

## Phase 6: Bank message matching, optional

Only after reading `08-later-ideas.md` and seeing a real message from his bank. It needs a server function and possibly a paid plan, so ask first.
