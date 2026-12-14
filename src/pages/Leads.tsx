// Leads: the v3 table, filled with the real leads in Supabase. Find, narrow and sort them.
import { useEffect, useRef } from 'react';
import { ArrowDown, ArrowUp, Search, X } from 'lucide-react';
import { load, useLeadChat, type FoundLead } from '../app/leadchat.ts';
import { Empty, Frame, Head, Pager } from '../app/parts.tsx';
import { eventOf, first, isPost, nameOf, needOf, sourceOf, stageOf, stepOf, town } from '../app/reallead.ts';
import { useKept, useStore } from '../app/store.tsx';
import { VIEWS, type View } from '../core/studio.ts';

const PER_PAGE = 50, OWNER = 'You'; // one user for now, so every lead is theirs
type Sort = 'next' | 'received' | 'name';
const SORTS: Record<Sort, [string, (a: FoundLead, b: FoundLead) => number]> = {
  next: ['What needs doing first', first], received: ['Newest lead', (a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '') || first(a, b)], name: ['Name', (a, b) => nameOf(a).localeCompare(nameOf(b))],
};
/** Website forms and partners are not stored yet, so those lists are empty. */
const IN: Record<View, (l: FoundLead) => boolean> = { all: (l) => l.status !== 'archived', website: () => false, requests: isPost, partners: () => false, review: (l) => !l.intent, unassigned: () => false, archived: (l) => l.status === 'archived' };
const digits = (x: string | null) => (x ?? '').replace(/\D/g, '');

