# 1. Product blueprint

## The problem

He gives cheques to wholesale dealers without knowing how much of the month's budget is already used. Some are cashed days after their date, so money he thinks is free is not. He finds out when he is struggling to pay.

## Who uses it

| Person | Needs |
|---|---|
| Father, main user | See what is left, add a cheque, tick a cheque. Large text, few taps |
| Brother, helper | The same diary on his own phone, with his own approved account |

## What success looks like

| Measure | Target | How to check |
|---|---|---|
| Mark a cheque paid | 2 taps, under 3 seconds | Time 5 tries on his iPhone |
| Add a cheque to a known dealer, same amount as last time | 4 taps from Home | Count |
| Add a cheque with a new amount | Under 10 seconds | Time 5 tries |
| Know what is left this month | Visible on opening, no scrolling | Look |
| Give a cheque over budget without knowing | Never | The warning shows before Save |
| A stranger with the link sees data | Never | Rules tests |

Adding a new amount cannot honestly be done in 2 to 3 seconds, because the digits still have to be typed. Everything around the digits is filled in for him: cheque number, usual credit days, last amount.

## The cheque's life

```
            date arrives         dealer deposits it, bank pays
 GIVEN  ->  still GIVEN     ->   he taps "Paid?"  ->  PAID
              shown as WAITING
   |
   +-> RETURNED by the bank      +-> CANCELLED by him
```

Example: a cheque dated 26 December is deposited on 30 December. From the 27th it shows in red as "Waiting 1 day", then 2, then 3, and pulses gently. On the 30th he gets the bank's message, opens the app and taps twice. The cheque belongs to December's budget throughout.

**What tells him it was cashed?** The app cannot see his bank account. In version 1 the signal is the bank's own SMS or app notification, so transaction alerts must be turned on at his bank. `docs/08-later-ideas.md` describes how that message could tick the cheque almost by itself.

## Version 1 features

**Must have**
- Sign-in for approved Google accounts only
- Monthly budget, changeable any time, different for each month
- Home: money left, paid and to-pay bar, alert ticker, waiting cheques, next 7 days
- Fast entry with a live budget check and an "over by" warning
- One-tap move to the next month with room
- Two-tap paid tick, with Undo for 8 seconds
- Waiting, coming, paid and all lists, with search by dealer, amount or number
- Calendar with daily totals
- Past and future months against their budgets
- Returned and cancelled cheques

**Added after thinking it through**
- **Money to keep in the bank:** waiting cheques plus the next 7 days. "Budget left" and "cash needed now" are different numbers, and mixing them up is how the struggle starts.
- **Bank closed days:** 26 December 2026 is a Saturday, so that cheque cannot be cashed before Monday the 28th. Weekends, Poya days and bank holidays are marked.
- **Automatic next cheque number**, and the same number can never be saved twice.
- **Usual credit days and last amount** remembered for each dealer.
- **Six-month limit:** a cheque older than six months moves out of "waiting" and is shown as expired.
- **Who changed it:** each cheque keeps who last updated it.
- **Works with weak signal:** a tick shows at once and syncs later.
- **Monthly backup file**, so the diary is never locked inside one service.

**Not in version 1**
Other customers, roles, invoices, stock, cheques received, several businesses, a native app, push notifications, photo of the cheque.

## Questions to settle with him

Defaults are already built in, so nothing blocks the start.

| Question | Default used | Changes |
|---|---|---|
| Does the budget count by the date on the cheque or the day he hands it over? | Date on the cheque | Every monthly total. **Confirm this one first** |
| English, Sinhala or Tamil labels? | English | Wording file only |
| One bank account or several? | One | Would add an account choice |
| Does his bank's message include the cheque number? | Not known | Whether phase 6 is worth it |
| Does he write several cheques to one dealer at once? | No | Would add a "repeat monthly" option |
