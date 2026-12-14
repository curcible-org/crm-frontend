// The component library. Every page is built from these. Looks live in app.css, meaning lives here.
import { Component, useEffect, useRef, type KeyboardEvent as Pressed, type ReactNode } from 'react';
import { Ban, Bot, Check, ChevronLeft, ChevronRight, Mail, Megaphone, MessageSquare, Phone, TriangleAlert, UserPlus, X, type LucideIcon } from 'lucide-react';
import { counted, TODAY, dayNum, daysBetween, eventDate, month, shortDate, weekday, type Channel } from '../core/model.ts';
import { alsoFor, digits, type Row } from '../core/rules.ts';
import { daysOf, roomOn, type Room } from '../core/capacity.ts';
import { crowded } from '../core/crm.ts';
import { TEAM, buildToday, dayUse, leadsFor, memo, type DayUse, type Lead, type Studio } from '../core/studio.ts';
import { sawLeft, useSession } from './session.ts';
import { useStore } from './store.tsx';
import { useFound } from './found.ts';

/** For a choice that acts at once. Where arrows and letters would choose while the list is closed, as on Windows, they open it instead. Enter chooses. */
export const openFirst = (e: Pressed<HTMLSelectElement>) => {
  const list = e.currentTarget; if (e.ctrlKey || e.metaKey || e.altKey || !list.showPicker || !(/^(Arrow|Page|Home|End)/.test(e.key) || (e.key.length === 1 && e.key !== ' '))) return;
  try { if (list.matches(':open')) return; } catch { /* an older browser does not know :open */ }
  try { list.showPicker(); e.preventDefault(); } catch { /* the browser opens it its own way */ }
};
/** The studio’s initials in a frame. */
export const Seal = ({ name }: { name: string }) => <span className="seal" aria-hidden>{name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()}</span>;
const ICONS: Record<Channel, LucideIcon> = { text: MessageSquare, email: Mail, phone: Phone, public: Megaphone };
export const ChannelIcon = ({ channel }: { channel: Channel }) => { const I = ICONS[channel]; return <I aria-hidden className="i" />; };

