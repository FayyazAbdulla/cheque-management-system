import type { CanteenData } from '@/domain/canteen';
import type { Budgets, Cheque, Notice, Status } from '@/domain/cheques';

export interface DiaryCheque extends Cheque {
  dealerName: string;
  /** Milliseconds. */
  createdAt: number;
}
/** `creditDays` is kept because the saved dealers have it. The app no longer asks for it or shows it. */
export interface Dealer { id: string; name: string; creditDays: number; lastAmountCents: number; hidden: boolean }
/** `savedAt` is in milliseconds. */
export interface Canteen extends CanteenData { savedAt: number }
/** One person's own choices, kept with their account. A missing one was never chosen. `seen`: notifications already opened. */
export interface Prefs { theme?: 'light' | 'dark'; soundButtons?: boolean; soundResults?: boolean; emails?: boolean; /** Notifications opened. */ seen?: string[]; /** Notifications that have popped up. */ popped?: string[] }
/** A notification as it was announced. It has no amount, because amounts are always worked out. */
export interface SavedNotice extends Pick<Notice, 'id' | 'kind' | 'chequeId' | 'month' | 'days'> { createdAt: number }
export interface DiaryData {
  cheques: DiaryCheque[]; dealers: Dealer[]; budgets: Budgets; canteen: Canteen | null;
  /** Null until the database has answered. */
  prefs: Prefs | null;
  /** The newest ones. Null until the database has answered. */
  news: SavedNotice[] | null;
}

export interface ChequeInput {
  chequeNo: string; dealerId: string; dealerName: string; amountCents: number; chequeDate: string;
}

/**
 * Where the diary is kept. Changes show on the screen at once; the promise settles only when the
 * server answers, so screens must never wait for it. It rejects when the server refuses.
 */
export interface Store {
  practice: boolean;
  /** Cheques dated from the first of `fromMonth`, plus every open cheque however old. */
  subscribe(fromMonth: string, onData: (d: DiaryData) => void, onError: (e: unknown) => void): () => void;
  addCheque(input: ChequeInput, dealer: Dealer): Promise<void>;
  editCheque(input: ChequeInput): Promise<void>;
  setStatus(id: string, status: Status, paidOn: string | null): Promise<void>;
  newDealerId(): string;
  saveDealer(dealer: Dealer): Promise<void>;
  setBudget(month: string, cents: number): Promise<void>;
  saveCanteen(data: CanteenData): Promise<void>;
  /** Saves only the choices given. */
  savePrefs(p: Prefs): Promise<void>;
  /** Refused when the other phone saved it first, which is fine. */
  saveNotice(n: Notice): Promise<void>;
  /** Missing when no calendar script is connected. */
  syncCalendar?(): Promise<void>;
}

export interface Person { name: string; email: string; photo: string | null }

export type Access =
  | { state: 'loading' }
  | { state: 'signed-out' }
  | { state: 'not-approved' }
  | { state: 'open'; person: Person };
