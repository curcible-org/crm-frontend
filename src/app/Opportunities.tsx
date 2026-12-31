// Found leads, the best earning opportunities first. The same list is used in Leads, in Lead Finder and, shorter, on Today.
import { useEffect, useRef, useState } from 'react';
import { Ban } from 'lucide-react';
import { TODAY, addDays } from '../core/model.ts';
import { Pager } from './parts.tsx';
import { mark, type FoundLead } from './found.ts';
import { ORDERS, first, goodNew, nameOf, needOf, pays, seen, settle, sourceOf, toCheck, town, wantedOn, titleOf, againstOf, type Order as By } from './reallead.ts';
import { useKept, useStore } from './store.tsx';

const PER_PAGE = 25;
/** One click each. All can be taken back: from the message at the bottom, or with Bring back. `later` adds the button that sets it aside for a week. */
export function Decide({ lead: l, later }: { lead: FoundLead; later?: boolean }) {
  const { run, newKey, open, href, kept } = useStore(), [busy, setBusy] = useState(false), going = useRef(false), name = nameOf(l);
  if (l.status === 'taken') return l.event_id ? <a className="btn small" href={href('record', l.event_id)}>Open enquiry</a> : null;
  const go = async (type: 'takeLead' | 'dismissLead' | 'restoreLead' | 'deferLead', from: HTMLElement) => {
    if (going.current) return;
    going.current = true;
    const row = from.closest('tr, li'), near = row?.nextElementSibling ?? row?.previousElementSibling;
    setBusy(true);
    // The lead moves at once. If the server says no, it comes back and the message says why.
    const back = mark(l.id, type === 'takeLead' ? { status: 'taken' } : type === 'dismissLead' ? { status: 'dismissed' } : type === 'deferLead' ? { status: 'deferred', revisit_on: addDays(TODAY, 7) } : { status: 'new', revisit_on: null });
    // The row goes away, so the keyboard moves to the next lead instead of back to the top.
    setTimeout(() => { if (document.activeElement === document.body) (near?.isConnected ? near.querySelector<HTMLElement>('a') : document.querySelector<HTMLElement>('.stage h1'))?.focus(); }, 60);
    // The server wants a reason for putting a lead off. One press gives this one; the form on the lead's own page asks for a day and a reason.
    const r = await run(type === 'dismissLead' ? { type, key: newKey(), leadId: l.id, reason: '' } : type === 'deferLead' ? { type, key: newKey(), leadId: l.id, on: addDays(TODAY, 7), reason: 'Later' } : { type, key: newKey(), leadId: l.id }, type === 'takeLead');
    going.current = false; setBusy(false);
    if (!r.ok) back();
    if (type === 'takeLead' && !r.ok) { kept.set(`${l.id}:take:found`, r.matches); open('take', undefined, l.id); } // somebody on file may be the same person, and only a person can tell
  };
  if (l.status === 'dismissed' || (l.status === 'deferred' && !toCheck(l))) return <button className="btn small" disabled={busy} onClick={(e) => void go('restoreLead', e.currentTarget)} aria-label={`Bring back ${name}`}>Bring back</button>;
  return <span className="decide">{!l.blocked && <button className="btn small main" disabled={busy} onClick={(e) => void go('takeLead', e.currentTarget)} aria-label={`Take ${name}`}>Take</button>}{later && <button className="btn small" disabled={busy} onClick={(e) => void go('deferLead', e.currentTarget)} aria-label={`Later: ${name}`} title="Set aside for a week">Later</button>}<button className="btn small" disabled={busy} onClick={(e) => void go('dismissLead', e.currentTarget)} aria-label={`Not a fit: ${name}`}>Not a fit</button></span>;
}
/** Somebody who asked, or a business that never did. In words, so it does not depend on colour. */
const Need = ({ l }: { l: FoundLead }) => <b className={`need ${l.intent ?? ''}`} title={needOf(l)}>{l.intent === 'asked' ? 'Asked' : l.intent === 'likely' ? 'May need one' : l.intent === 'cold' ? 'Potential lead' : 'Not checked'}</b>;
/** So that two people in a studio don't both write to the same person. */
const Written = ({ l }: { l: FoundLead }) => (l.outreach_state ? <b className="need">{l.outreach_state === 'sent' ? 'Contacted. ' : 'Check if your email was sent. '}</b> : null);
/** An amount from the studio's own prices is marked, because the customer did not say it. */
const guessed = (l: FoundLead) => !!pays(l) && l.opportunity!.basis !== 'stated';
const Pay = ({ l }: { l: FoundLead }) => <>{pays(l) || <None />}{guessed(l) && <small>Estimate</small>}</>;
const None = () => <><span aria-hidden>–</span><span className="sr">Not known</span></>;

