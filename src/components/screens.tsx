'use client';
import { Banknote, Bell, CalendarDays, Check, ChevronLeft, ChevronRight, Clock, Delete, Landmark, LogOut, Pencil, Plus, RotateCcw, Search, TicketCheck, TriangleAlert, Wallet, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  addDays, addMonths, bankNeed, checkNewCheque, daysBetween, formatLakhs, formatRs, isBankClosed, matchesSearch, monthOf, monthSummary,
  nextBankDay, stateOf, suggestChequeNo, usesBudget, weekday,
} from '@/domain/cheques';
import type { DiaryCheque, Person } from '@/data/types';
import { t } from '@/i18n/en';
import { go, keepDraft, readDraft, useDiary, type Draft } from './diary';
import { byDate, HOLIDAYS, holidaysKnown, look, monthName, shortDate, tiny } from './format';
import { CanteenSummary } from './canteen';
import { DateChip, Gauge, Slips } from './parts';

const sum = (l: DiaryCheque[]) => l.reduce((n, c) => n + c.amountCents, 0);
const dayLabel = (d: string, total: number) =>
  [`${t.days[weekday(d)]} ${shortDate(d)}`, total ? formatRs(total) : '', isBankClosed(d, HOLIDAYS) ? t.closed : ''].filter(Boolean).join(', ');
function useLists() {
  const { cheques, today } = useDiary();
  const sorted = [...cheques].sort(byDate);
  return {
    waiting: sorted.filter((c) => stateOf(c, today) === 'waiting'),
    coming: sorted.filter((c) => ['today', 'soon', 'coming'].includes(stateOf(c, today))),
    expired: sorted.filter((c) => stateOf(c, today) === 'expired'),
    paid: sorted.filter((c) => c.status === 'paid').reverse(), all: [...sorted].reverse(),
  };
}

function Face({ person, large }: { person: Person; large?: boolean }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className={`face ${large ? 'large' : ''}`} aria-hidden>
      {person.photo && !broken
        // eslint-disable-next-line @next/next/no-img-element -- Google's own small picture; there is no image server
        ? <img src={person.photo} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
        : (person.name[0] ?? '?').toUpperCase()}
    </span>
  );
}

