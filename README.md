# Cheque diary

A private, iPhone-first diary for the cheques one family business gives its dealers.

## Try it

```bash
npm install
npm run dev
```

Open http://localhost:3000. It starts in practice mode with made-up cheques.

## Make it real

Follow `docs/05-security-and-setup.md`. In short: create a free Firebase project, copy `.env.example` to `.env.local` and fill it in, put the access rules online, then approve each person with `scripts/add-member.ts`. Do not enter real cheques before the rules are online.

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
