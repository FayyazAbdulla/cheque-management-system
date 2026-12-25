// Save every record to ./backups as JSON, plus a CSV of cheques. Read only.
// Usage: npx tsx scripts/backup.ts
import { mkdirSync, writeFileSync } from 'node:fs';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

initializeApp({ credential: applicationDefault() });
const db = getFirestore();
const all: Record<string, Record<string, unknown>[]> = {};
for (const name of ['cheques', 'dealers', 'budgets', 'settings', 'members']) {
  const snap = await db.collection(name).get();
  all[name] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
const clean = (row: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v instanceof Timestamp ? v.toDate().toISOString() : v]));
// Quote every cell, and stop spreadsheet apps from running text that looks like a formula.
const cell = (v: unknown) => {
  const s = String(v ?? '');
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};
const cheques = (all['cheques'] ?? []).map(clean);
const cols = ['chequeNo', 'dealerName', 'chequeDate', 'status', 'paidOn', 'note'];
const csv = [
  [...cols, 'amountRs'].join(','),
  ...cheques.map((c) => [...cols.map((k) => cell(c[k])), (Number(c['amountCents']) / 100).toFixed(2)].join(',')),
].join('\r\n');

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
mkdirSync('backups', { recursive: true });
writeFileSync(`backups/diary-${stamp}.json`, JSON.stringify(Object.fromEntries(Object.entries(all).map(([k, v]) => [k, v.map(clean)])), null, 2));
writeFileSync(`backups/cheques-${stamp}.csv`, '\ufeff' + csv);
console.log(`Saved ${cheques.length} cheques to ./backups. Keep these files private.`);