/** Title, one line that says where things stand, and what can be done here. Every page starts with it. */
/** Opens Agent from the bar. It hides while Agent is open, which has its own close button. */
export const AgentOpen = () => <button className="agentopen" aria-label="Open Agent" title="Open Agent" onClick={() => dispatchEvent(new Event('agent-open'))}><Bot aria-hidden className="i" /><span>Agent</span></button>;
export const Head = ({ title, sub, quiet, children }: { title: string; sub?: ReactNode; /** already on the page in another form, so only a screen reader gets it */ quiet?: boolean; children?: ReactNode }) => <header className="head"><div><h1 tabIndex={-1}>{title}</h1>{sub && <p role="status" className={quiet ? 'sr' : undefined}>{sub}</p>}</div>{children && <div className="acts">{children}</div>}</header>;
/** The figures a page starts with. Each opens the records behind it. Currencies stand apart and are never added together. */
export interface Stat { label: string; value: ReactNode; note?: ReactNode; to?: string; late?: boolean }
export const Stats = ({ of }: { of: Stat[] }) => <div className="stats">{of.map((s) => { const inner = <><span>{s.label}</span><strong className={s.late ? 'late' : undefined}>{s.value}</strong>{s.note && <em>{s.note}</em>}</>; return s.to ? <a key={s.label} href={s.to}>{inner}</a> : <div key={s.label}>{inner}</div>; })}</div>;
/** One amount for each currency, on its own line. */
export const Sum = ({ of }: { of: [string, string][] }) => <>{of.length ? of.map(([c, n]) => <span key={c} className="sum1"><small>{c}</small>{n}</span>) : '0'}</>;
export const initials = (name: string) => name.trim().split(/\s+/).map((x) => x[0]).filter((_, i, a) => i === 0 || i === a.length - 1).join('').toUpperCase();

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
export const Stage = ({ lead }: { lead: Lead }) => (lead.row?.event ? <span className={`stagetag chip ${kindOf(lead)}`}><Frame kind={kindOf(lead)} />{lead.stage}</span> : <span className="stagetag chip">{lead.stage}</span>);
export const Key = () => <ul className="key" aria-label="What the shapes mean"><li><Frame kind="asked" />Asked</li><li><Frame kind="quoted" />Quoted</li><li><Frame kind="booked" />Booked</li><li><i aria-hidden className="fr care" />Date conflict</li></ul>;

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
  if (row.blocked) return <span className="flag bad"><Ban aria-hidden className="i" />Do not contact</span>;
  return null;
}
/** What opening this row lets you do, as a verb. The whole row is the link, so this is a label, not a second button. */
export function Verb({ row }: { row: Row }) {
  const e = row.event!, [I, word] = row.blocked ? [Ban, 'See why'] as const : !e.owner ? [UserPlus, 'Assign to me'] as const : [ICONS[e.channel], { text: 'Text', email: 'Email', phone: 'Call', public: 'Reply' }[e.channel]] as const;
  return <span className="verb"><I aria-hidden className="i" />{word}</span>;
}
/** Warnings come before work. */
export function Warnings() {
  const { state, href, offline, again } = useStore(), over = crowded(state), { left } = useSession();
  return offline || over.length || left ? <section className="warnings" aria-label="Warnings">
    {left && <p role="alert"><TriangleAlert aria-hidden className="i" /><span><strong>{left}</strong> This is another studio you work in.</span><button className="link" onClick={sawLeft}>Close</button></p>}
    {offline && <p><TriangleAlert aria-hidden className="i" /><span><strong>The server is not answering.</strong> This page may be out of date, and changes cannot be saved now.</span><button className="link" onClick={again}>Try again</button></p>}
    {over.map((r) => <p key={r.day}><TriangleAlert aria-hidden className="i" /><span><strong>{shortDate(r.day)} has {counted(r.booked.length, 'booking', 'bookings')} but takes {r.limit}.</strong></span><a className="link" href={href('calendar', r.day)}>Look at the day</a></p>)}
  </section> : null;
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
  return <p className="number">{digits(address).length === 10 ? <a href={`tel:+1${digits(address)}`}>{address}</a> : address}</p>;
}
/** Who looks after an enquiry, changed in place. It never contacts the customer. */
export function Owner({ row }: { row: Row }) {
  const { state, run, newKey } = useStore(), e = row.event!;
  return <label className="owner">Assigned to<select onKeyDown={openFirst} value={e.owner ? state.looksAfter[e.id] ?? 'you' : ''} onChange={(x) => void run({ type: 'assign', key: newKey(), eventIds: [e.id], to: x.target.value })}>{!e.owner && <option value="">Nobody yet</option>}{TEAM.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>;
}
export function Pager({ page, pages, set, label }: { page: number; pages: number; set: (n: number) => void; label: string }) {
  return pages > 1 ? <nav className="pager" aria-label={label}><button className="btn" disabled={page === 0} onClick={() => set(page - 1)}><ChevronLeft aria-hidden className="i" />Previous</button><span>Page {page + 1} of {pages}</span><button className="btn" disabled={page >= pages - 1} onClick={() => set(page + 1)}>Next<ChevronRight aria-hidden className="i" /></button></nav> : null;
}
export const Seg = <T extends string>({ label, value, set, options }: { label: string; value: T; set: (v: T) => void; options: readonly (readonly [T, string])[] }) => <div className="seg" role="group" aria-label={label}>{options.map(([id, text]) => <button key={id} aria-pressed={value === id} onClick={() => set(id)}>{text}</button>)}</div>;

/** A list of less common actions. A form that is opened from it gives the cursor back to its button. Closes on a choice, a click outside or Escape. */
export function Menu({ label, children, className = '' }: { label: ReactNode; children: ReactNode; className?: string }) {
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const shut = (e: Event) => { const d = box.current; if (!d?.open || (e.type === 'pointerdown' && d.contains(e.target as Node)) || (e instanceof KeyboardEvent && e.key !== 'Escape')) return; d.open = false; if (e instanceof KeyboardEvent) d.querySelector('summary')?.focus(); };
    document.addEventListener('pointerdown', shut); document.addEventListener('keydown', shut);
    return () => { document.removeEventListener('pointerdown', shut); document.removeEventListener('keydown', shut); };
  }, []);
  // The list hangs from one side of its button. Near the edge of the page it moves, so that all of it can be read.
  const place = () => {
    const list = box.current?.querySelector<HTMLElement>('.menulist'); if (!list || !box.current?.open) return;
    list.style.left = list.style.right = '';
    const at = list.getBoundingClientRect(), page = (list.closest('.stage') ?? document.documentElement).getBoundingClientRect(), short = page.left + 12 - at.left, over = at.right - (page.right - 12), hangs = list.offsetParent!.getBoundingClientRect();
    if (short > 0 || over > 0) { list.style.right = 'auto'; list.style.left = `${at.left - hangs.left + (short > 0 ? short : -over)}px`; }
  };
  return <details ref={box} className={`menu ${className}`} onToggle={place}><summary>{label}</summary><div className="menulist" onClick={(e) => { const at = (e.target as HTMLElement).closest('button, a'); if (!at || !box.current) return; box.current.open = false; if (at.tagName === 'BUTTON') box.current.querySelector('summary')?.focus(); }}>{children}</div></details>;
}
/** Today with nothing on it. A studio that has nothing at all is told what to do first. */
export function Nothing() {
  const { state, href, open } = useStore(), { leads } = useFound();
  if (state.events.length || state.archive.length) return <div className="nothing"><h2>Nothing is due today</h2><p>Replies, promises and reminders appear here on their day.</p><a className="btn" href={href('followups')}>See what is coming up</a></div>;
  return <div className="nothing"><h2>Start with one customer</h2><p>Add somebody who already wrote or called.</p><button className="btn main" onClick={() => open('add')}>Add the first enquiry</button>
    <ul className="starts"><li><a className="link" href={href('finder')}>{leads?.length ? `Look at ${leads.length} found ${leads.length === 1 ? 'lead' : 'leads'}` : 'Find people who may need a photographer'}</a></li><li><a className="link" href={href('settings', 'team')}>Add your team</a></li><li><a className="link" href={href('settings', 'booking')}>Set shoots per day</a></li></ul></div>;
}
export const Empty = ({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) => <div className="nothing"><h2>{title}</h2>{children && <p>{children}</p>}{action}</div>;
/** One place decides whether the page can be trusted: still reading, could not read, or ready. */
export function Ready({ what, children }: { what: string; children: ReactNode }) {
  const { load, again } = useStore();
  if (load === 'loading') return <div className="reading" role="status"><span className="sr">Reading {what}</span>{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} />)}</div>;
  if (load === 'failed') return <div className="nothing" role="alert"><h2>Could not read {what}</h2><p>The server is not answering. Nothing was changed.</p><button className="btn main" onClick={again}>Try again</button></div>;
  return children;
}
export function Toast() {
  const { message, hush } = useStore();
  useEffect(() => { if (!message) return; const t = setTimeout(hush, message.bad ? 12000 : 8000); return () => clearTimeout(t); }, [message?.n]);
  return <div className="toast" role="status">{message && <div className={message.bad ? 'bad' : ''} key={message.n}>{message.bad ? <TriangleAlert aria-hidden className="i" /> : <Check aria-hidden className="i" />}<p>{message.text}</p>{message.undo && <button className="btn undo" onClick={() => { message.undo!(); hush(); }}>Undo</button>}<button className="btn icon" aria-label="Dismiss message" onClick={hush}><X aria-hidden className="i" /></button></div>}</div>;
}
export class Failsafe extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  render() { return this.state.broken ? <main className="page"><h1>This screen stopped working</h1><p>What was saved is safe. Reload to carry on.</p><a className="btn main" href="?">Reload</a></main> : this.props.children; }
}
export const todayCount = (s: Studio) => buildToday(s).queue.length;
