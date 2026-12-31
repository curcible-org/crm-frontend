// Bookings: confirmed shoots in date order, who photographs them, and what is still not recorded.
import { shortDate } from '../core/model.ts';
import { roomOn } from '../core/capacity.ts';
import { partOf, stepsOf, ticked } from '../core/after.ts';
import { cash, owedText, unsure } from '../core/payments.ts';
import { TEAM, daysLeft, leadsFor, memberName } from '../core/studio.ts';
import { Empty, Head, Pager, Places, Ready, Tile, Warnings } from '../app/parts.tsx';
import { useKept, useStore } from '../app/store.tsx';

const PER_PAGE = 25;
export function Bookings() {
  const { state, href, go, open, load } = useStore(), [show, setShow] = useKept<'next' | 'deposit' | 'after' | 'finished'>('b:show', 'next'), [page, setPage] = useKept('b:page', 0), [by, setBy] = useKept('b:by', '');
  const every = leadsFor(state).filter((l) => l.turn === 'booked' && l.day && (!by || (state.bookings[l.id]?.by ?? 'you') === by)).sort((a, b) => a.day!.localeCompare(b.day!)), part = (p: string) => every.filter((l) => partOf(state, l.row!.event!) === p), all = part('next'), after = part('after'), finished = part('finished').reverse(), past = show === 'after' || show === 'finished', no = all.filter((l) => state.bookings[l.id]?.deposit !== 'received'), list = { next: all, deposit: no, after, finished }[show], pages = Math.ceil(list.length / PER_PAGE), at = Math.min(page, Math.max(0, pages - 1));
  const nextOf = (id: string) => { if (!state.bookings[id]?.done) return 'Did this job happen?'; const x = stepsOf(state, id).find((y) => !ticked(state, id, y)); return x ? <>{x.text}<small>{shortDate(x.due)}</small></> : 'Every step is done'; };
  return <><Warnings /><div className="page bookings">
    <Head title="Booked jobs" sub={load === 'ready' ? (all[0] ? `Next job ${daysLeft(all[0].day!)}` : 'No upcoming jobs') : ' '}>
      <label className="inline"><span className="sr">Who does it</span><select value={by} onChange={(e) => { setBy(e.target.value); setPage(0); }}><option value="">Anybody</option>{TEAM.filter((m) => m.shoots).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label></Head>
    <nav className="tabs" aria-label="Show">{([['next', 'Upcoming', all], ['deposit', 'No deposit', no], ['after', 'After the job', after], ['finished', 'Finished', finished]] as const).map(([id, name, of]) => <button key={id} aria-pressed={show === id} onClick={() => { setShow(id); setPage(0); }}>{name}<span className="n">{of.length}</span></button>)}</nav>
    <Ready what="bookings" shape="table">{!list.length ? <Empty title={{ next: 'No upcoming jobs', deposit: 'Every deposit is recorded', after: 'Nothing is open after a job', finished: 'No finished jobs yet' }[show]} action={by ? <button className="btn" onClick={() => setBy('')}>Show everybody’s</button> : undefined}>{show === 'next' && !by ? 'A booking appears here when you confirm one on a customer’s record.' : show === 'finished' && !by ? 'A job is finished when it is marked as done and every step is ticked.' : ''}</Empty> : <>
      <table className="grid book"><caption className="sr">Confirmed jobs in date order</caption><thead><tr><th scope="col">Day</th><th scope="col">Customer</th><th scope="col">Event</th><th scope="col">Who does it</th><th scope="col">{past ? 'Next step' : 'Confirmed by'}</th><th scope="col" className="num">Amount</th><th scope="col" className="num">Still owed</th></tr></thead>
        <tbody>{list.slice(at * PER_PAGE, (at + 1) * PER_PAGE).map((l) => { const b = state.bookings[l.id], m = state.money?.[l.id], room = roomOn(state, l.day!); return <tr key={l.id} onClick={(e) => { if (!(e.target as HTMLElement).closest('a, button')) go('record', l.id); }}>
          <td className="dy"><Tile day={l.day} /></td><th scope="row"><a href={href('record', l.id)}>{l.name}</a>{room.booked.length > 1 && <a className="daylink" href={href('calendar', l.day!)}><Places room={room} /></a>}</th><td className="ev">{l.title}<small>{l.place}{l.days.length > 1 && `, ${l.days.length} days from ${shortDate(l.days[0])}`}</small></td><td className="own">{memberName(b?.by)}</td><td className={past ? 'nxt' : 'evd'}>{past ? nextOf(l.id) : b?.evidence ?? 'Not recorded'}</td><td className="num">{b?.amount ?? 'Not recorded'}</td><td className="dep">{m ? <>{m.owed ? owedText(state, l.id, m, true) : 'Nothing'}{m.late > 0 && <small className="late">{cash(m.late, m.currency)} late</small>}{unsure(state, l.id) && <small>Deposit received, amount not entered</small>}{b?.deposit === 'received' ? unsure(state, l.id) && <button className="link" onClick={() => open('pay', undefined, undefined, undefined, { id: l.id })} aria-label={`Add the deposit amount from ${l.name}`}>Add the deposit amount</button> : !past && <button className="link" onClick={() => open('pay', undefined, undefined, undefined, { id: l.id })} aria-label={`Record deposit from ${l.name}`}>Record deposit</button>}</> : 'Not recorded'}</td></tr>; })}</tbody></table>
      <Pager page={at} pages={pages} set={setPage} label="Pages of bookings" /></>}
    </Ready>
  </div></>;
}
