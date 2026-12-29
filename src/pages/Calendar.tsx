// Calendar: the studio sells days. The week and the month show every day, the season every weekend, and one day compares everybody who wants it.
import { useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { TODAY, addDays, dayNum, longDate, month, shortDate, weekday } from '../core/model.ts';
import { placed } from '../core/rules.ts';
import { roomOn } from '../core/capacity.ts';
import { clock, shortOf, dayUse, daysLeft, leadsFor, memberName, weekendOf, type DayUse, type Lead } from '../core/studio.ts';
import { busyOn } from '../core/busy.ts';
import { CalendarLink } from '../app/calendarlink.tsx';
import { OwnCalendar, useOwnCalendar } from '../app/owncalendar.tsx';
import { Empty, Head, Key, Places, Ready, Seg, Stage, contests, kindOf } from '../app/parts.tsx';
import { useKept, useStore } from '../app/store.tsx';
import { useMe } from '../app/session.ts';

const nextMonth = (m: string, n = 1) => { const [y, x] = m.split('-').map(Number), t = y * 12 + x - 1 + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; };
const monday = (d: string) => addDays(d, -((new Date(`${d}T00:00Z`).getUTCDay() + 6) % 7));
const order = (a: Lead, b: Lead) => ['booked', 'quoted', 'asked'].indexOf(kindOf(a)) - ['booked', 'quoted', 'asked'].indexOf(kindOf(b));
/** The weekend row is named after Saturday and Sunday, so any other day says which date it is. */
const dayWords = (l: Lead) => (l.days.length === 1 && weekday(l.days[0]) === 'Sat' ? '' : `${l.days.map((d) => (['Sat', 'Sun'].includes(weekday(d)) && l.days.length === 1 ? weekday(d) : `${weekday(d)} ${dayNum(d)}`)).join(' and ')}, `);
const Entry = ({ l }: { l: Lead }) => { const { href } = useStore(); return <a className={`ent ${kindOf(l)}`} href={href('record', l.id)}><strong>{l.name}</strong><span>{dayWords(l)}{l.title}</span><span className="sr">, {kindOf(l)}, {l.date}</span></a>; };

export function Calendar() {
  const { state, route, load, open } = useStore(), [as, setAs] = useKept<'week' | 'month' | 'season'>('c:as', 'week'), clash = contests(state), [link, setLink] = useState(false);
  if (route.id) return <OneDay day={route.id} />;
  return <div className="page calendar">
    <Head title="Calendar" sub={load === 'ready' ? clash.length ? `${clash.length} date ${clash.length === 1 ? 'conflict' : 'conflicts'}` : 'No date conflicts' : ' '} quiet={!clash.length}><Seg label="Show" value={as} set={setAs} options={[['week', 'Week'], ['month', 'Month'], ['season', 'Season']]} /><button className="btn main phone" onClick={() => open('add')}><Plus aria-hidden className="i" />New enquiry</button></Head>
    <Key />
    <OwnCalendar />
    <Ready what="the calendar">{as === 'season' ? <Season /> : as === 'month' ? <Month /> : <Week />}</Ready>
    {/* The link is read from the server only when somebody opens this. */}
    <details className="plainopen callink" onToggle={(e) => setLink(e.currentTarget.open)}><summary>See these dates in the calendar on your phone</summary>{link && <CalendarLink />}</details>
  </div>;
}

/** Calls of one day, by time. They take no place of a shoot. */
function CallsOn({ day }: { day: string }) {
  const { state, href } = useStore(), list = state.events.filter((e) => e.call?.at.slice(0, 10) === day).sort((a, b) => a.call!.at.localeCompare(b.call!.at));
  return <>{list.map((e) => <a key={e.id} className="ent call" href={href('record', e.id)}><strong>{clock(e.call!.at)}</strong><span>Call {state.contacts.find((c) => c.id === e.contactId)?.name ?? 'about a post'}</span></a>)}</>;
}
function Season() {
  const { state, href, kept, open } = useStore(), use = dayUse(leadsFor(state)), clash = new Set(contests(state).map((c) => c.day)), last = use.at(-1)?.day ?? TODAY, months: string[] = [];
  const by = new Map<string, Lead[]>(); for (const u of use) for (const l of u.leads) { const w = weekendOf(u.day), have = by.get(w) ?? []; if (!have.includes(l)) by.set(w, [...have, l]); }
  for (let m = TODAY.slice(0, 7); months.length < 10 || m <= weekendOf(last).slice(0, 7); m = nextMonth(m)) months.push(m);
  return <>
    <div className="season" role="group" aria-label="Season by weekend">{months.map((m) => {
      const sats: string[] = []; let d = weekendOf(`${m}-01`); if (d < `${m}-01`) d = addDays(d, 7); for (; d.slice(0, 7) === m; d = addDays(d, 7)) sats.push(d);
      const any = sats.some((s) => by.has(s));
      return <section key={m} className={any ? '' : 'bare'}><h2>{month(`${m}-01`, true)}<small>{m.slice(0, 4)}</small></h2><ol>{sats.map((sat) => {
        const here = [...(by.get(sat) ?? [])].sort(order), sun = addDays(sat, 1), hot = [addDays(sat, -5), addDays(sat, -4), addDays(sat, -3), addDays(sat, -2), addDays(sat, -1), sat, sun].filter((x) => clash.has(x)), past = sun < TODAY;
        return <li key={sat} className={`${here.length ? 'has' : ''} ${hot.length ? 'care' : ''} ${past ? 'past' : ''}`}><p className="wk">{dayNum(sat)}–{dayNum(sun)}</p>
          {here.slice(0, 3).map((l) => <Entry key={l.id} l={l} />)}
          {here.length > 3 && <span className="rest">and {here.length - 3} more</span>}
          {hot.map((x) => <a key={x} className="link cmp" href={href('calendar', x)} aria-label={`Compare ${use.find((u) => u.day === x)!.leads.length} for ${weekday(x)} ${dayNum(x)}`}>Compare {use.find((u) => u.day === x)!.leads.length}</a>)}
          {!past && !here.length && <button className="addday" aria-label={`New enquiry for ${longDate(sat)}`} onClick={() => { kept.set('add:day', sat); open('add'); }}><Plus aria-hidden className="i" /></button>}</li>;
      })}</ol>{!any && <p className="none">Nothing recorded</p>}</section>;
    })}</div>
    <Undated />
  </>;
}

/** Everybody with an enquiry or a quote and no day yet. */
function Undated({ top }: { top?: boolean }) {
  const { state, href } = useStore(), undated = leadsFor(state).filter((l) => l.row?.event && !l.day);
  return undated.length > 0 && <section className={`tray ${top ? 'top' : ''}`}><h2>Waiting for a date <span className="n">{undated.length}</span></h2><ul>{undated.slice(0, 12).map((l) => <li key={l.id}><a className="ent asked" href={href('record', l.id)}><strong>{l.name}</strong><span>{l.title}</span></a></li>)}</ul>{undated.length > 12 && <p className="hint">and {undated.length - 12} more in People</p>}</section>;
}

/** One day of the month or the week: its openings, its calls by time and who wants it. The week has room for everybody and says why a day is closed or special. */
function Cell({ d, u, care, out = false, wide = false }: { d: string; u?: DayUse; care: boolean; out?: boolean; wide?: boolean }) {
  const { state, href } = useStore(), list = [...(u?.leads ?? [])].sort(order), room = roomOn(state, d), odd = !!state.capacity.days[d], most = wide ? 8 : 3, own = useOwnCalendar().data?.busy ?? [], mine = d < TODAY ? '' : busyOn(own, d);
  return <li className={`${out ? 'out' : ''} ${d < TODAY ? 'past' : ''} ${d === TODAY ? 'is' : ''} ${care ? 'care' : ''} ${list.length || state.events.some((e) => e.call?.at.slice(0, 10) === d) ? 'has' : ''}`}><a className="num" href={href('calendar', d)} aria-label={`${longDate(d)}, ${list.length ? `${list.length} on this day` : 'nothing recorded'}`}><span className="dw">{weekday(d)}</span>{dayNum(d)}</a>{(room.booked.length > 0 || odd || wide) && <Places room={room} words={false} />}
    {wide && (room.state === 'closed' || room.why) && <small className="dayn">{room.state === 'closed' ? 'Closed' : 'Openings changed'}{room.why ? `: ${room.why}` : ''}</small>}
    {/* By their own calendar, for this person only. It stands out on a day that somebody wants. */}
    {mine && <small className={`dayn mine ${list.length ? 'meets' : ''}`} title={wide ? undefined : `You are busy ${mine}`}>{wide ? `You are busy ${mine}` : 'Busy'}</small>}
    <CallsOn day={d} />{list.slice(0, most).map((l) => <Entry key={l.id} l={l} />)}{list.length > most && <a className="link cmp" href={href('calendar', d)}>and {list.length - most} more</a>}</li>;
}

/** Monday to Sunday. A job has a day and no clock time, so only calls say when. */
function Week() {
  const { state } = useStore(), now = monday(TODAY), [w, setW] = useKept('c:week', now), use = new Map(dayUse(leadsFor(state)).map((u) => [u.day, u])), clash = new Set(contests(state).map((c) => c.day)), days = [...Array(7).keys()].map((i) => addDays(w, i));
  return <><Undated top />
    <section className="month days7"><header><button className="btn icon" aria-label="Week before" disabled={w <= now} onClick={() => setW(addDays(w, -7))}><ChevronLeft aria-hidden className="i" /></button><h2 aria-live="polite">{shortDate(w)} to {shortDate(days[6])}</h2><button className="btn icon" aria-label="Week after" onClick={() => setW(addDays(w, 7))}><ChevronRight aria-hidden className="i" /></button>{w !== now && <button className="btn quiet" onClick={() => setW(now)}>This week</button>}</header>
      <ol>{days.map((d) => <li key={`h${d}`} aria-hidden className="dow">{weekday(d)}</li>)}{days.map((d) => <Cell key={d} d={d} u={use.get(d)} care={clash.has(d)} wide />)}</ol></section></>;
}

function Month() {
  const { state } = useStore(), [m, setM] = useKept('c:month', TODAY.slice(0, 7)), use = new Map(dayUse(leadsFor(state)).map((u) => [u.day, u])), clash = new Set(contests(state).map((c) => c.day)), first = `${m}-01`, start = monday(first);
  const days = [...Array(42).keys()].map((i) => addDays(start, i)).filter((d, i) => i < 35 || days42(start, m)); const now = TODAY.slice(0, 7);
  return <section className="month"><header><button className="btn icon" aria-label="Month before" disabled={m <= now} onClick={() => setM(nextMonth(m, -1))}><ChevronLeft aria-hidden className="i" /></button><h2 aria-live="polite">{month(first, true)} {m.slice(0, 4)}</h2><button className="btn icon" aria-label="Month after" onClick={() => setM(nextMonth(m))}><ChevronRight aria-hidden className="i" /></button>{m !== now && <button className="btn quiet" onClick={() => setM(now)}>This month</button>}</header>
    <ol>{days.slice(0, 7).map((d) => <li key={`h${d}`} aria-hidden className="dow">{weekday(d)}</li>)}{days.map((d) => <Cell key={d} d={d} u={use.get(d)} care={clash.has(d)} out={d.slice(0, 7) !== m} />)}</ol></section>;
}
const days42 = (start: string, m: string) => addDays(start, 35).slice(0, 7) === m;

/** Everybody who wants one day, side by side, with the places it has. Nothing is decided here. */
function OneDay({ day }: { day: string }) {
  const { state, href, open, kept } = useStore(), owner = useMe().workspace.role === 'owner', ok = /^\d{4}-\d\d-\d\d$/.test(day), list = [...(dayUse(leadsFor(state)).find((d) => d.day === day)?.leads ?? [])].sort(order), room = roomOn(state, day), asking = list.filter((l) => l.turn !== 'booked');
  if (!ok) return <div className="page"><h1 tabIndex={-1}>This is not a day</h1><a className="btn" href={href('calendar')}>Back to Calendar</a></div>;
  return <div className="page oneday"><nav className="queue" aria-label="Back"><a className="link" href={href('calendar')}><ArrowLeft aria-hidden className="i" />Calendar</a></nav>
    <Head title={`${longDate(day)}, ${day.slice(0, 4)}`} sub={`${list.length ? `${list.length} ${list.length === 1 ? 'customer' : 'customers'}` : 'Nothing is recorded'}, ${daysLeft(day)}`}>{owner && <a className="btn" href={href('settings', 'days')} onClick={() => { kept.set('s:day', day); kept.set('s:day:n', String(room.limit)); kept.set('s:day:w', state.capacity.days[day]?.why ?? ''); }}>Change openings on this day</a>}{day >= TODAY && <button className="btn" onClick={() => { kept.set('add:day', day); open('add'); }}><Plus aria-hidden className="i" />New enquiry</button>}</Head>
    <div className={`daybar ${room.state} ${asking.length > room.left ? 'care' : ''}`}><Places room={room} /><p>{room.state === 'closed' ? 'New bookings are refused.' : room.state === 'over' ? 'A setting was lowered after these were booked. Decide who does each one.' : room.left === 0 ? `${room.mayAdd ? 'Booking one more asks who will do it.' : 'This is the most you allow, so new bookings are refused.'}${asking.length ? ` ${asking.length === 1 ? `${asking[0].name} has` : `${asking.length} people have`} not been told.` : ''}` : asking.length > room.left ? `${asking.length} enquiries for ${room.left} ${room.left === 1 ? 'opening' : 'openings'}. Booking one does not tell the others.` : 'There is room for everybody on this day.'}{room.why && room.state !== 'closed' && ` ${state.capacity.days[day]?.from === 'booking' ? 'An opening was added for the extra job' : 'Openings were set by hand'}: ${room.why}.`}</p></div>
    <CallsOn day={day} />
    <Ready what="this day">{!list.length ? <Empty title="Nobody has asked for this day" /> : <ul className="versus">{list.map((l) => {
      const e = l.row!.event!, said = state.threads[e.id]?.filter((x) => x.from === 'customer').at(-1), b = state.bookings[e.id];
      return <li key={l.id} className={kindOf(l)}><h2><a href={href('record', l.id)}>{l.name}</a></h2><p>{placed(l.title, l.place, ' in ')}</p>{l.days.length > 1 && <p>Takes {l.days.length} days: {l.days.map(shortDate).join(' and ')}</p>}{said && <blockquote>{said.text}</blockquote>}
        <dl><div><dt>Stage</dt><dd><Stage lead={l} /></dd></div>{b ? <><div><dt>Who does it</dt><dd>{memberName(b.by)}</dd></div><div><dt>Amount</dt><dd>{b.amount}</dd></div></> : <><div><dt>First wrote</dt><dd>{shortDate(e.receivedAt)}</dd></div><div><dt>Quote</dt><dd>{e.quote ? `${e.quote.amount}, ends ${shortDate(e.quote.expires)}` : 'Not sent'}</dd></div><div><dt>Still unknown</dt><dd>{e.missing.length ? e.missing.map((m) => m.label).join(', ') : 'Nothing'}</dd></div><div><dt>Next</dt><dd>{l.next}</dd></div></>}</dl>
        <p className="acts"><a className="btn" href={href('record', l.id)}>{l.row?.event?.contactId ? `Open ${l.name.split(' ')[0]}` : 'Open record'}</a>{!b && e.owner && day >= TODAY && <button className="btn" onClick={() => open('book', l.row)}>{l.row?.event?.contactId ? `Book ${shortOf(l)}` : 'Book this'}</button>}</p></li>;
    })}</ul>}</Ready>
  </div>;
}
