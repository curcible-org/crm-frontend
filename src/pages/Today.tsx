// Today: what needs somebody, one at a time and in working order, with the whole order beside it and the dates that need care below.
import { useContext, useEffect, useRef, useState } from 'react';
import { ChevronRight, CircleCheck, Trash2 } from 'lucide-react';
import { useAgent, useMe } from '../app/session.ts';
import { NOW, TODAY, dayNum, longDate, month, weekday } from '../core/model.ts';
import { inWords, ownOf, type Row } from '../core/rules.ts';
import { lateMoney } from '../core/payments.ts';
import { placed } from '../core/rules.ts';
import { inTurn, type Line } from '../core/brief.ts';
import { shortOf, buildToday, dayUse, daysLeft, leadsFor } from '../core/studio.ts';
import { Avatar, Flag, Mark, Nothing, Places, Ready, Sub, Tile, Verb, Warnings, contests } from '../app/parts.tsx';
import { useFound } from '../app/found.ts';
import { useDid } from '../app/did.ts';
import { inShort } from '../core/did.ts';
import { afterToday } from '../app/after.tsx';
import { SetupLine } from '../app/setup.tsx';
import { BestNew } from '../app/Opportunities.tsx';
import { ICONS, dayLines } from '../app/Opening.tsx';
import { Work, canWork, toWork } from '../app/Work.tsx';
import { useKept, useStore } from '../app/store.tsx';
import { del, said } from '../app/api.ts';

