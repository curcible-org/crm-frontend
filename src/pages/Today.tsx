// Today: what needs somebody, one at a time and in working order, with the whole order beside it and the dates that need care below.
import { useEffect, useRef, useState } from 'react';
import { ArrowUp, ReceiptText } from 'lucide-react';
import { TIPS } from '../app/ChatPanel.tsx';
import { ask } from '../app/leadchat.ts';
import { useAgent, useMe } from '../app/session.ts';
import { NOW, TODAY, addDays, dayNum, daysBetween, longDate, weekday } from '../core/model.ts';
import { inWords, ownOf, type Row } from '../core/rules.ts';
import { roomOn } from '../core/capacity.ts';
import { cash, lateMoney, owedText } from '../core/payments.ts';
import { nameOf, placed } from '../core/rules.ts';
import { inTurn, type Line } from '../core/brief.ts';
import { shortOf, buildToday, dayUse, daysLeft, leadsFor } from '../core/studio.ts';
import { AgentOpen, Flag, Mark, Nothing, Places, Ready, Tile, Verb, Warnings, contests } from '../app/parts.tsx';
import { useFound } from '../app/found.ts';
import { useDid } from '../app/did.ts';
import { inShort } from '../core/did.ts';
import { AfterToday, afterToday } from '../app/after.tsx';
import { allDue } from '../core/after.ts';
import { SetupLine } from '../app/setup.tsx';
import { BestNew } from '../app/Opportunities.tsx';
import { ICONS, dayLines } from '../app/Opening.tsx';
import { Work, canWork, toWork } from '../app/Work.tsx';
import { useKept, useStore } from '../app/store.tsx';
import { del, said } from '../app/api.ts';

