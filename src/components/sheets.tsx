'use client';
import { ArrowLeft, Ban, CalendarDays, Check, ChevronLeft, ChevronRight, CircleUserRound, Landmark, Minus, Pencil, Plus, Search, TriangleAlert, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { addDays, addMonths, daysBetween, formatLakhs, formatRs, isBankClosed, monthOf, monthSummary, weekday } from '@/domain/cheques';
import type { Dealer, DiaryCheque } from '@/data/types';
import { t } from '@/i18n/en';
import { go, useDiary } from './diary';
import { HOLIDAYS, holidaysKnown, look, monthName, shortDate } from './format';
import { DateChip, MarkIcon, SlipBox } from './parts';
import { play } from './sound';

/** The browser's own dialog keeps focus inside and closes with Escape. */
function Sheet({ label, tall, children }: { label: string; tall?: boolean; children: ReactNode }) {
  const { openSheet } = useDiary();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="sheet" aria-label={label} onClose={() => openSheet(null)}
      onClick={(e) => { if (e.target === e.currentTarget) openSheet(null); }}>
      <div className={`sheet-in ${tall ? 'tall' : ''}`}><h2>{label}</h2>{children}</div>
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
function BudgetSheet({ first }: { first: string }) {
  const { cheques, budgets, store, send, openSheet, showToast, month: now } = useDiary();
  const [month, setMonth] = useState(first);
  const [cents, setCents] = useState(budgets[first] ?? 0);
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => { row.current?.querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }, []);
  // This month and the next eleven, plus the month it was opened from.
  const months = [...new Set([first, ...Array.from({ length: 12 }, (_, i) => addMonths(now, i))])].sort();
  const { given } = monthSummary(cheques, budgets, month, 0);
  const set = (n: number) => setCents(Math.min(MAX_BUDGET, Math.max(0, n)));
  const name = month.slice(0, 4) === now.slice(0, 4) ? monthName(month) : `${monthName(month)} ${month.slice(0, 4)}`;
  return (
    <Sheet label={t.monthBudget(name)}>
      <div className="chips months" ref={row} role="group" aria-label={t.whichMonth}>
        {months.map((m) => (
          <button key={m} className={`chip ${m === month ? 'on' : ''}`} aria-pressed={m === month} onClick={() => { setMonth(m); setCents(budgets[m] ?? 0); }}>
            <span>{monthName(m).slice(0, 3)}<small>{m.slice(0, 4)}</small></span>
          </button>
        ))}
      </div>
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
      <p className="hint mid">{t.budgetCarries}</p>
      <button className="go" disabled={!cents} onClick={() => {
        send(store.setBudget(month, cents)); openSheet(null); play('done'); showToast({ title: t.budgetSaved(name), sub: formatLakhs(cents) });
      }}>{t.saveBudget}</button>
      <button className="go2" onClick={() => openSheet(null)}>{t.close}</button>
    </Sheet>
  );
}

const MOST_USED = 4;
/** Works the same for five dealers or five hundred: the usual ones first, then A to Z, with a search. */
function PickDealerSheet({ dealerId, onPick }: { dealerId: string | null; onPick: (id: string) => void }) {
  const { cheques, dealers, openSheet } = useDiary();
  const [query, setQuery] = useState('');
  const typed = query.trim().replace(/\s+/g, ' ');
  const uses = new Map<string, number>();
  cheques.forEach((c) => uses.set(c.dealerId, (uses.get(c.dealerId) ?? 0) + 1));
  const all = dealers.filter((d) => !d.hidden || d.id === dealerId).sort((a, b) => a.name.localeCompare(b.name));
  const found = all.filter((d) => d.name.toLowerCase().includes(typed.toLowerCase()));
  const often = typed || all.length <= MOST_USED * 2 ? [] : [...all].filter((d) => uses.has(d.id)).sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0)).slice(0, MOST_USED);
  const pick = (id: string) => { onPick(id); openSheet(null); };
  const add = () => openSheet({ kind: 'dealer', name: typed, onSaved: (d) => onPick(d.id) });
  return (
    <Sheet label={t.chooseDealer} tall>
      <label className="find in-sheet"><Search aria-hidden /><input type="search" aria-label={t.findDealer} placeholder={t.findDealer} autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
      <button className="act blue" onClick={add}><Plus aria-hidden />{typed ? t.addNamed(typed) : t.newDealer}</button>
      <div className="names">
        {often.length > 0 && <><p className="field-label">{t.usedMost}</p>
          <div className="often">{often.map((d) => <button key={d.id} className={`chip ${d.id === dealerId ? 'on' : ''}`} onClick={() => pick(d.id)}>{d.name}</button>)}</div>
          <p className="field-label">{t.allDealers}</p></>}
        <div role="group" aria-label={t.allDealers}>
          {found.map((d) => <button key={d.id} className="act" aria-pressed={d.id === dealerId} onClick={() => pick(d.id)}>{d.name}{d.id === dealerId && <Check aria-hidden />}</button>)}
        </div>
        {typed && !found.length && <p className="hint mid">{t.noDealerFound}</p>}
      </div>
      <button className="go2" onClick={() => openSheet(null)}>{t.close}</button>
    </Sheet>
  );
}

