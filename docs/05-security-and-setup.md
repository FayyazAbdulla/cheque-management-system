# 5. Security and setup

## Who can get in

| Person | Result |
|---|---|
| Has the link only | Sees the sign-in screen. No data is in the page |
| Signs in with any other Google account | "This Google account cannot open the diary". The rules refuse every read |
| An approved Google account | Full access to the one shared diary, on as many phones as they like |

The approved addresses are one list in `firestore.rules`. Everyone on it shares the same diary. To change it, edit that line, run `npm run test:rules`, then deploy the rules. Password sign-in is off.

## This project, set up 25 December 2026

Firebase project `cheque-diary-c25eb1`, database in Mumbai (`asia-south1`, permanent). Access rules are online and Google sign-in is on. Password sign-in is off. Always open the app at **https://cheque-diary-c25eb1.firebaseapp.com**: it is the same address the sign-in uses, which Safari needs, so step 5 below is not required.

The steps below are for setting up from nothing.

## Setup

1. Create a Firebase project on the Spark plan. Leave Analytics off.
2. Create the Firestore database in **production mode**. Choose the region carefully: it cannot be changed later. Mumbai or Singapore are the near ones.
3. Authentication: enable Google. Enable Email/Password only if needed.
4. Add a web app and copy its config into `.env.local`:

```
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your-project.web.app
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
```

These values are visible in any Firebase website and are not secrets. The rules are the protection.

5. Set `AUTH_DOMAIN` to the same address the app is opened on. In Google Cloud, Credentials, add `https://your-project.web.app/__/auth/handler` as an authorised redirect address. This keeps sign-in on one domain, which Safari needs.
6. Deploy rules **before** adding any real cheque:

```bash
npm run test:rules
npx firebase deploy --only firestore:rules
```

7. Build and deploy the site: `npm run build && npx firebase deploy --only hosting`
8. Sign in with an approved Google account.

## Safari sign-in

Use `signInWithPopup` started directly by the tap. Test it on a real iPhone, in Safari **and** from the Home Screen icon, before building further. If the popup fails from the icon, switch to `signInWithRedirect`, which works because step 5 puts both on one domain.

## The Admin key

The service account key opens everything and skips the rules.
- Keep it outside the repository, on one computer.
- Never send it to an AI agent or paste it in a chat.
- If it leaks, delete it in Google Cloud at once and make a new one.

## Backup

Firestore's managed exports need a paid plan, so use the script, monthly:

```bash
npx tsx scripts/backup.ts
```

It writes a JSON file for restoring and a CSV that opens in Excel. Store them somewhere private. They contain real business data.

## Losing a phone

From another device, use Google Account > Security > Your devices to sign the lost phone out, then disable and re-enable the user in Firebase Authentication. Data already cached stays on the phone, so a phone passcode matters.

## Before real data goes in

- [ ] Rules tests pass
- [ ] A Google account that is not approved sees no data
- [ ] A signed-out request to Firestore is refused
- [ ] No key, `.env.local` or backup file is in git
- [ ] First backup made and opened
- [ ] Both people have two-step verification on their Google accounts
