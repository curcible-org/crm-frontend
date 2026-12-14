// Sample enquiries, from the design: every enquiry in one table. Find, narrow, sort, and give work to someone, at 20 or at 500.
import { useEffect, useRef } from 'react';
import { ArrowDown, ArrowUp, Plus, Search, X } from 'lucide-react';
import { TODAY, dayNum, month } from '../core/model.ts';
import { narrow, originOf } from '../core/crm.ts';
import { TEAM, VIEWS, leadsFor, pick, type Lead, type Sort, type View } from '../core/studio.ts';
import { Empty, Flag, Head, Pager, Ready, Stage } from '../app/parts.tsx';
import { useKept, useStore } from '../app/store.tsx';

const PER_PAGE = 50, short = (d: string) => `${month(d)} ${dayNum(d)}${d.slice(0, 4) === TODAY.slice(0, 4) ? '' : `, ${d.slice(0, 4)}`}`;
const SORTS: [Sort, string][] = [['next', 'What needs doing first'], ['day', 'Event date'], ['due', 'Reminder date'], ['received', 'Oldest enquiry'], ['name', 'Name']];

export function Enquiries() {
  const { state, href, go, load, open, run, newKey } = useStore(), all = leadsFor(state), top = useRef<HTMLDivElement>(null);
  const [view, setView] = useKept<View>('l:view', 'all'), [q, setQ] = useKept('l:q', ''), [f, setF] = useKept('l:f', { owner: '', origin: '', stage: '' }), [s, setS] = useKept<{ sort: Sort; desc: boolean }>('l:sort', { sort: 'next', desc: false }), [page, setPage] = useKept('l:page', 0), [chosen, setChosen] = useKept<string[]>('l:chosen', []), [to, setTo] = useKept('l:to', '');
  const inView = all.filter((l) => l.views.includes(view)), list = narrow(pick(all, { view, q, stage: '', ...s }), f), pages = Math.ceil(list.length / PER_PAGE), at = Math.min(page, Math.max(0, pages - 1)), shown = list.slice(at * PER_PAGE, (at + 1) * PER_PAGE);
  const open2 = (l: Lead) => !!l.row?.event && l.stage !== 'Booked', picked = list.filter((l) => open2(l) && chosen.includes(l.id)), can = list.filter(open2), canHere = shown.filter(open2), filtered = !!(q || f.owner || f.origin || f.stage);
  const reset = () => { setQ(''); setF({ owner: '', origin: '', stage: '' }); setPage(0); }, change = (x: Partial<typeof f>) => { setF({ ...f, ...x }); setPage(0); };
  const options = (get: (l: Lead) => string) => [...new Set(inView.map(get))].filter(Boolean).sort(), turn = (n: number) => { setPage(n); top.current?.scrollIntoView(); };
  useEffect(() => { if (load === 'ready' && page > at) setPage(at); });
  const head = (id: Sort, text: string) => { const on = id === s.sort; return <th scope="col" aria-sort={on ? (s.desc ? 'descending' : 'ascending') : 'none'}><button onClick={() => { setS(on ? (s.desc ? { sort: 'next', desc: false } : { sort: id, desc: true }) : { sort: id, desc: false }); setPage(0); }}>{text}{on && (s.desc ? <ArrowDown aria-hidden className="i" /> : <ArrowUp aria-hidden className="i" />)}</button></th>; };
  const select = (label: string, value: string, set: (v: string) => void, list2: string[], any: string) => <label className={value ? 'on' : ''}><select aria-label={label} value={value} onChange={(e) => set(e.target.value)}><option value="">{any}</option>{list2.map((x) => <option key={x}>{x}</option>)}</select></label>;
  const name = VIEWS.find((v) => v[0] === view)![1], closed = q.trim() && view !== 'archived' ? pick(all, { view: 'archived', q, stage: '', ...s }).length : 0;
  return <div className="page leads" ref={top}>
    <Head title="Sample enquiries" sub={load !== 'ready' ? ' ' : list.length === inView.length ? `${list.length} in ${name}` : `${list.length} of ${inView.length} in ${name}`}><button className="btn main phone" onClick={() => open('add')}><Plus aria-hidden className="i" />New enquiry</button></Head>
    <nav className="tabs" aria-label="Lists">{VIEWS.map(([id, label]) => <button key={id} aria-pressed={view === id} onClick={() => { setView(id); setPage(0); setChosen([]); setF({ owner: '', origin: '', stage: '' }); }}>{label}{load === 'ready' && <span className="n">{all.filter((l) => l.views.includes(id)).length}</span>}</button>)}</nav>
    <div className="tools">
      <div className="find"><Search aria-hidden className="i" /><input type="search" aria-label="Find a person, place or phone number" placeholder="Name, place or phone" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} /></div>
      {select('Stage', f.stage, (stage) => change({ stage }), options((l) => l.stage), 'Any stage')}{select('Looked after by', f.owner, (owner) => change({ owner }), options((l) => l.owner), 'Anybody')}{select('Where it came from', f.origin, (origin) => change({ origin }), options(originOf), 'Any source')}
      <label className="sorter">Sort by<select value={s.sort} onChange={(e) => { setS({ sort: e.target.value as Sort, desc: false }); setPage(0); }}>{SORTS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
      {filtered && <button className="btn quiet" onClick={reset}><X aria-hidden className="i" />Clear</button>}
    </div>
    <Ready what="leads">
      {closed > 0 && <p className="note">{closed} closed {closed === 1 ? 'enquiry matches' : 'enquiries match'} too. <button className="link" onClick={() => { setView('archived'); setF({ owner: '', origin: '', stage: '' }); setPage(0); }}>Show {closed === 1 ? 'it' : 'them'}</button></p>}
      {!list.length ? <Empty title="Nobody matches" action={<button className="btn" onClick={() => { reset(); setView('all'); }}>Show all leads</button>}>{q ? `Nothing in ${name} contains “${q}”${f.stage || f.owner || f.origin ? ' with these choices' : ''}.` : filtered ? 'No enquiry fits these choices.' : 'This list is empty.'}</Empty> : <>
        {picked.length > 0 && <div className="bulk" role="region" aria-label="Chosen enquiries"><strong>{picked.length} chosen</strong>{picked.length < can.length && canHere.every((l) => chosen.includes(l.id)) && <button className="btn quiet" onClick={() => setChosen(can.map((l) => l.id))}>Choose all {can.length} that match</button>}
          <label>Give to<select value={to} onChange={(e) => setTo(e.target.value)}><option value="">Choose a person</option>{TEAM.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
          <button className="btn main" disabled={!to} onClick={() => { if (run({ type: 'assign', key: newKey(), eventIds: picked.map((l) => l.id), to }).ok) { setChosen([]); setTo(''); } }}>Give {picked.length} {picked.length === 1 ? 'enquiry' : 'enquiries'}</button><button className="btn quiet" onClick={() => setChosen([])}>Cancel</button></div>}
        <table className="grid"><caption className="sr">{name} leads, {list.length}</caption>
          <thead><tr><th scope="col" className="pickcell">{canHere.length > 0 && <label><input type="checkbox" aria-label="Choose everyone on this page" checked={canHere.every((l) => chosen.includes(l.id))} onChange={(e) => setChosen(e.target.checked ? [...new Set([...chosen, ...canHere.map((l) => l.id)])] : chosen.filter((x) => !canHere.some((l) => l.id === x)))} /></label>}</th>{head('name', 'Customer')}<th scope="col">Event</th>{head('day', 'Event date')}<th scope="col">Stage</th><th scope="col">What is next</th>{head('due', 'Reminder')}<th scope="col" className="num">Amount</th><th scope="col">Looked after by</th></tr></thead>
          <tbody>{shown.map((l) => <tr key={l.id} className={`${l.open ? '' : 'still'} ${chosen.includes(l.id) ? 'on' : ''}`} onClick={(e) => { if (l.open && !(e.target as HTMLElement).closest('a, label, button')) go('record', l.open); }}>
            <td className="pickcell">{open2(l) && <label><input type="checkbox" aria-label={`Choose ${l.name}`} checked={chosen.includes(l.id)} onChange={(e) => setChosen(e.target.checked ? [...chosen, l.id] : chosen.filter((x) => x !== l.id))} /></label>}</td>
            <th scope="row">{l.open ? <a href={href('record', l.open)}>{l.name}</a> : l.name}</th><td className="ev">{l.title}<small>{l.place}</small></td><td className="dt">{l.day ? short(l.day) : l.date}{l.days.length > 1 && <small>{l.days.length} days</small>}</td><td className="stg"><Stage lead={l} /></td><td className="nx">{l.next}{l.when === 'late' && <span className="latetag">Late since {short(l.due)}</span>}{l.row && <Flag row={l.row} />}</td><td className={`due ${l.when}`}>{l.due && (l.due === TODAY ? 'Today' : l.when === 'late' ? `${short(l.due)}, late` : short(l.due))}</td><td className="num">{l.value}</td><td className="own">{l.owner === 'Nobody' ? <em>Nobody yet</em> : l.owner}</td>
          </tr>)}</tbody></table>
        <Pager page={at} pages={pages} set={turn} label="Pages of leads" /></>}
    </Ready>
  </div>;
}
