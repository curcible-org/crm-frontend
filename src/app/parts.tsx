// The component library. Every page is built from these. Looks live in app.css, meaning lives here.
import { Component, useEffect, useRef, type ReactNode } from 'react';
import { Ban, Bot, Check, ChevronLeft, ChevronRight, Eye, Link2, Lock, Mail, Megaphone, MessageSquare, Phone, TriangleAlert, UserPlus, X, type LucideIcon } from 'lucide-react';
import { TODAY, dayNum, daysBetween, eventDate, month, shortDate, weekday, type Channel } from '../core/model.ts';
import { alsoFor, digits, matchFor, type Row } from '../core/rules.ts';
import { daysOf, roomOn, type Room } from '../core/capacity.ts';
import { crowded } from '../core/crm.ts';
import { TEAM, buildToday, dayUse, leadsFor, memo, nothingDue, notices, stamp, type DayUse, type Lead, type Studio } from '../core/studio.ts';
import { useStore } from './store.tsx';
import mark from './mark.svg';

export const Seal = ({ size = 34 }: { size?: number }) => <img src={mark} alt="" width={size} height={size} />;
const ICONS: Record<Channel, LucideIcon> = { text: MessageSquare, email: Mail, phone: Phone, public: Megaphone };
export const ChannelIcon = ({ channel }: { channel: Channel }) => { const I = ICONS[channel]; return <I aria-hidden className="i" />; };

