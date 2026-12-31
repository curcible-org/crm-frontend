// The component library. Every page is built from these. Looks live in app.css, meaning lives here.
import { Bones, type Shape } from './bones.tsx';
import { Trouble } from './trouble.tsx';
import { createContext, useContext, useEffect, useId, useRef, useState, useSyncExternalStore, type ButtonHTMLAttributes, type HTMLAttributes, type KeyboardEvent as Pressed, type ReactNode } from 'react';
import { Ban, Bell, Check, ChevronLeft, PartyPopper, ChevronRight, Mail, Megaphone, MessageSquare, Phone, TriangleAlert, UserPlus, X, type LucideIcon } from 'lucide-react';
import { aTrade, counted, TODAY, dayNum, daysBetween, eventDate, month, shortDate, weekday, type Channel } from '../core/model.ts';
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

/** A person as a round badge with the first letters of the first and last name. */
export const Avatar = ({ name }: { name: string }) => <span className="avatar" aria-hidden>{name.trim().split(/\s+/).map((x) => x[0]).filter((_, i, all) => i === 0 || i === all.length - 1).join('').toUpperCase()}</span>;
/** The Wayland mark: a W whose last stroke rises into an arrow. */
export const Mark = ({ size = 22 }: { size?: number }) => <svg className="wl" width={size} height={size} viewBox="159 153 1739 1739" aria-hidden><path fill="currentColor" d="M 1726.56 446.816 C 1731.62 451.758 1837.54 708.457 1848.55 734.541 C 1820.9 734.542 1793.25 734.338 1765.6 733.929 C 1748.52 779.188 1728.12 826.023 1709.84 870.988 L 1596.33 1151.7 C 1559.79 1243.68 1522.76 1335.46 1485.25 1427.05 C 1471.16 1461.41 1455.99 1502.76 1440.89 1535.92 C 1429.59 1560.38 1409 1579.31 1383.69 1588.51 C 1358.17 1597.66 1330.07 1596.39 1305.48 1584.98 C 1260.23 1563.77 1250.34 1519.13 1232.17 1476.44 C 1210.06 1425.66 1188.41 1374.69 1167.22 1323.52 C 1118.79 1208.94 1070.39 1094.34 1022.24 979.648 C 1015.54 963.698 1008.3 947.81 1002.38 931.564 L 809.18 1370.94 L 758.097 1487.21 C 741.029 1526.11 731.636 1563.5 690.362 1583.6 C 665.313 1595.67 636.493 1597.29 610.25 1588.1 C 562.972 1571.47 551.438 1533.23 532.109 1491.86 C 514.966 1454.79 497.604 1417.83 480.023 1380.97 L 259.964 916.152 C 253.256 901.861 246.451 887.31 239.605 873.069 C 236.934 867.522 230.749 862.094 228.173 856.751 C 208.259 815.454 229.303 767.817 268.682 747.51 C 289.295 736.935 313.299 735.111 335.273 742.452 C 379.017 757.036 390.007 797.556 407.462 835.947 L 448.709 924.447 L 604.521 1256.27 C 618.108 1284.81 632.067 1319.42 645.561 1346.37 C 647.998 1340.97 649.999 1335.35 652.192 1329.84 C 667.2 1292.17 683.736 1254.95 699.947 1217.78 L 842.084 893.156 C 860.533 849.492 879.362 805.989 898.569 762.652 C 906.299 744.937 920.417 710.096 929.272 695.499 C 938.122 680.604 951.255 668.722 966.959 661.403 C 988.127 651.816 1012.24 651.058 1033.97 659.297 C 1078.54 676.147 1088.85 720.559 1105.81 760.774 L 1155.01 877.172 L 1242.16 1081.06 C 1276.26 1162.41 1311.35 1249.14 1347.7 1329.12 C 1353.05 1317.54 1358.89 1301.54 1363.78 1289.43 L 1401.24 1196.83 L 1590.11 731.054 L 1447.03 730.72 C 1466.48 708.76 1493.18 683.004 1514.19 661.586 L 1638.73 535.642 C 1662.18 512.262 1685.12 488.141 1708.4 464.574 C 1714.44 458.466 1719.91 452.322 1726.56 446.816 z" /></svg>;
/** Whose words these are. A draft says so in words as well as in ink blue; `sent` is what it says once somebody approved it. */
export const By = ({ sent, is = 'Draft by Wayland, not sent' }: { sent?: string | false; /** when it is no message */ is?: string }) => <p className="by">{sent ? <><Check aria-hidden className="i" />{sent}</> : <><span className="wsmark" aria-hidden><Mark size={15} /></span>{is}</>}</p>;
/** Title, one line that says where things stand, and what can be done here. Every page starts with it. Ask Wayland is in the bar above every page. */
/** The other pages of the same menu place. The frame makes the links, and the page's heading shows them on its right. */
export const Sub = createContext<ReactNode>(null);
/** The name in the top bar of a narrow window. A page of the same name does not write it a second time there (look.css, section 10). */
export const Place = createContext('');
export const Head = ({ title, sub, quiet, aside, children }: { title: string; sub?: ReactNode; /** already on the page in another form, so only a screen reader gets it */ quiet?: boolean; /** a short state, beside the title */ aside?: ReactNode; children?: ReactNode }) => { const tabs = useContext(Sub), named = useContext(Place) === title; return <header className={named ? 'head named' : 'head'}><div>{aside ? <div className="titlerow"><h1 tabIndex={-1}>{title}</h1>{aside}</div> : <h1 tabIndex={-1}>{title}</h1>}{sub && <p role="status" className={quiet ? 'sr' : undefined}>{sub}</p>}</div>{(children || tabs) && <div className="acts">{tabs}{children}</div>}</header>; };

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
export function Verb({ row, own }: { row: Row; /** a reminder for the studio itself */ own?: boolean }) {
  const e = row.event!, [I, word] = row.blocked ? [Ban, 'See why'] as const : own || row.task?.purpose === 'internal' ? [Bell, 'Open'] as const : !e.owner ? [UserPlus, 'Assign to me'] as const : [ICONS[e.channel], { text: 'Text', email: 'Email', phone: 'Call', public: 'Reply' }[e.channel]] as const;
  return <span className="verb"><I aria-hidden className="i" />{word}</span>;
}
/** Said in words above a page while the server does not answer. */
const NoAnswer = () => <p><TriangleAlert aria-hidden className="i" /><span><strong>The server is not answering.</strong> This page may be out of date, and changes cannot be saved now.</span><button className="link" onClick={useStore().again}>Try again</button></p>;
export const Cut = () => (useStore().offline ? <section className="warnings" aria-label="Warnings"><NoAnswer /></section> : null);
/** Warnings come before work. */
export function Warnings() {
  const { state, href, offline } = useStore(), over = crowded(state), { left } = useSession();
  return offline || over.length || left ? <section className="warnings" aria-label="Warnings">
    {left && <p role="alert"><TriangleAlert aria-hidden className="i" /><span><strong>{left}</strong> This is another business you work in.</span><button className="link" onClick={sawLeft}>Close</button></p>}
    {offline && <NoAnswer />}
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
  return <p className={`note care ${full || room.state === 'over' ? 'stop' : ''}`}><TriangleAlert aria-hidden className="i" /><span>{named && <strong>{shortDate(day)}. </strong>}{full ? <strong>{room.limit === 0 ? 'The business is closed that day.' : 'This day is full.'} </strong> : null}{others.length > 0 && <>{names} {taken ? (others.length > 1 ? 'have or want' : 'has') : others.length > 1 ? 'want' : 'wants'} {taken ? 'this day.' : 'this day too.'}</>} <a className="link" href={href('calendar', day)}>{others.length ? 'Compare them' : 'Look at the day'}</a></span></p>;
}
/** A number you can tap. Opening the dialler is not contact. */
export function Dial({ address }: { address: string }) {
  return <p className="number">{digits(address).length === 10 ? <a href={`tel:+1${digits(address)}`}>{address}</a> : address}</p>;
}
/** Who looks after an enquiry, changed in place. It never contacts the customer. */
export function Owner({ row }: { row: Row }) {
  const { state, run, newKey } = useStore(), e = row.event!;
  if (e.owner && TEAM.length < 2) return null; // one person works here, so there is nothing to choose
  return <label className="owner">Assigned to<select onKeyDown={openFirst} value={e.owner ? state.looksAfter[e.id] ?? 'you' : ''} onChange={(x) => void run({ type: 'assign', key: newKey(), eventIds: [e.id], to: x.target.value })}>{!e.owner && <option value="">Nobody yet</option>}{TEAM.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>;
}
export function Pager({ page, pages, set, label }: { page: number; pages: number; set: (n: number) => void; label: string }) {
  return pages > 1 ? <nav className="pager" aria-label={label}><button className="btn" disabled={page === 0} onClick={() => set(page - 1)}><ChevronLeft aria-hidden className="i" />Previous</button><span>Page {page + 1} of {pages}</span><button className="btn" disabled={page >= pages - 1} onClick={() => set(page + 1)}>Next<ChevronRight aria-hidden className="i" /></button></nav> : null;
}
export const Seg = <T extends string>({ label, value, set, options }: { label: string; value: T; set: (v: T) => void; options: readonly (readonly [T, string])[] }) => <div className="seg" role="group" aria-label={label}>{options.map(([id, text]) => <button key={id} type="button" aria-pressed={value === id} onClick={() => set(id)}>{text}</button>)}</div>;

/** How long something takes to leave: --glide in motion.css. */
export const LEAVES = 200;
/** Something that opens over the page and is no <details>, <dialog> or <select>. It arrives and leaves like all the others, and can't be reached while it leaves. */
export function Float({ open, children, ...rest }: { open: boolean } & HTMLAttributes<HTMLElement>) {
  const [here, setHere] = useState(open), last = useRef(children);
  if (open) last.current = children;
  useEffect(() => { if (open) { setHere(true); return; } const t = setTimeout(() => setHere(false), LEAVES); return () => clearTimeout(t); }, [open]);
  return open || here ? <section {...rest} data-float="" inert={!open}>{last.current}</section> : null;
}
const PHONE = matchMedia('(max-width: 760px)'), onPhone = (f: () => void) => { PHONE.addEventListener('change', f); return () => PHONE.removeEventListener('change', f); };
/** A list of less common actions. A form that is opened from it gives the cursor back to its button. Closes on a choice, a click outside or Escape. A button with data-stay leaves it open.
 *  On a phone the list is a sheet at the foot of the screen, with the page behind it out of reach until it is closed. */
export function Menu({ label, children, className = '' }: { label: ReactNode; children: ReactNode; className?: string }) {
  const box = useRef<HTMLDetailsElement>(null), id = useId(), sheet = useSyncExternalStore(onPhone, () => PHONE.matches), List = sheet ? 'dialog' : 'div';
  useEffect(() => {
    if (sheet) return; // a dialog closes itself
    const shut = (e: Event) => { const d = box.current; if (!d?.open || (e.type === 'pointerdown' && d.contains(e.target as Node)) || (e instanceof KeyboardEvent && e.key !== 'Escape')) return; d.open = false; if (e instanceof KeyboardEvent) d.querySelector('summary')?.focus(); };
    document.addEventListener('pointerdown', shut); document.addEventListener('keydown', shut);
    return () => { document.removeEventListener('pointerdown', shut); document.removeEventListener('keydown', shut); };
  }, [sheet]);
  // The list hangs from one side of its button. Near the edge of the page it moves, so that all of it can be read.
  const place = () => {
    const list = box.current?.querySelector<HTMLElement>('.menulist'); if (!list || !box.current?.open) return;
    if (list instanceof HTMLDialogElement) { if (!list.open) { list.showModal(); list.querySelector<HTMLElement>('button, a')?.focus(); } return; }
    list.style.left = list.style.right = '';
    // The offsets are those of the full size: the list is still growing now.
    const hangs = list.offsetParent!.getBoundingClientRect(), left = hangs.left + list.offsetLeft, page = (list.closest('.stage') ?? document.documentElement).getBoundingClientRect(), short = page.left + 12 - left, over = left + list.offsetWidth - (page.right - 12);
    if (short > 0 || over > 0) { list.style.right = 'auto'; list.style.left = `${left - hangs.left + (short > 0 ? short : -over)}px`; }
    // It grows out of the middle of its button.
    const b = box.current.querySelector('summary')!.getBoundingClientRect(), within = (x: number, most: number) => `${Math.max(0, Math.min(most, x))}px`;
    list.style.transformOrigin = `${within(b.left + b.width / 2 - hangs.left - list.offsetLeft, list.offsetWidth)} ${within(b.top + b.height / 2 - hangs.top - list.offsetTop, list.offsetHeight)}`;
  };
  return <details ref={box} className={`menu ${className}`} onToggle={(e) => { if (e.target === e.currentTarget) place(); /* not the toggle of the sheet inside it */ }}><summary id={id}>{label}</summary><List className="menulist" {...(sheet && { 'aria-labelledby': id, onClose: () => setTimeout(() => { if (box.current) box.current.open = false; }, LEAVES) })} onClick={(e) => {
    const list = e.currentTarget, at = (e.target as HTMLElement).closest('button:not([data-stay]), a'); if (!box.current) return;
    if (list instanceof HTMLDialogElement) { if (at || e.clientY < list.getBoundingClientRect().top) list.close(); return; }
    if (!at) return; box.current.open = false; if (at.tagName === 'BUTTON') box.current.querySelector('summary')?.focus(); }}>{children}{sheet && <button type="button" className="never">Cancel</button>}</List></details>;
}
/** Today with nothing on it. A studio that has nothing at all is told what to do first. */
export function Nothing() {
  const { state, href, open } = useStore(), { leads } = useFound();
  if (state.events.length || state.archive.length) return <Empty title="Nothing is due today" action={<a className="btn" href={href('followups')}>See what is coming up</a>}>Replies, promises and reminders appear here on their day.</Empty>;
  return <Empty title="Start with one customer" action={<><button className="btn main" onClick={() => open('add')}>Add the first enquiry</button>
    <ul className="starts"><li><a className="link" href={href('finder')}>{leads?.length ? `Look at ${leads.length} found ${leads.length === 1 ? 'lead' : 'leads'}` : `Find people who may need ${aTrade()}`}</a></li><li><a className="link" href={href('settings', 'team')}>Add your team</a></li><li><a className="link" href={href('settings', 'booking')}>Set jobs per day</a></li></ul></>}>Add somebody who already wrote or called.</Empty>;
}
export const Empty = ({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) => <Trouble kind="empty" title={title} acts={action}>{children}</Trouble>;
/** One place decides whether the page can be trusted: still reading, could not read, or ready. */
export function Ready({ what, shape, children }: { what: string; /** the form this part of the page has, drawn in grey while it is read */ shape?: Shape; children: ReactNode }) {
  const { load, again } = useStore();
  if (load === 'loading') return <Bones shape={shape} what={what} />;
  if (load === 'failed') return <Trouble kind="offline" title={`Could not read ${what}`} acts={<button className="btn" onClick={again}>Try again</button>}>The server is not answering. Nothing was changed.</Trouble>;
  return children;
}
export function Toast() {
  const { message, hush } = useStore();
  useEffect(() => { if (!message) return; const t = setTimeout(hush, message.bad ? 12000 : 8000); return () => clearTimeout(t); }, [message?.n]);
  const last = useRef(message), m = message ?? last.current; last.current = m;
  return <div className="toast" role="status">{m && <Float open={!!message} className={m.bad ? 'bad' : m.won ? 'won' : ''} key={m.n}>{m.bad ? <TriangleAlert aria-hidden className="i" /> : m.won ? <PartyPopper aria-hidden className="i" /> : <Check aria-hidden className="i" />}<p>{m.text}</p>{m.go && <a className="btn undo" href={m.go} onClick={hush}>Show</a>}{m.undo && <button className="btn undo" onClick={() => { m.undo!(); hush(); }}>Undo</button>}<button className="btn icon" aria-label="Dismiss message" onClick={hush}><X aria-hidden className="i" /></button></Float>}</div>;
}
/** A button that saves by itself, outside a form: it locks and says it is busy until the save has answered. */
export function Press({ go, children, ...rest }: { go: () => Promise<unknown> } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'>) {
  const [busy, setBusy] = useState(false), here = useRef(true);
  useEffect(() => () => { here.current = false; }, []);
  return <button type="button" {...rest} disabled={busy || rest.disabled} aria-busy={busy || undefined} onClick={async () => { setBusy(true); try { await go(); } finally { if (here.current) setBusy(false); } }}>{children}</button>;
}
/** How long a delete is held: --hold in motion.css. */
export const HELD = 800;
/** The last step before something is gone. With a mouse or a thumb it is held until it is full, and let go early it drains back. The keyboard and a screen reader press it twice, as nobody should have to hold a key. */
export function Hold({ to, go, className = '', ...rest }: { /** what it does, after "Hold to" */ to: string; go: () => unknown } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'>) {
  const [held, setHeld] = useState(false), [twice, setTwice] = useState(false), [busy, setBusy] = useState(false), t = useRef(0), here = useRef(true), again = `Press again to ${to}`;
  useEffect(() => { here.current = true; return () => { here.current = false; clearTimeout(t.current); }; }, []);
  const drain = () => { clearTimeout(t.current); setHeld(false); }, run = async () => { drain(); setTwice(false); setBusy(true); try { await go(); } finally { if (here.current) setBusy(false); } };
  return <><button type="button" {...rest} className={`btn danger hold ${className}`} disabled={busy || rest.disabled} aria-busy={busy || undefined} data-held={held ? '' : undefined} onContextMenu={(e) => e.preventDefault()}
    onPointerDown={(e) => { if (e.button) return; drain(); setHeld(true); t.current = window.setTimeout(() => void run(), HELD); }} onPointerUp={drain} onPointerLeave={drain} onPointerCancel={drain}
    onClick={(e) => { if (e.detail) return; /* a mouse or a thumb */ if (twice) void run(); else setTwice(true); }} onBlur={() => { drain(); setTwice(false); }}>{twice ? again : `Hold to ${to}`}</button><span className="sr" role="status">{twice && again}</span></>;
}
/** "Saved" beside the thing that was changed, for a moment, in place of a message at the foot of the page. */
export function useSaved(): [string, (what: string) => void] { const [at, set] = useState(''); useEffect(() => { if (!at) return; const t = setTimeout(() => set(''), 2500); return () => clearTimeout(t); }, [at]); return [at, set]; }
export const SavedHere = ({ on }: { on: boolean }) => <span className="savedhere" role="status">{on && <><Check aria-hidden className="i" />Saved</>}</span>;
/** The rows that came in while the list was open, for a moment. `ids` is everything the list could show, so changing a filter marks nothing. */
export function useNew(ids: string[], ready = true) {
  const born = useRef<Map<string, number> | null>(null), now = Date.now();
  if (!ready) return new Set<string>();
  if (!born.current) born.current = new Map(ids.map((id) => [id, 0])); else for (const id of ids) if (!born.current.has(id)) born.current.set(id, now);
  return new Set(ids.filter((id) => now - born.current!.get(id)! < 1600));
}
export const todayCount = (s: Studio) => buildToday(s).queue.length;
