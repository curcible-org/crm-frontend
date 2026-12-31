// Leads: enquiries and found leads in one place, as cards or as a table. Find, narrow, sort, and give work to someone, at 20 or at 500.
import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Bell, Copy, Download, Phone, Plus, Reply, Search, Telescope, X } from 'lucide-react';
import { TODAY, dayNum, month } from '../core/model.ts';
import { narrow, originOf } from '../core/crm.ts';
import { TEAM, VIEWS, leadsFor, pick, type Lead, type Sort, type View } from '../core/studio.ts';
import { Avatar, Empty, Flag, Frame, Head, Pager, Ready, Seg, Stage } from '../app/parts.tsx';
import { Bones } from '../app/bones.tsx';
import { emptyText, loadFound, useFound, type FoundLead } from '../app/found.ts';
import { said, save } from '../app/api.ts';
import { Opportunities, Order, useOrder } from '../app/Opportunities.tsx';
import { eventOf, first, kept, nameOf, sourceOf, stageOf, stepOf, toCheck, town } from '../app/reallead.ts';
import { useAgent, useMe } from '../app/session.ts';
import { focusOn, useKept, useStore } from '../app/store.tsx';
import { customers } from '../core/customers.ts';
import { digits } from '../core/rules.ts';

const NOUN: { [view: string]: [string, string] } = { found: ['opportunity', 'opportunities'], enquiries: ['enquiry', 'enquiries'], unassigned: ['unassigned lead', 'unassigned leads'], partners: ['partner', 'partners'], archived: ['archived lead', 'archived leads'] };

const PER_PAGE = 50, short = (d: string) => `${month(d)} ${dayNum(d)}${d.slice(0, 4) === TODAY.slice(0, 4) ? '' : `, ${d.slice(0, 4)}`}`;
/** Cards read well for a few dozen people, the table for hundreds. The choice is remembered on this device. */
const LOOK = 'people.look', LOOKS = [['cards', 'Cards'], ['list', 'List']] as const;
const SORTS: [Sort, string][] = [['next', 'What needs doing first'], ['day', 'Event date'], ['due', 'Reminder date'], ['received', 'Oldest enquiry'], ['name', 'Name']];

