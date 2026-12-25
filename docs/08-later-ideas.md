# 8. Later ideas

Do not build these unless asked. They are ordered by how much they would help him.

## 1. Tick from the bank's message

**Goal:** the bank's SMS arrives, the app already knows which cheque it is, and he taps once.

iPhone's Shortcuts app can run an automation when a message arrives from a chosen sender or with chosen words, and it can send text to a web address.

```
Bank SMS -> iPhone Shortcut -> small server function -> finds the cheque
         -> app shows "Cheque 004502 was cashed. Yes, mark paid"
```

**Check first, before writing code**
1. Get two or three real messages from his bank. Do they include the cheque number? If only the amount, two equal cheques cannot be told apart.
2. Set up a Shortcut on his iPhone that only shows a notice. Confirm it runs on its own with the phone locked.
3. Does his bank send an SMS, or only an app notification? Shortcuts needs a message.

**Rules**
- It suggests and never ticks by itself. A fake SMS must not be able to mark a cheque paid.
- Match by number **and** amount. If only one matches, show both facts and ask.
- The address needs a long secret key, a rate limit, and a check of the message shape.
- Keep only number, amount and time. Never store the message: it may show his balance.
- It needs a server function, which on Firebase needs the pay-as-you-go plan.

**Without any server:** a "Paste bank message" button. He copies the SMS, taps paste, and the app finds the cheque. Try this first.

## 2. Reminder when the app is closed

He says he will open the website every day, so version 1 has none. The cheapest useful version is a repeating Shortcut or iPhone reminder at 8 in the morning that opens the diary. Web push on iPhone needs the Home Screen icon, his permission and a server.

## 3. Morning summary for WhatsApp

A button that writes "Today: 1 cheque, Rs 130,000. Waiting: 2, Rs 280,000. Keep Rs 830,000 in the bank" ready to share.

## 4. Real bank balance

He types today's balance and the app says "Short by Rs 90,000 on Monday". This is the strongest protection against a returned cheque, but it only works if he updates the balance.

## 5. Several cheques at once

One bill split into three monthly cheques: amount, count and first date, with all three months checked against their budgets.

## 6. Month report

A printable page or CSV per month for the accountant.

## 7. Cheques he receives

The same slips for money coming in, so he sees both sides. This doubles the app. Start only after a few months of daily use.

## 8. Photo of the cheque

Useful in disputes, but new Firebase storage needs a paid plan and photos hold signatures and account numbers. Leave it out unless he asks.
