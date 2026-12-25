'use client';
import { ArrowLeft, Ban, CalendarDays, Check, CircleUserRound, Minus, Pencil, Plus, TriangleAlert, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { addDays, formatLakhs, formatRs, monthSummary, weekday } from '@/domain/cheques';
import type { Dealer, DiaryCheque } from '@/data/types';
import { t } from '@/i18n/en';
import { go, useDiary } from './diary';
import { look, monthName, shortDate } from './format';
import { DateChip, MarkIcon, SlipBox } from './parts';

/** The browser's own dialog keeps focus inside and closes with Escape. */
function Sheet({ label, children }: { label: string; children: ReactNode }) {
  const { openSheet } = useDiary();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="sheet" aria-label={label} onClose={() => openSheet(null)}
      onClick={(e) => { if (e.target === e.currentTarget) openSheet(null); }}>
      <div className="sheet-in"><h2>{label}</h2>{children}</div>
    </dialog>
  );
}

function PaidSheet({ c }: { c: DiaryCheque }) {
  const { today, openSheet, changeStatus } = useDiary();
  const [on, setOn] = useState(today);
  const before = addDays(today, -2);
  const days: [string, string][] = [[t.today, today], [t.yesterday, addDays(today, -1)], [`${t.days[weekday(before)]} ${shortDate(before)}`, before]];
  const other = !days.some((d) => d[1] === on);
  return (
    <Sheet label={t.wasCashed}>
      <SlipBox c={c} tone="paid" />
      <div className="seg">
        {days.map(([label, d]) => <button key={d} className={`chip ${on === d ? 'on' : ''}`} aria-pressed={on === d} onClick={() => setOn(d)}>{label}</button>)}
        <DateChip value={on} max={today} label={t.otherDay} on={other} onPick={(d) => { if (d <= today) setOn(d); }}>
          {other ? shortDate(on) : <CalendarDays aria-hidden />}
        </DateChip>
      </div>
      <button className="go g" onClick={() => changeStatus(c, 'paid', on, '')}><Check aria-hidden />{t.yesPaid}</button>
      <button className="go2" onClick={() => openSheet(null)}>{t.notYet}</button>
    </Sheet>
  );
}

function ChequeSheet({ c }: { c: DiaryCheque }) {
  const { today, openSheet, changeStatus, dealerName } = useDiary();
  const l = look(c, today);
  const leaveTo = (f: () => void) => { openSheet(null); f(); };
  return (
    <Sheet label={t.chequeNo(c.chequeNo)}>
      <div className={l.tone}><SlipBox c={c} tone={l.tone} /><p className="why big-why"><MarkIcon mark={l.mark} />{l.words}</p></div>
      {c.status === 'given' && (
        <button className="go g gap" onClick={() => openSheet({ kind: 'paid', id: c.id })}><Check aria-hidden />{t.markPaid}</button>
      )}
      <button className="act" onClick={() => leaveTo(() => go('dealer', { id: c.dealerId }))}><CircleUserRound aria-hidden />{t.allTo(dealerName(c))}</button>
      {c.status === 'given' ? <>
        <button className="act" onClick={() => leaveTo(() => go('add', { id: c.id }))}><Pencil aria-hidden />{t.edit}</button>
        <button className="act red" onClick={() => changeStatus(c, 'returned', null, t.didReturn)}><ArrowLeft aria-hidden />{t.bankReturned}</button>
        <button className="act" onClick={() => changeStatus(c, 'cancelled', null, t.didCancel)}><Ban aria-hidden />{t.cancelCheque}</button>
      </> : (
        <button className="act" onClick={() => changeStatus(c, 'given', null, t.didReopen)}><Undo2 aria-hidden />{t.reopen}</button>
      )}
      <button className="go2" onClick={() => openSheet(null)}>{t.close}</button>
    </Sheet>
  );
}