/** A found lead as a row in the same table. */
const asRow = (l: FoundLead): Lead => ({ id: l.id, open: l.id, name: nameOf(l), title: eventOf(l), place: town(l.location), date: '', day: null, days: [], stage: stageOf(l), owner: '', next: l.blocked ? 'Do not contact' : kept(l) ? stepOf(l) : 'Dismissed', due: l.revisit_on?.slice(0, 10) ?? '', when: l.revisit_on && toCheck(l) ? 'now' : l.revisit_on ? 'later' : 'none', turn: 'none', value: '', received: l.created_at ?? '', contact: '', views: !kept(l) ? ['archived'] : toCheck(l) && !l.blocked ? ['all', 'found'] : ['all'], origin: sourceOf(l), words: [l.name, l.email, l.phone].filter(Boolean).join(' ') });
/** What is done most often about a person, one press away while the mouse is on their row. The keyboard has R and Enter for the same, so these are left out of the tab order. */
function Quick({ l }: { l: Lead }) {
  const { state, open, go } = useStore(), row = l.row, e = row?.event, id = l.open;
  if (!row || !e || !id) return null;
  const phone = row.blocked ? '' : customers(state).get(e.contactId ?? '')?.ways.find((w) => w.kind === 'phone')?.address ?? (e.channel !== 'email' && e.channel !== 'public' ? e.address ?? '' : '');
  return <span className="quick" onClick={(x) => x.stopPropagation()}>
    {!row.blocked && e.stage !== 'booked' && <button type="button" tabIndex={-1} title="Answer" aria-label={`Answer ${l.name}`} onClick={() => { go('record', id); focusOn('.next h2'); }}><Reply aria-hidden className="i" /></button>}
    <button type="button" tabIndex={-1} title="Remind me" aria-label={`Set a reminder about ${l.name}`} onClick={() => open('remind', row)}><Bell aria-hidden className="i" /></button>
    {digits(phone).length === 10 && <a tabIndex={-1} title={`Call ${phone}`} aria-label={`Call ${l.name}`} href={`tel:+1${digits(phone)}`}><Phone aria-hidden className="i" /></a>}
  </span>;
}
export function Leads() {
  const { state, href, go, load, open, run, newKey, say } = useStore(), me = useMe(), agent = useAgent(), { leads, searches, offline } = useFound(), mine = leadsFor(state), found = (leads ?? []).filter((l) => l.status !== 'taken').sort(first), all = [...mine.filter((l) => l.turn === 'you'), ...found.map(asRow), ...mine.filter((l) => l.turn !== 'you')], top = useRef<HTMLDivElement>(null), order = useOrder('l:opps');
  const [chosenView, setView] = useKept<View | ''>('l:view', ''), view: View = chosenView || (!leads || leads.some((l) => toCheck(l) && !l.blocked) || !mine.length ? 'found' : 'enquiries'), [q, setQ] = useKept('l:q', ''), [f, setF] = useKept('l:f', { owner: '', origin: '', stage: '' }), [s, setS] = useKept<{ sort: Sort; desc: boolean }>('l:sort', { sort: 'next', desc: false }), [page, setPage] = useKept('l:page', 0), [chosen, setChosen] = useKept<string[]>('l:chosen', []), [to, setTo] = useKept('l:to', ''), [look, setLook] = useState<'cards' | 'list'>(() => (localStorage.getItem(LOOK) === 'list' ? 'list' : 'cards'));
  const inView = all.filter((l) => l.views.includes(view)), list = narrow(pick(all, { view, q, stage: '', ...s }), f), pages = Math.ceil(list.length / PER_PAGE), at = Math.min(page, Math.max(0, pages - 1)), shown = list.slice(at * PER_PAGE, (at + 1) * PER_PAGE);
  const isFound = (l: Lead) => !!l.origin, open2 = (l: Lead) => !!l.row?.event || (isFound(l) && !l.views.includes('archived')), picked = list.filter((l) => open2(l) && chosen.includes(l.id)), can = list.filter(open2), canHere = shown.filter(open2), give = picked.filter((l) => !isFound(l)), copies = picked.filter(isFound), filtered = !!(q || f.owner || f.origin || f.stage);
  const reset = () => { setQ(''); setF({ owner: '', origin: '', stage: '' }); setPage(0); }, change = (x: Partial<typeof f>) => { setF({ ...f, ...x }); setPage(0); };
  const options = (get: (l: Lead) => string) => [...new Set(inView.map(get))].filter(Boolean).sort(), turn = (n: number) => { setPage(n); top.current?.scrollIntoView(); };
  const copy = async () => {
    // A cell that starts like a formula must stay text when it is pasted into a spreadsheet.
    const cell = (v: string | null) => { const x = (v ?? '').replace(/[\t\r\n]+/g, ' '); return /^[=@]|^[+-](?![\d ().-]+$)/.test(x) ? `'${x}` : x; }, chosenOnes = found.filter((l) => !l.blocked && copies.some((c) => c.id === l.id));
    try { await navigator.clipboard.writeText([['Name', 'Phone', 'Email', 'Website', 'Address'], ...chosenOnes.map((l) => [nameOf(l), l.phone, l.email, l.website, l.location])].map((r) => r.map(cell).join('\t')).join('\n')); say(`Copied ${chosenOnes.length} ${chosenOnes.length === 1 ? 'contact' : 'contacts'}. Paste them into a spreadsheet.`); } catch { say('Copying is blocked here.', true); }
  };
  const assign = async () => { if ((await run({ type: 'assign', key: newKey(), eventIds: give.map((l) => l.id), to })).ok) { setChosen([]); setTo(''); } };
  useEffect(() => { if (load === 'ready' && page > at) setPage(at); });
  const head = (id: Sort, text: string) => { const on = id === s.sort; return <th scope="col" aria-sort={on ? (s.desc ? 'descending' : 'ascending') : 'none'}><button onClick={() => { setS(on ? (s.desc ? { sort: 'next', desc: false } : { sort: id, desc: true }) : { sort: id, desc: false }); setPage(0); }}>{text}{on && (s.desc ? <ArrowDown aria-hidden className="i" /> : <ArrowUp aria-hidden className="i" />)}</button></th>; };
  const select = (label: string, value: string, set: (v: string) => void, list2: string[], any: string) => <label className={value ? 'on' : ''}><select aria-label={label} value={value} onChange={(e) => set(e.target.value)}><option value="">{any}</option>{list2.map((x) => <option key={x}>{x}</option>)}</select></label>;
  const stage = (l: Lead) => (isFound(l) ? <span className="stagetag chip found"><Frame kind="asked" />{l.stage}</span> : <Stage lead={l} />), due = (l: Lead) => l.due && (l.due === TODAY ? 'Today' : l.when === 'late' ? `${short(l.due)}, late` : short(l.due));
  const name = VIEWS.find((v) => v[0] === view)![1], closed = q.trim() && view !== 'archived' ? pick(all, { view: 'archived', q, stage: '', ...s }).length : 0;
  return <div className="page leads" ref={top}>
    <Head title="People" sub={<>Everyone who asked for something, and what comes next for each.{load === 'ready' && <span className={list.length === inView.length ? 'sr' : undefined}> {list.length === inView.length ? list.length : `${list.length} of ${inView.length}`} {NOUN[view]?.[inView.length === 1 ? 0 : 1] ?? (inView.length === 1 ? 'lead' : 'leads')}{list.length !== inView.length && ' shown'}.</span>}</>}>{view === 'found' && me.workspace.role === 'owner' && found.length > 0 && <button className="btn" onClick={() => { save('/leads/export.csv', 'leads.csv').catch((e) => say(said(e), true)); }}><Download aria-hidden className="i" />Download</button>}{view === 'found' ? agent && <a className="btn main" href={href('finder')}><Telescope aria-hidden className="i" />Find leads</a> : <button className="btn main phone" onClick={() => open('add')}><Plus aria-hidden className="i" />New enquiry</button>}</Head>
    <nav className="tabs" aria-label="Lists">{VIEWS.map(([id, label]) => <button key={id} aria-pressed={view === id} onClick={() => { setView(id); setPage(0); setChosen([]); setF({ owner: '', origin: '', stage: '' }); }}>{label}{load === 'ready' && <span className="n">{all.filter((l) => l.views.includes(id)).length}</span>}</button>)}</nav>
    <div className="tools">
      <div className="find"><Search aria-hidden className="i" /><input type="search" aria-label="Find a person, place or phone number" placeholder="Name, place or phone" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} /></div>
      {view !== 'found' && select('Stage', f.stage, (stage) => change({ stage }), options((l) => l.stage), 'Any stage')}{view !== 'found' && select('Assigned to', f.owner, (owner) => change({ owner }), options((l) => l.owner), 'Assigned to anyone')}{select('Where it came from', f.origin, (origin) => change({ origin }), options(originOf), 'Any source')}
      {view === 'found' ? <Order of={order} /> : <label className="sorter">Sort by<select value={s.sort} onChange={(e) => { setS({ sort: e.target.value as Sort, desc: false }); setPage(0); }}>{SORTS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>}
      {view !== 'found' && <Seg label="Show as" value={look} set={(x) => { setLook(x); localStorage.setItem(LOOK, x); }} options={LOOKS} />}
      {filtered && <button className="btn quiet" onClick={reset}><X aria-hidden className="i" />Clear</button>}
    </div>
    <Ready what="leads" shape={view === 'found' ? 'rows' : look === 'list' ? 'table' : 'cards'}>
      {offline && <p className="note stop" role="alert">Found leads could not be read just now. <button className="link" onClick={loadFound}>Try again</button></p>}
      {closed > 0 && <p className="note">{closed} closed {closed === 1 ? 'enquiry matches' : 'enquiries match'} too. <button className="link" onClick={() => { setView('archived'); setF({ owner: '', origin: '', stage: '' }); setPage(0); }}>Show {closed === 1 ? 'it' : 'them'}</button></p>}
      {view === 'found' && !leads && !offline ? <Bones what="opportunities" /> : !list.length ? <Empty title={filtered ? 'Nobody matches' : view === 'found' ? (searches?.runs.length ? emptyText(searches.runs)[0] : 'No opportunities yet') : !all.length ? 'No leads yet' : 'Nobody here'} action={!filtered && view === 'found' ? agent && <a className="btn main" href={href('finder')}>Find leads</a> : !filtered && !all.length ? <button className="btn main" onClick={() => open('add')}>Add the first enquiry</button> : filtered || view !== 'all' ? <button className="btn" onClick={() => { reset(); setView('all'); }}>Show all leads</button> : undefined}>{q ? `Nothing in ${name} contains “${q}”${f.stage || f.owner || f.origin ? ' with these choices' : ''}.` : filtered ? 'No lead fits these choices.' : view === 'found' ? (searches?.runs.length ? emptyText(searches.runs)[1] : 'Say what you do and where. The best paying ones come first.') : !all.length ? 'Enquiries you add and people that searches find appear here together.' : view === 'partners' ? 'Add the people who send you customers in Settings.' : 'This list is empty.'}</Empty> : <>
        {picked.length > 0 && <div className="bulk" role="region" aria-label="Chosen leads"><strong>{picked.length} chosen</strong>{picked.length < can.length && canHere.every((l) => chosen.includes(l.id)) && <button className="btn quiet" onClick={() => setChosen(can.map((l) => l.id))}>Choose all {can.length} that match</button>}
          {give.length > 0 && <><label>Give to<select value={to} onChange={(e) => setTo(e.target.value)}><option value="">Choose a person</option>{TEAM.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
            <button className="btn main" disabled={!to} onClick={assign}>Give {give.length} {give.length === 1 ? 'enquiry' : 'enquiries'}</button></>}
          {copies.length > 0 && <button className="btn" onClick={copy}><Copy aria-hidden className="i" />Copy {copies.length} {copies.length === 1 ? 'contact' : 'contacts'}</button>}<button className="btn quiet" onClick={() => setChosen([])}>Cancel</button></div>}
        {view === 'found' ? <Opportunities key={`${q}|${f.origin}|${f.stage}`} order={order[0]} leads={found.filter((l) => list.some((x) => x.id === l.id))} kept="l:opps" label="opportunities" /> : <>{look === 'cards' ? <ul className="pgrid" aria-label={`${name} leads, ${list.length}`}>{shown.map((l) => <li key={l.id} className={l.open ? '' : 'still'} onClick={(e) => { if (l.open && !(e.target as HTMLElement).closest('a')) go('record', l.open); }}>
          <Avatar name={l.name} /><strong className={isFound(l) ? 'realname' : ''}>{l.open ? <a href={href('record', l.open)}>{l.name}</a> : l.name}</strong><span className="ev">{[l.title, l.place].filter(Boolean).join(', ')}</span>{l.row?.event ? <span className="stagep"><i className={`dot ${l.row.event.stage}`} aria-hidden />{l.stage}</span> : stage(l)}
          <p><b>Next:</b> {l.next}{l.row && <Flag row={l.row} />}</p>{state.drafts?.[l.id] && <span className="badge accent">Draft ready</span>}{(l.due || (l.owner && l.owner !== 'Nobody')) && <small className={`due ${l.when}`}>{[l.due && `Reminder ${due(l)}`, l.owner !== 'Nobody' && l.owner].filter(Boolean).join(' · ')}</small>}<Quick l={l} />
        </li>)}</ul> : <table className="grid"><caption className="sr">{name} leads, {list.length}</caption>
          <thead><tr><th scope="col" className="pickcell">{canHere.length > 0 && <label><input type="checkbox" aria-label="Choose everyone on this page" checked={canHere.every((l) => chosen.includes(l.id))} onChange={(e) => setChosen(e.target.checked ? [...new Set([...chosen, ...canHere.map((l) => l.id)])] : chosen.filter((x) => !canHere.some((l) => l.id === x)))} /></label>}</th>{head('name', 'Customer')}<th scope="col">Event</th>{head('day', 'Event date')}<th scope="col">Stage</th><th scope="col">What is next</th>{head('due', 'Reminder')}<th scope="col" className="num">Amount</th><th scope="col">Assigned to</th></tr></thead>
          <tbody>{shown.map((l) => <tr key={l.id} className={`${l.open ? '' : 'still'} ${chosen.includes(l.id) ? 'on' : ''}`} onClick={(e) => { if (l.open && !(e.target as HTMLElement).closest('a, label, button')) go('record', l.open); }}>
            <td className="pickcell">{open2(l) && <label><input type="checkbox" aria-label={`Choose ${l.name}`} checked={chosen.includes(l.id)} onChange={(e) => setChosen(e.target.checked ? [...chosen, l.id] : chosen.filter((x) => x !== l.id))} /></label>}</td>
            <th scope="row" className={isFound(l) ? 'realname' : ''}>{l.open ? <a href={href('record', l.open)}>{l.name}</a> : l.name}</th><td className="ev">{l.title}<small>{l.place}</small></td><td className="dt">{l.day ? short(l.day) : l.date || (isFound(l) ? '–' : '')}{l.days.length > 1 && <small>{l.days.length} days</small>}</td><td className="stg">{stage(l)}</td><td className="nx">{l.next}{l.when === 'late' && <span className="latetag">Late since {short(l.due)}</span>}{l.row && <Flag row={l.row} />}</td><td className={`due ${l.when}`}>{due(l)}</td><td className="num">{l.value}</td><td className="own">{l.owner === 'Nobody' ? <em>Nobody yet</em> : l.owner}<Quick l={l} /></td>
          </tr>)}</tbody></table>}
        <Pager page={at} pages={pages} set={turn} label="Pages of leads" /></>}</>}
    </Ready>
  </div>;
}
