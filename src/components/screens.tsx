'use client';
import { Ban, Banknote, Bell, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Clock, Delete, Landmark, LogOut, Mail, Moon, MousePointerClick, Pencil, Plus, RotateCcw, Search, Settings as Gear, Sun, TicketCheck, TriangleAlert, Volume2, Wallet, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDays, addMonths, bankNeed, checkNewCheque, daysBetween, formatLakhs, formatRs, isBankClosed, leadCheque, levelOf, matchesSearch, monthOf, monthSummary,
  nextBankDay, notices, overview, stateOf, usesBudget, weekday, type Notice,
} from '@/domain/cheques';
import type { DiaryCheque, Person } from '@/data/types';
import { t } from '@/i18n/en';
import { go, keepDraft, readDraft, useDiary, type Draft, type Screen } from './diary';
import { byDate, HOLIDAYS, holidaysKnown, look, monthName, savedText, shortDate, tiny } from './format';
import { CanteenSummary } from './canteen';
import { Gauge, Slips } from './parts';
import { play, setSound, type SoundGroup } from './sound';
import type { Theme } from './theme';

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
/** Totals and the last months. They never depend on a budget. */
function Glance() {
  const { cheques, month, today } = useDiary();
  const o = overview(cheques, month, today);
  const six = Array.from({ length: 6 }, (_, i) => monthSummary(cheques, {}, addMonths(month, i - 3), 0));
  const top = Math.max(1, ...six.map((x) => x.given));
  const openMonth = (m: string) => go('calendar', { d: m === month ? today : `${m}-01` });
  const change = o.changePct === null ? t.nothingThen : o.changePct === 0 ? t.sameAsNow : t.changed(o.changePct);
  if (!cheques.length) return null;
  return (
    <section className="sec" aria-label={t.glance}>
      <h2>{t.glance}</h2>
      <div className="flows">
        <button className="flow coming" onClick={() => openMonth(month)}><small>{t.givenIn(monthName(month))}</small><b>{formatRs(o.given)}</b><span>{t.nCheques(o.count)}</span></button>
        <button className="flow paid" onClick={() => openMonth(month)}><small>{t.paidSoFar}</small><b>{formatRs(o.paid)}</b><span>{t.nCheques(o.paidCount)}</span></button>
        <button className="flow soon" onClick={() => go('cheques')}><small>{t.stillOpen}</small><b>{formatRs(o.open)}</b><span>{t.nCheques(o.openCount)}, {t.allMonths}</span></button>
        <button className="flow off" onClick={() => openMonth(addMonths(month, -1))}><small>{t.givenIn(monthName(addMonths(month, -1)))}</small><b>{formatRs(o.lastGiven)}</b><span>{change}</span></button>
      </div>
      <div className="six" role="group" aria-label={t.sixMonths}>
        {six.map((m) => (
          <button key={m.month} className={m.month === month ? 'now' : ''} onClick={() => openMonth(m.month)}
            aria-label={`${monthName(m.month)}: ${formatRs(m.given)}. ${t.paid} ${formatRs(m.paid)}. ${t.toPay} ${formatRs(m.unpaid)}`}>
            <u>{m.given ? tiny(m.given) : '0'}</u>
            <span className="stack">
              {m.unpaid > 0 && <i className="g2" style={{ height: `${(m.unpaid / top) * 96}%` }} />}
              {m.paid > 0 && <i className="g1" style={{ height: `${(m.paid / top) * 96}%` }} />}
            </span>
            {monthName(m.month).slice(0, 3)}
          </button>
        ))}
      </div>
      <div className="legend under"><span><i className="g1" />{t.paid}</span><span><i className="g2" />{t.toPay}</span></div>
    </section>
  );
}