// ---------- Home ----------
export function Home() {
  const { cheques, budgets, hasBudget, today, month, store, dealerName, openSheet, person, canteen } = useDiary();
  const { waiting, coming, expired } = useLists();
  const s = monthSummary(cheques, budgets, month, 0);
  const need = bankNeed(cheques, today);
  const next = coming[0];
  const items = [
    ...waiting.map((c) => ({ I: Clock, k: c.id, words: t.tickWaiting(dealerName(c), formatRs(c.amountCents)) })),
    ...(need.total ? [{ I: Landmark, k: 'bank', words: t.tickBank(formatRs(need.total)) }] : []),
    ...(next ? [{ I: CalendarDays, k: 'next', words: t.tickNext(dealerName(next), shortDate(next.chequeDate)) }] : []),
  ];
  if (!items.length) items.push({ I: Check, k: 'calm', words: t.tickCalm });
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i))
    .map((d) => ({ d, total: sum(cheques.filter((c) => c.status === 'given' && c.chequeDate === d)) }));
  const top = Math.max(1, ...week.map((x) => x.total));
  const alerts = waiting.length + expired.length;
  return (
    <div className="scr">
      <header className="top">
        {store.practice && <p className="practice">{t.practice}</p>}
        <div className="row">
          <button className="mon" onClick={() => go('months')}>{monthName(month)} {month.slice(0, 4)}<ChevronRight aria-hidden /></button><span className="sp" />
          <button className="ib" aria-label={t.changeBudget} onClick={() => openSheet({ kind: 'budget', month })}><Wallet aria-hidden /></button>
          <button className="ib" aria-label={`${t.alerts} ${alerts}`} onClick={() => go('alerts')}><Bell aria-hidden />{alerts > 0 && <span className="dot">{alerts}</span>}</button>
          <button aria-label={t.profile} onClick={() => go('profile')}><Face person={person} /></button>
        </div>
        {hasBudget ? <>
          <p className="say">{s.over ? t.overBy : t.canGive}</p>
          <p className={`big ${s.over ? 'bad' : ''}`} data-testid="left">{formatRs(s.over || s.left)}</p>
          <Gauge s={s} />
          <div className="keys">
            <span><i className="g1" />{t.paid}<b>{formatLakhs(s.paid)}</b></span>
            <span><i className={s.over ? 'g3' : 'g2'} />{t.toPay}<b>{formatLakhs(s.unpaid)}</b></span>
            <span className="end">{t.budget}<b>{formatLakhs(s.budget)}</b></span>
          </div>
        </> : <>
          <p className="say first">{t.noBudget}</p>
          <button className="go" onClick={() => openSheet({ kind: 'budget', month })}><Wallet aria-hidden />{t.setBudget(monthName(month))}</button>
        </>}
      </header>
      <button className={`tick ${waiting.length ? '' : 'calm'}`} aria-label={`${t.alerts}. ${items.map((x) => x.words).join('. ')}`} onClick={() => go('alerts')}>
        <div className="run" aria-hidden>{[0, 1].flatMap((n) => items.map((x) => <span key={`${n}${x.k}`}><x.I />{x.words}</span>))}</div>
      </button>
      <section className="sec">
        <h2>{t.waitingTitle}{need.late > 0 && <em className="red">{formatRs(need.late)}</em>}</h2>
        <Slips list={waiting} empty={t.nothingWaiting} />
      </section>
      <section className="sec tight">
        <h2>{t.next7}<em>{formatRs(need.upcoming)}</em></h2>
        <div className="week">
          {week.map(({ d, total }, i) => (
            <button key={d} aria-label={dayLabel(d, total)} className={`day ${isBankClosed(d, HOLIDAYS) ? 'shut' : ''} ${i ? '' : 'now'}`} onClick={() => go('calendar', { d })}>
              {total > 0 && <><u>{tiny(total)}</u><i style={{ height: 14 + (total / top) * 42 }} /></>}
              <b>{+d.slice(8)}</b>{t.days[weekday(d)]}
            </button>
          ))}
        </div>
        <p className="note"><Landmark aria-hidden />{t.striped}</p>
      </section>
      <section className="sec">
        <h2>{t.comingUp}</h2>
        {cheques.length ? <Slips list={coming.slice(0, 5)} empty={t.nothingComing} />
          : <button className="go" onClick={() => go('add')}><Plus aria-hidden />{t.firstCheque}</button>}
      </section>
      <section className="sec">
        <h2>{t.canteen}</h2>
        <button className="mrow coming" onClick={() => go('canteen')}>
          {canteen ? <CanteenSummary c={canteen} at={canteen.savedAt} /> : <span className="row"><b>{t.canteenSetup}</b><ChevronRight className="end" aria-hidden /></span>}
        </button>
      </section>
    </div>
  );
}

