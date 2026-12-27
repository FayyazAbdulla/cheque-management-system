# 2. UI and UX specification

`design/prototype.html` is the working reference and `design/screens/` holds the pictures. Match them. If this text and the prototype differ, this text wins.

> **Changed 25 December 2026:** only the colours changed, to Google's product colours (blue, red, yellow, green on white and light grey), listed in `src/styles/tokens.css`. Shapes and layout stay exactly as in the `design/` pictures. Do not restyle them. A Profile page was added: account, budget, dealers and sign out.

## The idea

Each cheque is drawn as a small torn-off cheque: a coloured stub on the left with the date, a dotted tear line, then the dealer and amount. The stub colour tells its state from across the room. When a cheque is paid, a PAID stamp lands on it.

## Principles

1. **The answer first.** The largest thing on Home is what he can still give.
2. **Act where you see it.** The paid button is on every open cheque, on every screen. Never make him open a page to tick.
3. **Colour, icon and words together.** Never colour alone.
4. **Movement means "look here".** Only waiting cheques pulse. If everything blinks, nothing is seen.
5. **Easy to undo.** Undo is safer than asking twice.

## Colours

Full tokens are in `starter/tokens.css`.

| Meaning | Colour | Icon | Words |
|---|---|---|---|
| Brand, headers | White `#FFFFFF` | | |
| Main number, main action | Google blue `#1A73E8` | plus | |
| Waiting, over budget | Google red `#C5221F` | clock, warning | "Waiting 7 days" |
| Today and next 6 days | Google yellow `#FBBC04`, text `#A85400` | calendar | "In 3 days" |
| Later | Google blue `#1967D2` | calendar | "In 11 days" |
| Paid, within budget | Google green `#137333` | tick | "Paid 3 Dec" |
| Returned, cancelled, expired | Google grey `#5F6368` | arrow, ban | "Returned by bank" |

Budget colour: green below 80% used, orange from 80% to 100%, red above 100%.

## Type

Anek Latin, with Anek Sinhala and Anek Tamil from the same family if labels are translated. Load with `next/font`. Main amount 44px, screen titles 24px, cheque amounts 20px, body 16px, smallest 13px (calendar amounts only). Use tabular numbers.

## Layout

- Design size 390 x 844. Must work from 375 x 667 to 430 x 932, and in Safari with its toolbars showing (about 390 x 664).
- Respect `env(safe-area-inset-*)`.
- Touch targets at least 44px. The paid button is 54px in a 68px column.
- Bottom bar: Home, Cheques, **+**, Calendar, Months. The + is 68px, reachable by thumb.
- On short screens the dealer chips become one sliding row so Save always stays visible.
- On a computer, centre the phone layout at up to 480px wide.

## Tap budget

| Job | Taps from Home |
|---|---|
| Mark paid | 2 |
| Undo a tick | 1 |
| Add, same amount as last time | 4: +, dealer, last amount, Save |
| Add, new amount | 3 plus the digits. The `000` key saves three |
| Fix an over-budget cheque | 1 |
| Change the budget | 3 |
| See one day | 1 |

## Screens

### Sign in (`01-sign-in`)
Google button, password link below it, one line of explanation. Any other account sees: "This Google account cannot open the diary. Use an approved account." plus "Use another account".

### Home (`02-home`)
From top to bottom:
1. Month, budget button, alerts button with a count.
2. "You can still give" and the amount. Over budget: "You are over budget by", in pink.
3. Bar: paid, to pay, and empty space for what is left. Labels underneath.
4. Moving ticker. Each waiting cheque, then money to keep in the bank, then the next cheque. Red when something is waiting, green when nothing is. Tapping it opens Alerts.
5. **Waiting to be cashed**, oldest first.
6. **Next 7 days**, starting today. Bar height shows amount. Striped days mean the bank is closed. Tap a day to open it in Calendar.
7. **Totals**, with or without a budget: given this month, paid, still to be cashed, last month, and six months as bars.
8. **Coming up**, the next five.

With no budget the top shows the total given this month and a "Set budget" button.

### Settings
Opened from Profile. Light (default) or dark, the sound switches and the morning email. Kept in the database for each person, never in local storage. Until they arrive the opening screen is light.