const SHOWN = 6;
export function Today() {
  const { leads } = useFound(), { state, href, load, say, again, kept } = useStore(), did = useDid(), known = load === 'ready', t = buildToday(state), get = (id: string) => t.groups.find((g) => g.id === id)?.rows ?? [];
  const use = dayUse(leadsFor(state)), week = [...Array(7).keys()].map((i) => addDays(TODAY, i)), clash = contests(state), starts = (d: (typeof use)[number]) => d.leads.filter((x) => x.turn === 'booked' && x.days[0] === d.day), shoots = use.filter((d) => d.day >= TODAY && starts(d).length).slice(0, 4), due = allDue(state);
  const waiting = get('answer').length, late = get('overdue').length, unpaid = lateMoney(state), shot = afterToday(state);
  const [allMoney, setAllMoney] = useKept('t:money', false), me = useMe(), agent = useAgent(), [q, setQ] = useState('');
  const hour = +NOW.slice(11, 13), hello = `${hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'}, ${me.user.name.trim().split(/\s+/)[0]}.`, n = t.queue.length;
  const put = (text: string) => { if (!text.trim()) return; setQ(''); dispatchEvent(new Event('agent-open')); void ask(text); };
  // One at a time. What is skipped waits at the end for this visit only: the order is kept on this device and never saved.
  const [skipped, setSkipped] = useKept<string[]>('t:skipped', []), [picked, pick] = useKept('t:at', ''), [all, setAll] = useKept('t:all', false), [busy, setBusy] = useState(false);
  const lines = inTurn(dayLines(state), skipped), can = (l: Line) => !l.blocked && canWork(state, l.id), todo = lines.filter(can), cur: Line | undefined = todo.find((l) => l.key === picked) ?? todo[0], at = cur ? todo.indexOf(cur) : -1;
  const skip = (key: string) => { setSkipped([...skipped.filter((k) => k !== key), key]); pick(''); }, was = useRef('');
  // Whoever comes next, by a press or because the one before is finished, is brought into view from the top of the card.
  useEffect(() => { if (was.current && cur && was.current !== cur.key) toWork(); was.current = cur?.key ?? ''; }, [cur?.key]);
  const drop = async (id: string) => { setBusy(true); try { await del(`/records/${encodeURIComponent(id)}/draft`); say('The draft is gone. Their message is still to answer.'); again(); } catch (x) { say(said(x), true); } finally { setBusy(false); } };
  const row = (l: Line) => { const [I, kind] = ICONS[l.kind]; return <><span className={`kind ${l.late ? 'late' : ''}`} title={kind}><I aria-hidden className="i" /><span className="sr">{kind}</span></span><span className="body"><strong>{l.who}</strong><span>{l.what}</span><span>{l.why}</span>{skipped.includes(l.key) && <span>Skipped for now</span>}</span><span className={`tag ${l.late ? 'late' : ''}`}>{l.when}</span></>; };
  return <>
    <Warnings />
    <div className="page today">
      <header className="dayhead">
        <div><p className="date">{weekday(TODAY, true)}, {longDate(TODAY).split(', ')[1]}</p><h1 tabIndex={-1}>{known && !agent ? `${hello}${n ? ` ${n} ${n === 1 ? 'thing needs' : 'things need'} you today.` : ''}` : 'Today'}</h1>
          {known && <p role="status">{t.queue.length === 0 && !unpaid.length && !shot.length ? 'Nothing is due.' : <>{[waiting > 0 && `${waiting} to answer`, late > 0 && `${late} late`, unpaid.length > 0 && `${unpaid.length} late ${unpaid.length === 1 ? 'payment' : 'payments'}`, shot.length > 0 && `${shot.length} after a job`].filter(Boolean).join(', ')}</>}</p>}
        </div>
        <AgentOpen />
      </header>
      {agent && <><form className="askbox" onSubmit={(e) => { e.preventDefault(); put(q); }}><Mark size={20} /><input aria-label="Ask Wayland" placeholder="Ask Wayland anything about your business" maxLength={4000} value={q} onChange={(e) => setQ(e.target.value)} /><button aria-label="Send" title="Send" disabled={!q.trim()}><ArrowUp aria-hidden className="i" /></button></form>
        <div className="chips">{TIPS.filter(([tip]) => !tip.startsWith('Draft')).map(([tip]) => <button key={tip} onClick={() => put(tip)}>{tip}</button>)}</div></>}
      {did.fresh.length > 0 && <p className="away" role="status"><Mark size={16} /><span>While you were away: {did.more && did.fresh.length === did.list?.length ? 'at least ' : ''}{inShort(did.fresh)}.</span>{agent && <button className="link" onClick={() => { kept.set('chat:tab', 'did'); dispatchEvent(new Event('agent-open')); dispatchEvent(new Event('agent-did')); }}>See what it did</button>}</p>}
      <Ready what="today’s plan"><SetupLine />
        {lines.length > 0 && <div className="qgrid">
          <section className="needs" aria-label="Needs you">
            <header><h2>Needs you</h2>{cur && <span>{at + 1} of {todo.length}</span>}{cur && todo.length > 1 && <button type="button" className="btn quiet small" onClick={() => skip(cur.key)}>Skip for now</button>}</header>
            {cur ? <>
              <div className="row1">{row(cur)}</div>
              {cur.kind === 'answer' && state.drafts?.[cur.id] && <p className="qdraft"><span>Wayland wrote the answer below when their message came in.</span><button type="button" className="btn quiet small" disabled={busy} onClick={() => void drop(cur.id)}>Discard the draft</button></p>}
              <Work key={cur.key} id={cur.id} kind={cur.kind} step={cur.kind === 'after' ? cur.key.slice(cur.id.length + 1) : undefined} from="today" />
            </> : <p className="hint">Nobody on today’s list may be written to. Open one to read it, or to record what they said.</p>}
          </section>
          <aside className="inorder" aria-label="Today in order">
            <section><h2>In order <span className="n">{lines.length}</span></h2><p className="hint">Press one to work on it now.</p>
              <ol className="due">{(all ? lines : lines.slice(0, Math.max(SHOWN, cur ? lines.indexOf(cur) + 1 : 0))).map((l) => <li key={l.key}>{can(l) ? <button type="button" className="row1" aria-current={l === cur ? 'true' : undefined} onClick={() => pick(l.key)}>{row(l)}</button> : <a className="row1" href={href('record', l.id)}>{row(l)}</a>}</li>)}</ol>
              {lines.length > SHOWN && <button className="btn quiet" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${lines.length}`}</button>}
            </section>
            {shoots.length > 0 && <section className="near"><h2>Next jobs</h2><ul>{shoots.map((d) => { const l = starts(d)[0]; return <li key={d.day}><a href={href('record', l.id)}><Tile day={d.day} /><span><strong>{l.name}{starts(d).length > 1 && ` and ${starts(d).length - 1} more`}</strong><span>{placed(l.title, l.place)}</span><span>{daysLeft(d.day)}{l.days.length > 1 && `, for ${l.days.length} days`}</span></span></a></li>; })}</ul><a className="link" href={href('bookings')}>All bookings</a></section>}
          </aside>
        </div>}
        <ol className="week" aria-label="This week">{!known ? week.map((d) => <li key={d}><span>&nbsp;</span></li>) : week.map((d) => {
        const n = known ? due.filter((p) => p.day === d).length : 0, on = known ? roomOn(state, d).booked : [];
        return <li key={d} className={d === TODAY ? 'is' : ''}><span>{d === TODAY ? <b>Today</b> : <>{weekday(d)} <b>{dayNum(d)}</b></>}</span>{known && d === TODAY && t.queue.length > 0 && <strong>{t.queue.length} to do</strong>}{n > 0 && d !== TODAY && <a href={href('followups')}>{n} due</a>}{on.map((e) => <a key={e.id} className="ent booked" href={href('record', e.id)}>{state.contacts.find((c) => c.id === e.contactId)?.name}</a>)}</li>;
      })}</ol>
        <div className="split">
        <div className="plan">
          {!lines.length && !unpaid.length && !shot.length && <Nothing />}
          <BestNew leads={leads ?? []} />
          {unpaid.length > 0 && <section><h2>Late payments <span className="n">{unpaid.length}</span></h2><ol>{(allMoney ? unpaid : unpaid.slice(0, SHOWN)).map(({ event: e, money: m }) => { const n = m.late_since ? daysBetween(m.late_since, TODAY) : 0; return <li key={e.id}><a className="line" href={href('record', e.id)}><span className="when late">{n} {n === 1 ? 'day' : 'days'}<small>late</small></span><Tile day={e.day} note="No exact date" /><span className="what"><strong>{nameOf(state, e)}</strong><span>{placed(e.title, e.place)}</span></span><span className="reason">{cash(m.late, m.currency)} late, {owedText(state, e.id, m)} still owed</span><span className="verb"><ReceiptText aria-hidden className="i" />Open</span></a></li>; })}</ol>{unpaid.length > SHOWN && <button className="btn quiet" aria-expanded={allMoney} onClick={() => setAllMoney(!allMoney)}>{allMoney ? 'Show fewer' : `Show all ${unpaid.length}`}</button>}</section>}
          <AfterToday />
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
