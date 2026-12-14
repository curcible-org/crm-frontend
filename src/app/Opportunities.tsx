// Found leads, the best earning opportunities first. The same list is used in Leads, in Lead Finder and, shorter, on Today.
import { useEffect, useRef, useState } from 'react';
import { Ban } from 'lucide-react';
import { Pager } from './parts.tsx';
import { type FoundLead } from './found.ts';
import { ORDERS, age, eventOf, first, goodNew, nameOf, needOf, paidBy, pays, settle, sourceOf, toCheck, town, wantedOn, whyOf, type Order } from './reallead.ts';
import { useKept, useStore } from './store.tsx';

const PER_PAGE = 25;
/** One click each. Both can be taken back from the message at the bottom. */
export function Decide({ lead: l }: { lead: FoundLead }) {
  const { run, newKey, open, href, kept } = useStore(), [busy, setBusy] = useState(false), name = nameOf(l);
  if (l.status === 'taken') return l.event_id ? <a className="btn small" href={href('record', l.event_id)}>Open enquiry</a> : null;
  const go = async (type: 'takeLead' | 'dismissLead' | 'restoreLead', from: HTMLElement) => {
    const row = from.closest('tr, li'), near = row?.nextElementSibling ?? row?.previousElementSibling;
    setBusy(true);
    const r = await run(type === 'dismissLead' ? { type, key: newKey(), leadId: l.id, reason: '' } : { type, key: newKey(), leadId: l.id }, type === 'takeLead');
    setBusy(false);
    // The row goes away, so the keyboard moves to the next lead instead of back to the top.
    if (r.ok) setTimeout(() => { if (document.activeElement === document.body) (near?.isConnected ? near.querySelector<HTMLElement>('a') : document.querySelector<HTMLElement>('.stage h1'))?.focus(); }, 60);
    if (type === 'takeLead' && !r.ok) { kept.set(`${l.id}:take:found`, r.matches); open('take', undefined, l.id); } // somebody on file may be the same person, and only a person can tell
  };
  if (l.status === 'dismissed') return <button className="btn small" disabled={busy} onClick={(e) => void go('restoreLead', e.currentTarget)} aria-label={`Bring back ${name}`}>Bring back</button>;
  return <span className="decide">{!l.blocked && <button className="btn small main" disabled={busy} onClick={(e) => void go('takeLead', e.currentTarget)} aria-label={`Take ${name}`}>Take</button>}<button className="btn small" disabled={busy} onClick={(e) => void go('dismissLead', e.currentTarget)} aria-label={`Dismiss ${name}`}>Dismiss</button></span>;
}
const Pay = ({ l }: { l: FoundLead }) => <>{pays(l) || 'Not known'}{paidBy(l) && <small>{paidBy(l)}</small>}</>;

export function Opportunities({ leads, kept, label }: { leads: FoundLead[]; kept: string; label: string }) {
  const { href, go } = useStore(), [page, setPage] = useKept(`${kept}:page`, 0), [order, setOrder] = useKept<Order>(`${kept}:order`, 'best'), top = useRef<HTMLDivElement>(null);
  // While somebody is reading, the order stays and new leads wait behind a button.
  const [still, setStill] = useState<{ order: Order; ids: string[] }>({ order, ids: [] }), now = settle(leads, still.order === order ? still.ids : [], order), pages = Math.ceil(now.list.length / PER_PAGE), at = Math.min(page, Math.max(0, pages - 1));
  useEffect(() => { if (still.order !== order || !still.ids.length) setStill({ order, ids: now.list.map((l) => l.id) }); });
  const show = () => { setStill({ order, ids: settle(leads, [], order).list.map((l) => l.id) }); setPage(0); top.current?.scrollIntoView({ block: 'nearest' }); };
  return <div ref={top} className="opps">
    <div className="tools"><label className="sorter">Sort by<select value={order} onChange={(e) => { setOrder(e.target.value as Order); setPage(0); }}>{ORDERS.map(([id, text]) => <option key={id} value={id}>{text}</option>)}</select></label>
      <span role="status">{now.waiting > 0 && <button className="btn small" onClick={show}>Show {now.waiting} new {now.waiting === 1 ? 'lead' : 'leads'}</button>}</span></div>
    <table className="grid offers"><caption className="sr">{label}, {leads.length}</caption><thead><tr><th scope="col">What they need</th><th scope="col">Where</th><th scope="col">When</th><th scope="col">Pays</th><th scope="col">Fresh</th><th scope="col"><span className="sr">Decide</span></th></tr></thead>
      <tbody>{now.list.slice(at * PER_PAGE, (at + 1) * PER_PAGE).map((l) => { const to = l.status === 'taken' && l.event_id ? l.event_id : l.id; return <tr key={l.id} onClick={(e) => { if (!(e.target as HTMLElement).closest('a, button')) go('record', to); }}>
        <th scope="row"><a href={href('record', to)}>{eventOf(l)}: {nameOf(l)}</a><small>{whyOf(l)}</small>{l.blocked && <span className="flag bad"><Ban aria-hidden className="i" />Do not contact</span>}</th>
        <td className="ev">{town(l.location) || 'Not known'}{wantedOn(l) && <small className="whenlite">{wantedOn(l)}</small>}</td><td className={wantedOn(l) ? 'dt' : 'dt none'}>{wantedOn(l) || 'Not known'}</td><td className={pays(l) ? 'pay' : 'pay none'}><Pay l={l} /></td><td className="fresh">{age(l)}<small>{sourceOf(l)}</small></td><td className="act"><Decide lead={l} /></td></tr>; })}</tbody></table>
    <Pager page={at} pages={pages} set={(n) => { setPage(n); top.current?.scrollIntoView(); }} label={`Pages of ${label}`} />
  </div>;
}
/** The few best new ones, for Today. */
export function BestNew({ leads }: { leads: FoundLead[] }) {
  const { href } = useStore(), list = leads.filter((l) => toCheck(l) && !l.blocked && goodNew(l)).sort(first);
  return list.length ? <section><h2>New opportunities <span className="n">{list.length}</span></h2><ul className="best">{list.slice(0, 3).map((l) => <li key={l.id}><div><a href={href('record', l.id)}>{eventOf(l)}: {nameOf(l)}</a><p>{[town(l.location), wantedOn(l), pays(l) && `${pays(l)} (${paidBy(l).toLowerCase()})`, age(l)].filter(Boolean).join(', ')}</p><p className="hint">{whyOf(l) || needOf(l)}</p></div><Decide lead={l} /></li>)}</ul>
    {list.length > 3 && <a className="link" href={href('leads')}>See all {list.length}</a>}</section> : null;
}
