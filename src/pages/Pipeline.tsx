// Pipeline: how far each enquiry has got. A card moves because something happened, so every move asks for that fact.
import { useState } from 'react';
import { GripVertical } from 'lucide-react';
import { counted } from '../core/model.ts';
import { narrow, quietDays } from '../core/crm.ts';
import { formatCents, stored } from '../core/money.ts';
import { daysLeft, leadsFor, type Lead } from '../core/studio.ts';
import { Empty, Flag, Frame, Head, Ready, Seg, Tile, openFirst } from '../app/parts.tsx';
import { useKept, useStore, type FormId } from '../app/store.tsx';

const STAGES = [['New', 'Nobody has written back yet', 'asked'], ['Contacted', 'In touch, waiting on them', 'asked'], ['Replied', 'They answered, your turn', 'asked'], ['Quoted', 'They have a price', 'quoted'], ['Booked', 'Date and agreement confirmed', 'booked']] as const;
const FORM: Record<string, FormId> = { Replied: 'reply', Quoted: 'quote', Booked: 'book' };
/** Amounts added up for each currency, never across them. */
const sums = (list: Lead[]) => { const m = new Map<string, number>(); for (const l of list) { const v = stored(l.value); if (v) m.set(v.currency, (m.get(v.currency) ?? 0) + v.cents); } return [...m].sort().map(([c, n]) => `${c} ${formatCents(n)}`); };

export function Pipeline() {
  const { state, href, go, open, say, load } = useStore(), [as, setAs] = useKept<'board' | 'list'>('p:as', 'board'), [owner, setOwner] = useKept('p:owner', ''), [more, setMore] = useKept<Record<string, number>>('p:more', {}), [over, setOver] = useState(''), [held, setHeld] = useState<Lead | null>(null);
  const all = narrow(leadsFor(state).filter((l) => l.row?.event), { owner, origin: '', stage: '' }), owners = [...new Set(leadsFor(state).map((l) => l.owner).filter(Boolean))].sort();
  const move = (l: Lead, to: string) => {
    if (to === l.stage) return;
    if (l.stage === 'Booked') return say(`${l.name} is booked. Change or cancel the booking on the record.`, true);
    if (to === 'New') return say('An enquiry cannot become new again. What was recorded stays recorded.', true);
    if (to === 'Contacted') { go('record', l.id); return say('Write or call first. The stage changes when you record it.'); }
    if (l.owner === 'Nobody' && to !== 'Replied') { go('record', l.id); return say('Choose who looks after this first.', true); }
    open(FORM[to], l.row);
  };
  return <div className={`page pipeline ${as}`}>
    <Head title="Pipeline" sub={load === 'ready' ? counted(all.filter((l) => l.stage !== 'Booked').length, 'open enquiry', 'open enquiries') : ' '}>
      <label className="inline">Looked after by<select value={owner} onChange={(e) => setOwner(e.target.value)}><option value="">Anybody</option>{owners.map((o) => <option key={o}>{o}</option>)}</select></label>
      <Seg label="Layout" value={as} set={setAs} options={[['board', 'Board'], ['list', 'List']]} /></Head>
    <p className="lede">A card moves when something has happened. Choose a stage on the card{as === 'board' && <span className="drag">, or drag it,</span>} and we ask what was agreed.</p>
    <Ready what="the pipeline">{!all.length ? <Empty title="No enquiries here" action={owner ? <button className="btn" onClick={() => setOwner('')}>Show everybody’s</button> : <button className="btn main" onClick={() => open('add')}>New enquiry</button>}>{owner ? '' : 'Each enquiry becomes a card here, from the first message to the booking.'}</Empty> : <div className="lanes" tabIndex={as === 'board' ? 0 : undefined} role="group" aria-label="Stages">{STAGES.map(([stage, means, kind]) => {
      const list = all.filter((l) => l.stage === stage), n = more[stage] ?? 12, total = stage === 'Quoted' || stage === 'Booked' ? sums(list) : [];
      return <section key={stage} className={over === stage ? 'over' : ''} aria-label={stage} onDragOver={(e) => { e.preventDefault(); if (over !== stage) setOver(stage); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(''); }} onDrop={(e) => { e.preventDefault(); setOver(''); if (held) move(held, stage); setHeld(null); }}>
        <header><h2><Frame kind={kind} />{stage} <span className="n">{list.length}</span></h2><p>{means}</p>{total.length > 0 && <p className="sum">{total.join(' and ')}</p>}</header>
        <ul>{list.slice(0, n).map((l) => { const q = quietDays(state, l.row!.event!); return <li key={l.id} draggable={as === 'board' && stage !== 'Booked'} className={held?.id === l.id ? 'held' : ''} onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', l.id); setHeld(l); }} onDragEnd={() => { setHeld(null); setOver(''); }}>
          <a href={href('record', l.id)} draggable={false}><Tile day={l.day} note="No date" /><span className="what"><strong>{l.name}</strong><span>{l.title}</span>{l.value && <span className="amt">{l.value}</span>}</span></a>
          <p className="reason">{stage === 'Booked' ? `Shoot ${daysLeft(l.day!)}` : l.next}{stage !== 'Booked' && q > 6 && <span className={q > 20 ? 'cold' : ''}>No message for {q} days</span>}<Flag row={l.row!} /></p>
          <p className="foot"><span>{l.owner === 'Nobody' ? <em>Nobody yet</em> : l.owner}</span>{stage !== 'Booked' && <label><span className="sr">Move {l.name} to</span><select onKeyDown={openFirst} value="" onChange={(e) => move(l, e.target.value)}><option value="">Move</option>{STAGES.map(([x]) => x).filter((x) => x !== stage && x !== 'New').map((x) => <option key={x}>{x}</option>)}</select></label>}{stage !== 'Booked' && as === 'board' && <GripVertical aria-hidden className="i grip" />}</p>
        </li>; })}</ul>
        {list.length > n && <button className="btn quiet" onClick={() => setMore({ ...more, [stage]: n + 24 })}>Show more, {list.length - n} left</button>}
        {!list.length && <p className="hint">Nobody is at this stage.</p>}
      </section>;
    })}</div>}</Ready>
  </div>;
}
