// One customer’s event: its dates and messages in one column, the next step beside it.
import { ArrowLeft, ArrowRight, Ban, Bell, CalendarCog, CalendarX2, ChevronDown, MessageSquareReply, PencilLine, ReceiptText, XCircle } from 'lucide-react';
import { TODAY, dayNum, month, shortDate } from '../core/model.ts';
import type { Row } from '../core/rules.ts';
import { daysOf } from '../core/capacity.ts';
import { buildToday, clock, daysLeft, historyFor, milestones, rowFor, stamp, type Archived } from '../core/studio.ts';
import { AgentOpen, Also, Empty, Flag, Match, Menu, Owner, Ready, SameDay, Tile } from '../app/parts.tsx';
import { Latest, NextStep } from '../app/NextStep.tsx';
import { BY, focusOn, useStore } from '../app/store.tsx';

const PLACES: { [page: string]: string } = { today: 'Today', inbox: 'Inbox', followups: 'Follow-ups', pipeline: 'Pipeline', calendar: 'Calendar', bookings: 'Bookings', finder: 'Lead Finder', reports: 'Reports' };
export function Record() {
  const { state, route, href, open, kept } = useStore(), row = rowFor(state, route.id ?? ''), queue = buildToday(state).queue;
  if (!row) { const gone = state.archive.find((a) => a.id === route.id); return gone ? <Closed a={gone} /> : <div className="page"><h1 tabIndex={-1}>This record is no longer here</h1><Empty title="It may have been dismissed or matched to another record." action={<a className="btn" href={href('leads')}>Go to Leads</a>} /></div>; }
  const e = row.event, i = queue.findIndex((r) => r.id === row.id), name = (r: Row) => (r.event ? r.who : r.title), lead = e && e.stage !== 'booked', mine = lead && e.owner, days = e ? daysOf(state, e) : [], from = kept.get('from') as string;
  // Whoever was opened from today’s list keeps their place in it, so the next person is one press away after saving.
  if (i >= 0) kept.set('run', { id: row.id, at: i });
  const run = kept.get('run') as { id: string; at: number } | undefined, finished = i < 0 && run?.id === row.id, next = finished ? queue[Math.min(run.at, queue.length - 1)] : undefined;
  return <div className="page record">
    {i >= 0 && queue.length > 1 && <nav className="queue" aria-label="Today’s list"><a className="link" href={href('today')}><ArrowLeft aria-hidden className="i" />Today</a><span>{i + 1} of {queue.length}</span>{i > 0 && <a className="btn quiet" href={href('record', queue[i - 1].id)}><ArrowLeft aria-hidden className="i" /><span>Back to {name(queue[i - 1])}</span></a>}{queue[i + 1] && <a className="btn quiet fwd" href={href('record', queue[i + 1].id)}><span>Next, {name(queue[i + 1])}</span><ArrowRight aria-hidden className="i" /></a>}<AgentOpen /></nav>}
    {finished && <nav className="queue" aria-label="Today’s list"><a className="link" href={href('today')}><ArrowLeft aria-hidden className="i" />Today</a><span>{next ? `${queue.length} left` : 'That was the last one for today'}</span>{next && <a className="btn quiet fwd" href={href('record', next.id)}><span>Next, {name(next)}</span><ArrowRight aria-hidden className="i" /></a>}<AgentOpen /></nav>}
    {i < 0 && !finished && <nav className="queue" aria-label="Back"><a className="link" href={href(PLACES[from] ? from : 'enquiries')}><ArrowLeft aria-hidden className="i" />{PLACES[from] ?? 'Sample enquiries'}</a><AgentOpen /></nav>}
    <header className="who">
      <Tile day={row.day} note={row.date} size="big" />
      <div><h1 tabIndex={-1}>{name(row)}</h1><p>{e ? `${row.title} in ${row.place}` : `Public post, ${row.place}`}{row.day && `, ${daysLeft(row.day)}`}</p>{days.length > 1 && <p>{days.length} days: {days.map(shortDate).join(' and ')}</p>}<Flag row={row} /></div>
      {e && <div className="whoacts"><Owner row={row} />
        {mine && <button className="btn" onClick={() => open('book', row)}>Confirm a booking</button>}
        {!lead && <Menu label={<>More<ChevronDown aria-hidden className="i" /></>}>
          <button onClick={() => open('reply', row)}><MessageSquareReply aria-hidden className="i" />Record their reply</button>
          {!row.blocked && <button onClick={() => open('remind', row)}><Bell aria-hidden className="i" />Set a reminder</button>}
          <button onClick={() => open('change', row)}><CalendarCog aria-hidden className="i" />Change booking</button><button onClick={() => open('details', row)}><PencilLine aria-hidden className="i" />Change the details</button>
          {e.address && !row.blocked && <button onClick={() => open('restrict', row)}><Ban aria-hidden className="i" />Mark do not contact</button>}
          <button onClick={() => open('cancel', row)}><CalendarX2 aria-hidden className="i" />Cancel this booking</button></Menu>}
        {lead && <Menu label={<>More<ChevronDown aria-hidden className="i" /></>}>
          <button onClick={() => open('reply', row)}><MessageSquareReply aria-hidden className="i" />Record their reply</button>
          {mine && !row.blocked && <><button onClick={() => open('quote', row)}><ReceiptText aria-hidden className="i" />Record a quote you sent</button><button onClick={() => open('remind', row)}><Bell aria-hidden className="i" />Set a reminder</button></>}
          <button onClick={() => open('details', row)}><PencilLine aria-hidden className="i" />Change the details</button>
          {e.address && !row.blocked && <button onClick={() => open('restrict', row)}><Ban aria-hidden className="i" />Mark do not contact</button>}
          <button onClick={() => open('lose', row)}><XCircle aria-hidden className="i" />Close this enquiry</button></Menu>}</div>}
    </header>
    <Ready what="this record"><SameDay row={row} /><div className="split wide">
      <div className="diary"><Match row={row} /><Also row={row} />
        {e ? <Diary row={row} /> : <section><h2>What the post says</h2><blockquote className="said">{row.source!.post!.excerpt}</blockquote><dl><div><dt>When</dt><dd>{row.date}, read from the post</dd></div><div><dt>Found in</dt><dd>{row.source!.post!.foundIn}</dd></div><div><dt>Found by</dt><dd>A {row.source!.post!.searchedCity} search, {stamp(row.receivedAt)}</dd></div><div><dt>Contact</dt><dd>None. The author left no name, email or phone</dd></div></dl></section>}
      </div>
      <div className="beside">{e && <Latest row={row} />}<NextStep row={row} />{e && <Facts row={row} />}</div>
    </div></Ready>
  </div>;
}

