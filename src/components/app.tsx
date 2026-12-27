'use client';
import { Check, CircleUserRound } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { loadBackend, type Backend } from '@/data/backend';
import type { Access } from '@/data/types';
import { t } from '@/i18n/en';
import { DiaryProvider, useRoute } from './diary';
import { CanteenPage } from './canteen';
import { BottomBar, ToastBar } from './parts';
import { AddCheque, Alerts, Calendar, Cheques, DealerPage, Home, Months, NewsPop, Profile, Settings } from './screens';
import { Sheets } from './sheets';
import { tapSounds } from './sound';

const watchSignal = (cb: () => void) => {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => { window.removeEventListener('online', cb); window.removeEventListener('offline', cb); };
};
const useOnline = () => useSyncExternalStore(watchSignal, () => navigator.onLine, () => true);

/** Keeps the app's own files on the phone from the very first visit. */
async function keepForOffline() {
  if (!('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    const files = performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.startsWith(`${location.origin}/_next/static/`));
    const cache = await caches.open('diary-v1');
    await Promise.all([...new Set(files)].map(async (f) => { if (!(await cache.match(f))) await cache.add(f); }));
    document.documentElement.dataset.offline = 'ready';
  } catch { /* the diary still works, it just needs a signal to open */ }
}

/** Earlier versions kept settings on the phone. They are in the database now, so nothing is left behind. */
function forgetOldSettings() {
  try { for (const k of ['theme', 'sound', 'sound-results', 'seen', 'popped']) localStorage.removeItem(`cheque-diary-${k}`); } catch { /* private browsing */ }
}

function Cover({ children }: { children: ReactNode }) {
  return (
    <div className="login">
      <div className="lc" aria-hidden><div className="chq paid"><div className="stub"><b>3</b><span>Dec</span></div>
        <div className="cb"><b>Lanka Rice Mills</b><strong>Rs 210,000</strong><span className="why"><Check />Paid 3 Dec</span></div><div className="tk"><span><Check /></span></div></div></div>
      <h1>{t.appName}</h1><p>{t.tagline}</p><div className="sp" />{children}
    </div>
  );
}

/** Off unless password sign-in is also switched on in Firebase. */
const PASSWORD_SIGNIN = process.env.NEXT_PUBLIC_PASSWORD_SIGNIN === '1';

function SignIn({ backend }: { backend: Backend }) {
  const [byPassword, setByPassword] = useState(false);
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);
  const attempt = (p: Promise<void>) => { setBad(false); setBusy(true); p.catch(() => setBad(true)).finally(() => setBusy(false)); };
  return (
    <Cover>
      {bad && <p className="signbad" role="alert">{t.signInFailed}</p>}
      {byPassword ? (
        <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); attempt(backend.signInPassword(String(f.get('email')).trim(), String(f.get('password')))); }}>
          <label className="field">{t.email}<input name="email" type="email" autoComplete="username" required /></label>
          <label className="field">{t.password}<input name="password" type="password" autoComplete="current-password" required /></label>
          <button className="go" disabled={busy}>{t.signIn}</button>
        </form>
      ) : <button className="go" disabled={busy} onClick={() => attempt(backend.signInGoogle())}><CircleUserRound aria-hidden />{t.google}</button>}
      {PASSWORD_SIGNIN && <button className="go2" onClick={() => { setByPassword(!byPassword); setBad(false); }}>{byPassword ? t.useGoogle : t.usePassword}</button>}
      <p className="small">{t.familyOnly}</p>
    </Cover>
  );
}

function Screens() {
  const { screen, id, day } = useRoute();
  const online = useOnline();
  return (
    <>
      {!online && <div className="offline" role="status">{t.noSignal}</div>}
      <main className="stagein">
        {screen === 'add' ? <AddCheque editId={id} /> : screen === 'cheques' ? <Cheques /> : screen === 'calendar' ? <Calendar day={day} />
          : screen === 'months' ? <Months /> : screen === 'dealer' ? <DealerPage key={id} id={id} /> : screen === 'alerts' ? <Alerts /> : screen === 'profile' ? <Profile /> : screen === 'settings' ? <Settings /> : screen === 'canteen' ? <CanteenPage /> : <Home />}
        <NewsPop screen={screen} />
        <ToastBar />
      </main>
      {screen !== 'add' && <BottomBar screen={screen} />}
      <Sheets />
    </>
  );
}

/* From Uiverse.io by mrpumps31232 - https://uiverse.io/mrpumps31232/strange-dragonfly-94
   MIT License, Copyright (c) mrpumps31232 */
const LoadingWave = () => <div className="loading-wave" aria-hidden>{[0, 1, 2, 3].map((n) => <div key={n} className="loading-bar" />)}</div>;

const Waiting = () => <Cover><LoadingWave /><p className="small" role="status">{t.opening}</p></Cover>;
const Failed = () => <Cover><p className="signbad" role="alert">{t.cannotOpen}</p><button className="go" onClick={() => location.reload()}>{t.tryAgain}</button></Cover>;

export function App() {
  const [backend, setBackend] = useState<Backend | null>(null);
  const [access, setAccess] = useState<Access>({ state: 'loading' });
  const [failed, setFailed] = useState(false);
  useEffect(tapSounds, []);
  useEffect(forgetOldSettings, []);
  useEffect(() => {
    let stop = () => {};
    let gone = false;
    loadBackend().then((b) => {
      if (gone) return;
      setBackend(b);
      stop = b.watchAccess(setAccess);
      if (process.env.NODE_ENV === 'production') void keepForOffline();
    }, () => setFailed(true));
    return () => { gone = true; stop(); };
  }, []);

  if (failed) return <Failed />;
  if (!backend || access.state === 'loading') return <Waiting />;
  if (access.state === 'signed-out') return <SignIn backend={backend} />;
  if (access.state === 'not-approved') {
    return <Cover><p className="signbad" role="alert">{t.notApproved}</p><button className="go" onClick={() => void backend.leave()}>{t.otherAccount}</button></Cover>;
  }
  return (
    <DiaryProvider store={backend.store} person={access.person} leave={backend.leave} waiting={<Waiting />} failed={<Failed />}><Screens /></DiaryProvider>
  );
}
