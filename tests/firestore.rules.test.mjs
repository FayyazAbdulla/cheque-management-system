// Run: npx firebase emulators:exec --only firestore --project demo-cheque-diary "node --test tests/firestore.rules.test.mjs"
import { test, before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';

const rules = readFileSync('firestore.rules', 'utf8');
const [OWNER, SECOND] = [...rules.match(/token\.email in \[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
let env, dad, stranger, unverified, nobody;
const cheque = (over = {}) => ({
  chequeNo: '004510', dealerId: 'd1', dealerName: 'Test dealer', amountCents: 24_000_000, chequeDate: '2026-12-26',
  status: 'given', paidOn: null, createdAt: serverTimestamp(), createdBy: 'dad', updatedAt: serverTimestamp(), updatedBy: 'dad', ...over,
});
const ref = (db, id = '004510') => doc(db, 'cheques', id);

before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-cheque-diary', firestore: { rules } });
  dad = env.authenticatedContext('dad', { email: OWNER, email_verified: true }).firestore();
  unverified = env.authenticatedContext('fake', { email: OWNER, email_verified: false }).firestore();
  stranger = env.authenticatedContext('stranger', { email: 'someone@gmail.com', email_verified: true }).firestore();
  nobody = env.unauthenticatedContext().firestore();
});
beforeEach(() => env.clearFirestore());
after(() => env.cleanup());

test('someone with only the link reads nothing', async () => { await assertFails(getDocs(collection(nobody, 'cheques'))); });
test('a stranger signed in with Google reads and writes nothing', async () => {
  for (const c of ['cheques', 'dealers', 'budgets', 'settings']) await assertFails(getDocs(collection(stranger, c)));
  await assertFails(setDoc(ref(stranger), cheque({ createdBy: 'stranger', updatedBy: 'stranger' })));
});
test('the owner\'s address without Google\'s proof is refused', async () => {
  await assertFails(getDocs(collection(unverified, 'cheques')));
  await assertFails(setDoc(ref(unverified), cheque({ createdBy: 'fake', updatedBy: 'fake' })));
});
test('the owner saves, ticks paid and undoes', async () => {
  await assertSucceeds(setDoc(ref(dad), cheque()));
  await assertSucceeds(updateDoc(ref(dad), { status: 'paid', paidOn: '2026-12-30', updatedAt: serverTimestamp(), updatedBy: 'dad' }));
  await assertSucceeds(updateDoc(ref(dad), { status: 'given', paidOn: null, updatedAt: serverTimestamp(), updatedBy: 'dad' }));
  await assertSucceeds(getDoc(ref(dad)));
});
test('the second account works in the same diary', async () => {
  const second = env.authenticatedContext('second', { email: SECOND, email_verified: true }).firestore();
  await assertSucceeds(setDoc(ref(dad), cheque()));
  await assertSucceeds(getDocs(collection(second, 'cheques')));
  await assertSucceeds(updateDoc(ref(second), { status: 'paid', paidOn: '2026-12-30', updatedAt: serverTimestamp(), updatedBy: 'second' }));
  await assertFails(updateDoc(ref(second), { status: 'given', paidOn: null, updatedAt: serverTimestamp(), updatedBy: 'dad' }));
});
test('the same cheque number cannot be created twice', async () => {
  await assertSucceeds(setDoc(ref(dad), cheque()));
  await assertFails(setDoc(ref(dad), cheque({ amountCents: 1 })));
});
test('bad data is refused', async () => {
  await assertFails(setDoc(ref(dad), cheque({ amountCents: 0 })));
  await assertFails(setDoc(ref(dad), cheque({ amountCents: 10.5 })));
  await assertFails(setDoc(ref(dad), cheque({ chequeDate: '26/12/2026' })));
  await assertFails(setDoc(ref(dad), cheque({ status: 'paid', paidOn: '2026-12-26' })));
  await assertFails(setDoc(ref(dad), cheque({ extra: true })));
  await assertFails(setDoc(ref(dad, '999'), cheque()));
});
test('paid needs a paid date', async () => {
  await assertSucceeds(setDoc(ref(dad), cheque()));
  await assertFails(updateDoc(ref(dad), { status: 'paid', updatedAt: serverTimestamp(), updatedBy: 'dad' }));
});
test('cheques are never deleted', async () => {
  await assertSucceeds(setDoc(ref(dad), cheque()));
  await assertFails(deleteDoc(ref(dad)));
});
test('canteen totals: both accounts share them, strangers and bad data are refused', async () => {
  const totals = (over = {}) => ({ owed: 5000, notPaid: 3, people: [{ id: '1', name: 'X', dept: 'A', owed: 9, paid: true }], entries: [], depts: [{ name: 'A', people: 1, owed: 5000 }], days: [], months: [], years: [], updatedAt: serverTimestamp(), updatedBy: 'dad', ...over });
  const second = env.authenticatedContext('second', { email: SECOND, email_verified: true }).firestore();
  const at = (db) => doc(db, 'canteen', 'analytics');
  await assertSucceeds(setDoc(at(dad), totals()));
  await assertSucceeds(getDoc(at(second)));
  await assertSucceeds(setDoc(at(second), totals({ updatedBy: 'second' })));
  await assertFails(getDoc(at(stranger)));
  await assertFails(getDoc(at(nobody)));
  await assertFails(setDoc(at(stranger), totals({ updatedBy: 'stranger' })));
  for (const bad of [{ owed: '1' }, { notPaid: null }, { days: Array(32).fill(1) }, { depts: 'x' }, { people: Array(1001).fill(1) }, { phones: [] }, { names: ['x'] }, { updatedBy: 'second' }]) await assertFails(setDoc(at(dad), totals(bad)));
  await assertFails(setDoc(doc(dad, 'canteen', 'other'), totals()));
});
test('budgets, dealers and settings', async () => {
  await assertSucceeds(setDoc(doc(dad, 'budgets', '2026-12'), { budgetCents: 200_000_000, updatedAt: serverTimestamp(), updatedBy: 'dad' }));
  await assertFails(setDoc(doc(dad, 'budgets', 'december'), { budgetCents: 1 }));
  await assertFails(setDoc(doc(dad, 'budgets', '2026-12'), { budgetCents: -1 }));
  await assertSucceeds(setDoc(doc(dad, 'dealers', 'd1'), { name: 'Test dealer', creditDays: 30 }));
  await assertSucceeds(setDoc(doc(dad, 'settings', 'app'), { defaultBudgetCents: 200_000_000, language: 'en' }));
  await assertFails(setDoc(doc(dad, 'other', 'x'), { a: 1 }));
});
