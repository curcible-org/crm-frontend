// Reports: counts of the records in this app. Each number opens the records behind it. Nothing is estimated and currencies are never added together.
import { useEffect, useState } from 'react';
import { Banknote, CircleCheck, Clock, Inbox } from 'lucide-react';
import { TODAY, counted } from '../core/model.ts';
import { formatCents } from '../core/money.ts';
import { cameFrom, closedFrom, report } from '../core/crm.ts';
import { leadsFor, ownerOf } from '../core/studio.ts';
import { cash, fromDeleted, received, unsure, withDeleted, type Period } from '../core/payments.ts';
import { stepsIn, tally, type Did } from '../core/did.ts';
import { get } from '../app/api.ts';
import { count } from '../app/found.ts';
import { type System } from '../app/mail.tsx';
import { studioTime, useAgent, useMe } from '../app/session.ts';
import { Empty, Head, Ready, Seg } from '../app/parts.tsx';
import { useKept, useStore } from '../app/store.tsx';
import { Bones } from '../app/bones.tsx';

/** Bars share one scale. 42px is kept free for the number beside the longest one. */
const pct = (n: number, of: number) => `calc((100% - 42px) * ${of ? n / of : 0})`;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const wait = (h: number) => (h < 1 ? 'an hour' : h < 36 ? `${Math.round(h)} ${Math.round(h) === 1 ? 'hour' : 'hours'}` : `${Math.round(h / 24)} days`);
export function Reports() {
  const { state, go, kept, load, href } = useStore(), [owner, setOwner] = useKept('r:owner', ''), [origin, setOrigin] = useKept('r:origin', ''), r = report(state, { owner, origin }), all = report(state, { owner: '', origin: '' });
  const [period, setPeriod] = useKept<Period>('r:period', 'month'), ids = [...state.events.filter((e) => (!owner || ownerOf(state, e) === owner) && (!origin || cameFrom(e) === origin)), ...(owner ? [] : state.archive.filter((a) => !origin || closedFrom(a) === origin))].map((e) => e.id), gone = owner || origin ? [] : fromDeleted(state, period), came = withDeleted(received(state, ids, period), gone);
  const owners = [...new Set(leadsFor(state).map((l) => l.owner).filter(Boolean))].sort(), open = r.stages.reduce((a, [, n]) => a + n, 0), most = Math.max(1, ...r.rows.map((x) => x.asked)), tall = Math.max(1, ...r.stages.map(([, n]) => n)), lost = r.why.reduce((a, [, n]) => a + n, 0);
  // What Wayland did by itself this month, for the whole business. Only an owner is told what it cost.
  const w = useMe().workspace, agent = useAgent(), [did, setDid] = useState<{ list: Did[]; more: boolean } | null | false>(null), [sys, setSys] = useState<System | null>(null);
  useEffect(() => { let on = true; setDid(null); setSys(null);
    stepsIn(TODAY.slice(0, 7), (at) => studioTime(at).slice(0, 7), (before) => get(`/activity/app${before ? `?before=${encodeURIComponent(before)}` : ''}`)).then((x) => on && setDid(x), () => on && setDid(false));
    if (w.role === 'owner') get<System>('/system').then((x) => on && setSys(x), () => undefined);
    return () => { on = false; }; }, [w.id]);
  const asked = open + lost, booked = r.stages.find(([s]) => s === 'Booked')?.[1] ?? 0;
  const show = (f: object, view = 'enquiries') => { kept.set('l:view', view); kept.set('l:q', ''); kept.set('l:page', 0); kept.set('l:f', { owner, origin, stage: '', ...f }); go('leads'); };
  const N = ({ n, label, onClick }: { n: number; label: string; onClick?: () => void }) => (n && onClick ? <button className="link" aria-label={`${n}, ${label}. Show them in Leads`} onClick={onClick}>{n}</button> : <>{n}</>);
  return <div className="page reports">
    <Head title="Reports" sub={load === 'ready' ? `${counted(open, 'enquiry or booking', 'enquiries and bookings')} now, ${lost} archived` : ' '} quiet>
      <label className="inline"><span className="sr">Source</span><select value={origin} onChange={(e) => setOrigin(e.target.value)}><option value="">Any source</option>{all.rows.map((x) => <option key={x.origin}>{x.origin}</option>)}</select></label>
      <label className="inline"><span className="sr">Assigned to</span><select value={owner} onChange={(e) => setOwner(e.target.value)}><option value="">Assigned to anyone</option>{owners.map((o) => <option key={o}>{o}</option>)}</select></label></Head>
    <Ready what="reports" shape="reports">{!open && !lost ? <Empty title="Nothing to count" action={owner || origin ? <button className="btn" onClick={() => { setOwner(''); setOrigin(''); }}>Show everything</button> : undefined}>{owner || origin ? 'No record fits these choices.' : 'Reports count your enquiries and bookings. Add the first enquiry to begin.'}</Empty> : <><div className="kpis">
      <button className="kpi" aria-label={`${asked} enquiries. Show the open ones in People`} onClick={() => show({})}><span><Inbox aria-hidden className="i" />Enquiries</span><strong>{asked}</strong><small>{open} open now, {lost} archived</small></button>
      <div className="kpi"><span><Clock aria-hidden className="i" />First answer</span><strong>{r.reply.hours === null ? 'Not yet' : r.reply.hours < 1 ? 'Under an hour' : cap(wait(r.reply.hours))}</strong><small>{r.reply.hours === null ? 'No first answers are recorded yet' : `Half were answered within this time. From ${r.reply.known} of ${r.reply.known + r.reply.none} enquiries`}</small></div>
      <button className="kpi" aria-label={`${booked} booked jobs. Show them in People`} onClick={() => show({ stage: 'Booked' })}><span><CircleCheck aria-hidden className="i" />Booked jobs</span><strong>{booked}</strong><small>Of {counted(asked, 'enquiry', 'enquiries')}</small></button>
      <div className="kpi"><span><Banknote aria-hidden className="i" />Booked value</span><strong className={r.money.length > 1 ? 'more' : ''}>{r.money.length ? r.money.map((m) => <span key={m.currency}>{cash(m.booked, m.currency)}</span>) : 'None recorded'}</strong><small>{[...r.money.filter((m) => m.quotes).map((m) => `${cash(m.quoted, m.currency)} more in ${m.quotes} open ${m.quotes === 1 ? 'quote' : 'quotes'}`), r.noAmount > 0 && `${r.noAmount} ${r.noAmount === 1 ? 'booking has' : 'bookings have'} no amount`].filter(Boolean).join('. ') || 'No open quotes with an amount'}</small></div>
    </div><div className="sheets">
      <section className="wideone"><h2>Sources</h2><table className="plain"><thead><tr><th scope="col">Source</th><th scope="col">Enquiries</th><th scope="col" className="num">Quoted now</th><th scope="col" className="num">Booked</th><th scope="col" className="num">Archived</th></tr></thead>
        <tbody>{r.rows.map((x) => <tr key={x.origin} className={x.origin === 'Not recorded' ? 'unsure' : ''}><th scope="row">{x.origin}</th><td><span className="bar1"><i style={{ width: pct(x.asked, most) }} /><b><N n={x.asked} label={`${x.origin}, all enquiries`} onClick={x.closed ? undefined : () => show({ origin: x.origin })} /></b></span></td><td className="num"><N n={x.quoted} label={`${x.origin} with a quote`} onClick={() => show({ origin: x.origin, stage: 'Quoted' })} /></td><td className="num"><N n={x.booked} label={`${x.origin} booked`} onClick={() => show({ origin: x.origin, stage: 'Booked' })} /></td><td className="num">{x.closed}</td></tr>)}</tbody></table>
        {owner && <p className="hint">Archived enquiries are not included.</p>}</section>
      <section><h2>Stages</h2><ul className="steps5">{r.stages.map(([s, n]) => <li key={s}><span>{s}</span><span className="bar1"><i style={{ width: pct(n, tall) }} /><b><N n={n} label={s} onClick={() => show({ stage: s })} /></b></span></li>)}</ul></section>
      {state.money && <section><h2>Payments</h2><Seg label="Received in" value={period} set={setPeriod} options={[['month', 'This month'], ['year', 'This year'], ['all', 'All time']]} />{came.length ? <table className="plain paytable"><thead><tr><th scope="col">Currency</th><th scope="col" className="num">Received</th><th scope="col" className="num">Owed</th><th scope="col" className="num">Late</th></tr></thead><tbody>{came.map((m) => <tr key={m.currency}><th scope="row">{m.currency}</th><td className="num">{m.received < 0 ? '-' : ''}{formatCents(Math.abs(m.received))}</td><td className="num">{formatCents(m.owed)}</td><td className="num">{formatCents(m.late)}</td></tr>)}</tbody></table> : <p>No bookings or payments are recorded.</p>}{came.length > 0 && ids.some((id) => state.money?.[id]?.agreed != null && unsure(state, id)) && <p className="hint">Some deposits were received without an amount, so less may be owed.</p>}{gone.length > 0 && <p className="hint">From deleted customers: {gone.map((g) => `${g.cents < 0 ? '-' : ''}${cash(Math.abs(g.cents), g.currency)}`).join(', ')}, included in Received.</p>}</section>}
      <section><h2>Why enquiries closed</h2>{lost ? <ul className="steps5 why">{r.why.map(([w, n]) => <li key={w}><span>{w}</span><span className="bar1"><i style={{ width: pct(n, Math.max(...r.why.map(([, x]) => x))) }} /><b>{n}</b></span></li>)}</ul> : <p>None yet.</p>}{lost > 0 && <p><button className="link" onClick={() => { kept.set('l:f', { owner: '', origin: '', stage: '' }); show({ owner: '', origin: '' }, 'archived'); }}>Open Archived</button></p>}{lost > 0 && lost < 10 && <p className="hint">Based on only {lost}</p>}</section>
      <section><h2>What Wayland did</h2>{did === null ? <Bones shape="few" what="what Wayland did" /> : did === false ? <p>This could not be read now.</p> : did.list.length ? <dl className="plaindl">{tally(did.list).map((x) => <div key={x.many}><dt>{cap(x.many)}</dt><dd>{x.n}{did.more ? ' or more' : ''}</dd></div>)}</dl> : <p>Nothing this month yet.</p>}
        {sys && <dl className="plaindl"><div><dt>Credits for searches</dt><dd>{count(sys.credits.searches)}</dd></div><div><dt>Credits for the assistant and drafts</dt><dd>{count(sys.credits.assistant)}</dd></div></dl>}
        <p className="hint">This month, by itself, for the whole business. The choices at the top do not change it.</p>
        <p className="acts">{agent && <button className="link" onClick={() => { kept.set('chat:tab', 'did'); dispatchEvent(new Event('agent-open')); dispatchEvent(new Event('agent-did')); }}>See each step</button>}{w.role === 'owner' && <a className="link" href={href('settings', 'problems')}>Limits and costs</a>}</p></section>
    </div></>}</Ready>
  </div>;
}