export function Home() {
  const { cheques, budgets, hasBudget, today, month, store, dealerName, openSheet, person, canteen, prefs } = useDiary();
  const { waiting, coming } = useLists();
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
  const opened = prefs?.seen ?? [];
  const alerts = notices(cheques, budgets, today).filter((n) => !opened.includes(n.id)).length;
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
          <p className="say">{t.givenIn(monthName(month))}</p>
          <p className="big" data-testid="given">{formatRs(s.given)}</p>
          {/* With no budget the whole bar is what was given, so nothing can be "over". */}
          <Gauge s={{ ...s, over: 0 }} />
          <div className="keys">
            <span><i className="g1" />{t.paid}<b>{formatLakhs(s.paid)}</b></span>
            <span className="end"><i className="g2" />{t.toPay}<b>{formatLakhs(s.unpaid)}</b></span>
          </div>
          <button className="go2 with-icon" onClick={() => openSheet({ kind: 'budget', month })}><Wallet aria-hidden />{t.setBudget(monthName(month))}</button>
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
      <Glance />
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
  // A new cheque starts empty: he copies the number and the date from the paper.
  const [no, setNo] = useState(old?.chequeNo ?? kept?.chequeNo ?? '');
  const [dealerId, setDealerId] = useState<string | null>(old?.dealerId ?? kept?.dealerId ?? null);
  const [date, setDate] = useState(old?.chequeDate ?? kept?.chequeDate ?? '');
  const [amount, setAmount] = useState(old?.amountCents ?? kept?.amountCents ?? 0);

  const dealer = dealers.find((d) => d.id === dealerId);
  const others = old ? cheques.filter((c) => c.id !== old.id) : cheques;
  const twin = old ? undefined : cheques.find((c) => c.chequeNo === no);
  // Until a date is chosen the line shows this month as it stands.
  const check = checkNewCheque(others, budgets, 0, date ? amount : 0, date || today);
  const month = monthName(date || today);
  const over = hasBudget && check.level === 'over';
  const open = date && nextBankDay(date, HOLIDAYS);

  const press = (k: string) => {
    const now = amount ? String(Math.floor(amount / 100)) : '';
    const n = k === 'del' ? now.slice(0, -1) : now + k;
    if (n.length <= 9) setAmount(Number(n) * 100);
  };
  const missing = !no ? t.enterNo : twin ? t.duplicate(no) : !date ? t.chooseDate : !dealer ? t.chooseDealer : !amount ? t.enterAmount : null;
  const save = () => {
    if (!dealer || missing) return;
    const input = { chequeNo: no, dealerId: dealer.id, dealerName: dealer.name, amountCents: amount, chequeDate: date };
    const again = () => { showToast(null); keepDraft(input); go('add'); };
    if (old) send(store.editCheque(input)); else send(store.addCheque(input, dealer), again);
    openSheet(null);
    go('home', {}, true);
    play(old ? 'done' : 'submitted');
    const s = check.after;
    showToast({
      title: t.saved(no), sub: hasBudget ? `${month}: ${s.over ? t.over(formatRs(s.over)) : t.left(formatRs(s.left))}` : dealer.name,
      action: { label: t.change, run: () => { showToast(null); go('add', { id: no }); } },
    });
  };
  const ask = () => {
    if (!dealer || missing) return;
    openSheet({
      kind: 'confirm', editing: !!old, warning: over ? t.monthOver(month, formatRs(check.after.over)) : null, onYes: save,
      cheque: { id: no, chequeNo: no, dealerId: dealer.id, dealerName: dealer.name, amountCents: amount, chequeDate: date, status: 'given', createdAt: 0 },
    });
  };

  return (
    <div className="scr add">
      <div className="row">
        <button className="ib" aria-label={t.close} onClick={() => go('home', {}, true)}><X aria-hidden /></button>
        <h1>{old ? t.editCheque(old.chequeNo) : t.newCheque}</h1>
      </div>
      {twin && <div className="live late row" role="alert"><span className="sp">{t.duplicate(no)}</span><button className="inline" onClick={() => openSheet({ kind: 'cheque', id: twin.id })}>{t.open}</button></div>}
      {hasBudget ? (
        <div className={`live ${over ? 'late over' : check.level === 'near' ? 'soon' : 'paid'}`} role="status">
          <div className="l1">{over ? <TriangleAlert aria-hidden /> : check.level === 'near' ? <Clock aria-hidden /> : <Check aria-hidden />}
            <span>{over ? t.monthOver(month, formatRs(check.after.over)) : date && amount ? t.leftAfter(month, formatRs(check.after.left)) : `${month}: ${t.left(formatRs(check.after.left))}`}</span></div>
          {!over && <Gauge s={check.after} />}
        </div>
      ) : <button className="live soon l1" onClick={() => openSheet({ kind: 'budget', month: monthOf(today) })}><Wallet aria-hidden />{t.setBudget(monthName(today))}</button>}
      <div className="pair">
        {old ? <div className="box"><small>{t.chequeNumber}</small><b>{old.chequeNo}</b></div> : (
          <label className={`box ${twin ? 'wrong' : ''}`}><small>{t.chequeNumber}</small>
            <input inputMode="numeric" autoComplete="off" enterKeyHint="done" maxLength={12} required aria-label={t.chequeNumber} placeholder={t.typeIt} value={no}
              onChange={(e) => setNo(e.target.value.replace(/\D/g, ''))} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
          </label>
        )}
        <button className="box" onClick={() => openSheet({ kind: 'pick-date', date, onPick: setDate })}>
          <small>{t.chequeDate}</small><b className={date ? '' : 'blank'}>{date ? `${t.days[weekday(date)]} ${shortDate(date)}` : t.choose}</b><CalendarDays aria-hidden />
        </button>
      </div>
      <button className="box" onClick={() => openSheet({ kind: 'pick-dealer', dealerId, onPick: setDealerId })}>
        <small>{t.dealer}</small><b className={dealerId ? '' : 'blank'}>{dealer?.name ?? (old && dealerId === old.dealerId ? dealerName(old) : t.choose)}</b><ChevronDown aria-hidden />
      </button>
      <div className="amt">
        <div><small>{amount ? formatLakhs(amount) : t.amount}</small><b data-testid="amount">{formatRs(amount)}</b></div>
        {dealer && dealer.lastAmountCents > 0 && dealer.lastAmountCents !== amount &&
          <button className="usual" onClick={() => setAmount(dealer.lastAmountCents)}>{t.lastTime}<br />{formatRs(dealer.lastAmountCents)}</button>}
      </div>
      {date && open !== date && <div className="meta"><Landmark aria-hidden /><span>{t.bankClosed(shortDate(date))} <b>{t.days[weekday(open)]} {shortDate(open)}</b></span></div>}
      <div className="sp" />
      <div className="pad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'del'].map((k) => (
          <button key={k} aria-label={k === 'del' ? t.del : undefined} onClick={() => press(k)}>{k === 'del' ? <Delete aria-hidden /> : k}</button>
        ))}
      </div>
      <button className="go" disabled={!!missing} onClick={ask}>{missing ?? (over ? t.saveAnyway : old ? t.saveChanges : t.save)}</button>
    </div>
  );
}