// ---------- New or changed cheque ----------
export function AddCheque({ editId }: { editId: string | null }) {
  const { cheques } = useDiary();
  const old = editId ? cheques.find((c) => c.id === editId && c.status === 'given') : undefined;
  return <ChequeForm key={old?.id ?? 'new'} old={old} />;
}
function ChequeForm({ old }: { old?: DiaryCheque }) {
  const { cheques, dealers, budgets, hasBudget, today, store, send, showToast, openSheet, dealerName } = useDiary();
  const [kept] = useState<Draft | null>(() => (old ? null : readDraft()));
  useEffect(() => keepDraft(null), []);
  const [dealerId, setDealerId] = useState<string | null>(old?.dealerId ?? kept?.dealerId ?? null);
  const [amount, setAmount] = useState(old?.amountCents ?? kept?.amountCents ?? 0);
  const [date, setDate] = useState(old?.chequeDate ?? kept?.chequeDate ?? addDays(today, 15));
  const [ownDate, setOwnDate] = useState(!!old || !!kept);
  const suggested = suggestChequeNo(cheques);
  const [typedNo, setTypedNo] = useState<string | null>(kept?.chequeNo ?? null);
  const [editNo, setEditNo] = useState(false);
  const no = old?.chequeNo ?? typedNo ?? suggested;

  const uses = new Map<string, number>();
  cheques.forEach((c) => uses.set(c.dealerId, (uses.get(c.dealerId) ?? 0) + 1));
  const shown = dealers.filter((d) => !d.hidden || d.id === dealerId)
    .sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0) || a.name.localeCompare(b.name));
  const dealer = dealers.find((d) => d.id === dealerId);
  const others = old ? cheques.filter((c) => c.id !== old.id) : cheques;
  const twin = old ? undefined : cheques.find((c) => c.chequeNo === no);
  const check = checkNewCheque(others, budgets, 0, amount, date, HOLIDAYS);
  const month = monthOf(date);
  const over = hasBudget && check.level === 'over';
  const open = nextBankDay(date, HOLIDAYS);
  const quick = [0, 7, 15, 30, 45].map((n) => ({ n, d: addDays(today, n) }));

  const pickDealer = (id: string, days: number) => { setDealerId(id); if (!ownDate) setDate(addDays(today, days)); };
  const dates = useRef<HTMLDivElement>(null);
  const pickDate = (d: string) => {
    setDate(d); setOwnDate(true);
    // A date of his own is shown first in the row, so bring the row back to its start.
    if (!quick.some((x) => x.d === d)) dates.current?.scrollTo({ left: 0 });
  };
  const press = (k: string) => {
    const now = amount ? String(Math.floor(amount / 100)) : '';
    const n = k === 'del' ? now.slice(0, -1) : now + k;
    if (n.length <= 9) setAmount(Number(n) * 100);
  };
  const save = () => {
    if (!dealer || !amount || !no || twin) return;
    const input = { chequeNo: no, dealerId: dealer.id, dealerName: dealer.name, amountCents: amount, chequeDate: date };
    const again = () => { showToast(null); keepDraft(input); go('add'); };
    if (old) send(store.editCheque(input)); else send(store.addCheque(input, dealer), again);
    go('home', {}, true);
    const s = check.after;
    showToast({
      title: t.saved(no), sub: hasBudget ? `${monthName(month)}: ${s.over ? t.over(formatRs(s.over)) : t.left(formatRs(s.left))}` : dealer.name,
      action: { label: t.change, run: () => { showToast(null); go('add', { id: no }); } },
    });
  };
  const missing = !no ? t.enterNo : !dealer ? t.chooseDealer : !amount ? t.enterAmount : twin ? t.duplicate(no) : null;

  return (
    <div className="scr add">
      <div className="row">
        <button className="ib" aria-label={t.close} onClick={() => go('home', {}, true)}><X aria-hidden /></button>
        <h1>{old ? t.editCheque(old.chequeNo) : t.newCheque}</h1><span className="sp" />
        {!old && (editNo || !no
          ? <input className="noinput" autoFocus={editNo} inputMode="numeric" maxLength={12} aria-label={t.chequeNumber} placeholder={t.no} value={typedNo ?? suggested}
              onChange={(e) => { setTypedNo(e.target.value.replace(/\D/g, '')); setEditNo(true); }} onBlur={() => setEditNo(false)} />
          : <button className="meta nobtn" aria-label={`${t.chequeNumber} ${no}, ${t.change}`} onClick={() => setEditNo(true)}>{t.no} <b>{no}</b><Pencil aria-hidden /></button>)}
      </div>
      {twin && <div className="live late row" role="alert"><span className="sp">{t.duplicate(no)}</span><button className="inline" onClick={() => openSheet({ kind: 'cheque', id: twin.id })}>{t.open}</button></div>}
      {hasBudget ? (
        <div className={`live ${over ? 'late over' : check.level === 'near' ? 'soon' : 'paid'}`} role="status">
          <div className="l1">{over ? <TriangleAlert aria-hidden /> : check.level === 'near' ? <Clock aria-hidden /> : <Check aria-hidden />}
            <span>{over ? t.monthOver(monthName(month), formatRs(check.after.over)) : t.leftAfter(monthName(month), formatRs(check.after.left))}</span></div>
          {over ? check.suggestedDate && (
            <button className="fix" onClick={() => pickDate(check.suggestedDate ?? date)}><CalendarDays aria-hidden />
              <span>{t.useInstead(shortDate(check.suggestedDate), monthName(check.suggestedDate), formatLakhs(check.suggestedLeft))}</span></button>
          ) : <Gauge s={check.after} />}
        </div>
      ) : <button className="live soon l1" onClick={() => openSheet({ kind: 'budget', month: monthOf(today) })}><Wallet aria-hidden />{t.setBudget(monthName(today))}</button>}
      <div className="chips dl" role="group" aria-label={t.dealer}>
        <button className="chip" onClick={() => openSheet({ kind: 'dealer', onSaved: (d) => pickDealer(d.id, d.creditDays) })}><Plus aria-hidden />{t.newShort}</button>
        {shown.map((d) => <button key={d.id} className={`chip ${d.id === dealerId ? 'on' : ''}`} aria-pressed={d.id === dealerId} onClick={() => pickDealer(d.id, d.creditDays)}>{d.name}</button>)}
        {old && !dealer && <span className="chip on">{dealerName(old)}</span>}
      </div>
      <div className="amt">
        <div><small>{amount ? formatLakhs(amount) : t.amount}</small><b data-testid="amount">{formatRs(amount)}</b></div>
        {dealer && dealer.lastAmountCents > 0 && dealer.lastAmountCents !== amount &&
          <button className="usual" onClick={() => setAmount(dealer.lastAmountCents)}>{t.lastTime}<br />{formatRs(dealer.lastAmountCents)}</button>}
      </div>
      <div className="chips" ref={dates} role="group" aria-label={t.chequeDate}>
        {!quick.some((x) => x.d === date) && <span className="chip on"><span>{shortDate(date)}<small>{t.days[weekday(date)]}</small></span></span>}
        {quick.map(({ n, d }) => <button key={n} className={`chip ${d === date ? 'on' : ''}`} aria-pressed={d === date} onClick={() => pickDate(d)}><span>{shortDate(d)}<small>{n ? t.nDays(n) : t.today}</small></span></button>)}
        <DateChip value={date} label={t.pickDate} onPick={pickDate}><CalendarDays aria-hidden />{t.pick}</DateChip>
      </div>
      {open !== date && <div className="meta"><Landmark aria-hidden /><span>{t.bankClosed(shortDate(date))} <b>{t.days[weekday(open)]} {shortDate(open)}</b></span></div>}
      <div className="sp" />
      <div className="pad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'del'].map((k) => (
          <button key={k} aria-label={k === 'del' ? t.del : undefined} onClick={() => press(k)}>{k === 'del' ? <Delete aria-hidden /> : k}</button>
        ))}
      </div>
      <button className="go" disabled={!!missing} onClick={save}>{missing ?? (over ? t.saveAnyway : old ? t.saveChanges : t.save)}</button>
    </div>
  );
}

