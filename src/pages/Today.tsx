// Today: the week across the top, the plan for this day in working order, and the dates that need care beside it.
import { ArrowRight } from 'lucide-react';
import { NOW, TODAY, addDays, dayNum, longDate, weekday } from '../core/model.ts';
import type { Row } from '../core/rules.ts';
import { roomOn } from '../core/capacity.ts';
import { buildToday, clock, dayUse, daysLeft, leadsFor, promises } from '../core/studio.ts';
import { AgentOpen, Flag, Nothing, Places, Ready, Tile, Verb, Warnings, contests } from '../app/parts.tsx';
import { useFound } from '../app/found.ts';
import { eventOf, first, nameOf, needOf, on, sourceOf, stepOf, toCheck, town } from '../app/reallead.ts';
import { useKept, useStore } from '../app/store.tsx';

const SHOWN = 6;
export function Today() {
  const { state, href, load } = useStore(), known = load === 'ready', t = buildToday(state), get = (id: string) => t.groups.find((g) => g.id === id)?.rows ?? [];
  const timed = get('today').filter((r) => r.task!.timed), loose = get('today').filter((r) => !r.task!.timed), passed = timed.filter((r) => r.due <= NOW), ahead = timed.filter((r) => r.due > NOW);
  const use = dayUse(leadsFor(state)), week = [...Array(7).keys()].map((i) => addDays(TODAY, i)), clash = contests(state), starts = (d: (typeof use)[number]) => d.leads.filter((x) => x.turn === 'booked' && x.days[0] === d.day), shoots = use.filter((d) => d.day >= TODAY && starts(d).length).slice(0, 4), due = promises(state);
  const start = t.queue[0], waiting = get('answer').length, late = get('overdue').length;
  return <>
    <Warnings />
    <div className="page today">
      <header className="dayhead">
        <Tile day={TODAY} size="big" />
        <div><h1 tabIndex={-1}>{weekday(TODAY, true)}, {longDate(TODAY).split(', ')[1]}</h1>
          {known && <p role="status">{t.queue.length === 0 ? 'Nothing is due.' : <>{waiting > 0 && `${waiting} ${waiting === 1 ? 'person is' : 'people are'} waiting. `}{late > 0 && `${late} ${late === 1 ? 'promise is' : 'promises are'} late.`}</>}</p>}</div>
        {known && start && <a className="btn main" href={href('record', start.id)}>Start with {start.who.split(' ')[0]}<ArrowRight aria-hidden className="i" /></a>}
        <AgentOpen />
      </header>
      <ol className="week" aria-label="This week">{week.map((d) => {
        const n = known ? due.filter((p) => p.day === d).length : 0, on = known ? roomOn(state, d).booked : [];
        return <li key={d} className={d === TODAY ? 'is' : ''}><span>{d === TODAY ? <b>Today</b> : <>{weekday(d)} <b>{dayNum(d)}</b></>}</span>{known && d === TODAY && t.queue.length > 0 && <strong>{t.queue.length} to do</strong>}{n > 0 && d !== TODAY && <a href={href('followups')}>{n} due</a>}{on.map((e) => <a key={e.id} className="ent booked" href={href('record', e.id)}>{state.contacts.find((c) => c.id === e.contactId)?.name}</a>)}</li>;
      })}</ol>
      <Ready what="today’s plan"><div className="split">
        <div className="plan">
          {!t.queue.length && <Nothing />}
          <Group id="answer" title="Waiting for your answer" rows={get('answer')} when={(r) => [r.owed.big, r.owed.small]} />
          <Group id="late" title="Late" rows={get('overdue')} when={(r) => [r.owed.big, r.owed.small]} bad />
          <Group id="timed" title="At a set time today" rows={[...passed, ...ahead]} when={(r) => [r.owed.big, r.due <= NOW ? 'passed' : '']} nowAfter={passed.length} />
          <Group id="loose" title="Any time today" rows={loose} when={() => ['Today', '']} />
          <Check />
        </div>
        <aside className="near" aria-label="Dates to know about">
          {clash.length > 0 && <section><h2>Multiple enquiries for the same date</h2><ul>{clash.slice(0, 4).map((c) => <li key={c.day}><a href={href('calendar', c.day)} className="care"><Tile day={c.day} /><span><strong>{c.use.leads.slice(0, 3).map((l) => l.name.split(' ')[0]).join(', ')}{c.use.leads.length > 3 && ` and ${c.use.leads.length - 3} more`}</strong><Places room={c.room} /></span></a></li>)}</ul>{clash.length > 4 && <a className="link" href={href('calendar')}>All {clash.length} in Calendar</a>}</section>}
          {shoots.length > 0 && <section><h2>Next shoots</h2><ul>{shoots.map((d) => { const l = starts(d)[0]; return <li key={d.day}><a href={href('record', l.id)}><Tile day={d.day} /><span><strong>{l.name}{starts(d).length > 1 && ` and ${starts(d).length - 1} more`}</strong><span>{l.title}, {l.place}</span><span>{daysLeft(d.day)}{l.days.length > 1 && `, for ${l.days.length} days`}</span></span></a></li>; })}</ul><a className="link" href={href('bookings')}>All bookings</a></section>}
        </aside>
      </div></Ready>
    </div>
  </>;
}

/** Found leads nobody has decided about, the strongest first. */
function Check() {
  const { href } = useStore(), { leads } = useFound(), list = (leads ?? []).filter(toCheck).sort(first);
  return list.length ? <section><h2>Found leads to check <span className="n">{list.length}</span></h2><ol>{list.slice(0, SHOWN).map((l) => <li key={l.id}><a className="line" href={href('record', l.id)}>
    <span className="when">{on(l.created_at).split(',')[0]}<small>found</small></span><Tile day={null} note="No date known" />
    <span className="what"><strong>{nameOf(l)}</strong><span>{[eventOf(l), town(l.location)].filter(Boolean).join(', ')}</span></span><span className="reason">{needOf(l)}, from {sourceOf(l)}</span><span className="verb">{stepOf(l)}</span></a></li>)}</ol>
    {list.length > SHOWN && <a className="link" href={href('finder')}>See them all in Lead Finder</a>}</section> : null;
}
/** One block of the plan. Long blocks show the first few, because the order already says which come first. */
function Group({ id, title, rows, when, bad, nowAfter }: { id: string; title: string; rows: Row[]; when: (r: Row) => [string, string]; bad?: boolean; nowAfter?: number }) {
  const { href } = useStore(), [all, setAll] = useKept(`t:${id}`, false);
  if (!rows.length) return null;
  const now = <li key="now" className="now"><span>Now, {clock(NOW)}</span></li>, shown = all ? rows : rows.slice(0, SHOWN);
  return <section><h2>{title} <span className="n">{rows.length}</span></h2><ol>
    {nowAfter === 0 && now}
    {shown.flatMap((r, i) => { const [big, small] = when(r); return [<li key={r.id}><a className="line" href={href('record', r.id)}>
      <span className={`when ${bad || small === 'passed' ? 'late' : ''}`}>{big}{small && <small>{small}</small>}</span>
      <Tile day={r.day} note="No exact date" />
      <span className="what"><strong>{r.who}</strong><span>{r.title}, {r.place}</span></span>
      <span className="reason">{r.why}<Flag row={r} /></span><Verb row={r} /></a></li>, ...(nowAfter === i + 1 ? [now] : [])]; })}
  </ol>{rows.length > SHOWN && <button className="btn quiet" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${rows.length}`}</button>}</section>;
}