// ---------- Cheques ----------
type Filter = 'waiting' | 'coming' | 'paid' | 'all';
export function Cheques() {
  const { dealerName, loadOlder } = useDiary();
  const lists = useLists();
  const [picked, setPicked] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const filter = q.trim() ? 'all' : picked;
  const rows = lists[filter].filter((c) => matchesSearch(c, dealerName(c), q));
  const tabs: [Filter, string][] = [['all', t.fAll], ['waiting', t.fWaiting], ['coming', t.fComing], ['paid', t.fPaid]];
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
          {t.given(formatRs(s.given))}{hasBudget && <span className={{ over: 'late', near: 'soon', ok: 'paid' }[levelOf(s)]}>{s.over ? t.over(formatRs(s.over)) : t.left(formatRs(s.left))}</span>}<Wallet aria-label={t.changeBudget} />
        </button>
      </header>
      <div className="sec calsec">
        <div className="cal">
          {t.days.map((d) => <span key={d}>{d}</span>)}
          {Array.from({ length: weekday(`${m}-01`) }, (_, i) => <span key={`x${i}`} />)}
          {days.map((d) => {
            const on = cheques.filter((c) => c.chequeDate === d && usesBudget(c));
            const lead = leadCheque(on, today);
            const tone = lead && look(lead, today).tone;
            return (
              <button key={d} aria-label={dayLabel(d, sum(on)) + (tone ? `, ${t.tones[tone]}` : '')} aria-pressed={d === chosen} onClick={() => show(d)}
                className={`cd ${tone ? `has ${tone}` : ''} ${isBankClosed(d, HOLIDAYS) ? 'shut' : ''} ${d === chosen ? 'sel' : ''}`}>
                {+d.slice(8)}{lead && <u>{tiny(sum(on))}</u>}
              </button>
            );
          })}
        </div>
        <div className="legend under">{(['late', 'soon', 'coming', 'paid'] as const).map((x) => <span key={x} className={x}><i />{t.tones[x]}</span>)}</div>
        {!holidaysKnown(m.slice(0, 4)) && <p className="note"><Landmark aria-hidden />{t.noHolidays(m.slice(0, 4))}</p>}
        <h2 className="after">{t.days[weekday(chosen)]} {shortDate(chosen)}</h2>
        <Slips list={cheques.filter((c) => c.chequeDate === chosen).sort(byDate)} empty={holiday ? t.closedFor(holiday) : t.noneToday} />
      </div>
    </div>
  );
}

