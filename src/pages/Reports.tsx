// Reports: counts of the records in this app. Each number opens the records behind it. Nothing is estimated and currencies are never added together.
import { formatCents } from '../core/money.ts';
import { report } from '../core/crm.ts';
import { leadsFor } from '../core/studio.ts';
import { Empty, Head, Ready } from '../app/parts.tsx';
import { useKept, useStore } from '../app/store.tsx';

/** Bars share one scale. 42px is kept free for the number beside the longest one. */
const pct = (n: number, of: number) => `calc((100% - 42px) * ${of ? n / of : 0})`;
const wait = (h: number) => (h < 1 ? 'an hour' : h < 36 ? `${Math.round(h)} ${Math.round(h) === 1 ? 'hour' : 'hours'}` : `${Math.round(h / 24)} days`);
export function Reports() {
  const { state, go, kept, load } = useStore(), [owner, setOwner] = useKept('r:owner', ''), [origin, setOrigin] = useKept('r:origin', ''), r = report(state, { owner, origin }), all = report(state, { owner: '', origin: '' });
  const owners = [...new Set(leadsFor(state).map((l) => l.owner).filter(Boolean))].sort(), open = r.stages.reduce((a, [, n]) => a + n, 0), most = Math.max(1, ...r.rows.map((x) => x.asked)), tall = Math.max(1, ...r.stages.map(([, n]) => n)), lost = r.why.reduce((a, [, n]) => a + n, 0);
  const show = (f: object, view = 'enquiries') => { kept.set('l:view', view); kept.set('l:q', ''); kept.set('l:page', 0); kept.set('l:f', { owner, origin, stage: '', ...f }); go('leads'); };
  const N = ({ n, label, onClick }: { n: number; label: string; onClick?: () => void }) => (n && onClick ? <button className="link" aria-label={`${n}, ${label}. Show them in Leads`} onClick={onClick}>{n}</button> : <>{n}</>);
  return <div className="page reports">
    <Head title="Reports" sub={load === 'ready' ? `${open} enquiries and bookings now, ${lost} archived` : ' '}>
      <label className="inline">Source<select value={origin} onChange={(e) => setOrigin(e.target.value)}><option value="">Any source</option>{all.rows.map((x) => <option key={x.origin}>{x.origin}</option>)}</select></label>
      <label className="inline">Looked after by<select value={owner} onChange={(e) => setOwner(e.target.value)}><option value="">Anybody</option>{owners.map((o) => <option key={o}>{o}</option>)}</select></label></Head>
    <Ready what="reports">{!open && !lost ? <Empty title="Nothing to count" action={owner || origin ? <button className="btn" onClick={() => { setOwner(''); setOrigin(''); }}>Show everything</button> : undefined}>{owner || origin ? 'No record fits these choices.' : 'Reports count your enquiries and bookings. Add the first enquiry to begin.'}</Empty> : <div className="sheets">
      <section className="wideone"><h2>Where enquiries come from</h2><table className="plain"><thead><tr><th scope="col">Source</th><th scope="col">Enquiries</th><th scope="col" className="num">With a quote now</th><th scope="col" className="num">Booked</th><th scope="col" className="num">Archived</th></tr></thead>
        <tbody>{r.rows.map((x) => <tr key={x.origin} className={x.origin === 'Not recorded' ? 'unsure' : ''}><th scope="row">{x.origin}</th><td><span className="bar1"><i style={{ width: pct(x.asked, most) }} /><b><N n={x.asked} label={`${x.origin}, all enquiries`} onClick={x.closed ? undefined : () => show({ origin: x.origin })} /></b></span></td><td className="num"><N n={x.quoted} label={`${x.origin} with a quote`} onClick={() => show({ origin: x.origin, stage: 'Quoted' })} /></td><td className="num"><N n={x.booked} label={`${x.origin} booked`} onClick={() => show({ origin: x.origin, stage: 'Booked' })} /></td><td className="num">{x.closed}</td></tr>)}</tbody></table>
        {owner && <p className="hint">Archived enquiries do not keep who looked after them, so they are left out.</p>}</section>
      <section><h2>How far they have got</h2><ul className="steps5">{r.stages.map(([s, n]) => <li key={s}><span>{s}</span><span className="bar1"><i style={{ width: pct(n, tall) }} /><b><N n={n} label={s} onClick={() => show({ stage: s })} /></b></span></li>)}</ul></section>
      <section><h2>Money agreed</h2>{r.money.length ? <dl className="cash">{r.money.map((m) => <div key={m.currency}><dt>{m.currency}</dt><dd><strong>{formatCents(m.booked)}</strong> from {m.bookings} {m.bookings === 1 ? 'booking' : 'bookings'}<small>{formatCents(m.quoted)} more in {m.quotes} open {m.quotes === 1 ? 'quote' : 'quotes'}</small></dd></div>)}</dl> : <p>No amounts are recorded.</p>}{r.noAmount > 0 && <p className="hint">{r.noAmount} {r.noAmount === 1 ? 'booking has' : 'bookings have'} no amount and are not counted.</p>}<p className="hint">Agreed amounts, not payments received. Currencies are never added together.</p></section>
      <section><h2>How long people wait for a first answer</h2>{r.reply.hours === null ? <p>No first answers are recorded yet.</p> : <p className="bigno">Half were answered {r.reply.hours < 1 ? 'in under' : 'within'} <strong>{wait(r.reply.hours)}</strong></p>}<p className="hint">From {r.reply.known} {r.reply.known === 1 ? 'enquiry' : 'enquiries'} with a recorded answer. {r.reply.none} {r.reply.none === 1 ? 'has' : 'have'} none on record.</p></section>
      <section><h2>Why enquiries ended</h2>{lost ? <ul className="steps5 why">{r.why.map(([w, n]) => <li key={w}><span>{w}</span><span className="bar1"><i style={{ width: pct(n, Math.max(...r.why.map(([, x]) => x))) }} /><b>{n}</b></span></li>)}</ul> : <p>Nothing has been archived.</p>}{lost > 0 && <p><button className="link" onClick={() => { kept.set('l:f', { owner: '', origin: '', stage: '' }); show({ owner: '', origin: '' }, 'archived'); }}>Open Archived</button></p>}{lost > 0 && lost < 10 && <p className="hint">Only {lost} so far. Too few to see a pattern.</p>}</section>
    </div>}</Ready>
  </div>;
}
