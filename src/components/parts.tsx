'use client';
import { ArrowLeft, Ban, CalendarDays, ChartNoAxesColumn, Check, Clock, House, Plus, TicketCheck, Undo2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatRs, type MonthSummary } from '@/domain/cheques';
import type { DiaryCheque } from '@/data/types';
import { t } from '@/i18n/en';
import { go, useDiary, type Screen } from './diary';
import { look, monthName, shortDate, type Mark } from './format';

const MARKS = { clock: Clock, cal: CalendarDays, check: Check, ban: Ban, back: ArrowLeft } as const;
export function MarkIcon({ mark }: { mark: Mark }) { const I = MARKS[mark]; return <I aria-hidden />; }

export function ChequeSlip({ c }: { c: DiaryCheque }) {
  const { today, dealerName, openSheet, showToast } = useDiary();
  const l = look(c, today);
  return (
    <article className={`chq ${l.tone}`}>
      <div className="stub"><b>{+c.chequeDate.slice(8)}</b><span>{monthName(c.chequeDate).slice(0, 3)}</span></div>
      <button className="cb" onClick={() => openSheet({ kind: 'cheque', id: c.id })}>
        <b>{dealerName(c)}</b><strong>{formatRs(c.amountCents)}</strong>
        <span className="why"><MarkIcon mark={l.mark} />{l.words}</span>
      </button>
      {c.status === 'given' && (
        <button className="tk" aria-label={t.markPaidLabel(c.chequeNo)} onClick={() => { showToast(null); openSheet({ kind: 'paid', id: c.id }); }}>
          <span>{t.paidQ}</span>
        </button>
      )}
      {c.status === 'paid' && <div className="tk"><span><Check aria-hidden /></span></div>}
    </article>
  );
}

export function Slips({ list, empty }: { list: DiaryCheque[]; empty: ReactNode }) {
  return list.length ? list.map((c) => <ChequeSlip key={c.id} c={c} />) : <div className="empty">{empty}</div>;
}

export function Gauge({ s }: { s: MonthSummary }) {
  const all = Math.max(s.budget, s.given) || 1;
  return (
    <div className="gauge">
      <i className="g1" style={{ width: `${(s.paid / all) * 100}%` }} />
      <i className={s.over ? 'g3' : 'g2'} style={{ width: `${(s.unpaid / all) * 100}%` }} />
    </div>
  );
}

/** A normal-looking button with the phone's own date picker underneath. */
export function DateChip({ value, max, label, onPick, on, children }: {
  value: string; max?: string; label: string; onPick: (d: string) => void; on?: boolean; children: ReactNode;
}) {
  return (
    <label className={`chip datechip ${on ? 'on' : ''}`}>
      {children}
      <input type="date" aria-label={label} value={value} max={max}
        onClick={(e) => { try { e.currentTarget.showPicker(); } catch { /* the tap opens it */ } }}
        onChange={(e) => { if (/^20\d\d-\d\d-\d\d$/.test(e.target.value)) onPick(e.target.value); }} />
    </label>
  );
}

const TABS: ({ s: Screen; label: string; icon: typeof House } | null)[] = [
  { s: 'home', label: t.home, icon: House }, { s: 'cheques', label: t.cheques, icon: TicketCheck }, null,
  { s: 'calendar', label: t.calendar, icon: CalendarDays }, { s: 'months', label: t.monthsTab, icon: ChartNoAxesColumn },
];
export function BottomBar({ screen }: { screen: Screen }) {
  return (
    <nav className="bar" aria-label="Main">
      {TABS.map((x) => x ? (
        <button key={x.s} className={screen === x.s ? 'on' : ''} aria-current={screen === x.s ? 'page' : undefined} onClick={() => go(x.s)}>
          <x.icon aria-hidden />{x.label}
        </button>
      ) : <button key="add" className="plus" aria-label={t.addCheque} onClick={() => go('add')}><Plus aria-hidden /></button>)}
    </nav>
  );
}

export function ToastBar() {
  const { toast } = useDiary();
  if (!toast) return null;
  return (
    <div className={`toast ${toast.bad ? 'bad' : ''}`} role={toast.bad ? 'alert' : 'status'}>
      {toast.stamp && <span className="stamp">{t.stamp}</span>}
      <span><b>{toast.title}</b>{toast.sub}</span>
      {toast.action && (
        <button className="undo" onClick={toast.action.run}>
          {toast.action.label === t.undo && <Undo2 aria-hidden />}{toast.action.label}
        </button>
      )}
    </div>
  );
}

export function SlipBox({ c, tone }: { c: DiaryCheque; tone: string }) {
  const { dealerName } = useDiary();
  return (
    <div className={`slip ${tone}`}>
      <span>{dealerName(c)}</span><strong>{formatRs(c.amountCents)}</strong><span>{t.slip(c.chequeNo, shortDate(c.chequeDate))}</span>
    </div>
  );
}
