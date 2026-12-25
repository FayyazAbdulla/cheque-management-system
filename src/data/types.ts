import type { CanteenData } from '@/domain/canteen';
import type { Budgets, Cheque, Status } from '@/domain/cheques';

export interface DiaryCheque extends Cheque {
  dealerName: string;
  /** Milliseconds. Used only to suggest the next cheque number. */
  createdAt: number;
}
export interface Dealer { id: string; name: string; creditDays: number; lastAmountCents: number; hidden: boolean }
/** `savedAt` is in milliseconds. */
export interface Canteen extends CanteenData { savedAt: number }
export interface DiaryData { cheques: DiaryCheque[]; dealers: Dealer[]; budgets: Budgets; canteen: Canteen | null }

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
}

export interface Person { name: string; email: string; photo: string | null }

export type Access =
  | { state: 'loading' }
  | { state: 'signed-out' }
  | { state: 'not-approved' }
  | { state: 'open'; person: Person };