export function Leads() {
  const { href, go } = useStore(), { leads, offline } = useLeadChat(), top = useRef<HTMLDivElement>(null);
  const [view, setView] = useKept<View>('r:view', 'all'), [q, setQ] = useKept('r:q', ''), [f, setF] = useKept('r:f', { owner: '', origin: '', stage: '' }), [s, setS] = useKept<{ sort: Sort; desc: boolean }>('r:sort', { sort: 'next', desc: false }), [page, setPage] = useKept('r:page', 0), [chosen, setChosen] = useKept<string[]>('r:chosen', []), [copied, setCopied] = useKept('r:copied', '');
  useEffect(() => { void load(); }, []);
  const all = leads ?? [], inView = all.filter(IN[view]), text = q.trim().toLowerCase(), number = digits(q);
  const list = inView.filter((l) => (!f.stage || stageOf(l) === f.stage) && (!f.origin || sourceOf(l) === f.origin) && (!text || [l.name, eventOf(l), l.location, l.email].some((x) => x?.toLowerCase().includes(text)) || (number.length > 2 && digits(l.phone).includes(number)))).sort((a, b) => SORTS[s.sort][1](a, b) * (s.desc ? -1 : 1));
  const pages = Math.ceil(list.length / PER_PAGE), at = Math.min(page, Math.max(0, pages - 1)), shown = list.slice(at * PER_PAGE, (at + 1) * PER_PAGE), picked = list.filter((l) => chosen.includes(l.id)), filtered = !!(q || f.owner || f.origin || f.stage);
  const reset = () => { setQ(''); setF({ owner: '', origin: '', stage: '' }); setPage(0); }, change = (x: Partial<typeof f>) => { setF({ ...f, ...x }); setPage(0); }, choose = (ids: string[]) => { setChosen(ids); setCopied(''); };
  const options = (get: (l: FoundLead) => string) => [...new Set(inView.map(get))].filter(Boolean).sort();
  const head = (id: Sort, label: string) => { const on = id === s.sort; return <th scope="col" aria-sort={on ? (s.desc ? 'descending' : 'ascending') : 'none'}><button onClick={() => { setS(on ? (s.desc ? { sort: 'next', desc: false } : { sort: id, desc: true }) : { sort: id, desc: false }); setPage(0); }}>{label}{on && (s.desc ? <ArrowDown aria-hidden className="i" /> : <ArrowUp aria-hidden className="i" />)}</button></th>; };
  const select = (label: string, value: string, set: (v: string) => void, choices: string[], any: string) => <label className={value ? 'on' : ''}><select aria-label={label} value={value} onChange={(e) => set(e.target.value)}><option value="">{any}</option>{choices.map((x) => <option key={x}>{x}</option>)}</select></label>;
  const copy = async () => {
    // A cell that starts like a formula must stay text when it is pasted into a spreadsheet.
    const cell = (v: string | null) => { const x = (v ?? '').replace(/[\t\r\n]+/g, ' '); return /^[=@]|^[+-](?![\d ().-]+$)/.test(x) ? `'${x}` : x; };
    try { await navigator.clipboard.writeText([['Name', 'Phone', 'Email', 'Website', 'Address'], ...picked.map((l) => [nameOf(l), l.phone, l.email, l.website, l.location])].map((r) => r.map(cell).join('\t')).join('\n')); setCopied('Copied'); } catch { setCopied('Copying is blocked here'); }
  };
  const name = VIEWS.find((v) => v[0] === view)![1];
  return <div className="page leads" ref={top}>
    <Head title="Leads" sub={!leads ? ' ' : list.length === inView.length ? `${list.length} in ${name}` : `${list.length} of ${inView.length} in ${name}`} />
    <nav className="tabs" aria-label="Lists">{VIEWS.map(([id, label]) => <button key={id} aria-pressed={view === id} onClick={() => { setView(id); choose([]); reset(); }}>{label}{leads && <span className="n">{all.filter(IN[id]).length}</span>}</button>)}</nav>
    <div className="tools">
      <div className="find"><Search aria-hidden className="i" /><input type="search" aria-label="Find a person, place or phone number" placeholder="Name, place or phone" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} /></div>
      {select('Stage', f.stage, (stage) => change({ stage }), options(stageOf), 'Any stage')}{select('Looked after by', f.owner, (owner) => change({ owner }), inView.length ? [OWNER] : [], 'Anybody')}{select('Where it came from', f.origin, (origin) => change({ origin }), options(sourceOf), 'Any source')}
      <label className="sorter">Sort by<select value={s.sort} onChange={(e) => { setS({ sort: e.target.value as Sort, desc: false }); setPage(0); }}>{Object.entries(SORTS).map(([id, [label]]) => <option key={id} value={id}>{label}</option>)}</select></label>
      {filtered && <button className="btn quiet" onClick={reset}><X aria-hidden className="i" />Clear</button>}
    </div>
    {offline && leads && <p className="note stop" role="alert">The backend is not answering, so this list may be out of date. <button className="link" onClick={() => load()}>Try again</button></p>}
    {!leads ? offline ? <div className="nothing" role="alert"><h2>Could not read leads</h2><p>The backend is not answering. Check that it is running.</p><button className="btn main" onClick={() => load()}>Try again</button></div> : <div className="reading" role="status"><span className="sr">Reading leads</span>{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} />)}</div>
      : !list.length ? <Empty title={filtered ? 'Nobody matches' : 'Nobody here yet'} action={<button className="btn" onClick={() => { reset(); setView('all'); }}>Show all leads</button>}>{q ? `Nothing in ${name} contains “${q}”.` : filtered ? 'No lead fits these choices.' : 'This list is empty.'}</Empty> : <>
        {picked.length > 0 && <div className="bulk" role="region" aria-label="Chosen leads"><strong>{picked.length} chosen</strong>{picked.length < list.length && shown.every((l) => chosen.includes(l.id)) && <button className="btn quiet" onClick={() => choose(list.map((l) => l.id))}>Choose all {list.length} that match</button>}<button className="btn main" onClick={copy}>Copy contacts</button><span role="status">{copied}</span><button className="btn quiet" onClick={() => choose([])}>Cancel</button></div>}
        <table className="grid"><caption className="sr">{name} leads, {list.length}</caption>
          <thead><tr><th scope="col" className="pickcell"><label><input type="checkbox" aria-label="Choose everyone on this page" checked={shown.every((l) => chosen.includes(l.id))} onChange={(e) => choose(e.target.checked ? [...new Set([...chosen, ...shown.map((l) => l.id)])] : chosen.filter((x) => !shown.some((l) => l.id === x)))} /></label></th>{head('name', 'Customer')}<th scope="col">Event</th><th scope="col">Event date</th><th scope="col">Stage</th><th scope="col">What is next</th><th scope="col">Reminder</th><th scope="col" className="num">Amount</th><th scope="col">Looked after by</th></tr></thead>
          <tbody>{shown.map((l) => <tr key={l.id} className={chosen.includes(l.id) ? 'on' : ''} onClick={(e) => { if (!(e.target as HTMLElement).closest('a, label, button')) go('record', l.id); }}>
            <td className="pickcell"><label><input type="checkbox" aria-label={`Choose ${nameOf(l)}`} checked={chosen.includes(l.id)} onChange={(e) => choose(e.target.checked ? [...chosen, l.id] : chosen.filter((x) => x !== l.id))} /></label></td>
            <th scope="row" className="realname"><a href={href('record', l.id)}>{nameOf(l)}</a></th><td className="ev">{eventOf(l)}{town(l.location) && <small>{town(l.location)}</small>}</td><td className="dt">Not known</td><td className="stg"><span className="stagetag"><Frame kind="asked" />{stageOf(l)}</span></td><td className="nx">{needOf(l)}. {stepOf(l)}</td><td className="due" /><td className="num" /><td className="own">{OWNER}</td>
          </tr>)}</tbody></table>
        <Pager page={at} pages={pages} set={(n) => { setPage(n); top.current?.scrollIntoView(); }} label="Pages of leads" /></>}
  </div>;
}
