import { sampleDiary } from './sample';
import type { DiaryData, Store } from './types';

/** Practice mode: made-up cheques kept only in this browser. Used until Firebase is connected. */
const KEY = 'cheque-diary-practice';
let data: DiaryData | null = null;
const listeners = new Set<() => void>();

function read(): DiaryData {
  if (data) return data;
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return (data = { canteen: null, prefs: {}, news: [], ...(JSON.parse(saved) as Partial<DiaryData>) } as DiaryData);
  } catch { /* private browsing: keep it in memory */ }
  return (data = sampleDiary());
}
function write(next: DiaryData) {
  data = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* same */ }
  listeners.forEach((l) => l());
}

export function resetPractice() { write(sampleDiary()); }

export const practiceStore: Store = {
  practice: true,
  subscribe(_from, onData) {
    const send = () => onData(read());
    listeners.add(send);
    send();
    return () => listeners.delete(send);
  },
  async addCheque(c, dealer) {
    const d = read();
    if (d.cheques.some((x) => x.id === c.chequeNo)) throw new Error('duplicate');
    write({
      ...d,
      cheques: [...d.cheques, { ...c, id: c.chequeNo, status: 'given', paidOn: null, createdAt: Date.now() }],
      dealers: d.dealers.map((x) => (x.id === dealer.id ? { ...x, lastAmountCents: c.amountCents } : x)),
    });
  },
  async editCheque(c) {
    const d = read();
    write({ ...d, cheques: d.cheques.map((x) => (x.id === c.chequeNo ? { ...x, ...c } : x)) });
  },
  async setStatus(id, status, paidOn) {
    const d = read();
    write({ ...d, cheques: d.cheques.map((x) => (x.id === id ? { ...x, status, paidOn } : x)) });
  },
  newDealerId: () => crypto.randomUUID(),
  async saveDealer(dealer) {
    const d = read();
    write({ ...d, dealers: [...d.dealers.filter((x) => x.id !== dealer.id), dealer] });
  },
  async setBudget(month, cents) {
    const d = read();
    write({ ...d, budgets: { ...d.budgets, [month]: cents } });
  },
  async savePrefs(p) {
    const d = read();
    write({ ...d, prefs: { ...d.prefs, ...p } });
  },
  async saveNotice({ id, kind, chequeId, month, days }) {
    const d = read();
    if (d.news?.some((n) => n.id === id)) throw new Error('duplicate');
    write({ ...d, news: [{ id, kind, chequeId, month, days, createdAt: Date.now() }, ...(d.news ?? [])] });
  },
  async saveCanteen(data) { write({ ...read(), canteen: { ...data, savedAt: Date.now() } }); },
};
