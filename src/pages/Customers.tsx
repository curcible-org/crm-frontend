// Customers: everybody on file, and one page for each person with all their events, messages and amounts.
import { Trouble } from '../app/trouble.tsx';
import { useEffect, useRef } from 'react';
import { ArrowLeft, Ban, ChevronDown, Mail, PencilLine, Phone, Plus, Search, Trash2, Users, X } from 'lucide-react';
import { TODAY, dayNum, eventDate, month, shortDate } from '../core/model.ts';
import { sums } from '../core/payments.ts';
import { LISTS, agreed, blockedWay, countText, customers, mergesOf, plain, talkOf, type Customer, type List, type Part } from '../core/customers.ts';
import { formatCents } from '../core/money.ts';
import { digits } from '../core/rules.ts';
import { STAGE, clock, speaker } from '../core/studio.ts';
import { Empty, Head, Menu, Pager, Ready, Tile } from '../app/parts.tsx';
import { looked } from '../app/api.ts';
import { Perhaps } from '../app/people.tsx';
import { useMe } from '../app/session.ts';
import { BY, focusOn, useKept, useStore } from '../app/store.tsx';

const PER_PAGE = 50, short = (d: string) => `${month(d)} ${dayNum(d)}${d.slice(0, 4) === TODAY.slice(0, 4) ? '' : `, ${d.slice(0, 4)}`}`;
export function Customers() { const { route } = useStore(); return route.id ? <Person key={route.id} id={route.id} /> : <Everyone />; }
function Everyone() {
  const { state, href, go, load, open } = useStore(), all = [...customers(state).values()], top = useRef<HTMLDivElement>(null), [list, setList] = useKept<List>('c:list', 'everyone'), [q, setQ] = useKept('c:q', ''), [sort, setSort] = useKept<'last' | 'name'>('c:sort', 'last'), [page, setPage] = useKept('c:page', 0);
  const t = plain(q.trim()), number = digits(t), fits = (c: Customer) => !t || plain([c.name, ...c.ways.map((w) => w.address)].join(' ')).includes(t) || (number.length >= 4 && c.ways.some((w) => w.kind === 'phone' && digits(w.address).includes(number)));
  const inList = all.filter((c) => c.lists.includes(list)), found = inList.filter(fits).sort(sort === 'name' ? (a, b) => a.name.localeCompare(b.name) : (a, b) => b.last.localeCompare(a.last) || a.name.localeCompare(b.name)), pages = Math.ceil(found.length / PER_PAGE), at = Math.min(page, Math.max(0, pages - 1)), name = LISTS.find((l) => l[0] === list)![1];
  return <div className="page customers" ref={top}><Head title="Customers" sub={load !== 'ready' ? ' ' : countText(list, found.length, q ? inList.length : undefined)} quiet={!q}><button className="btn main" onClick={() => open('customer')}><Plus aria-hidden className="i" />Add a customer</button></Head>
    <nav className="tabs" aria-label="Lists">{LISTS.map(([id, label]) => <button key={id} aria-pressed={list === id} onClick={() => { setList(id); setPage(0); }}>{label}{load === 'ready' && <span className="n">{all.filter((c) => c.lists.includes(id)).length}</span>}</button>)}</nav>
    <div className="tools"><div className="find"><Search aria-hidden className="i" /><input type="search" aria-label="Find a customer by name, number or email" placeholder="Name, phone or email" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} /></div><div className="sorter"><select aria-label="Order" value={sort} onChange={(e) => { setSort(e.target.value as 'last'); setPage(0); }}><option value="last">Sort by last contact</option><option value="name">Sort by name</option></select></div>{q && <button className="btn quiet" onClick={() => setQ('')}><X aria-hidden className="i" />Clear</button>}</div>
    <Ready what="customers" shape="table">{!found.length ? <Empty title={q ? 'Nobody matches' : all.length ? 'Nobody here' : 'No customers yet'} action={q ? <button className="btn" onClick={() => setQ('')}>Show {name.toLowerCase()}</button> : !all.length ? <button className="btn" onClick={() => open('add')}>Add the first enquiry</button> : undefined}>{q ? `Nobody here has “${q}” in their name, number or email.` : all.length ? 'This list is empty.' : 'Everybody who writes to you and leaves a way to reach them appears here.'}</Empty> : <>
      <table className="grid folk"><caption className="sr">{countText(list, found.length, q ? inList.length : undefined)}</caption><thead><tr><th scope="col">Name</th><th scope="col">Reach them</th><th scope="col">Next or last event</th><th scope="col">What else is open</th><th scope="col">Last contact</th></tr></thead>
        <tbody>{found.slice(at * PER_PAGE, (at + 1) * PER_PAGE).map((c) => <tr key={c.id} onClick={(e) => { if (!(e.target as HTMLElement).closest('a')) go('customers', c.id); }}><th scope="row"><a href={href('customers', c.id)}>{c.name}</a></th><td className="reach">{c.ways[0]?.address ?? 'No number or email'}{c.ways.length > 1 && <small>and {c.ways.length - 1} more</small>}{c.ways[0] && blockedWay(state, c.ways[0]) && <small className="late">Do not contact</small>}</td><td className="ev">{c.next ? <>{c.next.event.title}<small>{eventDate(c.next.event)}{!c.parts.find((p) => p.event === c.next!.event)?.closed && `, ${STAGE[c.next.event.stage].toLowerCase()}`}</small></> : 'None yet'}</td><td className="nx">{c.open && c.open[0].toUpperCase() + c.open.slice(1)}</td><td className="lastone">{c.last ? short(c.last) : ''}</td></tr>)}</tbody></table>
      <Pager page={at} pages={pages} set={(n) => { setPage(n); top.current?.scrollIntoView(); }} label="Pages of customers" /></>}</Ready></div>;
}
function Person({ id }: { id: string }) {
  const owner = useMe().workspace.role === 'owner', { state, href, open, load, run, newKey, route } = useStore(), c = customers(state).get(id), into = state.merges?.find((m) => m.other_id === id)?.keep_id;
  // Somebody who was joined with another record: an old link still finds them.
  useEffect(() => { if (load === 'ready' && !c && into) location.replace(href('customers', into)); }, [load, !c, into]);
  useEffect(() => { if (c) looked(id); }, [id, !c]);
  const back = <nav className="queue" aria-label="Back"><a className="link" href={href('customers')}><ArrowLeft aria-hidden className="i" />Customers</a></nav>;
  if (!c) return <div className="page record">{into ? <h1 tabIndex={-1}>Opening</h1> : <Ready what="this customer" shape="record"><Trouble whole kind="gone" title="This customer is no longer here" acts={<a className="btn main" href={href('customers')}>Go to Customers</a>}>They may have been deleted, joined with another record, or belong to another business.</Trouble></Ready>}</div>;
  const money = agreed(state, c), owing = sums(state, c.parts.map((p) => p.event.id)), merges = mergesOf(state, id), talk = talkOf(state, c), live = c.parts.filter((p) => !p.closed), closed = c.parts.filter((p) => p.closed);
  const undo = async (m: string) => { if ((await run({ type: 'unmerge', key: newKey(), mergeId: m })).ok) focusOn('h1'); };
  return <div className="page record person">{back}
    <header className="who"><div><h1 tabIndex={-1}>{c.name}</h1>{c.from && <p>{c.from}</p>}</div><div className="whoacts"><button className="btn main" onClick={() => open('add', undefined, undefined, route.id)}><Plus aria-hidden className="i" />New enquiry</button><button className="btn" onClick={() => open('customer', undefined, undefined, id)}><PencilLine aria-hidden className="i" />Change</button><Menu label={<>More<ChevronDown aria-hidden className="i" /></>}><button onClick={() => open('merge', undefined, undefined, id)}><Users aria-hidden className="i" />Join with another record</button>{owner && <button className="danger" onClick={() => open('erase', undefined, undefined, id)}><Trash2 aria-hidden className="i" />Delete this customer</button>}</Menu></div></header>
    {merges.map((m) => <p className="note" key={m.id}><span>{m.by} joined this with the record of {m.name} on {shortDate(m.at)}. <button className="link" onClick={() => void undo(m.id)}>Undo this</button></span></p>)}
    <Perhaps id={id} />
    <div className="split wide"><div className="diary"><section><h2>Timeline</h2>{talk.length ? <ol className="spine">{talk.map(({ m, event }, n) => <li key={n} className={m.from}><time>{month(m.at)} {dayNum(m.at)}<small>{clock(m.at)}</small></time><div><p className="by">{m.from === 'customer' ? c.name : speaker(m)}, by {BY[m.channel].toLowerCase()}{m.doubt && ', sender not confirmed'}, about <a className="link" href={href('record', event.id)}>{event.title.toLowerCase()}</a></p><p>{m.text}</p></div></li>)}</ol> : <p className="hint">No messages are kept yet.</p>}</section></div>
      <div className="beside"><section className="facts"><h2>Reach them</h2>{c.ways.length ? <ul className="reachlist">{c.ways.map((w) => { const no = blockedWay(state, w); return <li key={w.id}>{w.kind === 'email' ? <Mail aria-hidden className="i" /> : <Phone aria-hidden className="i" />}<span>{w.address}{no && <small className="late"><Ban aria-hidden className="i" />Do not contact: {no.reason}</small>}</span></li>; })}</ul> : <p className="hint">No number or email.</p>}</section>
        <section className="facts"><h2>Events</h2>{live.length ? <Events parts={live} /> : <p className="hint">Nothing is open.</p>}{closed.length > 0 && <details className="plainopen"><summary>{closed.length} closed</summary><Events parts={closed} /></details>}</section>
        {state.money ? owing.length > 0 && <section className="facts"><h2>Money</h2><dl>{owing.map((m) => <div key={m.currency}><dt>{m.currency}</dt><dd>{formatCents(m.paid)} paid, {m.unsure && 'up to '}{formatCents(m.owed)} still owed{m.late > 0 && <small className="late">{formatCents(m.late)} late</small>}</dd></div>)}</dl></section> : money.length > 0 && <section className="facts"><h2>Agreed</h2><dl>{money.map((m) => <div key={m.currency}><dt>{m.currency}</dt><dd>{formatCents(m.cents)}</dd></div>)}</dl></section>}
        {c.note && <section className="facts"><h2>Note</h2><p className="prewrap">{c.note}</p></section>}</div></div></div>;
}
function Events({ parts }: { parts: Part[] }) {
  const { href } = useStore();
  return <ul className="theirs">{parts.map(({ event: e, closed }) => <li key={e.id}><a href={href('record', e.id)}><Tile day={e.day} note="No exact date" /><span><strong>{e.title}</strong><small>{e.place && `${e.place}. `}{closed ? `Closed: ${closed.reason}` : STAGE[e.stage]}</small></span></a></li>)}</ul>;
}
