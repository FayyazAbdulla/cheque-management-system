import { initializeApp } from 'firebase/app';
import {
  connectAuthEmulator, getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithEmailAndPassword,
  signInWithPopup, signInWithRedirect, signOut,
} from 'firebase/auth';
import {
  clearIndexedDbPersistence, collection, connectFirestoreEmulator, doc, initializeFirestore, onSnapshot,
  persistentLocalCache, persistentMultipleTabManager, query, serverTimestamp, setDoc, terminate, updateDoc,
  waitForPendingWrites, where, writeBatch, type DocumentData, type QuerySnapshot, type Timestamp,
} from 'firebase/firestore';
import { checkCanteen } from '@/domain/canteen';
import type { Budgets, Status } from '@/domain/cheques';
import type { Access, Canteen, Dealer, DiaryCheque, Store } from './types';

const app = initializeApp({
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
});
const auth = getAuth(app);
const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
if (process.env.NEXT_PUBLIC_USE_EMULATORS === '1') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

// ---------- sign-in ----------

/** Follows sign-in, then asks the database whether this account may read. The rules decide, not the app. */
export function watchAccess(onAccess: (a: Access) => void): () => void {
  let stopProbe = () => {};
  const stopAuth = onAuthStateChanged(auth, (user) => {
    stopProbe();
    stopProbe = () => {};
    if (!user) return onAccess({ state: 'signed-out' });
    onAccess({ state: 'loading' });
    stopProbe = onSnapshot(doc(db, 'settings', 'app'),
      () => onAccess({
        state: 'open',
        person: { name: user.displayName || (user.email ?? '').split('@')[0] || '', email: user.email ?? '', photo: user.photoURL },
      }),
      () => onAccess({ state: 'not-approved' }));
  });
  return () => { stopProbe(); stopAuth(); };
}

export async function signInGoogle(): Promise<void> {
  const google = new GoogleAuthProvider();
  google.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, google);
  } catch (e) {
    const code = (e as { code?: string }).code;
    // Some Home Screen apps cannot open the small window. The full-page way works there.
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      await signInWithRedirect(auth, google);
    } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') throw e;
  }
}

export async function signInPassword(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(auth, email, password);
}

/** Leaves nothing on the phone. Returns false, and stays signed in, if changes are still unsent. */
export async function leave(): Promise<boolean> {
  const sent = await Promise.race([
    waitForPendingWrites(db).then(() => true, () => false),
    new Promise<boolean>((r) => setTimeout(() => r(false), 5000)),
  ]);
  if (!sent) return false;
  await signOut(auth);
  try {
    await terminate(db);
    await clearIndexedDbPersistence(db);
  } catch { /* another tab is still open */ }
  location.replace('/');
  return true;
}

// ---------- diary ----------

function toCheque(id: string, d: DocumentData): DiaryCheque {
  const created = d.createdAt as Timestamp | null;
  return {
    id, chequeNo: d.chequeNo, dealerId: d.dealerId, dealerName: d.dealerName, amountCents: d.amountCents,
    chequeDate: d.chequeDate, status: d.status, paidOn: d.paidOn ?? null, createdAt: created?.toMillis() ?? 0,
  };
}
const uid = () => {
  const id = auth.currentUser?.uid;
  if (!id) throw new Error('signed out');
  return id;
};
const stamp = () => ({ updatedAt: serverTimestamp(), updatedBy: uid() });
const dealerDoc = (d: Dealer) => ({
  name: d.name, creditDays: d.creditDays, lastAmountCents: d.lastAmountCents, hidden: d.hidden, updatedAt: serverTimestamp(),
});

export const firebaseStore: Store = {
  practice: false,
  subscribe(fromMonth, onData, onError) {
    let open: Map<string, DiaryCheque> | null = null;
    let recent: Map<string, DiaryCheque> | null = null;
    let dealers: Dealer[] | null = null;
    let budgets: Budgets | null = null;
    // Extra information only: the diary opens without waiting for it, and works if it cannot be read.
    let canteen: Canteen | null = null;
    const send = () => {
      if (open && recent && dealers && budgets) {
        onData({ cheques: [...new Map([...open, ...recent]).values()], dealers, budgets, canteen });
      }
    };
    const map = (s: QuerySnapshot) =>
      new Map(s.docs.map((d) => [d.id, toCheque(d.id, d.data({ serverTimestamps: 'estimate' }))]));
    const cheques = collection(db, 'cheques');
    const stops = [
      onSnapshot(query(cheques, where('status', '==', 'given')), (s) => { open = map(s); send(); }, onError),
      onSnapshot(query(cheques, where('chequeDate', '>=', `${fromMonth}-01`)), (s) => { recent = map(s); send(); }, onError),
      onSnapshot(collection(db, 'dealers'), (s) => {
        dealers = s.docs.map((d) => {
          const x = d.data();
          return { id: d.id, name: x.name, creditDays: x.creditDays, lastAmountCents: x.lastAmountCents ?? 0, hidden: x.hidden === true };
        });
        send();
      }, onError),
      onSnapshot(doc(db, 'canteen', 'analytics'), (s) => {
        const x = s.data({ serverTimestamps: 'estimate' });
        const good = checkCanteen(x);
        canteen = x && good ? { ...good, savedAt: (x.updatedAt as Timestamp).toMillis() } : null;
        send();
      }, () => {}),
      onSnapshot(collection(db, 'budgets'), (s) => {
        budgets = Object.fromEntries(s.docs.map((d) => [d.id, d.data().budgetCents as number]));
        send();
      }, onError),
    ];
    return () => stops.forEach((stop) => stop());
  },
  async addCheque(c, dealer) {
    const batch = writeBatch(db);
    batch.set(doc(db, 'cheques', c.chequeNo), {
      ...c, status: 'given', paidOn: null, createdAt: serverTimestamp(), createdBy: uid(), ...stamp(),
    });
    batch.set(doc(db, 'dealers', dealer.id), dealerDoc({ ...dealer, lastAmountCents: c.amountCents }));
    await batch.commit();
  },
  async editCheque({ chequeNo, ...rest }) {
    await updateDoc(doc(db, 'cheques', chequeNo), { ...rest, ...stamp() });
  },
  async setStatus(id: string, status: Status, paidOn: string | null) {
    await updateDoc(doc(db, 'cheques', id), { status, paidOn, ...stamp() });
  },
  newDealerId: () => doc(collection(db, 'dealers')).id,
  async saveDealer(d) { await setDoc(doc(db, 'dealers', d.id), dealerDoc(d)); },
  async setBudget(month, cents) { await setDoc(doc(db, 'budgets', month), { budgetCents: cents, ...stamp() }); },
  async saveCanteen(data) { await setDoc(doc(db, 'canteen', 'analytics'), { ...data, ...stamp() }); },
};