### Mark paid (`03-confirm-paid`, `04-paid-done`)
- Tap 1 on "Paid?" opens a sheet within 200ms showing dealer, amount, number and date.
- Paid date is Today, with Yesterday and the day before one tap away.
- Tap 2 on "Yes, mark paid" closes the sheet at once, shows the PAID stamp and Undo for 8 seconds. Do not wait for the network.
- The big button sits in the same thumb area each time.

### New cheque (`05`, `06`, `07`)
One screen, no steps. Everything starts empty, and nothing is guessed. The pictures 05 to 07 show the older form.
1. Live budget line for the month of the chosen date. It updates on every key.
2. Cheque number, typed and required.
3. Cheque date: opens a month calendar, one tap on a day. Closed bank days are striped. A note appears on the form if the bank is closed that day.
4. Dealer: opens a list with a search, the four used most, then A to Z. A name that is not found can be added there.
5. Amount, with its value in lakhs above it. "Last time" fills in the previous amount.
6. Number pad with `000`.
7. Save. The button says what is missing: "Choose a dealer", "Enter the amount". Then one question, "Save this cheque?", with the details to check.

Over budget: the line turns red and flashes three times, then stays solid. It shows "December is over by Rs 65,000". Save becomes "Save anyway".

### Cheques (`08`), Details (`09`)
Chips with counts: All (open first), Waiting, Coming, Paid. Search looks across all cheques. Tapping a cheque opens details: mark paid, all cheques to this dealer, edit, bank returned it, cancel. Returned and cancelled also offer Undo.

### Calendar (`10`), Months (`11`), Dealer (`12`)
Calendar shows each day's total and the chosen day's cheques below. The amount is red when waiting, yellow within 7 days, blue later, green when paid; a mixed day takes the most urgent. Months shows a bar per month with a black line at the budget. Dealer shows what is still open and the full history.

### Notifications (`13`, was Alerts)
Made by the app from the cheques and budgets (`notices` in the domain), most urgent first: over budget, waiting, due today, due tomorrow, too old, 80% used, due within 7 days, no budget. The bell counts the ones this person has not opened, on any phone. New ones pop up once at the top for 8 seconds, never over a sheet or a cheque being typed; a tap opens this page. Ones that are over are listed under Earlier, the newest 20. A waiting cheque is announced again every week. Each cheque has its "Paid?" button. Then money to keep in the bank. The green "Bank message matched" card in the picture belongs to phase 6. Leave it out before then.

### Budget (`14`)
Plus and minus one lakh, four quick amounts, and type an exact amount. A row of months on top: this month and the next eleven. Shows what is already given so the effect is clear before saving. For past months, open the same sheet from Months.

## Motion

| Thing | Motion |
|---|---|
| Ticker | Slides left, 22 seconds a loop |
| Waiting "Paid?" ring | Pulse, 1.4 seconds |
| Over-budget line | 3 flashes, then still |
| Sheet | Slides up, 160ms |
| PAID stamp | Lands, 220ms |

With Reduce Motion on, all of it stops and the ticker becomes a still line.

## Sound

A short tick on every button, two rising notes when something is saved or paid, two low notes when a save is refused. A new cheque that goes in has its own four-note tune. Settings has two switches, button taps and results, kept with the person's account. The code is `src/components/sound.ts`.

## Wording

Plain and short, in his words. Keep all text in `src/i18n/en.ts` so it can be translated.

| Use | Not |
|---|---|
| Waiting to be cashed | Outstanding, uncleared |
| You can still give | Remaining allocation |
| Mark paid | Settle, reconcile |
| Bank returned it | Dishonoured |

Amounts: `Rs 240,000`. Lakhs as a helper: `2.4 lakhs`. In tight spots only: `2.4L`, `95k`.

## Empty and problem states

| When | Show |
|---|---|
| First use | "Set this month's budget" with the budget sheet, then "Add your first cheque" |
| Nothing waiting | "Nothing waiting. Every past cheque is ticked." |
| No signal | Thin line: "No signal. Changes are saved on this phone." |
| Save refused | "Not saved. Check the signal and try again." Keep what he typed |
| Number already used | "Cheque 004510 is already in the diary", with a link to it |

## Accessibility

Text contrast at least 4.5:1. Every icon button has a label. The sheet traps focus and closes with Escape. Page zoom is never disabled.
