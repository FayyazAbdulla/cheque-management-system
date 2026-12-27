import { initializeApp } from 'firebase/app';
import {
  connectAuthEmulator, getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithEmailAndPassword,
  signInWithPopup, signInWithRedirect, signOut,
} from 'firebase/auth';
import {
  clearIndexedDbPersistence, collection, connectFirestoreEmulator, doc, initializeFirestore, limit, onSnapshot, orderBy,
  persistentLocalCache, persistentMultipleTabManager, query, serverTimestamp, setDoc, terminate, updateDoc,
  waitForPendingWrites, where, writeBatch, type DocumentData, type QuerySnapshot, type Timestamp,
} from 'firebase/firestore';
import { checkCanteen } from '@/domain/canteen';
import type { Budgets, Status } from '@/domain/cheques';
import type { Access, Canteen, Dealer, DiaryCheque, Prefs, SavedNotice, Store } from './types';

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

const CALENDAR = process.env.NEXT_PUBLIC_CALENDAR_SCRIPT_URL;
/** Asks the owner's Google script to match the calendar to the cheques. It reads them itself, with this person's pass. */
async function syncCalendar(url: string): Promise<void> {
  // The script sees only what has reached the database, so let waiting changes go first.
  await Promise.race([waitForPendingWrites(db), new Promise((r) => setTimeout(r, 10_000))]);
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('signed out');
  // Sent as plain text because Apps Script cannot answer the extra question browsers ask before sending JSON.
  const r = await fetch(url, { method: 'POST', body: JSON.stringify({ token }), signal: AbortSignal.timeout(120_000) });
  const answer = (await r.json()) as { ok?: boolean };
  if (answer.ok !== true) throw new Error('calendar');
}

export const firebaseStore: Store = {
  ...(CALENDAR ? { syncCalendar: () => syncCalendar(CALENDAR) } : {}),
  practice: false,
  subscribe(fromMonth, onData, onError) {
    let open: Map<string, DiaryCheque> | null = null;
    let recent: Map<string, DiaryCheque> | null = null;
    let dealers: Dealer[] | null = null;
    let budgets: Budgets | null = null;
    // Extra information only: the diary opens without waiting for it, and works if it cannot be read.
    let canteen: Canteen | null = null;
    let prefs: Prefs | null = null;
    let news: SavedNotice[] | null = null;
    // His settings come from the database, so the diary waits a moment for them and never opens in the wrong colours.
    // Only a moment: with no signal, or if they cannot be read, it opens without them.
    let waited = false;
    const enough = () => { if (!waited) { waited = true; send(); } };
    const timer = setTimeout(enough, 2000);
    const send = () => {
      if (open && recent && dealers && budgets && (prefs || waited)) {
        onData({ cheques: [...new Map([...open, ...recent]).values()], dealers, budgets, canteen, prefs, news });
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
      onSnapshot(doc(db, 'people', uid()), (s) => {
        // "Not there" counts only when the server says so. The phone's own copy may simply not have it yet.
        if (!s.exists() && s.metadata.fromCache) return;
        const x = s.data() ?? {};
        prefs = { theme: x.theme, soundButtons: x.soundButtons, soundResults: x.soundResults, emails: x.emails, seen: x.seen, popped: x.popped };
        send();
      }, enough),
      onSnapshot(query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(60)), (s) => {
        news = s.docs.map((d) => {
          const x = d.data({ serverTimestamps: 'estimate' });
          return { id: d.id, kind: x.kind, chequeId: x.chequeId, month: x.month, days: x.days, createdAt: (x.createdAt as Timestamp).toMillis() };
        });
        send();
      }, () => {}),
      onSnapshot(collection(db, 'budgets'), (s) => {
        budgets = Object.fromEntries(s.docs.map((d) => [d.id, d.data().budgetCents as number]));
        send();
      }, onError),
    ];
    return () => { clearTimeout(timer); stops.forEach((stop) => stop()); };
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
  async savePrefs(p) { await setDoc(doc(db, 'people', uid()), { ...p, updatedAt: serverTimestamp() }, { merge: true }); },
  async saveNotice({ id, kind, chequeId, month, days }) {
    await setDoc(doc(db, 'notifications', id), { kind, chequeId, month, days, createdAt: serverTimestamp(), createdBy: uid() });
  },
  async saveCanteen(data) { await setDoc(doc(db, 'canteen', 'analytics'), { ...data, ...stamp() }); },
};
