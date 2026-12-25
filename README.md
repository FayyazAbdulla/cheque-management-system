# Cheque diary

A private, iPhone-first diary for the cheques one family business gives its dealers.

## Try it

```bash
npm install
NEXT_PUBLIC_FIREBASE_PROJECT_ID= npm run dev
```

Open http://localhost:3000. The empty setting keeps it in practice mode with made-up cheques, even when `.env.local` is filled in.

Plain `npm run dev` uses `.env.local` and opens the **real** diary: sign-in works on localhost, and anything changed there changes the real cheques.

## Deployment

The live diary runs on Firebase only.

| What | Where |
|---|---|
| **Live address** | https://cheque-diary-c25eb1.firebaseapp.com |
| Firebase project | `cheque-diary-c25eb1` ([console](https://console.firebase.google.com/project/cheque-diary-c25eb1/overview)) |
| Website | Firebase Hosting, static files from `out/` |
| Database | Cloud Firestore, Mumbai (`asia-south1`). The location cannot be changed |
| Sign-in | Firebase Authentication, Google accounts only |
| Who can open it | The list of addresses in `firestore.rules` |
| Plan | Spark (free) |

`https://cheque-diary-c25eb1.web.app` opens the same site. Share the `firebaseapp.com` address, because sign-in uses it and Safari needs both to match.

**Saving to GitHub does not update the live diary.** Deploy by hand, as below. Do not import this repository into Vercel: without the Firebase settings it shows practice mode with made-up cheques.

### First time on a computer

```bash
npm install
npx firebase login
npx firebase apps:sdkconfig WEB
```

Sign in with the Google account that owns the Firebase project. Copy `.env.example` to `.env.local` and fill it in from what the last command prints. `.env.local` stays on the computer and never goes to GitHub.

### Update the website

```bash
npm run typecheck && npm run lint && npm test
npm run build
npx firebase deploy --only hosting
```

Check that `.env.local` is filled in before building. Without it, the build is practice mode and would replace the real diary's website.

### Change who can open it

Edit the address list in `firestore.rules`, then:

```bash
npm run test:rules
npx firebase deploy --only firestore:rules
```

### Go back to an earlier version

Firebase console > Hosting > Release history > choose a version > Roll back. This changes the website only, never the cheques.

More detail, including backups: `docs/05-security-and-setup.md`.

## Where things are

| Path | What |
|---|---|
| `src/domain/cheques.ts` | Every money and date rule |
| `src/components/` | Screens, slips and pop-ups |
| `src/data/` | Saving: practice mode and Firebase |
| `src/i18n/en.ts` | Every word on screen, ready to translate |
| `firestore.rules` | Who can read and change what |
| `docs/`, `design/`, `AGENTS.md` | The plan, the approved screens, and rules for coding agents |
# cheque-management-system