// ---------- Cheques ----------
type Filter = 'waiting' | 'coming' | 'paid' | 'all';
export function Cheques() {
  const { dealerName, loadOlder } = useDiary();
  const lists = useLists();
  const [picked, setPicked] = useState<Filter>('waiting');
  const [q, setQ] = useState('');
  const filter = q.trim() ? 'all' : picked;
  const rows = lists[filter].filter((c) => matchesSearch(c, dealerName(c), q));
  const tabs: [Filter, string][] = [['waiting', t.fWaiting], ['coming', t.fComing], ['paid', t.fPaid], ['all', t.fAll]];
  return (
    <div className="scr">
      <header className="ph"><h1>{t.cheques}</h1>
        <div className="find"><Search aria-hidden /><input type="search" placeholder={t.search} aria-label={t.searchLabel} value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </header>
      <div className="sec">
        <div className="chips filters">{tabs.map(([f, label]) => <button key={f} className={`chip ${filter === f ? 'on' : ''}`} aria-pressed={filter === f} onClick={() => { setPicked(f); setQ(''); }}>{label} {lists[f].length}</button>)}</div>
        <Slips list={rows} empty={t.noCheques} />
        {loadOlder && (filter === 'all' || filter === 'paid') && <button className="go2" onClick={loadOlder}>{t.older}</button>}
      </div>
    </div>
  );
}