const SHOWN = 6;
export function Today() {
  const { leads } = useFound(), { state, href, load, say, again, kept } = useStore(), did = useDid(), known = load === 'ready', t = buildToday(state), get = (id: string) => t.groups.find((g) => g.id === id)?.rows ?? [];
  const use = dayUse(leadsFor(state)), clash = contests(state), starts = (d: (typeof use)[number]) => d.leads.filter((x) => x.turn === 'booked' && x.days[0] === d.day), shoots = use.filter((d) => d.day >= TODAY && starts(d).length).slice(0, 4);
  const waiting = get('answer').length, late = get('overdue').length, unpaid = lateMoney(state), shot = afterToday(state);
  const me = useMe(), agent = useAgent();
  const hour = +NOW.slice(11, 13), hello = `${hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'}, ${me.user.name.trim().split(/\s+/)[0]}`;
  const seeDid = () => { kept.set('chat:tab', 'did'); dispatchEvent(new Event('agent-open')); dispatchEvent(new Event('agent-did')); };
  // One at a time. What is skipped waits at the end for this visit only: the order is kept on this device and never saved.
  const [skipped, setSkipped] = useKept<string[]>('t:skipped', []), [picked, pick] = useKept('t:at', ''), [all, setAll] = useKept('t:all', false), [busy, setBusy] = useState(false);
  const lines = inTurn(dayLines(state), skipped), can = (l: Line) => !l.blocked && canWork(state, l.id), todo = lines.filter(can), cur: Line | undefined = todo.find((l) => l.key === picked) ?? todo[0];
  const skip = (key: string) => { setSkipped([...skipped.filter((k) => k !== key), key]); pick(''); }, was = useRef('');
  // Whoever comes next, by a press or because the one before is finished, is brought into view from the top of the card.
  useEffect(() => { if (was.current && cur && was.current !== cur.key) toWork(); was.current = cur?.key ?? ''; }, [cur?.key]);
  // Wayland beside the page is told who is in front, so a question is about them.
  useEffect(() => { kept.set('look', cur?.id ?? ''); dispatchEvent(new Event('agent-look')); return () => { kept.delete('look'); dispatchEvent(new Event('agent-look')); }; }, [cur?.id]);
  const tabs = useContext(Sub), first = (l: Line) => l.who.trim().split(/\s+/)[0];
  const drop = async (id: string) => { setBusy(true); try { await del(`/records/${encodeURIComponent(id)}/draft`); say('The draft is gone. Their message is still to answer.'); again(); } catch (x) { say(said(x), true); } finally { setBusy(false); } };
  const row = (l: Line) => <><span className="todo" aria-hidden /><span className="body"><strong>{l.who}</strong><small className={l.late ? 'late' : ''}>{ICONS[l.kind][1]}{!ICONS[l.kind][1].toLowerCase().includes(l.when.toLowerCase()) && `, ${l.when.replace(/^Waiting/, 'waiting')}`}{skipped.includes(l.key) && '. Skipped for now'}</small></span></>;
  const away = <><span className="wsmark" aria-hidden><Mark size={15} /></span><span><b>While you were away:</b> {did.more && did.fresh.length === did.list?.length ? 'at least ' : ''}{inShort(did.fresh)}.</span></>;
  return <>
    <Warnings />
    <div className="page today">
      <header className="dayhead">
        <div><p className="eyebrow">{weekday(TODAY, true)}, {longDate(TODAY).split(', ')[1]}</p><h1 tabIndex={-1}>{hello}</h1>
          {known && <p role="status" className="sr">{t.queue.length === 0 && !unpaid.length && !shot.length ? 'Nothing is due.' : <>{[waiting > 0 && `${waiting} to answer`, late > 0 && `${late} late`, unpaid.length > 0 && `${unpaid.length} late ${unpaid.length === 1 ? 'payment' : 'payments'}`, shot.length > 0 && `${shot.length} after a job`].filter(Boolean).join(', ')}</>}</p>}
        </div>
        {tabs && <div className="acts">{tabs}</div>}
      </header>
      {did.fresh.length > 0 && (agent ? <button className="wsum" onClick={seeDid}>{away}<span className="see">See what it did<ChevronRight aria-hidden className="i" /></span></button> : <p className="wsum" role="status">{away}</p>)}
      <Ready what="today’s plan" shape="today">{!lines.length && <SetupLine />}
        {<div className="qgrid">
          <section className="card qneed" aria-label="Needs you">
            <header className="cardhead"><div><h2>Needs you</h2><span>{todo.length ? `${todo.length} left, most urgent first` : lines.length ? 'Nobody to write to' : 'All done'}</span></div>{cur && todo.length > 1 && <span className="qbar" aria-hidden>{todo.slice(0, 12).map((l) => <i key={l.key} className={l === cur ? 'now' : ''} />)}</span>}</header>
            {cur ? <>
              <div className="qwho" key={`who ${cur.key}`}><Avatar name={cur.who} /><span><span><span className={`badge ${cur.late ? 'warn' : 'accent'}`}>{ICONS[cur.kind][1]}</span><strong>{cur.who}</strong></span><small>{cur.what}. {cur.when}</small></span><a className="btn small quiet" href={href('record', cur.id)} onClick={() => kept.set('from', 'today')}>Open {cur.who.trim().split(/\s+/)[0]}<ChevronRight aria-hidden className="i" /></a></div>
              <Work key={cur.key} id={cur.id} kind={cur.kind} step={cur.kind === 'after' ? cur.key.slice(cur.id.length + 1) : undefined} from="today" note={cur.kind === 'answer' && state.drafts?.[cur.id] && <p className="qdraft"><span className="badge accent">Draft by Wayland</span><span>Read it, change it, then send. Nothing goes out by itself.</span></p>} />
              {(todo.length > 1 || (cur.kind === 'answer' && state.drafts?.[cur.id])) && <p className="qfoot">{todo.length > 1 && <button type="button" className="btn quiet" onClick={() => skip(cur.key)}>Skip for now</button>}{cur.kind === 'answer' && state.drafts?.[cur.id] && <button type="button" className="btn quiet" disabled={busy} onClick={() => void drop(cur.id)}><Trash2 aria-hidden className="i" />Discard the draft</button>}</p>}
            </> : lines.length ? <p className="hint">Nobody on today’s list may be written to. Open one to read it, or to record what they said.</p> : state.events.length || state.archive.length ? <div className="nothing"><CircleCheck aria-hidden className="i" /><h2>That is everything for now</h2><p>Replies, promises and reminders appear here on their day.</p><p className="acts"><a className="btn small" href={href('inbox')}>Open the Inbox</a><a className="btn small" href={href('leads')}>Open People</a></p></div> : <Nothing />}
          </section>
          <aside className="qside" aria-label="Today in order">
            <section className="card"><header className="cardhead"><h2>In order</h2><small>Press one to jump</small></header>
              <ol className="due">{(all ? lines : lines.slice(0, Math.max(SHOWN, cur ? lines.indexOf(cur) + 1 : 0))).map((l) => <li key={l.key}>{can(l) ? <button type="button" className="qrow" aria-current={l === cur ? 'true' : undefined} onClick={() => pick(l.key)}>{row(l)}</button> : <a className="qrow" href={href('record', l.id)}>{row(l)}</a>}</li>)}</ol>
              {!lines.length && <p className="hint">Nothing is waiting.</p>}
              {lines.length > SHOWN && <button className="btn quiet" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${lines.length}`}</button>}
              {cur && <p className="qwhy"><span className="wsmark" aria-hidden><Mark size={15} /></span><span><b>Why {first(cur)} now:</b> {cur.why}</span></p>}
            </section>
            {shoots.length > 0 && <section className="card"><header className="cardhead"><h2>Next jobs</h2><a className="btn small quiet" href={href('calendar')}>Calendar<ChevronRight aria-hidden className="i" /></a></header><ul className="jobs">{shoots.map((d) => { const l = starts(d)[0]; return <li key={d.day}><span className={`datebox ${d.day === TODAY ? 'on' : ''}`}><b>{dayNum(d.day)}</b><span>{month(d.day)}</span></span><span><a className="rowbtn" href={href('record', l.id)}>{l.name}{starts(d).length > 1 && ` and ${starts(d).length - 1} more`}</a><small>{placed(l.title, l.place)}. {daysLeft(d.day)}{l.days.length > 1 && `, for ${l.days.length} days`}</small></span></li>; })}</ul></section>}
          </aside>
        </div>}
        <div className="split">
        <div className="plan">
          <BestNew leads={leads ?? []} />
          <Group id="held" title="Do not contact" hint="These are not in your count. You can read them and record what they say." rows={t.held} when={(r) => [r.owed.big, r.owed.small]} />
        </div>
        <aside className="near" aria-label="Dates to know about">
          {clash.length > 0 && <section><h2>Date conflicts</h2><ul>{clash.slice(0, 4).map((c) => <li key={c.day}><a href={href('calendar', c.day)} className="care"><Tile day={c.day} /><span><strong>{c.use.leads.slice(0, 3).map(shortOf).join(', ')}{c.use.leads.length > 3 && ` and ${c.use.leads.length - 3} more`}</strong><Places room={c.room} /></span></a></li>)}</ul>{clash.length > 4 && <a className="link" href={href('calendar')}>All {clash.length} in Calendar</a>}</section>}
        </aside>
      </div></Ready>
    </div>
  </>;
}

/** One block of the plan. Long blocks show the first few, because the order already says which come first. */
function Group({ id, title, rows, when, hint }: { id: string; title: string; hint?: string; rows: Row[]; when: (r: Row) => [string, string] }) {
  const { href, state } = useStore(), [all, setAll] = useKept(`t:${id}`, false);
  const also = (r: Row) => { const own = r.task?.purpose === 'internal' ? undefined : r.event && ownOf(state, r.id); return own && own.due.slice(0, 10) <= TODAY ? <span className="also">Your reminder: {own.why}</span> : null; };
  if (!rows.length) return null;
  const shown = all ? rows : rows.slice(0, SHOWN);
  return <section><h2>{title} <span className="n">{rows.length}</span></h2>{hint && <p className="hint">{hint}</p>}<ol>
    {shown.map((r) => { const [big, small] = when(r); return <li key={r.id}><a className="line" href={href('record', r.id)}>
      <span className="when">{big}{small && <> <small>{small}</small></>}</span>
      <Tile day={r.day} note="No date" />
      <span className="what"><strong>{r.who}</strong><span>{r.title}, {r.place}</span></span>
      <span className="reason">{r.task?.purpose === 'internal' && <span className="also">Reminder for you</span>}{inWords(r.why)}{also(r)}<Flag row={r} /></span><Verb row={r} /></a></li>; })}
  </ol>{rows.length > SHOWN && <button className="btn quiet" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${rows.length}`}</button>}</section>;
}