/** The order belongs to the page, so its box can stand beside the page's own filters. */
export const useOrder = (kept: string) => useKept<By>(`${kept}:order`, 'best');
/** Shared with the small cards on Find customers. */
export const Brief = ({ l }: { l: FoundLead }) => <p><Need l={l} /> {[pays(l) && `${guessed(l) ? 'About ' : ''}${pays(l)}`, town(l.location), wantedOn(l)].filter(Boolean).join(', ')}</p>;
export const Order = ({ of: [order, set] }: { of: [By, (o: By) => void] }) => <label className="sorter">Sort by<select value={order} onChange={(e) => set(e.target.value as By)}>{ORDERS.map(([id, text]) => <option key={id} value={id}>{text}</option>)}</select></label>;
export function Opportunities({ leads, kept, label, order }: { leads: FoundLead[]; kept: string; label: string; order: By }) {
  const { href, go } = useStore(), [page, setPage] = useKept(`${kept}:page`, 0), top = useRef<HTMLDivElement>(null);
  // While somebody is reading, the order stays and new leads wait behind a button.
  const [still, setStill] = useState<{ order: By; ids: string[] }>({ order, ids: [] }), now = settle(leads, still.order === order ? still.ids : [], order), pages = Math.ceil(now.list.length / PER_PAGE), at = Math.min(page, Math.max(0, pages - 1));
  useEffect(() => { if (still.order !== order || !still.ids.length) { if (still.order !== order) setPage(0); setStill({ order, ids: now.list.map((l) => l.id) }); } });
  const show = () => { setStill({ order, ids: settle(leads, [], order).list.map((l) => l.id) }); setPage(0); top.current?.scrollIntoView({ block: 'nearest' }); };
  return <div ref={top} className="opps">
    {/* It lies over the list, so the list does not move when a lead arrives. */}
    <div className="waiting" role="status">{now.waiting > 0 && <button className="btn small main" onClick={show}>Show {now.waiting} new {now.waiting === 1 ? 'lead' : 'leads'}</button>}</div>
    <table className="grid offers"><caption className="sr">{label}, {leads.length}</caption><thead><tr><th scope="col">Lead</th><th scope="col">Where</th><th scope="col">When</th><th scope="col">Pays</th><th scope="col">Posted</th><th scope="col"><span className="sr">Decide</span></th></tr></thead>
      <tbody>{now.list.slice(at * PER_PAGE, (at + 1) * PER_PAGE).map((l) => { const to = l.status === 'taken' && l.event_id ? l.event_id : l.id; return <tr key={l.id} onClick={(e) => { if (!(e.target as HTMLElement).closest('a, button')) go('record', to); }}>
        <th scope="row"><a href={href('record', to)}>{titleOf(l)}</a><small><Need l={l} /> <Written l={l} />{againstOf(l)}{againstOf(l) && '. '}<span className="placelite">{[town(l.location), wantedOn(l), seen(l), sourceOf(l)].filter(Boolean).join(', ')}</span></small>{l.blocked && <span className="flag bad"><Ban aria-hidden className="i" />Do not contact</span>}</th>
        <td className={town(l.location) || wantedOn(l) ? 'ev' : 'ev none'}>{town(l.location) || <None />}{wantedOn(l) && <small className="whenlite">{wantedOn(l)}</small>}</td><td className={wantedOn(l) ? 'dt' : 'dt none'}>{wantedOn(l) || <None />}</td><td className={pays(l) ? 'pay' : 'pay none'}><Pay l={l} /></td><td className="fresh">{seen(l)}<small>{sourceOf(l)}</small></td><td className="act"><Decide lead={l} /></td></tr>; })}</tbody></table>
    <Pager page={at} pages={pages} set={(n) => { setPage(n); top.current?.scrollIntoView(); }} label={`Pages of ${label}`} />
  </div>;
}
/** The few best new ones, for Today. */
export function BestNew({ leads }: { leads: FoundLead[] }) {
  const { href } = useStore(), list = leads.filter((l) => toCheck(l) && !l.blocked && goodNew(l)).sort(first);
  return list.length ? <section><h2>New opportunities <span className="n">{list.length}</span></h2><ul className="best">{list.slice(0, 3).map((l) => <li key={l.id}><div><a href={href('record', l.id)}>{titleOf(l)}</a><p><Need l={l} /> {[pays(l) && `${guessed(l) ? 'About ' : ''}${pays(l)}`, town(l.location), wantedOn(l), seen(l).toLowerCase()].filter(Boolean).join(', ')}</p>{againstOf(l) && <p className="hint">{againstOf(l)}</p>}</div><Decide lead={l} /></li>)}</ul>
    {list.length > 3 && <a className="link" href={href('leads')}>See all {list.length}</a>}</section> : null;
}
