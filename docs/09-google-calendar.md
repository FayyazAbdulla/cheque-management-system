# 9. Google Calendar reminders and the morning email

Every cheque that is not cashed yet is an event at 8 AM on its date, in a separate calendar called "Cheque diary". It rings at 8 AM a week before, 2 days before and on the day, and at 9 AM the day before.

## How it works

1. The diary calls the script when it opens, when it comes to the front (at most once a minute), when the signal returns, and after a save has reached the database. If it fails while the diary is open, it tries again by itself after 30 seconds, then waits twice as long each time, up to 5 minutes.
2. It sends only the signed-in person's Firebase pass, which lasts an hour. The script reads the open cheques and dealers with that pass, so `firestore.rules` decides who may use it.
3. The script makes the calendar match: adds, changes and removes only events carrying its own mark. Any doubtful answer stops it before the calendar is touched.
4. The first time another approved person opens the diary, the calendar is shared with them, to look at only.

The code is `apps-script/cheque-calendar.js`. There is no password or key in it. The link is public in the website's files, which is safe because the script does nothing without a valid pass.

## The morning email

A timer in the same script runs between 7 and 8 AM. It reads the script's own calendar, not the database, so it needs no key. It lists cheques due today, tomorrow, in 2 days and in a week, and past ones not marked paid. With nothing to list, no email goes out.

It goes to each approved person who has opened the diary since this was added, unless they switched off **Morning email** in Settings. The script notes that choice each time the diary calls it. The list is only as fresh as the last time either person opened the diary.

To switch it on, run `startEmails` once in the editor and allow the permissions. It sends one made-up email to the owner. To stop it for everyone, delete the `morning` trigger under **Triggers**.

Taking someone off the list in `firestore.rules` does not stop their emails or their view of the calendar. Also delete `email:` and their address under **Project Settings**, **Script properties**, and remove them from the calendar's sharing.

## Set up, once

Use the Google account that should own the calendar.

1. Open https://script.google.com, **New project**, and name it "Cheque calendar".
2. Delete what is in the editor, paste all of `apps-script/cheque-calendar.js`, and save.
3. Left side, next to **Services**, **Add a service**, choose **Google Calendar API**, **Add**. Keep the name `Calendar`.
4. Choose `tryIt` at the top and press **Run**. Allow the permissions. A "Test dealer" reminder appears tomorrow in the calendar "Cheque diary".
5. **Deploy**, **New deployment**, type **Web app**. Execute as **Me**. Who has access: **Anyone**. **Deploy**, and copy the Web app link, which ends in `/exec`.
6. Put the link in `.env.local` as `NEXT_PUBLIC_CALENDAR_SCRIPT_URL`, build and deploy.

The other person opens the invitation email, adds the calendar, and sets its alerts once in Google Calendar, because alerts are each person's own: Settings, Cheque diary, Event notifications, then 0 minutes, 23 hours, 2 days and 1 week.

## This project, set up 26 December 2026

The project "Cheque calendar" belongs to the first approved account. Its code is the same script squeezed onto one line, without comments, and the Calendar service was added in `appsscript.json`. The first update was compared with the diary: every open cheque was there once, on the right date. `apps-script/cheque-calendar.js` stays the copy to read and change.

## Changing the script

Paste the new code. If it needs a new permission, run a function by hand and allow it first, or the link stops working. Then **Deploy**, **Manage deployments**, edit, **New version**. The link stays the same. A new deployment would make a new link.

## Turn it off

Empty the setting, build and deploy. Then archive the deployment, and delete the "Cheque diary" calendar if it is not wanted.