// ---------- Calendar ----------
export function Calendar({ day }: { day: string | null }) {
  const { cheques, budgets, hasBudget, today, ensureMonth, openSheet } = useDiary();
  const chosen = day && /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(day) ? day : today;
  const m = monthOf(chosen);
  useEffect(() => ensureMonth(m), [ensureMonth, m]);
  const s = monthSummary(cheques, budgets, m, 0);
  const days = Array.from({ length: daysBetween(`${m}-01`, `${addMonths(m, 1)}-01`) }, (_, i) => addDays(`${m}-01`, i));
  const show = (d: string) => go('calendar', { d }, true);
  const turn = (n: number) => { const x = addMonths(m, n); show(x === monthOf(today) ? today : `${x}-01`); };
  const holiday = HOLIDAYS[chosen];
  return (
    <div className="scr">
      <header className="ph">
        <div className="row">
          <button className="ib" aria-label={t.prevMonth} onClick={() => turn(-1)}><ChevronLeft aria-hidden /></button>
          <h1 className="sp mid">{monthName(m)} {m.slice(0, 4)}</h1>
          <button className="ib" aria-label={t.nextMonth} onClick={() => turn(1)}><ChevronRight aria-hidden /></button>
        </div>
        <button className="calsum" onClick={() => openSheet({ kind: 'budget', month: m })}>
          {t.given(formatRs(s.given))}{hasBudget && `, ${s.over ? t.over(formatRs(s.over)) : t.left(formatRs(s.left))}`}<Wallet aria-label={t.changeBudget} />
        </button>
      </header>
      <div className="sec calsec">
        <div className="cal">
          {t.days.map((d) => <span key={d}>{d}</span>)}
          {Array.from({ length: weekday(`${m}-01`) }, (_, i) => <span key={`x${i}`} />)}
          {days.map((d) => {
            const on = cheques.filter((c) => c.chequeDate === d && usesBudget(c));
            const lead = on.find((c) => c.status === 'given') ?? on[0];
            return (
              <button key={d} aria-label={dayLabel(d, sum(on))} aria-pressed={d === chosen} onClick={() => show(d)}
                className={`cd ${lead ? `has ${look(lead, today).tone}` : ''} ${isBankClosed(d, HOLIDAYS) ? 'shut' : ''} ${d === chosen ? 'sel' : ''}`}>
                {+d.slice(8)}{lead && <u>{tiny(sum(on))}</u>}
              </button>
            );
          })}
        </div>
        {!holidaysKnown(m.slice(0, 4)) && <p className="note"><Landmark aria-hidden />{t.noHolidays(m.slice(0, 4))}</p>}
        <h2 className="after">{t.days[weekday(chosen)]} {shortDate(chosen)}</h2>
        <Slips list={cheques.filter((c) => c.chequeDate === chosen).sort(byDate)} empty={holiday ? t.closedFor(holiday) : t.noneToday} />
      </div>
    </div>
  );
}

