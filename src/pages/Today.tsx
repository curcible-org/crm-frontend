// Today: the week across the top, the plan for this day in working order, and the dates that need care beside it.
import { ArrowRight, ReceiptText } from 'lucide-react';
import { NOW, TODAY, addDays, dayNum, daysBetween, longDate, weekday } from '../core/model.ts';
import { inWords, ownOf, startWith, type Row } from '../core/rules.ts';
import { roomOn } from '../core/capacity.ts';
import { cash, lateMoney, owedText } from '../core/payments.ts';
import { nameOf, placed } from '../core/rules.ts';
import { shortOf, buildToday, clock, dayUse, daysLeft, leadsFor } from '../core/studio.ts';
import { AgentOpen, Flag, Nothing, Places, Ready, Tile, Verb, Warnings, contests } from '../app/parts.tsx';
import { useFound } from '../app/found.ts';
import { AfterToday, afterToday } from '../app/after.tsx';
import { allDue } from '../core/after.ts';
import { BestNew } from '../app/Opportunities.tsx';
import { useKept, useStore } from '../app/store.tsx';

const SHOWN = 6;
export function Today() {
  const { leads } = useFound(), { state, href, load } = useStore(), known = load === 'ready', t = buildToday(state), get = (id: string) => t.groups.find((g) => g.id === id)?.rows ?? [];
  const timed = get('today').filter((r) => r.task!.timed), loose = get('today').filter((r) => !r.task!.timed), passed = timed.filter((r) => r.due <= NOW), ahead = timed.filter((r) => r.due > NOW);
  const use = dayUse(leadsFor(state)), week = [...Array(7).keys()].map((i) => addDays(TODAY, i)), clash = contests(state), starts = (d: (typeof use)[number]) => d.leads.filter((x) => x.turn === 'booked' && x.days[0] === d.day), shoots = use.filter((d) => d.day >= TODAY && starts(d).length).slice(0, 4), due = allDue(state);
  const start = startWith(t.queue), waiting = get('answer').length, late = get('overdue').length, unpaid = lateMoney(state), shot = afterToday(state);
  const [allMoney, setAllMoney] = useKept('t:money', false);
  return <>
    <Warnings />
    <div className="page today">
      <header className="dayhead">
        {known ? <Tile day={TODAY} size="big" /> : <span className="tile big" aria-hidden />}
        <div><h1 tabIndex={-1}>{known ? `${weekday(TODAY, true)}, ${longDate(TODAY).split(', ')[1]}` : 'Today'}</h1>
          {known && <p role="status">{t.queue.length === 0 && !unpaid.length && !shot.length ? 'Nothing is due.' : <>{[waiting > 0 && `${waiting} to answer`, late > 0 && `${late} late`, unpaid.length > 0 && `${unpaid.length} late ${unpaid.length === 1 ? 'payment' : 'payments'}`, shot.length > 0 && `${shot.length} after a shoot`].filter(Boolean).join(', ')}</>}</p>}
          {known && start && <p className="first">First: {start.who}, {start.title.toLowerCase()}. {start.owed.small === 'waiting' ? `Waiting ${start.owed.big} for an answer` : inWords(start.why)}.</p>}</div>
        {known && start && <a className="btn main" href={href('record', start.id)}>Start with {start.event && !start.event.contactId ? 'the first one' : start.who.split(' ')[0]}<ArrowRight aria-hidden className="i" /></a>}
        <AgentOpen />
      </header>
      <ol className="week" aria-label="This week">{!known ? week.map((d) => <li key={d}><span>&nbsp;</span></li>) : week.map((d) => {
        const n = known ? due.filter((p) => p.day === d).length : 0, on = known ? roomOn(state, d).booked : [];
        return <li key={d} className={d === TODAY ? 'is' : ''}><span>{d === TODAY ? <b>Today</b> : <>{weekday(d)} <b>{dayNum(d)}</b></>}</span>{known && d === TODAY && t.queue.length > 0 && <strong>{t.queue.length} to do</strong>}{n > 0 && d !== TODAY && <a href={href('followups')}>{n} due</a>}{on.map((e) => <a key={e.id} className="ent booked" href={href('record', e.id)}>{state.contacts.find((c) => c.id === e.contactId)?.name}</a>)}</li>;
      })}</ol>
      <Ready what="today’s plan"><div className="split">
        <div className="plan">
          {!t.queue.length && !unpaid.length && !shot.length && <Nothing />}
          <Group id="answer" title="To answer" rows={get('answer')} when={(r) => [r.owed.big, r.owed.small]} />
          <BestNew leads={leads ?? []} />
          <Group id="late" title="Late" rows={get('overdue')} when={(r) => [r.owed.big, r.owed.small]} bad />
          {unpaid.length > 0 && <section><h2>Late payments <span className="n">{unpaid.length}</span></h2><ol>{(allMoney ? unpaid : unpaid.slice(0, SHOWN)).map(({ event: e, money: m }) => { const n = m.late_since ? daysBetween(m.late_since, TODAY) : 0; return <li key={e.id}><a className="line" href={href('record', e.id)}><span className="when late">{n} {n === 1 ? 'day' : 'days'}<small>late</small></span><Tile day={e.day} note="No exact date" /><span className="what"><strong>{nameOf(state, e)}</strong><span>{placed(e.title, e.place)}</span></span><span className="reason">{cash(m.late, m.currency)} late, {owedText(state, e.id, m)} still owed</span><span className="verb"><ReceiptText aria-hidden className="i" />Open</span></a></li>; })}</ol>{unpaid.length > SHOWN && <button className="btn quiet" aria-expanded={allMoney} onClick={() => setAllMoney(!allMoney)}>{allMoney ? 'Show fewer' : `Show all ${unpaid.length}`}</button>}</section>}
          <AfterToday />
          <Group id="timed" title="At a set time today" rows={[...passed, ...ahead]} when={(r) => [r.owed.big, r.due <= NOW ? 'passed' : '']} nowAfter={passed.length} />
          <Group id="loose" title="Any time today" rows={loose} when={() => ['Today', '']} />
          <Group id="held" title="Do not contact" hint="These are not in your count. You can read them and record what they say." rows={t.held} when={(r) => [r.owed.big, r.owed.small]} />
        </div>
        <aside className="near" aria-label="Dates to know about">
          {clash.length > 0 && <section><h2>Date conflicts</h2><ul>{clash.slice(0, 4).map((c) => <li key={c.day}><a href={href('calendar', c.day)} className="care"><Tile day={c.day} /><span><strong>{c.use.leads.slice(0, 3).map(shortOf).join(', ')}{c.use.leads.length > 3 && ` and ${c.use.leads.length - 3} more`}</strong><Places room={c.room} /></span></a></li>)}</ul>{clash.length > 4 && <a className="link" href={href('calendar')}>All {clash.length} in Calendar</a>}</section>}
          {shoots.length > 0 && <section><h2>Next shoots</h2><ul>{shoots.map((d) => { const l = starts(d)[0]; return <li key={d.day}><a href={href('record', l.id)}><Tile day={d.day} /><span><strong>{l.name}{starts(d).length > 1 && ` and ${starts(d).length - 1} more`}</strong><span>{placed(l.title, l.place)}</span><span>{daysLeft(d.day)}{l.days.length > 1 && `, for ${l.days.length} days`}</span></span></a></li>; })}</ul><a className="link" href={href('bookings')}>All bookings</a></section>}
        </aside>
      </div></Ready>
    </div>
  </>;
}

