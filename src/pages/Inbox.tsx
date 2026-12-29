// Inbox: conversations, the one that is open, and what to do about it. Messages that fit nobody wait here for a person to place them.
import { useEffect, useRef } from 'react';
import { ArrowLeft, Plus, Search } from 'lucide-react';
import { eventDate } from '../core/model.ts';
import { labelOf, placed, type Row } from '../core/rules.ts';
import { inbox } from '../core/crm.ts';
import { rowFor, speaker, stamp, type Stray } from '../core/studio.ts';
import { ChannelIcon, Empty, Flag, Head, Ready, SameDay, Tile } from '../app/parts.tsx';
import { Field, FormError, useErrorFocus } from '../app/forms.tsx';
import { DOUBT, NextStep } from '../app/NextStep.tsx';
import { HeldOne, useHeld } from '../app/website.tsx';
import { BY, focusOn, hasDraft, useForm, useKept, useStore } from '../app/store.tsx';

type Show = 'answer' | 'drafts' | 'unplaced' | 'held' | 'all';
const when = (at: string) => stamp(at).replace('Today ', '');
export function Inbox() {
  const { state, route, href, kept, load, open: form } = useStore(), talks = inbox(state), web = useHeld(), doubt = web.held ?? [], [kind, setShow] = useKept<Show>('i:show', 'answer'), show: Show = state.strays.some((m) => m.id === route.id) ? 'unplaced' : doubt.some((h) => h.id === route.id) ? 'held' : kind, [q, setQ] = useKept('i:q', ''), [many, setMany] = useKept('i:many', 40);
  const drafts = talks.filter((t) => t.lead.row && hasDraft(kept, state, t.lead.row)), asked = talks.filter((t) => t.needs).reverse() /* who has waited longest comes first, as on Today */, tabs: [Show, string, number][] = [['answer', 'To answer', asked.length], ['drafts', 'Drafts', drafts.length], ['unplaced', 'Unmatched', state.strays.length], ['held', 'Held', doubt.length], ['all', 'All', talks.length]];
  const s = q.trim().toLowerCase(), hit = (...x: string[]) => !s || x.join(' ').toLowerCase().includes(s), list = (show === 'answer' ? asked : show === 'drafts' ? drafts : talks).filter((t) => hit(t.lead.name, t.lead.title, t.last.text)), strays = state.strays.filter((m) => hit(m.from, m.text)), waits = doubt.filter((h) => hit(h.name, h.kind, h.words)), other = show === 'unplaced' || show === 'held';
  // On a wide screen something is always open. On a phone the list comes first.
  const stray = show === 'unplaced' ? state.strays.find((m) => m.id === route.id) ?? (route.id ? undefined : strays[0]) : state.strays.find((m) => m.id === route.id), row = stray ? undefined : route.id ? rowFor(state, route.id) : other ? undefined : (list.find((t) => show === 'answer' && !t.lead.row?.blocked) ?? list[0])?.lead.row, held = doubt.find((h) => h.id === route.id) ?? (show === 'held' && !route.id ? waits[0] : undefined), openId = stray?.id ?? held?.id ?? row?.id;
  return <div className={`inbox ${route.id ? 'reading-one' : ''}`}>
    <section className="talks" aria-label="Conversations">
      <Head title="Inbox" sub={load === 'ready' ? `${asked.length} ${asked.length === 1 ? 'needs' : 'need'} an answer${state.strays.length ? `, ${state.strays.length} to match` : ''}` : ' '} quiet><button className="btn" onClick={() => form('message')}><Plus aria-hidden className="i" />Add a message</button></Head>
      <nav className="tabs" aria-label="Show">{tabs.map(([id, label, n]) => <button key={id} aria-pressed={show === id} onClick={() => { setShow(id); if (route.id) location.hash = href('inbox'); }}>{label}{n > 0 && <span className="n">{n}</span>}</button>)}</nav>
      <div className="find"><Search aria-hidden className="i" /><input type="search" aria-label="Find a conversation" placeholder="Name or words" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <Ready what="messages"><ul>
        {show === 'unplaced' ? strays.map((m) => <li key={m.id}><a href={href('inbox', m.id)} aria-current={openId === m.id ? 'true' : undefined}><span className="top"><strong>{m.from}</strong><time>{when(m.at)}</time></span><span className="bit">{m.text}</span><span className="meta"><ChannelIcon channel={m.channel} />Unmatched{m.doubt && ', sender not confirmed'}</span></a></li>)
          : show === 'held' ? waits.map((h) => <li key={h.id}><a href={href('inbox', h.id)} aria-current={openId === h.id ? 'true' : undefined}><span className="top"><strong>{h.name}</strong><time>{when(h.at)}</time></span><span className="bit">{h.words || h.kind}</span><span className="meta">Website form, held</span></a></li>)
          : list.slice(0, many).map((t) => <li key={t.id}><a href={href('inbox', t.id)} aria-current={openId === t.id ? 'true' : undefined} className={t.needs ? 'needs' : ''}><span className="top"><strong>{t.lead.name}</strong><time>{when(t.last.at)}</time></span><span className="bit">{t.last.from === 'studio' && `${speaker(t.last)}: `}{t.last.text}</span><span className="meta"><ChannelIcon channel={t.last.channel} />{t.last.doubt && 'Sender not confirmed, '}{t.lead.title}{drafts.includes(t) && <b>Draft</b>}{t.lead.row && <Flag row={t.lead.row} />}</span></a></li>)}
      </ul>{!other && list.length > many && <button className="btn quiet" onClick={() => setMany(many + 40)}>Show more, {list.length - many} left</button>}
        {show === 'held' && !web.held ? (web.failed ? <p>Could not read the held enquiries. <button className="link" onClick={() => void web.read()}>Try again</button></p> : <p role="status">Reading the held enquiries</p>) : (show === 'unplaced' ? strays : show === 'held' ? waits : list).length === 0 && <Empty title={q ? 'Nothing found' : { answer: 'Everyone has an answer', drafts: 'No unfinished drafts', unplaced: 'Every message is matched', held: 'Nothing is held', all: 'No conversations yet' }[show]} action={!q && !talks.length && !state.strays.length ? <button className="btn main" onClick={() => form('message')}>Add a message</button> : undefined}>{q ? `No conversation here contains “${q}”.` : { answer: 'Messages you add appear here until they are answered.', drafts: 'Words you change but do not send are kept here until you close the page.', unplaced: 'Messages from unknown numbers or addresses wait here.', held: 'Enquiries from your website that look unusual wait here for 30 days.', all: 'Copy in a message that a customer sent you, and answer it from here.' }[show]}</Empty>}</Ready>
    </section>
    {load === 'ready' && (stray ? <Place key={stray.id} m={stray} /> : held ? <HeldOne key={held.id} h={held} read={() => void web.read()} /> : row?.event ? <Open key={row.id} row={row} /> : <section className="thread"><Empty title={route.id ? 'This conversation is no longer here' : 'Choose a conversation'} action={route.id ? <a className="btn" href={href('inbox')}>Back to Inbox</a> : undefined} /></section>)}
  </div>;
}
function Open({ row }: { row: Row }) {
  const { state, href } = useStore(), talk = state.threads[row.id] ?? [], box = useRef<HTMLOListElement>(null);
  useEffect(() => { const b = box.current; if (b) b.scrollTop = b.scrollHeight; }, [talk.length]);
  return <>
    <section className="thread" aria-label={`Conversation with ${row.who}`}>
      <header><a className="btn icon backbtn" href={href('inbox')} aria-label="Back to Inbox"><ArrowLeft aria-hidden className="i" /></a><Tile day={row.day} note={row.date} /><div><h2 tabIndex={-1}>{row.who}</h2><p>{placed(row.title, row.place)}</p></div><a className="btn" href={href('record', row.id)}>Open record</a></header>
      <ol ref={box} tabIndex={0} aria-label="Messages">{talk.map((m, i) => <li key={i} className={m.from}><p className="by">{m.from === 'customer' ? (row.event!.contactId ? row.who.split(' ')[0] : 'They') : speaker(m)}, {stamp(m.at)}, by {BY[m.channel].toLowerCase()}{m.via && `, from ${m.via}`}{m.doubt && ', sender not confirmed'}</p><p>{m.text}</p>{m.doubt && <small className="hint">{DOUBT}</small>}</li>)}</ol>
    </section>
    <aside className="reply" aria-label="What to do"><SameDay row={row} /><NextStep row={row} /></aside>
  </>;
}
/** Someone wrote from a number or address we do not know. A person decides who it is. Nothing is guessed. */
function Place({ m }: { m: Stray }) {
  const { state, href, run, newKey, kept, open } = useStore(), away = async () => { if ((await run({ type: 'discard', key: newKey(), strayId: m.id })).ok) { location.hash = href('inbox'); focusOn('h1'); } }, p = `stray:${m.id}:`, f = useForm(p, (id) => { location.hash = href('inbox', id); focusOn('.next h2'); }), ref = useErrorFocus(f.errors), [who, setWho] = useKept(`${p}who`, ''), [q, setQ] = useKept(`${p}q`, '');
  const live = state.events, maybe = live.filter((e) => m.maybe.includes(e.id)), s = q.trim().toLowerCase(), found = s.length > 1 ? live.filter((e) => !m.maybe.includes(e.id) && `${labelOf(state, e)} ${e.title}`.toLowerCase().includes(s)).slice(0, 6) : [];
  const choice = (e: (typeof live)[number]) => <label key={e.id}><input type="radio" name="who" checked={who === e.id} onChange={() => setWho(e.id)} aria-invalid={f.errors?.eventId ? true : undefined} /><span><strong>{labelOf(state, e)}</strong> {e.title}, {eventDate(e)}{e.stage === 'booked' && ', booked'}</span></label>;
  return <>
    <section className="thread" aria-label={`Message from ${m.from}`}><header><a className="btn icon backbtn" href={href('inbox')} aria-label="Back to Inbox"><ArrowLeft aria-hidden className="i" /></a><div><h2 tabIndex={-1}>{m.from}</h2><p>Nobody on file has this {m.channel === 'email' ? 'address' : 'number'}</p></div></header>
      <ol aria-label="Messages"><li className="customer"><p className="by">{m.from}, {stamp(m.at)}, by {BY[m.channel].toLowerCase()}{m.doubt && ', sender not confirmed'}</p><p>{m.text}</p></li></ol>{m.doubt && <p className="hint">{DOUBT}</p>}</section>
    <aside className="reply" aria-label="What to do"><section className="next" data-form="place"><h2 tabIndex={-1}>Who is this from?</h2><p className="why">The customer’s own contact details do not change.</p>
      <form ref={ref} noValidate onSubmit={(x) => { x.preventDefault(); void f.send({ type: 'settle', key: f.key, strayId: m.id, eventId: who }); }}>
        <FormError text={f.errors?.form ?? f.errors?.eventId} />
        {maybe.length > 0 && <fieldset className="when"><legend>It mentions something about</legend>{maybe.map(choice)}</fieldset>}
        <Field label={maybe.length ? 'Or find someone else' : 'Find the customer'}>{(x) => <input {...x} type="search" placeholder="Name or event" value={q} onChange={(v) => setQ(v.target.value)} />}</Field>
        {found.length > 0 && <fieldset className="when"><legend className="sr">Found</legend>{found.map(choice)}</fieldset>}
        <p className="acts"><button className="btn main" type="submit" disabled={f.busy}>Add to this customer</button></p>
      </form>
      <p className="acts sec"><button className="btn" onClick={() => { kept.set('add:via', m.channel); kept.set('add:address', m.from); kept.set('add:words', m.text); kept.set('add:stray', m.id); kept.set('add:doubt', m.doubt ? 'yes' : ''); open('add'); }}>New enquiry from this</button><button className="btn" onClick={away}>Not a customer</button></p></section></aside>
  </>;
}
