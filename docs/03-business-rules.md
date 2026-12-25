# 3. Business rules

The code is `starter/src/domain/cheques.ts`, with 16 passing tests beside it. This page explains it. Change both together.

## Stored status and shown state

Only four statuses are stored: `given`, `paid`, `returned`, `cancelled`. Everything else is worked out from today's date.

| Shown | When |
|---|---|
| Waiting | `given` and the date has passed |
| Today | `given`, dated today |
| Soon | `given`, dated in the next 1 to 6 days |
| Coming | `given`, dated 7 or more days ahead |
| Expired | `given`, more than six months past its date |
| Paid, Returned, Cancelled | As stored |

## Rules

**R1. Which month.** A cheque belongs to the month printed on it, not the day it was handed over or cashed.

**R2. What uses the budget.** `given` and `paid` do. `returned` and `cancelled` do not.

**R3. Left** = budget minus everything given for that month, never below zero. **Over** is the amount above the budget.

**R4. Ticking does not change what is left.** The money was already counted. It only moves from "to pay" to "paid".

**R5. No budget set for a month:** use the latest earlier month's budget, so changing one month never rewrites the past. Months before the first budget use the first one.

**R6. Budget level.** Below 80% used is green, 80% to 100% is orange, above 100% is red. Exactly 100% is not over.

**R7. Over budget never blocks.** Offer the first of the next three months that can hold the whole amount, dated on its first bank day. If none can, offer nothing.

**R8. Money to keep in the bank** = every waiting cheque plus cheques dated in the 7 days starting today. This is not the same as the budget.

**R9. Bank days.** Saturdays, Sundays and listed holidays are closed. The app shows the next open day but never changes the date he chose.

**R10. Six months.** A cheque is usable through the same day number six months later, or the last day of that month if it is shorter. After that it is shown as expired. It still uses its month's budget until he cancels it.

**R11. Cheque number.** Digits only, unique, leading zeros kept. The suggestion follows the cheque added most recently, skipping used numbers. When he starts a new book he types its first number once and the app carries on from there.

**R12. Undo and reopening.** A status change can be undone for 8 seconds. A newly saved cheque offers Change instead, because cheques are never deleted. After that, details can move a cheque back to "not cashed".

**R13. Editing.** An open cheque's dealer, amount and date can be edited. To change the number, cancel it and add a new one. A paid cheque must be reopened first.

## Worked example, today is 25 December 2026

December budget Rs 2,000,000.

| Cheques | Amount |
|---|---|
| Paid: 210,000 + 165,000 + 320,000 + 140,000 | 835,000 |
| Waiting: 185,000 (18 Dec) + 95,000 (22 Dec) | 280,000 |
| Coming: 240,000 (26) + 130,000 (28) + 180,000 (30) | 550,000 |
| **Given** | **1,665,000** |
| **Left** | **335,000** |
| **Keep in the bank** (waiting + next 7 days) | **830,000** |

- He enters 400,000 for 29 December: over by **65,000**.
- January holds 625,000 of 2,000,000, so 1,375,000 is free. The app offers 1 January.
- He ticks the 185,000 cheque: left stays **335,000**.
- The bank returns it instead: left becomes **520,000**.

## Bank holidays

`starter/src/data/bank-holidays.json` covers the rest of 2026 and all of 2027. The government can change dates, and some depend on the moon, so check it against the Central Bank's list each December. If the file has no entries for a year, show "Bank holidays for 2028 are not loaded" on the calendar. Do not guess.
