'use client';
import { ArrowDownLeft, ArrowUp, ArrowUpRight, Check, ChevronLeft, ChevronRight, CircleCheck, Eye, Search, TrendingDown, TrendingUp, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { formatRs } from '@/domain/cheques';
import { change, health, notPaying, owedByDept, parseCanteen, points, type CanteenData, type Flow, type Person, type Point } from '@/domain/canteen';
import { bookmarkFor } from '@/domain/canteen-bookmark';
import { t } from '@/i18n/en';
import { go, useDiary } from './diary';
import { monthName, savedText, shortDate } from './format';

const rs = (n: number) => (n < 0 ? `-${formatRs(-n * 100)}` : formatRs(n * 100));

/** The short version, used on Home and before saving. */
export function CanteenSummary({ c, at }: { c: CanteenData; at: number | null }) {
  const last = c.days.at(-1);
  return <>
    <span className="row"><b>{t.owed}</b><em>{rs(c.owed)}</em></span>
    {last && <span className="row"><b>{t.creditOn(shortDate(last.day))}</b><em>{rs(last.credit)}</em></span>}
    {last && <span className="row"><b>{t.paidBackOn(shortDate(last.day))}</b><em>{rs(last.paid)}</em></span>}
    <span className="row"><b>{t.notPaid}</b><em className={c.notPaid ? 'red' : ''}>{c.notPaid}</em></span>
    {at !== null && <small>{t.updated(savedText(at))}</small>}
  </>;
}

interface Column extends Flow { key: string; tick: string; name: string }

/** Pairs of columns. Tapping one shows its exact numbers underneath, so no value depends on reading a height. */
function PairChart({ title, points, extra }: { title: string; points: Column[]; extra?: ReactNode }) {
  const latest = points.findLast((p) => p.credit || p.paid) ?? points.at(-1);
  const [picked, setPicked] = useState<string | null>(null);
  const on = points.find((p) => p.key === picked) ?? latest;
  if (!on) return null;
  const top = Math.max(1, ...points.flatMap((p) => [p.credit, p.paid]));
  const gap = on.credit - on.paid;
  return (
    <>
      <h2 className="after">{title}</h2>
      {extra}
      <div className="mrow">
        <div className="legend"><span><i className="k1" />{t.credit}</span><span><i className="k2" />{t.paidBack}</span></div>
        <div className="plot" role="group" aria-label={title}>
          {points.map((p) => (
            <button key={p.key} className={p.key === on.key ? 'on' : ''} aria-pressed={p.key === on.key} onClick={() => setPicked(p.key)} onMouseEnter={() => setPicked(p.key)}
              aria-label={`${p.name}: ${t.credit} ${rs(p.credit)}, ${t.paidBack} ${rs(p.paid)}`}>
              <i className="k1" style={{ height: `${(p.credit / top) * 94}%` }} /><i className="k2" style={{ height: `${(p.paid / top) * 94}%` }} />
            </button>
          ))}
        </div>
        <div className="ticks" aria-hidden>{points.map((p) => <span key={p.key} className={p.key === on.key ? 'on' : ''}>{p.tick}</span>)}</div>
        <div className="pick" role="status">
          <span className="row"><b>{on.name}</b></span>
          <span className="row"><span><i className="k1" />{t.credit}</span><em>{rs(on.credit)}</em></span>
          <span className="row"><span><i className="k2" />{t.paidBack}</span><em>{rs(on.paid)}</em></span>
          <small>{gap > 0 ? t.moreOut(rs(gap)) : gap < 0 ? t.moreIn(rs(-gap)) : t.even}</small>
        </div>
        <details><summary>{t.showNumbers}</summary><Numbers rows={points.map((p) => ({ ...p, label: p.name }))} /></details>
      </div>
    </>
  );
}

function Numbers({ rows }: { rows: (Flow & { key: string; label: string })[] }) {
  return (
    <table className="nums">
      <thead><tr><th scope="col" aria-label={t.period} /><th scope="col">{t.credit}</th><th scope="col">{t.paidBack}</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.key}><td>{r.label}</td><td>{rs(r.credit)}</td><td>{rs(r.paid)}</td></tr>)}</tbody>
    </table>
  );
}

const LEVEL_ICON = { bad: TriangleAlert, warn: Eye, good: CircleCheck } as const;
const TONE = { bad: 'late', warn: 'soon', good: 'paid' } as const;
type Who = 'late' | 'ok' | 'all';