/** A closed enquiry keeps its words and can be opened again, because people change their minds and people make mistakes. */
function Closed({ a }: { a: Archived }) {
  const { state, href, run, newKey, go } = useStore(), talk = state.threads[a.id] ?? [];
  return <div className="page record"><nav className="queue" aria-label="Back"><a className="link" href={href('enquiries')}><ArrowLeft aria-hidden className="i" />Sample enquiries</a><AgentOpen /></nav>
    <header className="who"><Tile day={a.event?.day ?? null} note={a.date} size="big" /><div><h1 tabIndex={-1}>{a.name}</h1><p>{a.title} in {a.place}</p></div></header>
    <Ready what="this record"><div className="closedone"><section className="next"><h2 tabIndex={-1}>This enquiry is closed</h2><dl><div><dt>Why</dt><dd>{a.reason}</dd></div><div><dt>Closed on</dt><dd>{shortDate(a.on)}</dd></div>{a.booking && <div><dt>It was booked for</dt><dd>{a.booking.amount}, deposit {a.booking.deposit}</dd></div>}</dl>
      {a.event && <><p>Opening it again puts {a.name.split(' ')[0]} on your list for today. {a.booking ? 'The day is not booked again.' : 'Nothing is sent.'}</p><p className="acts"><button className="btn main" onClick={() => { if (run({ type: 'reopen', key: newKey(), archivedId: a.id }).ok) { go('record', a.id); focusOn('h1'); } }}>Open it again</button></p></>}</section>
      {talk.length > 0 && <section><h2>What was said</h2><ol className="hist">{talk.map((m, i) => <li key={i}><time>{stamp(m.at)}</time><span>{m.from === 'customer' ? a.name.split(' ')[0] : 'You'}: {m.text}</span></li>)}</ol></section>}</div></Ready></div>;
}
/** Messages, today, and the dates still to come, in one column. */
function Diary({ row }: { row: Row }) {
  const { state } = useStore(), e = row.event!, talk = state.threads[e.id] ?? [], marks = milestones(state, e);
  const spine = [...talk.map((m) => ({ at: m.at, m, k: null })), ...marks.filter((k) => k.kind !== 'today' && !(k.kind === 'past' && talk.some((m) => m.at.slice(0, 10) === k.day))).map((k) => ({ at: `${k.day}T${k.day > TODAY ? '23:59' : '00:00'}`, m: null, k })), { at: `${TODAY}T23:58`, m: null, k: null }].sort((x, y) => x.at.localeCompare(y.at));
  return <section><h2>Day by day</h2><ol className="spine">{spine.map(({ m, k }, n) => m
    ? <li key={n} className={m.from}><time>{month(m.at)} {dayNum(m.at)}<small>{clock(m.at)}</small></time><div><p className="by">{m.from === 'customer' ? row.who : 'You'}, by {BY[m.channel].toLowerCase()}{m.via && `, from ${m.via}`}</p><p>{m.text}</p></div></li>
    : k ? <li key={n} className={`mark ${k.kind}`}><time>{month(k.day)} {dayNum(k.day)}</time><p><strong>{k.label === 'Was due' ? 'Your reminder was due' : k.label}</strong>{k.day > TODAY && ` ${daysLeft(k.day)}`}</p></li>
    : <li key={n} className="now"><span>Today, {month(TODAY)} {dayNum(TODAY)}</span></li>)}</ol>
    {!talk.length && <p className="hint">No messages are kept for this event.</p>}</section>;
}
function Facts({ row }: { row: Row }) {
  const { state, open } = useStore(), e = row.event!;
  return <section className="facts"><h2>What we know</h2><dl>
    <div><dt>Stage</dt><dd>{{ new: 'New', contacted: 'Contacted', replied: 'Replied', quoted: 'Quoted', booked: 'Booked' }[e.stage]}</dd></div>
    {e.quote && <div><dt>Quote {e.quote.version}</dt><dd>{e.quote.amount}, sent {shortDate(e.quote.issued)}, ends {shortDate(e.quote.expires)}</dd></div>}
    {state.known[e.id]?.map((k) => <div key={k.label}><dt>{k.label}</dt><dd>{k.value}</dd></div>)}
    {<div><dt>Reply by</dt><dd>{BY[e.channel]}{e.address ? `, ${e.address}` : ''}</dd></div>}
    {e.missing.length > 0 && <div><dt>Still unknown</dt><dd>{e.missing.map((m) => m.label).join(', ')}</dd></div>}
    <div><dt>Came from</dt><dd>{e.origin}{e.ref ? `, ${e.ref}` : ''}{e.referral ? `. Referred by ${e.referral}` : ''}</dd></div>
  </dl><p className="acts"><button className="btn small" onClick={() => open('details', row)}>Change the details</button></p><details className="plainopen"><summary>Everything that was recorded</summary><ol className="hist">{historyFor(state, row).map((h) => <li key={h.id}><time>{stamp(h.at)}</time><span>{h.text}. {h.by}</span></li>)}</ol></details></section>;
}
