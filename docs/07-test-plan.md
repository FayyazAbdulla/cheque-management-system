# 7. Test plan

## Status, 25 December 2026

| What | State |
|---|---|
| Money and date rules, `npm test` | 16 of 16 pass |
| Access rules, `npm run test:rules` | 10 of 10 pass on the emulator |
| Tapped flows, `npm run test:e2e` | 18 of 18 pass in Chrome at iPhone sizes |
| Two phones, no signal, refused save, stranger, `npm run test:e2e:synced` | Pass on the emulators, with password sign-in |
| Google sign-in, a live Firebase project, `scripts/` | **Not tested** |
| Safari and a real iPhone | **Not tested** |

## Automated

**Domain** (every change): `npm test`

**Rules** (every change to rules or data shape): `npm run test:rules`

**Flows** (Playwright with WebKit, iPhone size, against the emulators, clock fixed to 25 December 2026):

| # | Flow | Expect |
|---|---|---|
| 1 | Home, Paid?, Yes | 2 taps, PAID shown, money left unchanged |
| 2 | Undo | Cheque back in waiting |
| 3 | +, dealer, last amount, Save | 4 taps, new number used, budget updated |
| 4 | 400,000 on 29 December | Over by 65,000, one tap moves to 1 January |
| 5 | Same cheque number twice | Clear message, nothing overwritten |
| 6 | Offline: tick and add, then reconnect | Both appear on a second signed-in device |
| 7 | Unapproved account | No cheque data in any response |
| 8 | Dealer called `<img src=x onerror=alert(1)>` | Shown as text |
| 9 | Clock moves from 26 to 27 December | The 26 December cheque becomes "Waiting 1 day" |
| 10 | Budget lowered below what is given | "You are over budget by" |

Never test with his real data. Use the emulator.

## On his iPhone

- [ ] Sign in from Safari, then from the Home Screen icon
- [ ] Close and reopen: still signed in
- [ ] Mark paid, five tries: ______ seconds on average, target under 3
- [ ] New amount, five tries: ______ seconds on average, target under 10
- [ ] Reads the main amount and dates without his glasses, or with text set larger
- [ ] Usable outdoors in sunlight
- [ ] Airplane mode: tick one, turn signal on, see it on the brother's phone
- [ ] Taps with one thumb without hitting the wrong button
- [ ] Without help, answers: "How much can you still give?" and "What must you pay by Wednesday?"
