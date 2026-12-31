import { useEffect, useRef } from 'react';
// One customer’s event: its dates and messages in one column, the next step beside it. The Inbox shows the same screen for the conversation that is open.
import { ArrowLeft, ArrowRight, Ban, Bell, CalendarCheck2, CalendarCog, CalendarX2, ChevronDown, Contact, MessageSquarePlus, MessageSquareReply, NotebookPen, PencilLine, ReceiptText, Trash2, Undo2, XCircle } from 'lucide-react';
import { TODAY, dayNum, longDate, month, shortDate } from '../core/model.ts';
import { owesAnswer, placed, startWith, type Row } from '../core/rules.ts';
import { daysOf } from '../core/capacity.ts';
import { buildToday, clock, daysLeft, historyFor, milestones, rowFor, speaker, stamp, topRow, type Archived } from '../core/studio.ts';
import { Also, Avatar, Empty, Flag, Menu, Owner, Ready, SameDay, Tile } from '../app/parts.tsx';
import { Bones } from '../app/bones.tsx';
import { DOUBT, NextStep } from '../app/NextStep.tsx';
import { useFound } from '../app/found.ts';
import { Perhaps } from '../app/people.tsx';
import { Money } from '../app/payments.tsx';
import { AfterShoot, useDone } from '../app/after.tsx';
import { isDone } from '../core/after.ts';
import { CallTime } from '../app/calls.tsx';
import { Quotes } from '../app/quotes.tsx';
import { looked, openAt } from '../app/api.ts';
import { useMe } from '../app/session.ts';
import { BY, focusOn, useStore } from '../app/store.tsx';
import { FoundRecord } from './FoundRecord.tsx';

const PLACES: { [page: string]: string } = { wayland: 'Wayland', today: 'Today', inbox: 'Inbox', followups: 'Coming up', pipeline: 'Board', calendar: 'Calendar', bookings: 'Booked jobs', finder: 'Find customers', reports: 'Reports', leads: 'Leads', customers: 'Customers' };
export function Record() {
  const { state, route, href, kept, load } = useStore(), row = rowFor(state, route.id ?? ''), queue = buildToday(state).queue, { leads, offline: unread } = useFound(), lost = leads?.find((l) => l.id === route.id), moved = lost?.status === 'taken' ? lost.event_id : undefined;
  useEffect(() => { if (!row && moved) location.replace(href('record', moved)); }, [moved, !!row]);
  if (!row) { const gone = state.archive.find((a) => a.id === route.id); return gone ? <Closed a={gone} /> : lost ? <FoundRecord key={lost.id} lead={lost} /> : load !== 'ready' || (!leads && !unread) ? <div className="page record"><h1 className="sr" tabIndex={-1}>Customer record</h1><Ready what="this record" shape="record"><Bones shape="record" what="this record" /></Ready></div> : <div className="page"><h1 tabIndex={-1}>This record is no longer here</h1><Empty title="It may have been removed, or it belongs to another business." action={<a className="btn" href={href('leads')}>Go to Leads</a>} /></div>; }
  const i = queue.findIndex((r) => r.id === row.id), name = (r: Row) => r.who, from = kept.get('from') as string, person = from === 'customers' ? state.contacts.find((c) => c.id === kept.get('fromId')) : undefined;
  // Whoever was opened from today’s list keeps their place in it, so the next person is one press away after saving.
  if (i >= 0) kept.set('run', { id: row.id, at: i });
  const run = kept.get('run') as { id: string; at: number } | undefined, finished = i < 0 && run?.id === row.id, next = finished ? startWith(queue, run.at) ?? startWith(queue) : i >= 0 ? startWith(queue, i + 1) : undefined, back = PLACES[from] ? from : i >= 0 ? 'today' : 'leads', top = back === 'today' || back === 'wayland' ? topRow(i, queue.length, finished) : 'back'; // the way back leads to where they came from
  return <div className="page record">
    {top === 'list' && <nav className="queue" aria-label="Today’s list"><a className="link" href={href(back)}><ArrowLeft aria-hidden className="i" />{PLACES[back]}</a><span>{i + 1} of {queue.length}</span>{next && <a className="btn quiet fwd" href={href('record', next.id)}><span>Next, {name(next)}</span><ArrowRight aria-hidden className="i" /></a>}</nav>}
    {top === 'finished' && <nav className="queue" aria-label="Today’s list"><a className="link" href={href(back)}><ArrowLeft aria-hidden className="i" />{PLACES[back]}</a><span>{queue.length > 0 ? `${queue.length} left` : 'That was the last one for today'}</span>{next && <a className="btn quiet fwd" href={href('record', next.id)}><span>Next, {name(next)}</span><ArrowRight aria-hidden className="i" /></a>}</nav>}
    {top === 'back' && <nav className="queue" aria-label="Back"><a className="link" href={href(back, person?.id)}><ArrowLeft aria-hidden className="i" />{person?.name ?? PLACES[back]}</a></nav>}
    <Person row={row} />
  </div>;
}

