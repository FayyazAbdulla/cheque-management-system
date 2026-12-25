# 5. Security and setup

## Who can get in

| Person | Result |
|---|---|
| Has the link only | Sees the sign-in screen. No data is in the page |
| Signs in with an unknown Google account | "Not on the family list". The rules refuse every read |
| Father or brother | Full access |

Permission is a `members/{uid}` document that only the script can write.

**Recommended sign-in:** each person uses his own Google account, and both see the same diary. No password is shared, either phone can be removed alone, and each change shows who made it.

**Fallback:** one email and password account. Create it by hand in the Firebase console, use a long password, and never put it in the code, this repository or a chat. The app has no sign-up screen. If the password option is enabled, turn off new sign-ups in Authentication settings if your plan shows that option. Either way, an account without a `members` document can read nothing.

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
8. Each person signs in once and sees "not on the family list". Then approve him:

```bash
export GOOGLE_APPLICATION_CREDENTIALS=/path/outside/the/repo/key.json
npx tsx scripts/add-member.ts his.address@gmail.com "Name"
```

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

Delete that person's `members` document and disable his account in Authentication. The rules stop new reads at once. Data already cached stays on the phone, so a phone passcode matters.

## Before real data goes in

- [ ] Rules tests pass
- [ ] A Google account that is not approved sees no data
- [ ] A signed-out request to Firestore is refused
- [ ] No key, `.env.local` or backup file is in git
- [ ] First backup made and opened
- [ ] Both people have two-step verification on their Google accounts
