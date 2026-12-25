import { t } from '@/i18n/en';
import type { Access, Store } from './types';

/** Practice mode is on until a Firebase project is named in .env.local. */
export const PRACTICE = !process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;

export interface Backend {
  store: Store;
  watchAccess(cb: (a: Access) => void): () => void;
  signInGoogle(): Promise<void>;
  signInPassword(email: string, password: string): Promise<void>;
  /** False when unsent changes keep the person signed in. */
  leave(): Promise<boolean>;
}

export async function loadBackend(): Promise<Backend> {
  if (!PRACTICE) {
    const f = await import('./firebase');
    return { ...f, store: f.firebaseStore };
  }
  const p = await import('./practice-store');
  return {
    store: p.practiceStore,
    watchAccess: (cb) => { cb({ state: 'open', person: { name: t.practiceName, email: t.practice, photo: null } }); return () => {}; },
    signInGoogle: async () => {}, signInPassword: async () => {},
    leave: async () => { p.resetPractice(); return true; },
  };
}