// ---------- Months ----------
export function Months() {
  const { cheques, budgets, month, from, dealers, loadOlder } = useDiary();
  const used = cheques.filter((c) => usesBudget(c) && monthOf(c.chequeDate) >= from).map((c) => monthOf(c.chequeDate)).sort();
  const list: ReturnType<typeof monthSummary>[] = [];
  if (used.length) {
    const last = used.at(-1) ?? month;
    const first = used[0] ?? month;
    for (let m = last > month ? last : month; m >= first; m = addMonths(m, -1)) list.push(monthSummary(cheques, budgets, m, 0));
  }
  const top = Math.max(1, ...list.flatMap((s) => [s.budget, s.given]));
  const since = addMonths(month, -5);
  const most = dealers.map((d) => ({ d, n: sum(cheques.filter((c) => c.dealerId === d.id && usesBudget(c) && monthOf(c.chequeDate) >= since && monthOf(c.chequeDate) <= month)) }))
    .filter((x) => x.n).sort((a, b) => b.n - a.n).slice(0, 3);
  const openMonth = (m: string) => go('calendar', { d: cheques.filter((c) => monthOf(c.chequeDate) === m).sort(byDate)[0]?.chequeDate ?? `${m}-01` });
  return (
    <div className="scr">
      <header className="ph"><h1>{t.monthsTab}</h1><p>{t.monthsHint}</p></header>
      <div className="sec">
        {list.map((s) => (
          <button key={s.month} className={`mrow ${s.over ? 'late' : s.month === month ? 'soon' : s.month > month ? 'coming' : 'paid'}`} onClick={() => openMonth(s.month)}>
            <span className="row"><b>{monthName(s.month)}{s.month.slice(0, 4) !== month.slice(0, 4) && ` ${s.month.slice(0, 4)}`}</b><em>{s.over ? t.over(formatRs(s.over)) : t.left(formatRs(s.left))}</em></span>
            <span className="mb"><i style={{ width: `${(s.given / top) * 100}%` }} /><s style={{ left: `calc(${(s.budget / top) * 100}% - 3px)` }} /></span>
            <small>{t.gave(formatLakhs(s.given), formatLakhs(s.budget))}</small>
          </button>
        ))}
        {!list.length && <div className="empty">{t.noMonths}</div>}
        {loadOlder && <button className="go2" onClick={loadOlder}>{t.older}</button>}
        {most.length > 0 && <h2 className="after">{t.payMost}</h2>}
        {most.map(({ d, n }) => <button key={d.id} className="mrow" onClick={() => go('dealer', { id: d.id })}><span className="row"><b>{d.name}</b><em className="plain">{formatLakhs(n)}</em></span></button>)}
      </div>
    </div>
  );
}

// ---------- Dealer ----------
export function DealerPage({ id }: { id: string | null }) {
  const { cheques, dealers, loadOlder, openSheet } = useDiary();
  const d = dealers.find((x) => x.id === id);
  const list = cheques.filter((c) => c.dealerId === id).sort(byDate).reverse();
  const open = list.filter((c) => c.status === 'given');
  return (
    <div className="scr">
      <header className="ph">
        <div className="row">
          <button className="ib" aria-label={t.back} onClick={() => window.history.length > 1 ? window.history.back() : go('home')}><ChevronLeft aria-hidden /></button>
          <h1 className="sp">{d?.name ?? list[0]?.dealerName ?? t.dealer}</h1>
          {d && <button className="ib" aria-label={t.editDealer} onClick={() => openSheet({ kind: 'dealer', dealer: d })}><Pencil aria-hidden /></button>}
        </div>
        <p className="say">{t.stillOpen}</p><p className="big mid-big">{formatRs(sum(open))}</p>
        {d && <p>{t.dealerLine(open.length, list.length, d.creditDays)}</p>}
      </header>
      <div className="sec"><Slips list={list} empty={t.noCheques} />{loadOlder && <button className="go2" onClick={loadOlder}>{t.older}</button>}</div>
    </div>
  );
}