function words(p: Point, c: CanteenData): readonly string[] {
  const month = c.months.at(-1)?.month ?? '';
  const day = shortDate(c.days.at(-1)?.day ?? '');
  switch (p.kind) {
    case 'notPaying': return p.count ? t.point.notPaying(p.count) : t.point.allPaying;
    case 'again': return t.point.again(p.count);
    case 'month': return p.level === 'bad' ? t.point.monthBad(monthName(month)) : t.point.monthGood(monthName(month));
    case 'today': return p.level === 'good' ? t.point.dayGood(day) : t.point.dayBad(day);
    case 'leaky': return t.point.leaky(p.count, month.slice(0, 4));
    case 'few': return t.point.few(p.count);
  }
}

/** Reads top to bottom: how bad is it, where is it stuck, what moved today, and who. */
function Monitor({ c, savedAt }: { c: CanteenData; savedAt: number }) {
  const [who, setWho] = useState<Who>('late');
  const people = useRef<HTMLHeadingElement>(null);
  const level = health(c);
  const list = points(c);
  const late = notPaying(c);
  const stuck = late.reduce((n, p) => n + p.owed, 0);
  const stuckShare = c.owed > 0 ? Math.min(100, Math.max(0, (stuck / c.owed) * 100)) : 0;
  const problems = list.filter((p) => p.level !== 'good');
  const good = list.filter((p) => p.level === 'good');
  const show = (w: Who) => { setWho(w); people.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  const moving = [
    ...problems.filter((p) => p.level === 'bad').map((p) => ({ k: p.kind as string, words: `${words(p, c)[0]}: ${rs(p.amount)}` })),
    ...late.slice(0, 5).map((p) => ({ k: p.id, words: t.marqueeLate(p.name, rs(p.owed)) })),
  ];
  if (!moving.length) moving.push(...good.map((p) => ({ k: p.kind as string, words: words(p, c)[0] ?? '' })));
  const Status = LEVEL_ICON[level];
  return (
    <>
      {moving.length > 0 && (
        <div className={`tick flat ${level === 'good' ? 'calm' : ''}`} role="img" aria-label={moving.map((m) => m.words).join('. ')}>
          <div className="run slow" aria-hidden>{[0, 1].flatMap((n) => moving.map((m) => <span key={`${n}${m.k}`}><Status />{m.words}</span>))}</div>
        </div>
      )}
      <div className="sec">
        <div className={`status ${TONE[level]}`}>
          <span className="pill"><i className="beat" /><Status aria-hidden />{t.health[level]}</span>
          <p className="say">{t.owed}</p><p className="big">{rs(c.owed)}</p>
          {c.people.length > 0 && <>
            <div className="split" aria-hidden><i className="ok" style={{ width: `${100 - stuckShare}%` }} /><i className="no" style={{ width: `${stuckShare}%` }} /></div>
            <span className="row"><span><i className="sw ok" />{t.owedByPaying}</span><em>{rs(c.owed - stuck)}</em></span>
            <span className="row"><span><i className="sw no" />{t.owedByLate}</span><em>{rs(stuck)}</em></span>
          </>}
          <small>{t.updated(savedText(savedAt))}</small>
        </div>

        {problems.length > 0 && <><h2 className="after"><TrendingDown className="red" aria-hidden />{t.leaksTitle}</h2>{problems.map((p) => <PointCard key={p.kind} p={p} c={c} onSee={p.kind === 'notPaying' || p.kind === 'again' ? () => show('late') : p.kind === 'few' ? () => show('all') : undefined} />)}<p className="hint">{t.leaksHint}</p></>}
        {good.length > 0 && <><h2 className="after"><TrendingUp className="green" aria-hidden />{t.goodTitle}</h2>{good.map((p) => <PointCard key={p.kind} p={p} c={c} />)}</>}

        <Today c={c} />
        <h2 className="after" ref={people}>{t.peopleTitle}</h2>
        {c.people.length ? <People c={c} who={who} setWho={setWho} /> : <div className="empty">{t.needsUpdate}</div>}
        <Net c={c} />
        <details className="more"><summary>{t.moreDetails}</summary><Details c={c} /></details>
        <p className="hint">{t.canteenNote}</p>
      </div>
    </>
  );
}

function PointCard({ p, c, onSee }: { p: Point; c: CanteenData; onSee?: () => void }) {
  const [title, text] = words(p, c);
  const Icon = LEVEL_ICON[p.level];
  const inside = <>
    <span className="disc"><Icon aria-hidden /></span>
    <span className="sp"><b>{title}</b>{p.amount > 0 && <strong>{rs(p.amount)}</strong>}<small>{text}</small>{onSee && <span className="seewho">{t.see}<ChevronRight aria-hidden /></span>}</span>
  </>;
  return onSee ? <button className={`point ${TONE[p.level]}`} onClick={onSee}>{inside}</button> : <div className={`point ${TONE[p.level]}`}>{inside}</div>;
}

function Today({ c }: { c: CanteenData }) {
  const [kind, setKind] = useState<'all' | 'out' | 'in'>('all');
  const [all, setAll] = useState(false);
  const day = c.days.at(-1);
  if (!day) return null;
  const month = c.months.at(-1);
  const year = c.years.at(-1);
  const count = (k: 'out' | 'in') => c.entries.filter((e) => e.kind === k).length;
  // Payments first: they are few, and the good news.
  const list = c.entries.filter((e) => kind === 'all' || e.kind === kind).sort((a, b) => a.kind.localeCompare(b.kind) || b.amount - a.amount);
  const dept = new Map(c.people.map((p) => [p.id, p.dept]));
  return (
    <>
      <h2 className="after">{t.dayTitle(shortDate(day.day))}</h2>
      <div className="flows">
        <div className="flow late"><ArrowUpRight aria-hidden /><small>{t.wentOut}</small><b>{rs(day.credit)}</b>{count('out') > 0 && <small>{t.times(count('out'))}</small>}</div>
        <div className="flow paid"><ArrowDownLeft aria-hidden /><small>{t.cameBack}</small><b>{rs(day.paid)}</b>{count('in') > 0 && <small>{t.times(count('in'))}</small>}</div>
      </div>
      {c.entries.length > 0 && <>
        <h2 className="after">{t.everyEntry}</h2>
        <div className="years-row">{([['all', t.all], ['out', t.outShort], ['in', t.inShort]] as const).map(([k, label]) => (
          <button key={k} className={`chip ${kind === k ? 'on' : ''}`} aria-pressed={kind === k} onClick={() => { setKind(k); setAll(false); }}>{label} {k === 'all' ? c.entries.length : count(k)}</button>
        ))}</div>
        {list.length ? <div className="mrow entries">
          {list.slice(0, all ? undefined : 6).map((e, i) => (
            <div key={`${e.kind}${e.id}${i}`} className={`entry ${e.kind === 'in' ? 'paid' : 'late'}`}>
              <span className="disc">{e.kind === 'in' ? <ArrowDownLeft aria-hidden /> : <ArrowUpRight aria-hidden />}</span>
              <span className="sp"><b>{e.name}</b><small>{[e.time, dept.get(e.id)].filter(Boolean).join(', ')}</small></span>
              <span className="money"><b>{rs(e.amount)}</b><small>{e.kind === 'in' ? t.inShort : t.outShort}</small></span>
            </div>
          ))}
          {list.length > 6 && <button className="go2" onClick={() => setAll(!all)}>{all ? t.showLess : t.showAll(list.length)}</button>}
        </div> : <div className="empty">{t.noEntries}</div>}
      </>}
      <h2 className="after">{t.totalsTitle}</h2>
      <div className="mrow"><Numbers rows={[
        { ...day, key: 'd', label: shortDate(day.day) }, ...(month ? [{ ...month, key: 'm', label: monthName(month.month) }] : []), ...(year ? [{ ...year, key: 'y', label: year.year }] : []),
      ]} /></div>
    </>
  );
}

function People({ c, who, setWho }: { c: CanteenData; who: Who; setWho: (w: Who) => void }) {
  const [q, setQ] = useState('');
  const [all, setAll] = useState(false);
  const owing = c.people.filter((p) => p.owed > 0).sort((a, b) => b.owed - a.owed);
  const groups: Record<Who, Person[]> = { late: owing.filter((p) => !p.paid), ok: owing.filter((p) => p.paid), all: owing };
  const find = q.trim().toLowerCase();
  const list = find ? c.people.filter((p) => `${p.name} ${p.dept}`.toLowerCase().includes(find) || p.id === find).sort((a, b) => b.owed - a.owed) : groups[who];
  const top = Math.max(1, owing[0]?.owed ?? 0);
  return (
    <>
      <div className="find on-page"><Search aria-hidden /><input type="search" placeholder={t.findPerson} aria-label={t.findPerson} value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="years-row">{([['late', t.fLate], ['ok', t.fOk], ['all', t.all]] as const).map(([k, label]) => (
        <button key={k} className={`chip ${!find && who === k ? 'on' : ''}`} aria-pressed={!find && who === k} onClick={() => { setWho(k); setQ(''); setAll(false); }}>{label} {groups[k].length}</button>
      ))}</div>
      {list.length ? <div className="mrow">
        <ul className="ranks">{list.slice(0, all ? undefined : 8).map((p) => (
          <li key={p.id} className={`dept ${p.paid ? 'paid' : 'late'}`}>
            <span className="row"><b>{p.name}</b><em>{rs(p.owed)}</em></span>
            <span className="mb"><i style={{ width: `${(Math.max(0, p.owed) / top) * 100}%` }} /></span>
            <span className="row under"><small>{p.dept}</small><span className="badge">{p.paid ? <Check aria-hidden /> : <TriangleAlert aria-hidden />}{p.paid ? t.badgeOk : t.badgeLate}</span></span>
          </li>
        ))}</ul>
        {list.length > 8 && <button className="go2" onClick={() => setAll(!all)}>{all ? t.showLess : t.showAll(list.length)}</button>}
      </div> : <div className="empty">{t.nobody}</div>}
    </>
  );
}

/** Each month above or below the line: green came back, red went out. */
function Net({ c }: { c: CanteenData }) {
  const year = c.months.at(-1)?.month.slice(0, 4) ?? '';
  const list = c.months.filter((m) => m.month.startsWith(year)).map((m) => ({ ...m, net: m.paid - m.credit }));
  const [picked, setPicked] = useState(list.at(-1)?.month ?? '');
  const on = list.find((m) => m.month === picked);
  if (!on) return null;
  const up = Math.max(0, ...list.map((m) => m.net));
  const down = Math.max(0, ...list.map((m) => -m.net));
  const span = up + down || 1;
  return (
    <>
      <h2 className="after">{t.netTitle}</h2>
      <div className="mrow">
        <div className="legend"><span><i className="sw ok" />{t.netUp}</span><span><i className="sw no" />{t.netDown}</span></div>
        <div className="net" role="group" aria-label={t.netTitle}>
          {list.map((m) => (
            <button key={m.month} className={m.month === on.month ? 'on' : ''} aria-pressed={m.month === on.month} onClick={() => setPicked(m.month)}
              aria-label={`${monthName(m.month)}: ${m.net >= 0 ? t.netUp : t.netDown} ${rs(Math.abs(m.net))}`}>
              <i className={m.net >= 0 ? 'ok' : 'no'} style={m.net >= 0 ? { bottom: `${(down / span) * 100}%`, height: `${(m.net / span) * 100}%` } : { top: `${(up / span) * 100}%`, height: `${(-m.net / span) * 100}%` }} />
            </button>
          ))}
          <s style={{ top: `${(up / span) * 100}%` }} />
        </div>
        <div className="ticks" aria-hidden>{list.map((m) => <span key={m.month} className={m.month === on.month ? 'on' : ''}>{monthName(m.month).slice(0, 1)}</span>)}</div>
        <div className={`pick ${on.net >= 0 ? 'paid' : 'late'}`} role="status">
          <span className="row"><b>{monthName(on.month)} {year}</b></span>
          <span className="badge">{on.net >= 0 ? <TrendingUp aria-hidden /> : <TrendingDown aria-hidden />}{on.net >= 0 ? t.netUp : t.netDown}: {rs(Math.abs(on.net))}</span>
          <span className="row"><span>{t.wentOut}</span><em>{rs(on.credit)}</em></span>
          <span className="row"><span>{t.cameBack}</span><em>{rs(on.paid)}</em></span>
        </div>
      </div>
    </>
  );
}

function Details({ c }: { c: CanteenData }) {
  const yearsWithMonths = [...new Set(c.months.map((m) => m.month.slice(0, 4)))].sort().reverse();
  const [year, setYear] = useState(yearsWithMonths[0] ?? '');
  // The same months of last year, so an unfinished year is not compared with a whole one.
  const last = c.months.at(-1)?.month ?? '';
  const before = String(+last.slice(0, 4) - 1);
  const add = (y: string) => c.months.filter((m) => m.month.startsWith(y) && m.month.slice(5) <= last.slice(5)).reduce((n, m) => n + m.credit, 0);
  const up = change(add(last.slice(0, 4)), add(before));
  const depts = owedByDept(c);
  const most = Math.max(1, ...depts.map((d) => d.owed));
  return (
    <>
      <PairChart key={year} title={t.byMonth}
        points={c.months.filter((m) => m.month.startsWith(year)).map((m) => ({ ...m, key: m.month, tick: monthName(m.month).slice(0, 1), name: `${monthName(m.month)} ${year}` }))}
        extra={<>
          {up !== null && <p className="hint">{t.credit}: {up === 0 ? t.same(before) : t.versus(up, before)}</p>}
          {yearsWithMonths.length > 1 && <div className="years-row">{yearsWithMonths.map((y) => <button key={y} className={`chip ${y === year ? 'on' : ''}`} aria-pressed={y === year} onClick={() => setYear(y)}>{y}</button>)}</div>}
        </>} />
      <PairChart title={t.last14} points={c.days.map((d) => ({ ...d, key: d.day, tick: String(+d.day.slice(8)), name: shortDate(d.day) }))} />
      {depts.length > 0 && <>
        <h2 className="after">{t.byDept}</h2>
        <div className="mrow">
          {depts.map((d) => (
            <div key={d.name} className="dept">
              <span className="row"><b>{d.name || t.noDept}</b><em>{rs(d.owed)}</em></span>
              <span className="mb"><i style={{ width: `${(Math.max(0, d.owed) / most) * 100}%` }} /></span>
              <small>{d.people > 0 && `${t.people(d.people)}, `}{t.share(c.owed ? Math.round((d.owed / c.owed) * 100) : 0)}</small>
            </div>
          ))}
        </div>
        <p className="hint">{t.notPaid}: {c.notPaid}</p>
      </>}
      <h2 className="after">{t.byYear}</h2>
      <div className="mrow"><Numbers rows={[...c.years].reverse().map((y) => ({ ...y, key: y.year, label: y.year }))} /></div>
    </>
  );
}

export function CanteenPage() {
  const { canteen, store, send, showToast } = useDiary();
  const [incoming, setIncoming] = useState<CanteenData | 'bad' | null>(() => {
    const text = /^#canteen=(.+)$/.exec(window.location.hash)?.[1];
    if (!text) return null;
    try { return parseCanteen(decodeURIComponent(text)) ?? 'bad'; } catch { return 'bad'; }
  });
  // Take the figures out of the address once they are read.
  useEffect(() => { if (window.location.hash) window.history.replaceState(null, '', '/?s=canteen'); }, []);
  const link = useRef<HTMLAnchorElement>(null);
  // React refuses script links, so this one is set by hand. It is our own fixed text.
  useEffect(() => { link.current?.setAttribute('href', bookmarkFor(window.location.origin)); }, []);
  const save = (c: CanteenData) => { send(store.saveCanteen(c)); setIncoming(null); showToast({ title: t.totalsSaved }); };
  return (
    <div className="scr">
      <header className="ph"><div className="row"><button className="ib" aria-label={t.back} onClick={() => go('home')}><ChevronLeft aria-hidden /></button><h1>{t.canteen}</h1></div></header>
      {canteen && !incoming && <Monitor key={canteen.savedAt} c={canteen} savedAt={canteen.savedAt} />}
      <div className="sec">
        {incoming === 'bad' && <div className="live late canteen-gap" role="alert">{t.badTotals}</div>}
        {incoming && incoming !== 'bad' && <>
          <h2>{t.newTotals}</h2>
          <div className="mrow soon"><CanteenSummary c={incoming} at={null} /></div>
          <p className="hint">{t.checkThem}</p>
          <button className="go" onClick={() => save(incoming)}><Check aria-hidden />{t.saveTotals}</button>
          <button className="go2" onClick={() => setIncoming(null)}>{t.ignoreTotals}</button>
        </>}
        <h2 className="after">{t.bookmarkHow}</h2>
        <ol className="steps">{t.bookmarkSteps.map((x) => <li key={x}>{x}</li>)}</ol>
        <p className="drag-hint"><ArrowUp aria-hidden />{t.dragMe}</p>
        <a ref={link} className="drag" onClick={(e) => { e.preventDefault(); showToast({ title: t.bookmarkClicked }); }}>{t.bookmark}</a>
      </div>
    </div>
  );
}