/** Title, one line that says where things stand, and what can be done here. Every page starts with it. */
/** Opens Agent from a page’s own header. It hides while Agent is open, which has its own close button. */
export const AgentOpen = () => <button className="agentopen" aria-label="Open Agent" title="Open Agent" onClick={() => dispatchEvent(new Event('agent-open'))}><Bot aria-hidden className="i" /></button>;
export const Head = ({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) => <header className="head"><div><h1 tabIndex={-1}>{title}</h1>{sub && <p role="status">{sub}</p>}</div><div className="acts">{children}<AgentOpen /></div></header>;

/** The event date as it is written in a paper diary. */
/** Beyond the next ten months a day and a month could be read as the nearer one, so the year is written out. */
const far = (d: string) => daysBetween(TODAY, d) > 300;
export function Tile({ day, note, size = '' }: { day: string | null; note?: string; size?: '' | 'big' }) {
  if (!day) return <span className={`tile none ${size}`}>{note || 'No date yet'}</span>;
  return <time className={`tile ${size}`} dateTime={day}><span>{month(day)}</span><b>{dayNum(day)}</b><span>{weekday(day)}{size && day.slice(0, 4) !== TODAY.slice(0, 4) && ` ${day.slice(0, 4)}`}</span>{!size && far(day) && <span>{day.slice(0, 4)}</span>}</time>;
}

/** One picture frame: dashed while they ask, drawn once quoted, filled when booked. The same three shapes everywhere. */
export type Kind = 'asked' | 'quoted' | 'booked';
export const kindOf = (l: Lead): Kind => (l.turn === 'booked' ? 'booked' : l.stage === 'Quoted' ? 'quoted' : 'asked');
export const Frame = ({ kind }: { kind: Kind }) => <i aria-hidden className={`fr ${kind}`} />;
export const Stage = ({ lead }: { lead: Lead }) => (lead.row?.event ? <span className="stagetag"><Frame kind={kindOf(lead)} />{lead.stage}</span> : <span className="stagetag">{lead.stage}</span>);
export const Key = () => <ul className="key" aria-label="What the shapes mean"><li><Frame kind="asked" />Asked</li><li><Frame kind="quoted" />Quoted</li><li><Frame kind="booked" />Booked</li><li><i aria-hidden className="fr care" />More enquiries than openings</li></ul>;

/** How many shoots a day takes and who has them. */
export function Places({ room, words = true }: { room: Room; words?: boolean }) {
  const n = room.booked.length, text = room.state === 'closed' ? `Closed: ${room.why}` : room.state === 'over' ? `${n} booked, but this day takes ${room.limit}` : `${n ? `${n} booked, ` : ''}${room.left || 'no'} ${room.left === 1 ? 'opening' : 'openings'} left`;
  return <span className={`places ${room.state}`}>{Array.from({ length: Math.max(room.limit, n) }, (_, i) => <i key={i} aria-hidden className={`fr ${i < n ? 'booked' : 'asked'}`} />)}<span className={words ? '' : 'sr'}>{text}</span></span>;
}
export interface Contest { day: string; use: DayUse; room: Room; asking: Lead[] }
/** Days from today on where more customers want the day than it has places left. Booked days count too: somebody still asking has to be told. */
export const contests = memo((s: Studio): Contest[] => dayUse(leadsFor(s)).filter((u) => u.day >= TODAY && u.shared).map((use) => ({ day: use.day, use, room: roomOn(s, use.day), asking: use.leads.filter((l) => l.turn !== 'booked') })).filter((c) => c.asking.length > c.room.left));

/** A state that stops or changes what can be done. Always words, with a shape beside them. */
export function Flag({ row }: { row: Row }) {
  const { state } = useStore();
  if (row.blocked) return <span className="flag bad"><Ban aria-hidden className="i" />Do not contact</span>;
  if (row.source?.post?.access === 'restricted') return <span className="flag"><Lock aria-hidden className="i" />Members only</span>;
  if (matchFor(state, row)) return <span className="flag"><Link2 aria-hidden className="i" />Possible match</span>;
  return null;
}
/** What opening this row lets you do, as a verb. The whole row is the link, so this is a label, not a second button. */
export function Verb({ row }: { row: Row }) {
  const e = row.event, [I, word] = !e ? [Eye, row.source!.post!.access === 'restricted' ? 'Decide' : 'Check post'] as const : row.blocked ? [Ban, 'See why'] as const : !e.owner ? [UserPlus, 'Assign to me'] as const : [ICONS[e.channel], { text: 'Text', email: 'Email', phone: 'Call', public: 'Reply' }[e.channel]] as const;
  return <span className="verb"><I aria-hidden className="i" />{word}</span>;
}
/** Warnings come before work. */
export function Warnings() {
  const { state, href } = useStore(), bad = notices(state).filter((x) => x.level === 'warn'), over = crowded(state);
  return bad.length + over.length ? <section className="warnings" aria-label="Warnings">
    {over.map((r) => <p key={r.day}><TriangleAlert aria-hidden className="i" /><span><strong>{shortDate(r.day)} has {r.booked.length} bookings but takes {r.limit}.</strong></span><a className="link" href={href('calendar', r.day)}>Look at the day</a></p>)}
    {bad.map((x) => <p key={x.id} data-notice={x.id}><TriangleAlert aria-hidden className="i" /><span><strong>{x.title}.</strong> {x.detail}</span>{x.eventId ? <a className="link" href={href('record', x.eventId)}>Open the enquiry</a> : x.id === 'finder' && <a className="link" href={href('finder')}>Open Lead Finder</a>}</p>)}
  </section> : null;
}
export function Health() {
  const { state } = useStore(), ok = notices(state).filter((x) => x.level === 'ok');
  return ok.length ? <ul className="health" aria-label="System status">{ok.map((x) => <li key={x.id}><Check aria-hidden className="i" /><span>{x.title}. {x.detail}</span></li>)}</ul> : null;
}
export function Match({ row }: { row: Row }) {
  const { state, run, newKey } = useStore(), p = matchFor(state, row);
  if (!p) return null;
  const settle = (decision: 'link' | 'separate') => run({ type: 'resolvePartial', key: newKey(), sourceId: p.id, decision });
  return <section className="note care" aria-label="Possible match"><p><strong>Is this the same person?</strong> Unfinished enquiry {p.ref} came from the same phone {stamp(p.receivedAt).replace('Today', 'today at')}. It is kept apart until you decide.</p><p className="acts"><button className="btn" onClick={() => settle('link')}>Same person, link it</button><button className="btn" onClick={() => settle('separate')}>Keep separate</button></p></section>;
}
export function Also({ row }: { row: Row }) {
  const { state, href } = useStore(), list = alsoFor(state, row);
  return list.length ? <p className="note">{row.who} also has {list.map((e, i) => <span key={e.id}>{i > 0 && ' and '}<a className="link" href={href('record', e.id)}>{e.title}, {eventDate(e)}</a></span>)}. It is a separate event with its own follow-up.</p> : null;
}
/** Said on every record whose day is wanted by someone else, with the places left, because two families on one day is the mistake that cannot be undone. */
export function SameDay({ row }: { row: Row }) {
  const { state } = useStore(), days = row.event ? daysOf(state, row.event) : [];
  return <>{days.map((d) => <OneSame key={d} row={row} day={d} named={days.length > 1} />)}</>;
}
function OneSame({ row, day, named }: { row: Row; day: string; named: boolean }) {
  const { state, href } = useStore(), e = row.event!;
  const room = roomOn(state, day, e.stage === 'booked' ? '' : e.id), others = (dayUse(leadsFor(state)).find((d) => d.day === day)?.leads ?? []).filter((l) => l.id !== e.id), full = room.left === 0 && e.stage !== 'booked';
  if (!others.length && !full) return null;
  const names = others.slice(0, 3).map((l) => l.name).join(', ') + (others.length > 3 ? ` and ${others.length - 3} more` : ''), taken = others.some((l) => l.turn === 'booked');
  return <p className={`note care ${full || room.state === 'over' ? 'stop' : ''}`}><TriangleAlert aria-hidden className="i" /><span>{named && <strong>{shortDate(day)}. </strong>}{full ? <strong>{room.limit === 0 ? 'The studio is closed that day.' : 'This day is full.'} </strong> : null}{others.length > 0 && <>{names} {taken ? (others.length > 1 ? 'have or want' : 'has') : others.length > 1 ? 'want' : 'wants'} {taken ? 'this day.' : 'this day too.'}</>} <a className="link" href={href('calendar', day)}>{others.length ? 'Compare them' : 'Look at the day'}</a></span></p>;
}
/** A number you can tap. Opening the dialler is not contact. */
export function Dial({ address }: { address: string }) {
  const { say } = useStore();
  // shortcut: the prototype never dials, so the link only says what it would do. Remove onClick in the real build.
  return <p className="number">{digits(address).length === 10 ? <a href={`tel:+1${digits(address)}`} onClick={(x) => { x.preventDefault(); say('Practice: this would open your phone. A call counts only after you record it.'); }}>{address}</a> : address}</p>;
}
/** Who looks after an enquiry, changed in place. It never contacts the customer. */
export function Owner({ row }: { row: Row }) {
  const { state, run, newKey } = useStore(), e = row.event!;
  return <label className="owner">Looked after by<select value={e.owner ? state.looksAfter[e.id] ?? 'you' : ''} disabled={e.stage === 'booked'} onChange={(x) => run({ type: 'assign', key: newKey(), eventIds: [e.id], to: x.target.value })}>{!e.owner && <option value="">Nobody yet</option>}{TEAM.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>;
}
export function Pager({ page, pages, set, label }: { page: number; pages: number; set: (n: number) => void; label: string }) {
  return pages > 1 ? <nav className="pager" aria-label={label}><button className="btn" disabled={page === 0} onClick={() => set(page - 1)}><ChevronLeft aria-hidden className="i" />Previous</button><span>Page {page + 1} of {pages}</span><button className="btn" disabled={page >= pages - 1} onClick={() => set(page + 1)}>Next<ChevronRight aria-hidden className="i" /></button></nav> : null;
}
export const Seg = <T extends string>({ label, value, set, options }: { label: string; value: T; set: (v: T) => void; options: readonly (readonly [T, string])[] }) => <div className="seg" role="group" aria-label={label}>{options.map(([id, text]) => <button key={id} aria-pressed={value === id} onClick={() => set(id)}>{text}</button>)}</div>;

/** A list of less common actions. Closes on a choice, a click outside or Escape. */
export function Menu({ label, children, className = '' }: { label: ReactNode; children: ReactNode; className?: string }) {
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const shut = (e: Event) => { const d = box.current; if (!d?.open || (e.type === 'pointerdown' && d.contains(e.target as Node)) || (e instanceof KeyboardEvent && e.key !== 'Escape')) return; d.open = false; if (e instanceof KeyboardEvent) d.querySelector('summary')?.focus(); };
    document.addEventListener('pointerdown', shut); document.addEventListener('keydown', shut);
    return () => { document.removeEventListener('pointerdown', shut); document.removeEventListener('keydown', shut); };
  }, []);
  return <details ref={box} className={`menu ${className}`}><summary>{label}</summary><div className="menulist" onClick={(e) => { if ((e.target as HTMLElement).closest('button, a') && box.current) box.current.open = false; }}>{children}</div></details>;
}
export function Nothing() {
  const { state, href } = useStore(), m = nothingDue(state, 'all');
  return <div className="nothing"><h2>{m.title}</h2><p>{m.detail}</p><a className="btn" href={href('followups')}>See what is coming up</a></div>;
}
export const Empty = ({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) => <div className="nothing"><h2>{title}</h2>{children && <p>{children}</p>}{action}</div>;
/** One place decides whether the page can be trusted: still reading, could not read, or ready. */
export function Ready({ what, children }: { what: string; children: ReactNode }) {
  const { load, setLoad } = useStore();
  if (load === 'loading') return <div className="reading" role="status"><span className="sr">Reading {what}</span>{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} />)}</div>;
  if (load === 'failed') return <div className="nothing" role="alert"><h2>Could not read {what}</h2><p>Nothing was changed. It is hidden because it may be out of date.</p><button className="btn main" onClick={() => { setLoad('loading'); setTimeout(() => setLoad('ready'), 700); }}>Try again</button></div>;
  return children;
}
export function Toast() {
  const { message, hush } = useStore();
  useEffect(() => { if (!message) return; const t = setTimeout(hush, message.bad ? 12000 : 8000); return () => clearTimeout(t); }, [message?.n]);
  return <div className="toast" role="status">{message && <div className={message.bad ? 'bad' : ''} key={message.n}>{message.bad ? <TriangleAlert aria-hidden className="i" /> : <Check aria-hidden className="i" />}<p>{message.text}</p><button className="btn icon" aria-label="Dismiss message" onClick={hush}><X aria-hidden className="i" /></button></div>}</div>;
}
export class Failsafe extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  render() { return this.state.broken ? <main style={{ padding: 32 }}><h1>This screen stopped working</h1><p>Nothing was sent. Reload to start again from the same invented data.</p><a className="btn main" href="?">Reload</a></main> : this.props.children; }
}
export const todayCount = (s: Studio) => buildToday(s).queue.length;