/** One person on one screen: who they are, what was said and when, the next step, money and details. The record page and the Inbox both show this, so there is one place to learn. */
export function Person({ row, Name = 'h1' }: { row: Row; /** the Inbox has its own first heading */ Name?: 'h1' | 'h2' }) {
  const owner = useMe().workspace.role === 'owner', { state, href, open, kept, route } = useStore(), top = useRef<HTMLElement>(null), mark = useDone(), e = row.event!, lead = e.stage !== 'booked', quoted = e.stage === 'quoted', unanswered = owesAnswer(row.task), mine = lead && e.owner, days = daysOf(state, e);
  // On a small screen the Inbox has the first person ready behind the list, where nobody sees them yet.
  useEffect(() => { if (e.contactId && top.current?.getClientRects().length) looked(e.contactId); }, [e.contactId, route.id]);
  return <>
    <header className="pvhead" ref={top}>
      <Avatar name={row.who} />
      <div><Name tabIndex={-1}>{e.contactId ? <a href={href('customers', e.contactId)}>{row.who}</a> : row.who}</Name><p>{placed(row.title, row.place, ' in ')}. {row.day ? `${longDate(row.day)}, ${daysLeft(row.day)}` : row.date || 'No date yet'}</p>{e.headline && <p className="headline">{e.contactId ? `Their post: ${e.headline}` : 'Name not known yet'}</p>}{days.length > 1 && <p>{days.length} days: {days.map(shortDate).join(' and ')}</p>}<Flag row={row} /></div>
      <span className="stagep"><i className={`dot ${e.stage}`} aria-hidden />{STAGES[e.stage]}</span>
      {<div className="whoacts"><Owner row={row} />
        {mine && (quoted || row.blocked ? <button className="btn" onClick={() => open('book', row)}>Confirm a booking</button> : !unanswered && e.channel !== 'public' && <button className="btn" onClick={() => open('quote', row)}>Prepare a quote</button>)}
        {!lead && <Menu label={<>More<ChevronDown aria-hidden className="i" /></>}>
          <button onClick={() => open('reply', row)}><MessageSquareReply aria-hidden className="i" />Record their reply</button>
          <button onClick={() => open('message', row)}><MessageSquarePlus aria-hidden className="i" />Add a message they sent</button><button onClick={() => open('note', row)}><NotebookPen aria-hidden className="i" />Write a note</button><button onClick={() => open('contact', row)}><Contact aria-hidden className="i" />Change contact details</button>
          {!row.blocked && <button onClick={() => { kept.delete('remind:kind'); open('remind', row); }}><Bell aria-hidden className="i" />Set a reminder</button>}
          <button onClick={() => open('change', row)}><CalendarCog aria-hidden className="i" />Change booking</button><button onClick={() => open('details', row)}><PencilLine aria-hidden className="i" />Change the details</button>
          {(e.address || e.profile) && !row.blocked && <button onClick={() => open('restrict', row)}><Ban aria-hidden className="i" />Mark do not contact</button>}
          {isDone(state, e.id) ? <button onClick={() => void mark(e.id, false)}><Undo2 aria-hidden className="i" />Mark as not done</button> : owner && <button onClick={() => open('cancel', row)}><CalendarX2 aria-hidden className="i" />Cancel this booking</button>}{owner && !e.contactId && <button className="danger" onClick={() => open('eraseRecord', undefined, undefined, undefined, { id: e.id })}><Trash2 aria-hidden className="i" />Delete this record</button>}</Menu>}
        {lead && <Menu label={<>More<ChevronDown aria-hidden className="i" /></>}>
          <button onClick={() => open('reply', row)}><MessageSquareReply aria-hidden className="i" />Record their reply</button>
          <button onClick={() => open('message', row)}><MessageSquarePlus aria-hidden className="i" />Add a message they sent</button><button onClick={() => open('note', row)}><NotebookPen aria-hidden className="i" />Write a note</button><button onClick={() => open('contact', row)}><Contact aria-hidden className="i" />Change contact details</button>
          {mine && !row.blocked && <><button onClick={() => open('quote', row)}><ReceiptText aria-hidden className="i" />Prepare a quote</button><button onClick={() => open('book', row)}><CalendarCheck2 aria-hidden className="i" />Confirm a booking</button><button onClick={() => { kept.delete('remind:kind'); open('remind', row); }}><Bell aria-hidden className="i" />Set a reminder</button></>}
          <button onClick={() => open('details', row)}><PencilLine aria-hidden className="i" />Change the details</button>
          {(e.address || e.profile) && !row.blocked && <button onClick={() => open('restrict', row)}><Ban aria-hidden className="i" />Mark do not contact</button>}
          <button onClick={() => open('lose', row)}><XCircle aria-hidden className="i" />Close this enquiry</button>{owner && !e.contactId && <button className="danger" onClick={() => open('eraseRecord', undefined, undefined, undefined, { id: e.id })}><Trash2 aria-hidden className="i" />Delete this record</button>}</Menu>}</div>}
    </header>
    <Ready what="this record" shape="person"><SameDay row={row} /><div className="pv">
      <div className="pvmain"><Also row={row} />{e.contactId && <Perhaps id={e.contactId} />}
        <Diary row={row} />
        <NextStep row={row} />
      </div>
      <aside className="pvside" aria-label="Details and what else is open"><CallTime key={`call${e.id}`} event={e} /><AfterShoot event={e} /><Money id={e.id} /><Quotes event={e} /><Facts row={row} /></aside>
    </div></Ready>
  </>;
}

