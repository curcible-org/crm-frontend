// Reports: counts of the records in this app. Each number opens the records behind it. Nothing is estimated and currencies are never added together.
import { counted } from '../core/model.ts';
import { formatCents } from '../core/money.ts';
import { report } from '../core/crm.ts';
import { leadsFor, ownerOf } from '../core/studio.ts';
import { cash, fromDeleted, received, unsure, withDeleted, type Period } from '../core/payments.ts';
import { Empty, Head, Ready, Seg, Stats, Sum } from '../app/parts.tsx';
import { useKept, useStore } from '../app/store.tsx';

/** Bars share one scale. 42px is kept free for the number beside the longest one. */
const pct = (n: number, of: number) => `calc((100% - 42px) * ${of ? n / of : 0})`;
const wait = (h: number) => (h < 1 ? 'an hour' : h < 36 ? `${Math.round(h)} ${Math.round(h) === 1 ? 'hour' : 'hours'}` : `${Math.round(h / 24)} days`);
export function Reports() {
  const { state, go, kept, load } = useStore(), [owner, setOwner] = useKept('r:owner', ''), [origin, setOrigin] = useKept('r:origin', ''), r = report(state, { owner, origin }), all = report(state, { owner: '', origin: '' });
  const [period, setPeriod] = useKept<Period>('r:period', 'month'), ids = [...state.events.filter((e) => (!owner || ownerOf(state, e) === owner) && (!origin || e.origin === origin)), ...(owner ? [] : state.archive.filter((a) => !origin || (a.origin ?? 'Not recorded') === origin))].map((e) => e.id), gone = owner || origin ? [] : fromDeleted(state, period), came = withDeleted(received(state, ids, period), gone);
  const owners = [...new Set(leadsFor(state).map((l) => l.owner).filter(Boolean))].sort(), open = r.stages.reduce((a, [, n]) => a + n, 0), most = Math.max(1, ...r.rows.map((x) => x.asked)), tall = Math.max(1, ...r.stages.map(([, n]) => n)), lost = r.why.reduce((a, [, n]) => a + n, 0);
  const show = (f: object, view = 'enquiries') => { kept.set('l:view', view); kept.set('l:q', ''); kept.set('l:page', 0); kept.set('l:f', { owner, origin, stage: '', ...f }); go('leads'); };
  const asked = r.rows.reduce((a, x) => a + x.asked, 0), booked = r.rows.reduce((a, x) => a + x.booked, 0);
  const N = ({ n, label, onClick }: { n: number; label: string; onClick?: () => void }) => (n && onClick ? <button className="link" aria-label={`${n}, ${label}. Show them in Leads`} onClick={onClick}>{n}</button> : <>{n}</>);
  return <div className="page reports">
    <Head title="Reports" sub={load === 'ready' ? `${counted(open, 'enquiry or booking', 'enquiries and bookings')} now, ${lost} archived` : ' '} quiet>
      <label className="inline"><span className="sr">Source</span><select value={origin} onChange={(e) => setOrigin(e.target.value)}><option value="">Any source</option>{all.rows.map((x) => <option key={x.origin}>{x.origin}</option>)}</select></label>
      <label className="inline"><span className="sr">Assigned to</span><select value={owner} onChange={(e) => setOwner(e.target.value)}><option value="">Assigned to anyone</option>{owners.map((o) => <option key={o}>{o}</option>)}</select></label></Head>
    <Ready what="reports">{!open && !lost ? <Empty title="Nothing to count" action={owner || origin ? <button className="btn" onClick={() => { setOwner(''); setOrigin(''); }}>Show everything</button> : undefined}>{owner || origin ? 'No record fits these choices.' : 'Reports count your enquiries and bookings. Add the first enquiry to begin.'}</Empty> : <><Stats of={[
      { label: 'Enquiries', value: asked, note: lost ? `${lost} archived` : undefined },
      { label: 'Booked', value: `${asked ? Math.round((100 * booked) / asked) : 0}%`, note: `${booked} of ${asked}` },
      { label: 'Booked value', value: <Sum of={r.money.filter((m) => m.bookings).map((m) => [m.currency, formatCents(m.booked)])} />, note: r.noAmount > 0 ? `${r.noAmount} without an amount not counted` : undefined },
      { label: 'Open quotes', value: <Sum of={r.money.filter((m) => m.quotes).map((m) => [m.currency, formatCents(m.quoted)])} />, note: counted(r.money.reduce((a, m) => a + m.quotes, 0), 'quote', 'quotes') },
      { label: 'Usual first reply', value: r.reply.hours === null ? '–' : wait(r.reply.hours), note: `From ${r.reply.known} of ${r.reply.known + r.reply.none}` },
    ]} /><div className="sheets">
      <section className="wideone"><h2>Sources</h2><table className="plain"><thead><tr><th scope="col">Source</th><th scope="col">Enquiries</th><th scope="col" className="num">Quoted now</th><th scope="col" className="num">Booked</th><th scope="col" className="num">Archived</th></tr></thead>
        <tbody>{r.rows.map((x) => <tr key={x.origin} className={x.origin === 'Not recorded' ? 'unsure' : ''}><th scope="row">{x.origin}</th><td><span className="bar1"><i style={{ width: pct(x.asked, most) }} /><b><N n={x.asked} label={`${x.origin}, all enquiries`} onClick={x.closed ? undefined : () => show({ origin: x.origin })} /></b></span></td><td className="num"><N n={x.quoted} label={`${x.origin} with a quote`} onClick={() => show({ origin: x.origin, stage: 'Quoted' })} /></td><td className="num"><N n={x.booked} label={`${x.origin} booked`} onClick={() => show({ origin: x.origin, stage: 'Booked' })} /></td><td className="num">{x.closed}</td></tr>)}</tbody></table>
        {owner && <p className="hint">Archived enquiries are not included.</p>}</section>
      <section><h2>Stages</h2><ul className="steps5">{r.stages.map(([s, n]) => <li key={s}><span>{s}</span><span className="bar1"><i style={{ width: pct(n, tall) }} /><b><N n={n} label={s} onClick={() => show({ stage: s })} /></b></span></li>)}</ul></section>
      {state.money && <section><h2>Payments</h2><Seg label="Received in" value={period} set={setPeriod} options={[['month', 'This month'], ['year', 'This year'], ['all', 'All time']]} />{came.length ? <table className="plain paytable"><thead><tr><th scope="col">Currency</th><th scope="col" className="num">Received</th><th scope="col" className="num">Owed</th><th scope="col" className="num">Late</th></tr></thead><tbody>{came.map((m) => <tr key={m.currency}><th scope="row">{m.currency}</th><td className="num">{m.received < 0 ? '-' : ''}{formatCents(Math.abs(m.received))}</td><td className="num">{formatCents(m.owed)}</td><td className="num">{formatCents(m.late)}</td></tr>)}</tbody></table> : <p>No bookings or payments are recorded.</p>}{came.length > 0 && ids.some((id) => state.money?.[id]?.agreed != null && unsure(state, id)) && <p className="hint">Some deposits were received without an amount, so less may be owed.</p>}{gone.length > 0 && <p className="hint">From deleted customers: {gone.map((g) => `${g.cents < 0 ? '-' : ''}${cash(Math.abs(g.cents), g.currency)}`).join(', ')}, included in Received.</p>}</section>}
      <section><h2>Why enquiries closed</h2>{lost ? <ul className="steps5 why">{r.why.map(([w, n]) => <li key={w}><span>{w}</span><span className="bar1"><i style={{ width: pct(n, Math.max(...r.why.map(([, x]) => x))) }} /><b>{n}</b></span></li>)}</ul> : <p>None yet.</p>}{lost > 0 && <p><button className="link" onClick={() => { kept.set('l:f', { owner: '', origin: '', stage: '' }); show({ owner: '', origin: '' }, 'archived'); }}>Open Archived</button></p>}{lost > 0 && lost < 10 && <p className="hint">Based on only {lost}</p>}</section>
    </div></>}</Ready>
  </div>;
}
