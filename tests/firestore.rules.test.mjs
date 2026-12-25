// Run: npx firebase emulators:exec --only firestore --project demo-cheque-diary "node --test tests/firestore.rules.test.mjs"
import { test, before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';

let env, dad, stranger, nobody;
const cheque = (over = {}) => ({
  chequeNo: '004510', dealerId: 'd1', dealerName: 'Test dealer', amountCents: 24_000_000, chequeDate: '2026-12-26',
  status: 'given', paidOn: null, createdAt: serverTimestamp(), createdBy: 'dad', updatedAt: serverTimestamp(), updatedBy: 'dad', ...over,
});
const ref = (db, id = '004510') => doc(db, 'cheques', id);

before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-cheque-diary', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
  dad = env.authenticatedContext('dad').firestore();
  stranger = env.authenticatedContext('stranger', { email: 'someone@gmail.com', email_verified: true }).firestore();
  nobody = env.unauthenticatedContext().firestore();
});
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'members', 'dad'), { name: 'Dad' }));
});
after(() => env.cleanup());

test('someone with only the link reads nothing', async () => { await assertFails(getDocs(collection(nobody, 'cheques'))); });
test('a stranger signed in with Google reads and writes nothing', async () => {
  for (const c of ['cheques', 'dealers', 'budgets', 'members']) await assertFails(getDocs(collection(stranger, c)));
  await assertFails(setDoc(ref(stranger), cheque({ createdBy: 'stranger', updatedBy: 'stranger' })));
});
test('nobody can make themselves a member from the app', async () => {
  await assertFails(setDoc(doc(stranger, 'members', 'stranger'), { name: 'x' }));
  await assertFails(setDoc(doc(dad, 'members', 'friend'), { name: 'x' }));
});
test('a member saves, ticks paid and undoes', async () => {
  await assertSucceeds(setDoc(ref(dad), cheque()));
  await assertSucceeds(updateDoc(ref(dad), { status: 'paid', paidOn: '2026-12-30', updatedAt: serverTimestamp(), updatedBy: 'dad' }));
  await assertSucceeds(updateDoc(ref(dad), { status: 'given', paidOn: null, updatedAt: serverTimestamp(), updatedBy: 'dad' }));
  await assertSucceeds(getDoc(ref(dad)));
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
test('budgets, dealers and settings', async () => {
  await assertSucceeds(setDoc(doc(dad, 'budgets', '2026-12'), { budgetCents: 200_000_000, updatedAt: serverTimestamp(), updatedBy: 'dad' }));
  await assertFails(setDoc(doc(dad, 'budgets', 'december'), { budgetCents: 1 }));
  await assertFails(setDoc(doc(dad, 'budgets', '2026-12'), { budgetCents: -1 }));
  await assertSucceeds(setDoc(doc(dad, 'dealers', 'd1'), { name: 'Test dealer', creditDays: 30 }));
  await assertSucceeds(setDoc(doc(dad, 'settings', 'app'), { defaultBudgetCents: 200_000_000, language: 'en' }));
  await assertFails(setDoc(doc(dad, 'other', 'x'), { a: 1 }));
});