// ---------- Months ----------
export function Months() {
  const { cheques, budgets, hasBudget, month, from, dealers, loadOlder } = useDiary();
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
      <header className="ph"><h1>{t.monthsTab}</h1><p>{hasBudget ? t.monthsHint : t.noBudget}</p></header>
      <div className="sec">
        {list.map((s) => (
          <button key={s.month} className={`mrow ${hasBudget && s.over ? 'late' : s.month === month ? 'soon' : s.month > month ? 'coming' : 'paid'}`} onClick={() => openMonth(s.month)}>
            <span className="row"><b>{monthName(s.month)}{s.month.slice(0, 4) !== month.slice(0, 4) && ` ${s.month.slice(0, 4)}`}</b><em>{!hasBudget ? formatRs(s.given) : s.over ? t.over(formatRs(s.over)) : t.left(formatRs(s.left))}</em></span>
            <span className="mb"><i style={{ width: `${(s.given / top) * 100}%` }} />{hasBudget && <s style={{ left: `calc(${(s.budget / top) * 100}% - 3px)` }} />}</span>
            <small>{hasBudget ? t.gave(formatLakhs(s.given), formatLakhs(s.budget)) : t.gaveOnly(formatLakhs(s.given))}</small>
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
        {d && <p>{t.dealerLine(open.length, list.length)}</p>}
      </header>
      <div className="sec"><Slips list={list} empty={t.noCheques} />{loadOlder && <button className="go2" onClick={loadOlder}>{t.older}</button>}</div>
    </div>
  );
}

// ---------- Alerts ----------
const NEWS = {
  over: ['late', TriangleAlert], waiting: ['late', Clock], today: ['soon', CalendarDays], tomorrow: ['soon', CalendarDays], expired: ['off', Ban],
  near: ['soon', Wallet], soon: ['soon', CalendarDays], 'no-budget': ['coming', Wallet],
} as const;
function News({ n, fresh }: { n: Notice; fresh: boolean }) {
  const { cheques, dealerName, openSheet, showToast } = useDiary();
  const c = n.chequeId ? cheques.find((x) => x.id === n.chequeId) : undefined;
  const [tone, Icon] = NEWS[n.kind];
  const open = () => openSheet(c ? { kind: 'cheque', id: c.id } : { kind: 'budget', month: n.month });
  return (
    <article className={`chq news ${tone}`}>
      <div className="stub"><Icon aria-hidden /></div>
      <button className="cb" onClick={open}>
        <b>{c ? dealerName(c) : t.monthBudget(monthName(n.month))}{fresh && <span className="fresh">{t.fresh}</span>}</b>
        {n.amountCents > 0 && <strong>{formatRs(n.amountCents)}</strong>}
        <span className="why">{t.news[n.kind](n.days, c ? shortDate(c.chequeDate) : '')}</span>
      </button>
      {c && <button className="tk" aria-label={t.markPaidLabel(c.chequeNo)} onClick={() => { showToast(null); openSheet({ kind: 'paid', id: c.id }); }}><span>{t.paidQ}</span></button>}
    </article>
  );
}
const POP_AFTER = 1500;
const POP_FOR = 8000;
/** Saves what is new for both accounts, and shows it once at the top. It never covers a sheet or a cheque being typed. */
export function NewsPop({ screen }: { screen: Screen }) {
  const { cheques, budgets, today, prefs, news, store, sheet, toast, dealerName, savePrefs } = useDiary();
  const opened = prefs?.seen ?? [];
  const [pop, setPop] = useState<string[]>([]);
  const tried = useRef(new Set<string>());
  const shown = useRef<string[]>([]);
  const list = useMemo(() => notices(cheques, budgets, today), [cheques, budgets, today]);
  const quiet = screen === 'add' || screen === 'alerts' || sheet !== null || toast !== null;
  useEffect(() => {
    if (!prefs || !news) return;
    // A short wait, so that the database's newest answer is in before anything is announced.
    const timer = setTimeout(() => {
      for (const n of list) {
        if (tried.current.has(n.id) || news.some((x) => x.id === n.id)) continue;
        tried.current.add(n.id);
        store.saveNotice(n).catch(() => {}); // the other phone was first
      }
      if (quiet) return;
      const before = [...(prefs.seen ?? []), ...(prefs.popped ?? []), ...shown.current];
      const fresh = list.filter((n) => !before.includes(n.id)).map((n) => n.id);
      if (!fresh.length) return;
      setPop(fresh);
      shown.current = [...shown.current, ...fresh]; // even if the save below is refused, once is enough
      savePrefs({ popped: list.map((n) => n.id) }, true); // only the current ones, so the list never grows
    }, POP_AFTER);
    return () => clearTimeout(timer);
  }, [list, news, prefs, quiet, savePrefs, store]);
  useEffect(() => {
    if (!pop.length) return;
    const timer = setTimeout(() => setPop([]), POP_FOR);
    return () => clearTimeout(timer);
  }, [pop]);
  const show = list.filter((n) => pop.includes(n.id) && !opened.includes(n.id));
  const n = show[0];
  if (!n || quiet) return null;
  const c = n.chequeId ? cheques.find((x) => x.id === n.chequeId) : undefined;
  const who = c ? dealerName(c) : t.monthBudget(monthName(n.month));
  const words = t.news[n.kind](n.days, c ? shortDate(c.chequeDate) : '');
  return (
    <div className="pop" role="status">
      <button className="popgo" onClick={() => { setPop([]); go('alerts'); }}>
        <Bell aria-hidden />
        <span><b>{show.length > 1 ? t.newNews(show.length) : [who, n.amountCents ? formatRs(n.amountCents) : ''].filter(Boolean).join(', ')}</b>{show.length > 1 ? `${who}: ${words}` : words}</span>
      </button>
      <button className="ib" aria-label={t.close} onClick={() => setPop([])}><X aria-hidden /></button>
    </div>
  );
}
/** What was announced before and is over now, for example because the cheque was paid. */
function Earlier({ current }: { current: string[] }) {
  const { news, cheques, dealerName, openSheet } = useDiary();
  const old = (news ?? []).filter((n) => !current.includes(n.id)).slice(0, 20);
  if (!old.length) return null;
  return (
    <>
      <h2 className="after">{t.earlier}</h2>
      <div className="panel">{old.map((n) => {
        const c = n.chequeId ? cheques.find((x) => x.id === n.chequeId) : undefined;
        const who = c ? `${dealerName(c)}, ${formatRs(c.amountCents)}` : n.chequeId ? t.chequeNo(n.chequeId) : t.monthBudget(monthName(n.month));
        const words = <span className="two"><b>{who}</b>{t.newsThen[n.kind](n.days)}</span>;
        const when = <em>{savedText(n.createdAt)}</em>;
        return c ? <button key={n.id} className="line" onClick={() => openSheet({ kind: 'cheque', id: c.id })}>{words}{when}</button> : <div key={n.id} className="line">{words}{when}</div>;
      })}</div>
    </>
  );
}
export function Alerts() {
  const { cheques, budgets, today, prefs, savePrefs } = useDiary();
  const list = notices(cheques, budgets, today);
  // What was new when he opened the page stays marked "New" until he leaves it.
  const [before] = useState(() => prefs?.seen ?? []);
  const saved = useRef(before.join('|'));
  const ids = list.map((n) => n.id).join('|');
  useEffect(() => {
    if (ids === saved.current) return;
    saved.current = ids;
    savePrefs({ seen: ids.split('|').filter(Boolean) }, true);
  }, [ids, savePrefs]);
  const need = bankNeed(cheques, today);
  return (
    <div className="scr">
      <header className="ph"><div className="row"><button className="ib" aria-label={t.back} onClick={() => go('home')}><ChevronLeft aria-hidden /></button><h1>{t.alerts}</h1></div></header>
      <div className="sec">
        {list.map((n) => <News key={n.id} n={n} fresh={!before.includes(n.id)} />)}
        {!list.length && <div className="empty">{t.noNews}</div>}
        <h2 className="after"><Banknote aria-hidden />{t.keepTitle}</h2>
        <div className="mrow soon">
          <span className="row"><b>{t.waitingCheques}</b><em>{formatRs(need.late)}</em></span>
          <span className="row"><b>{t.next7}</b><em>{formatRs(need.upcoming)}</em></span>
          <span className="row totalrow"><b>{t.total}</b><em>{formatRs(need.total)}</em></span>
        </div>
        <Earlier current={list.map((n) => n.id)} />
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
          <button className="line" onClick={() => go('settings')}><Gear aria-hidden />{t.settings}<em /><ChevronRight aria-hidden /></button>
        </div>
        <h2 className="after">{t.dealersTitle}<button className="inline end-btn" onClick={() => openSheet({ kind: 'dealer' })}><Plus aria-hidden />{t.newShort}</button></h2>
        {list.length ? <div className="panel">{list.map((d) => (
          <button key={d.id} className="line" onClick={() => go('dealer', { id: d.id })}>{d.name}<em>{d.hidden && t.hiddenTag}</em><ChevronRight aria-hidden /></button>
        ))}</div> : <div className="empty">{t.noDealers}</div>}
        <div className="panel leave"><button className="line red" disabled={leaving} onClick={out}>{store.practice ? <RotateCcw aria-hidden /> : <LogOut aria-hidden />}{store.practice ? t.practiceReset : t.signOut}</button></div>
      </div>
    </div>
  );
}

// ---------- Settings ----------
function Switch({ on, icon: Icon, label, onChange }: { on: boolean; icon: typeof Volume2; label: string; onChange: (on: boolean) => void }) {
  return <button className="line" role="switch" aria-checked={on} onClick={() => onChange(!on)}><Icon aria-hidden />{label}<em>{on ? t.on : t.off}</em></button>;
}
export function Settings() {
  const { calendar, updateCalendar, prefs, savePrefs, person } = useDiary();
  const look = prefs?.theme ?? 'light';
  const choose = (x: Theme) => savePrefs({ theme: x });
  const buttons = prefs?.soundButtons ?? true;
  const results = prefs?.soundResults ?? true;
  const emails = prefs?.emails ?? true;
  // Turning one on plays it, so he hears what he chose.
  const sound = (group: SoundGroup, on: boolean) => {
    setSound(group, on); // now, so the sound below plays
    savePrefs(group === 'buttons' ? { soundButtons: on } : { soundResults: on });
    if (on) play(group === 'buttons' ? 'tap' : 'submitted');
  };
  return (
    <div className="scr">
      <header className="ph"><div className="row"><button className="ib" aria-label={t.back} onClick={() => go('profile')}><ChevronLeft aria-hidden /></button><h1>{t.settings}</h1></div></header>
      <div className="sec">
        <h2>{t.colours}</h2>
        <div className="seg" role="group" aria-label={t.colours}>
          <button className={`chip ${look === 'light' ? 'on' : ''}`} aria-pressed={look === 'light'} onClick={() => choose('light')}><Sun aria-hidden />{t.light}</button>
          <button className={`chip ${look === 'dark' ? 'on' : ''}`} aria-pressed={look === 'dark'} onClick={() => choose('dark')}><Moon aria-hidden />{t.dark}</button>
        </div>
        <h2 className="after">{t.sounds}</h2>
        <div className="panel">
          <Switch on={buttons} icon={MousePointerClick} label={t.soundButtons} onChange={(on) => sound('buttons', on)} />
          <Switch on={results} icon={Volume2} label={t.soundResults} onChange={(on) => sound('results', on)} />
        </div>
        <p className="hint">{t.settingsHint}</p>
        <h2>{t.gcal}</h2>
        <div className="panel" role="status">
          <div className={`line ${calendar.state === 'bad' ? 'red' : ''}`}>
            {calendar.state === 'bad' ? <TriangleAlert aria-hidden /> : <CalendarDays aria-hidden />}
            {{ off: t.gcalOff, busy: t.gcalBusy, ok: t.gcalOk(savedText(calendar.at)), bad: t.gcalBad }[calendar.state]}
          </div>
        </div>
        {calendar.state !== 'off' && <><p className="hint">{t.gcalHint}</p><button className="go2 with-icon" disabled={calendar.state === 'busy'} onClick={updateCalendar}><RotateCcw aria-hidden />{t.gcalNow}</button>
          <h2 className="after">{t.emails}</h2>
          <div className="panel"><Switch on={emails} icon={Mail} label={t.morningEmail} onChange={(on) => savePrefs({ emails: on })} /></div>
          <p className="hint">{t.emailHint(person.email)}</p>
        </>}
      </div>
    </div>
  );
}