function PickDateSheet({ date, onPick }: { date: string; onPick: (d: string) => void }) {
  const { today, openSheet } = useDiary();
  const [m, setM] = useState(monthOf(date || today));
  const count = daysBetween(`${m}-01`, `${addMonths(m, 1)}-01`);
  return (
    <Sheet label={t.chequeDate}>
      <div className="row turn">
        <button className="ib" aria-label={t.prevMonth} onClick={() => setM(addMonths(m, -1))}><ChevronLeft aria-hidden /></button>
        <b className="sp mid" aria-live="polite">{monthName(m)} {m.slice(0, 4)}</b>
        <button className="ib" aria-label={t.nextMonth} onClick={() => setM(addMonths(m, 1))}><ChevronRight aria-hidden /></button>
      </div>
      <div className="cal days">
        {t.days.map((d) => <span key={d}>{d}</span>)}
        {Array.from({ length: weekday(`${m}-01`) }, (_, i) => <span key={`x${i}`} />)}
        {Array.from({ length: count }, (_, i) => addDays(`${m}-01`, i)).map((d) => {
          const shut = isBankClosed(d, HOLIDAYS);
          return (
            <button key={d} className={`cd ${shut ? 'shut' : ''} ${d === today ? 'now' : ''} ${d === date ? 'picked' : ''}`} aria-pressed={d === date}
              aria-label={`${t.days[weekday(d)]} ${shortDate(d)}${shut ? `, ${t.closed}` : ''}`} onClick={() => { onPick(d); openSheet(null); }}>
              {+d.slice(8)}{d === today && <u>{t.today}</u>}
            </button>
          );
        })}
      </div>
      <p className="note"><Landmark aria-hidden />{holidaysKnown(m.slice(0, 4)) ? t.striped : t.noHolidays(m.slice(0, 4))}</p>
      <button className="go2" onClick={() => openSheet(null)}>{t.close}</button>
    </Sheet>
  );
}

function ConfirmSheet({ cheque: c, warning, editing, onYes }: { cheque: DiaryCheque; warning: string | null; editing: boolean; onYes: () => void }) {
  const { openSheet } = useDiary();
  return (
    <Sheet label={editing ? t.sureChange : t.sureSave}>
      <SlipBox c={c} tone="coming" />
      {warning && <div className="live late gap"><div className="l1 small"><TriangleAlert aria-hidden /><span>{warning}</span></div></div>}
      <button className="go g" onClick={onYes}><Check aria-hidden />{t.yesSave}</button>
      <button className="go2" onClick={() => openSheet(null)}>{t.goBack}</button>
    </Sheet>
  );
}

function DealerSheet({ dealer, startName, onSaved }: { dealer?: Dealer; startName?: string; onSaved?: (d: Dealer) => void }) {
  const { dealers, store, send, openSheet } = useDiary();
  const [name, setName] = useState(dealer?.name ?? startName ?? '');
  const [hidden, setHidden] = useState(dealer?.hidden ?? false);
  const clean = name.trim().replace(/\s+/g, ' ');
  const same = dealers.find((d) => d.id !== dealer?.id && d.name.toLowerCase() === clean.toLowerCase());
  return (
    <Sheet label={dealer ? t.editDealer : t.newDealer}>
      <form onSubmit={(e) => {
        e.preventDefault();
        if (!clean || same) return;
        const d: Dealer = { id: dealer?.id ?? store.newDealerId(), name: clean, creditDays: dealer?.creditDays ?? 0, lastAmountCents: dealer?.lastAmountCents ?? 0, hidden };
        send(store.saveDealer(d)); openSheet(null); play('done'); onSaved?.(d);
      }}>
        <label className="field">{t.name}<input autoFocus value={name} maxLength={60} autoComplete="off" onChange={(e) => setName(e.target.value)} /></label>
        {same && <p className="warnline" role="alert">{t.dealerExists}</p>}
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
  if (sheet.kind === 'budget') return <BudgetSheet key={sheet.month} first={sheet.month} />;
  if (sheet.kind === 'dealer') return <DealerSheet key="dealer" dealer={sheet.dealer} startName={sheet.name} onSaved={sheet.onSaved} />;
  if (sheet.kind === 'pick-dealer') return <PickDealerSheet key="pick" dealerId={sheet.dealerId} onPick={sheet.onPick} />;
  if (sheet.kind === 'pick-date') return <PickDateSheet date={sheet.date} onPick={sheet.onPick} />;
  if (sheet.kind === 'confirm') return <ConfirmSheet cheque={sheet.cheque} warning={sheet.warning} editing={sheet.editing} onYes={sheet.onYes} />;
  const c = cheques.find((x) => x.id === sheet.id);
  if (!c) return null;
  return sheet.kind === 'paid' ? <PaidSheet key={`p${c.id}`} c={c} /> : <ChequeSheet key={`c${c.id}`} c={c} />;
}