// ---------- Alerts ----------
export function Alerts() {
  const { cheques, today } = useDiary();
  const { waiting, expired } = useLists();
  const n = bankNeed(cheques, today);
  return (
    <div className="scr">
      <header className="ph"><div className="row"><button className="ib" aria-label={t.back} onClick={() => go('home')}><ChevronLeft aria-hidden /></button><h1>{t.alerts}</h1></div></header>
      <div className="sec">
        <h2>{t.waitingTitle}</h2><Slips list={waiting} empty={t.nothingWaiting} />
        {expired.length > 0 && <><h2 className="after">{t.expiredTitle}</h2><p className="hint">{t.expiredHint}</p><Slips list={expired} empty="" /></>}
        <h2 className="after"><Banknote aria-hidden />{t.keepTitle}</h2>
        <div className="mrow soon">
          <span className="row"><b>{t.waitingCheques}</b><em>{formatRs(n.late)}</em></span>
          <span className="row"><b>{t.next7}</b><em>{formatRs(n.upcoming)}</em></span>
          <span className="row totalrow"><b>{t.total}</b><em>{formatRs(n.total)}</em></span>
        </div>
      </div>
    </div>
  );
}

// ---------- Profile ----------
export function Profile() {
  const { person, store, leave, showToast, cheques, budgets, hasBudget, month, dealers, openSheet } = useDiary();
  const [leaving, setLeaving] = useState(false);
  const count = cheques.filter((c) => usesBudget(c) && monthOf(c.chequeDate) === month).length;
  const list = [...dealers].sort((a, b) => Number(a.hidden) - Number(b.hidden) || a.name.localeCompare(b.name));
  const out = () => {
    setLeaving(true);
    void leave().then((ok) => {
      setLeaving(false);
      if (!ok) showToast({ title: t.unsent, bad: true });
      else if (store.practice) go('home');
    });
  };
  return (
    <div className="scr">
      <header className="ph">
        <div className="row"><button className="ib" aria-label={t.back} onClick={() => go('home')}><ChevronLeft aria-hidden /></button><h1>{t.profile}</h1></div>
        <div className="who"><Face person={person} large /><div><b>{person.name}</b><span>{person.email}</span></div></div>
      </header>
      <div className="sec">
        <div className="panel">
          <button className="line" onClick={() => openSheet({ kind: 'budget', month })}><Wallet aria-hidden />{t.thisMonth(monthName(month))}<em>{hasBudget ? formatLakhs(budgets[month] ?? 0) : t.notSet}</em><ChevronRight aria-hidden /></button>
          <button className="line" onClick={() => go('cheques')}><TicketCheck aria-hidden />{t.chequesGiven}<em>{count}</em><ChevronRight aria-hidden /></button>
        </div>
        <h2 className="after">{t.dealersTitle}<button className="inline end-btn" onClick={() => openSheet({ kind: 'dealer' })}><Plus aria-hidden />{t.newShort}</button></h2>
        {list.length ? <div className="panel">{list.map((d) => (
          <button key={d.id} className="line" onClick={() => go('dealer', { id: d.id })}>{d.name}<em>{d.hidden ? t.hiddenTag : t.nDays(d.creditDays)}</em><ChevronRight aria-hidden /></button>
        ))}</div> : <div className="empty">{t.noDealers}</div>}
        <div className="panel leave"><button className="line red" disabled={leaving} onClick={out}>{store.practice ? <RotateCcw aria-hidden /> : <LogOut aria-hidden />}{store.practice ? t.practiceReset : t.signOut}</button></div>
      </div>
    </div>
  );
}