/** A closed enquiry keeps its words and can be opened again, because people change their minds and people make mistakes. */
function Closed({ a }: { a: Archived }) {
  const owner = useMe().workspace.role === 'owner', { state, href, run, newKey, go, open } = useStore(), reopen = async () => { if ((await run({ type: 'reopen', key: newKey(), archivedId: a.id })).ok) { go('record', a.id); focusOn('h1'); } }, talk = state.threads[a.id] ?? [];
  return <div className="page record"><nav className="queue" aria-label="Back"><a className="link" href={href('leads')}><ArrowLeft aria-hidden className="i" />Leads</a></nav>
    <header className="who"><Tile day={a.event?.day ?? null} note={a.date} size="big" /><div><h1 tabIndex={-1}>{a.name}</h1><p>{a.title} in {a.place}</p></div></header>
    <Ready what="this record" shape="person"><div className="closedone"><section className="next"><h2 tabIndex={-1}>This enquiry is closed</h2><dl><div><dt>Why</dt><dd>{a.reason}</dd></div><div><dt>Closed on</dt><dd>{shortDate(a.on)}</dd></div>{a.booking && <div><dt>It was booked for</dt><dd>{a.booking.amount}{!state.money?.[a.id] && `, deposit ${a.booking.deposit}`}</dd></div>}</dl>
      {a.event && <><p>Opening it again puts {(a.name === 'Name not known' ? 'They' : a.name.split(' ')[0])} on your list for today. {a.booking ? 'The day is not booked again.' : 'Nothing is sent.'}</p><p className="acts"><button className="btn main" onClick={reopen}>Open it again</button>{owner && !a.event.contactId && <button className="btn" onClick={() => open('eraseRecord', undefined, undefined, undefined, { id: a.id })}>Delete this record</button>}</p></>}</section>
      <Money id={a.id} closed />{a.event && <Quotes event={a.event} />}
      {talk.length > 0 && <section><h2>What was said</h2><ol className="hist">{talk.map((m, i) => <li key={i}><time>{stamp(m.at)}</time><span>{m.from === 'customer' ? (a.name === 'Name not known' ? 'They' : a.name.split(' ')[0]) : speaker(m)}{m.via && `, from ${m.via}`}{m.doubt && ', sender not confirmed'}: {m.text}{m.doubt && <small className="hint">{DOUBT}</small>}</span></li>)}</ol></section>}</div></Ready></div>;
}
/** Messages, today, and the dates still to come, in one column. */
const STAGES = { new: 'New', contacted: 'Contacted', replied: 'Replied', quoted: 'Quoted', booked: 'Booked' } as const;
function Diary({ row }: { row: Row }) {
  const { state } = useStore(), e = row.event!, talk = state.threads[e.id] ?? [], marks = milestones(state, e);
  const spine = [...talk.map((m) => ({ at: m.at, m, k: null })), ...marks.filter((k) => k.kind !== 'today' && !(k.kind === 'past' && talk.some((m) => m.at.slice(0, 10) === k.day))).map((k) => ({ at: `${k.day}T${k.day > TODAY ? '23:59' : '00:00'}`, m: null, k })), { at: `${TODAY}T23:58`, m: null, k: null }].sort((x, y) => x.at.localeCompare(y.at));
  // What they said on the left, what the business said on the right, and what happened between as a line of its own.
  return <section className="convo"><h2 className="sr">Conversation and what happened</h2><ol className="conv">{spine.map(({ m, k }, n) => m
    ? <li key={n} className={`msg ${m.from === 'customer' ? '' : 'out'}`}><p className="msgmeta"><b>{m.from === 'customer' ? (e.contactId ? row.who : 'They') : speaker(m)}</b><span>{month(m.at)} {dayNum(m.at)}, {clock(m.at)}, by {BY[m.channel].toLowerCase()}{m.via && `, from ${m.via}`}{m.doubt && ', sender not confirmed'}</span></p><p className="said">{m.text}</p>{m.doubt && <small className="hint">{DOUBT}</small>}</li>
    : k ? <li key={n} className={`event ${k.kind}`}><span><strong>{k.label}</strong>, {month(k.day)} {dayNum(k.day)}{k.day > TODAY && `, ${daysLeft(k.day)}`}</span></li>
    : <li key={n} className="event now"><span>Today, {month(TODAY)} {dayNum(TODAY)}</span></li>)}</ol>
    {!talk.length && <p className="hint">No messages are kept for this event.</p>}</section>;
}
function Facts({ row }: { row: Row }) {
  const { state, open } = useStore(), e = row.event!, also = row.blocked ? [] : state.contacts.find((c) => c.id === e.contactId)?.ways?.map((w) => w.address).filter((a) => a !== e.address);
  return <section className="facts"><h2>Details</h2><dl>
    <div><dt>Stage</dt><dd>{STAGES[e.stage]}</dd></div>
    {state.known[e.id]?.map((k) => <div key={k.label}><dt>{k.label}</dt><dd>{k.value}</dd></div>)}
    {<div><dt>Reply by</dt><dd>{BY[e.channel]}{e.address ? `, ${e.address}` : ''}</dd></div>}
    {!!also?.length && <div><dt>Or by</dt><dd>{also.join(', ')}</dd></div>}
    {e.missing.length > 0 && <div><dt>Missing</dt><dd>{e.missing.map((m) => m.label).join(', ')}</dd></div>}
    <div><dt>Came from</dt><dd>{e.heard ? `${e.heard}, by ` : ''}{e.heard ? e.origin.toLowerCase() : e.origin}{e.ref ? `, ${e.ref}` : ''}{e.referral ? `. Referred by ${e.referral}` : ''}{e.hasPost && e.leadId && <>. <a className="link" href={openAt(e.leadId, 'post')} target="_blank" rel="noopener noreferrer">Open the original</a></>}</dd></div>
  </dl><p className="acts"><button className="btn small" onClick={() => open('details', row)}>Edit</button></p><details className="plainopen"><summary>History</summary><ol className="hist">{historyFor(state, row).map((h) => <li key={h.id}><time>{stamp(h.at)}</time><span>{h.text}. {h.by}</span></li>)}</ol></details></section>;
}