/** One block of the plan. Long blocks show the first few, because the order already says which come first. */
function Group({ id, title, rows, when, bad, nowAfter, hint }: { id: string; title: string; hint?: string; rows: Row[]; when: (r: Row) => [string, string]; bad?: boolean; nowAfter?: number }) {
  const { href, state } = useStore(), [all, setAll] = useKept(`t:${id}`, false);
  const also = (r: Row) => { const own = r.task?.purpose === 'internal' ? undefined : r.event && ownOf(state, r.id); return own && own.due.slice(0, 10) <= TODAY ? <span className="also">Your reminder: {own.why}</span> : null; };
  if (!rows.length) return null;
  const now = <li key="now" className="now"><span>Now, {clock(NOW)}</span></li>, shown = all ? rows : rows.slice(0, SHOWN);
  return <section><h2>{title} <span className="n">{rows.length}</span></h2>{hint && <p className="hint">{hint}</p>}<ol>
    {nowAfter === 0 && now}
    {shown.flatMap((r, i) => { const [big, small] = when(r); return [<li key={r.id}><a className="line" href={href('record', r.id)}>
      <span className={`when ${bad || small === 'passed' ? 'late' : ''}`}>{big}{small && <> <small>{small}</small></>}</span>
      <Tile day={r.day} note="No date" />
      <span className="what"><strong>{r.who}</strong><span>{r.title}, {r.place}</span></span>
      <span className="reason">{r.task?.purpose === 'internal' && <span className="also">Reminder for you</span>}{inWords(r.why)}{also(r)}<Flag row={r} /></span><Verb row={r} /></a></li>, ...(nowAfter === i + 1 ? [now] : [])]; })}
  </ol>{rows.length > SHOWN && <button className="btn quiet" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${rows.length}`}</button>}</section>;
}