const LAKH = 10_000_000;
const MAX_BUDGET = 100_000_000_000;
function BudgetSheet({ month }: { month: string }) {
  const { cheques, budgets, store, send, openSheet, showToast } = useDiary();
  const [cents, setCents] = useState(budgets[month] ?? 0);
  const { given } = monthSummary(cheques, budgets, month, 0);
  const set = (n: number) => setCents(Math.min(MAX_BUDGET, Math.max(0, n)));
  return (
    <Sheet label={t.monthBudget(monthName(month))}>
      <div className="step">
        <button aria-label={t.less} onClick={() => set(cents - LAKH)}><Minus aria-hidden /></button>
        <div><b>{formatLakhs(cents)}</b>
          <input className="exact" inputMode="numeric" aria-label={t.exact} value={cents ? formatRs(cents) : ''} placeholder="Rs"
            onChange={(e) => set(Number(e.target.value.replace(/\D/g, '').slice(0, 10)) * 100)} />
        </div>
        <button aria-label={t.more} onClick={() => set(cents + LAKH)}><Plus aria-hidden /></button>
      </div>
      <div className="seg">{[15, 20, 25, 30].map((x) => <button key={x} className={`chip ${cents === x * LAKH ? 'on' : ''}`} onClick={() => set(x * LAKH)}>{t.lakhs(x)}</button>)}</div>
      <div className={`live gap ${given > cents ? 'late' : 'paid'}`}><div className="l1 small">
        {given > cents ? <TriangleAlert aria-hidden /> : <Check aria-hidden />}
        <span>{t.already(formatRs(given))} {given > cents ? t.over(formatRs(given - cents)) : t.left(formatRs(cents - given))}</span>
      </div></div>
      <button className="go" disabled={!cents} onClick={() => {
        send(store.setBudget(month, cents)); openSheet(null); showToast({ title: t.budgetSaved, sub: formatLakhs(cents) });
      }}>{t.saveBudget}</button>
      <button className="go2" onClick={() => openSheet(null)}>{t.close}</button>
    </Sheet>
  );
}

function DealerSheet({ dealer, onSaved }: { dealer?: Dealer; onSaved?: (d: Dealer) => void }) {
  const { dealers, store, send, openSheet } = useDiary();
  const [name, setName] = useState(dealer?.name ?? '');
  const [days, setDays] = useState(dealer?.creditDays ?? 30);
  const [hidden, setHidden] = useState(dealer?.hidden ?? false);
  const clean = name.trim().replace(/\s+/g, ' ');
  const same = dealers.find((d) => d.id !== dealer?.id && d.name.toLowerCase() === clean.toLowerCase());
  return (
    <Sheet label={dealer ? t.editDealer : t.newDealer}>
      <form onSubmit={(e) => {
        e.preventDefault();
        if (!clean || same) return;
        const d: Dealer = { id: dealer?.id ?? store.newDealerId(), name: clean, creditDays: days, lastAmountCents: dealer?.lastAmountCents ?? 0, hidden };
        send(store.saveDealer(d)); openSheet(null); onSaved?.(d);
      }}>
        <label className="field">{t.name}<input autoFocus value={name} maxLength={60} autoComplete="off" onChange={(e) => setName(e.target.value)} /></label>
        {same && <p className="warnline" role="alert">{t.dealerExists}</p>}
        <p className="field-label">{t.usualCredit}</p>
        <div className="seg">{[7, 15, 30, 45].map((n) => <button type="button" key={n} className={`chip ${days === n ? 'on' : ''}`} aria-pressed={days === n} onClick={() => setDays(n)}>{t.nDays(n)}</button>)}</div>
        {dealer && <label className="check"><input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />{t.hideDealer}</label>}
        <button className="go" disabled={!clean || !!same}>{dealer ? t.saveDealer : t.addDealer}</button>
      </form>
      <button className="go2" onClick={() => openSheet(null)}>{t.close}</button>
    </Sheet>
  );
}

export function Sheets() {
  const { sheet, cheques } = useDiary();
  if (!sheet) return null;
  if (sheet.kind === 'budget') return <BudgetSheet key={sheet.month} month={sheet.month} />;
  if (sheet.kind === 'dealer') return <DealerSheet dealer={sheet.dealer} onSaved={sheet.onSaved} />;
  const c = cheques.find((x) => x.id === sheet.id);
  if (!c) return null;
  return sheet.kind === 'paid' ? <PaidSheet key={`p${c.id}`} c={c} /> : <ChequeSheet key={`c${c.id}`} c={c} />;
}
