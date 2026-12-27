import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowUp, Check, ChevronDown, CircleAlert, Copy, ExternalLink, Globe, LoaderCircle, Mail, Minus, PenLine, Phone, Search, SquarePen, Star, User, X, type LucideIcon } from 'lucide-react';
import { labelOf } from '../core/rules.ts';
import { contactBasis } from './basis.ts';
import { Mark, Seg } from './parts.tsx';
import { freshLeads, loadFound, useFound } from './found.ts';
import { useMe } from './session.ts';
import { useKept, useStore } from './store.tsx';
import { sourceName, ask, begin, clients, decline, edit, full, loadChat, over, restart, service, useLeadChat, words, type FoundLead, type Item, type Run, type Search as Wanted } from './leadchat.ts';
import { saidIt, town, web } from './reallead.ts';

export const TIPS: [string, LucideIcon][] = [['What needs me today?', Star], ['Which leads should I call first?', Phone], ['Draft a message to my top lead', PenLine], ['Find new clients for me', Search]];
const STEPS: [string, string][] = [['load_profile', 'Read your profile'], ['planner', 'Plan the searches'], ['collect', 'Search each source'], ['enrich', 'Look for email addresses'], ['dedupe', 'Remove repeats'], ['score', 'Score each lead']];

const strength = (n: number) => (n >= 0.7 ? ['strong', 'Strong match'] : n >= 0.5 ? ['fair', 'Possible match'] : ['low', 'Weak match']);
function LeadCard({ l, busy }: { l: FoundLead; busy: boolean }) {
  const [more, setMore] = useState(false), o = l.opportunity, score = o?.score ?? l.score, of = o ? 100 : 10, [level, meaning] = strength(score / of), phone = l.phone?.replace(/[^\d+]/g, ''), post = web(l.source_ref);
  const [name, ...rest] = l.name.split(' | '), links = ([[web(l.website), 'Website', Globe], [web(l.social_url), 'Profile', User], [post === l.social_url ? null : post, 'Original post', ExternalLink]] as const).filter(([u]) => u);
  return <li className={`lead1 ${more ? 'full' : ''}`}>
    <span className={`leadscore ${level}`} title={`${meaning}, ${score} out of ${of}`}><b aria-hidden>{score}</b><span className="sr">Score {score} of {of}</span></span>
    <div className="leadwho"><h3>{name}</h3><small>{[l.matched_service && service(l.matched_service), town(l.location)].filter(Boolean).join(' in ')}</small></div>
    <button className="leadmore" aria-expanded={more} aria-label={`${more ? 'Less' : 'More'} about ${name}`} onClick={() => setMore(!more)}><ChevronDown aria-hidden className="i" /></button>
    <div className={`need ${l.intent ?? 'unknown'}`}><strong>{l.intent === 'asked' ? 'Asked for this' : l.intent === 'likely' ? 'May need this' : l.intent === 'cold' ? 'Hasn’t asked' : 'Not checked'}</strong>{l.proof && saidIt(l) && !l.name.includes(l.proof) && <q>{l.proof}</q>}</div>
    {l.reason && <p>{l.reason}</p>}
    {more && <dl>{rest.length > 0 && <div><dt>Company</dt><dd>{rest.join(', ')}</dd></div>}{l.location && <div><dt>Address</dt><dd>{l.location}</dd></div>}{l.email && <div><dt>Email</dt><dd>{l.email}</dd></div>}<div><dt>Match</dt><dd>{meaning}, {score} out of {of}</dd></div><div><dt>Found on</dt><dd>{sourceName(l.source)}</dd></div></dl>}
    <div className="ways">{!l.blocked && phone && <a href={`tel:${phone}`}><Phone aria-hidden className="i" />{l.phone}</a>}{!l.blocked && l.email && <a href={`mailto:${encodeURIComponent(l.email)}`} title={l.email}><Mail aria-hidden className="i" />Email</a>}{!l.blocked && <button disabled={busy} onClick={() => ask(`Draft a message to ${name}`)}><PenLine aria-hidden className="i" />Draft</button>}<a href={`#/record/${l.event_id ?? l.id}`}><User aria-hidden className="i" />Open</a>{links.map(([u, t, I]) => <a key={t} className="only" href={u!} title={t} aria-label={`${t} of ${name}`} target="_blank" rel="noopener noreferrer"><I aria-hidden className="i" /></a>)}</div></li>;
}
function LeadCards({ leads, busy }: { leads: FoundLead[]; busy: boolean }) {
  const [all, setAll] = useState(leads.length <= 5);
  return <><ol className="leadlist">{(all ? leads : leads.slice(0, 4)).map((l) => <LeadCard key={l.id} l={l} busy={busy} />)}</ol>{!all && <button className="btn small" onClick={() => setAll(true)}>Show all {leads.length}</button>}</>;
}
/** Leads an answer is about. After a reload they come from the list of leads, as they are now. */
function Shown({ x, busy }: { x: Extract<Item, { kind: 'bot' }>; busy: boolean }) {
  const { leads } = useFound(), list = x.leads?.length ? x.leads.map((l) => leads?.find((y) => y.id === l.id) ?? l) : (x.show ?? []).flatMap((id) => leads?.find((l) => l.id === id) ?? []);
  return list.length ? <LeadCards leads={list} busy={busy} /> : null;
}
function Draft({ text, to }: { text: string; to?: string | null }) {
  const [state, set] = useState(''), box = useRef<HTMLParagraphElement>(null), { state: studio, offline: cut, fresh, say } = useStore(), { leads, offline: unread } = useFound();
  // A draft for somebody is shown only while they are found and may be written to.
  const stands = (s: typeof studio, list: typeof leads) => {
    if (!to) return true;
    const lead = list?.find((l) => l.id === to);
    if (lead && lead.blocked !== false) return false;
    const id = lead ? lead.event_id : to; // a lead that was taken goes by its record
    return id ? s.events.some((e) => e.id === id) && contactBasis(s, id) !== null : !!lead;
  };
  const barred = !!to && (cut || unread || !stands(studio, leads));
  // Asked of the server again, because the page may be behind.
  const sure = async () => { if (!to) return true; const now = await fresh(); return !!now && stands(now, await freshLeads()); };
  useEffect(() => { if (!state) return; const t = setTimeout(() => set(''), 2500); return () => clearTimeout(t); }, [state]);
  const copy = async () => {
    set('');
    if (!(await sure())) return say('Nothing was copied. It could not be confirmed that they may be contacted.', true);
    let hand = false; try { await navigator.clipboard.writeText(text); } catch { hand = true; }
    if (!(await sure())) return say(hand ? 'Nothing was copied.' : 'This changed while copying. Do not send what was copied.', true);
    if (hand && box.current) getSelection()?.selectAllChildren(box.current);
    set(hand ? 'Press Ctrl+C or ⌘C' : 'Copied');
  };
  if (barred) return <p className="problem"><CircleAlert aria-hidden className="i" />This draft is withheld: it can't be confirmed that they may be contacted.</p>;
  return <section className="draft" aria-label="Drafted message"><header><span><PenLine aria-hidden className="i" />Draft, not sent</span><button className="btn small" onClick={copy}>{state === 'Copied' ? <Check aria-hidden className="i" /> : <Copy aria-hidden className="i" />}<span role="status">{state || 'Copy'}</span></button></header><p ref={box}>{text}</p></section>;
}
/** Links to the customers an answer is about. */
function Opens({ ids }: { ids: string[] }) {
  const { state, href } = useStore(), { leads } = useFound();
  const list = [...new Set(ids)].flatMap((id) => { const e = state.events.find((x) => x.id === id), name = e ? labelOf(state, e) : state.archive.find((a) => a.id === id)?.name ?? leads?.find((l) => l.id === id)?.name.split(' | ')[0]; return name ? [{ id, name, what: e?.title }] : []; });
  return list.length ? <ul className="opens" aria-label="Open a record">{list.map((x) => <li key={x.id}><a className="btn small" href={href('record', x.id)}><span>{x.name}{x.what && <small>, {x.what.toLowerCase()}</small>}</span></a></li>)}</ul> : null;
}
function Offer({ id, search, busy }: { id: number; search: Wanted; busy?: boolean }) {
  return <section className="chatcard" aria-label="Proposed search"><h2>Start this search?</h2><p>{words(search)}</p>
    {clients(search).length > 0 && <p>Looking for {clients(search).join(', ')}</p>}
    <label className="also"><span>Details to look for</span><textarea rows={2} maxLength={500} disabled={busy} placeholder="Style, season, who to avoid…" value={search.details ?? ''} onChange={(e) => edit(id, { ...search, details: e.target.value })} /></label>
    <div className="workas"><span>You work as</span><Seg label="You work as" value={search.type} set={(t) => { if (!busy) edit(id, { ...search, type: t }); }} options={[['individual', 'Individual'], ['business', 'Company']]} /><small>{search.type === 'individual' ? 'Looks for people first' : 'Looks for businesses first'}</small></div>
    <small>Takes about 4 minutes and uses some of this month’s search allowance.</small>
    <div className="acts"><button className="btn main" disabled={busy} onClick={() => begin(id, search)}>{busy ? 'Starting…' : 'Start search'}</button><button className="btn" disabled={busy} onClick={() => decline(id)}>Not now</button></div></section>;
}
export function Progress({ search, run }: { search: Wanted; run: Run }) {
  const done = over(run), [, tick] = useState(0);
  useEffect(() => { if (done) return; const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, [done]);
  const s = Math.max(0, Math.round(((run.finished_at ? Date.parse(run.finished_at) : Date.now()) - Date.parse(run.created_at)) / 1000));
  return <section className="chatcard" aria-label="Search progress"><h2>{run.status === 'failed' ? 'Search failed' : done ? 'Search finished' : 'Your agent is searching'}<span>{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</span></h2><p>{full(search)}</p>
    <ul className="chatsteps">{STEPS.map(([node, title]) => {
      const some = run.steps.filter((x) => x.node === node), going = !done && some.some((x) => x.status === 'running'), good = some.some((x) => x.status === 'done' || x.status === 'skipped');
      const I = !some.length ? Minus : going ? LoaderCircle : good ? Check : CircleAlert, state = !some.length ? 'not started' : going ? 'running' : good ? 'done' : 'failed';
      const note = node === 'collect' && some.length ? `${some.filter((x) => x.status !== 'running').length} of ${some.length} sources checked` : some[0]?.summary;
      return <li key={node} className={state}><I aria-hidden className={`i ${going ? 'spin' : ''}`} /><div>{title}<span className="sr">, {state}</span>{note && <small>{note}</small>}{node === 'collect' && some.some((x) => x.summary) && <ul>{some.filter((x) => x.summary).map((x) => <li key={x.id}><small>{x.source ? `${sourceName(x.source)}: ` : ''}{x.summary}</small></li>)}</ul>}</div></li>;
    })}</ul>{run.status === 'failed' ? <p className="err">{run.errors[0] ?? 'The search stopped.'}</p> : run.errors.map((x) => <p key={x} className="hint">{x}</p>)}</section>;
}
const Row = ({ x, busy, again }: { x: Item; busy: boolean; again?: () => void }) => x.kind === 'me' ? <p className="me">{x.text}</p> : x.kind === 'bot' ? <div className="bot">{x.bad ? <p className="problem"><CircleAlert aria-hidden className="i" />{x.text}</p> : x.text && <p>{x.text}</p>}{again && <p><button className="btn small" disabled={busy} onClick={again}>Try again</button></p>}{x.draft && <Draft text={x.draft} to={x.draftFor} />}{!!x.open?.length && <Opens ids={x.open} />}<Shown x={x} busy={busy} /></div> : x.kind === 'offer' ? <Offer {...x} /> : x.kind === 'run' ? <Progress {...x} /> : null;

// The panel is never too narrow to read, and always leaves room for the page beside it.
const MIN = 320, PAGE = 480, WIDTH = 'leadchat.width';
const fit = (w: number) => Math.round(Math.max(MIN, Math.min(w, innerWidth - PAGE)));
/** The panel's left edge: drag it, use the arrow keys, or double-click for the normal width. */
function Edge({ width, set }: { width: number | null; set: (w: number | null) => void }) {
  const now = (el: HTMLElement) => el.parentElement!.getBoundingClientRect();
  return <div className="edge" role="separator" aria-orientation="vertical" aria-label="Resize Wayland" aria-valuenow={width ?? 390} aria-valuemin={MIN} aria-valuemax={Math.max(MIN, innerWidth - PAGE)} tabIndex={0} title="Drag to resize. Double-click to reset."
    onPointerDown={(e) => { if (e.button) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); }}
    onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) set(fit(now(e.currentTarget).right - e.clientX)); }}
    onDoubleClick={() => set(null)}
    onKeyDown={(e) => { const by = { ArrowLeft: 24, ArrowRight: -24 }[e.key]; if (by) { e.preventDefault(); set(fit(now(e.currentTarget).width + by)); } }} />;
}

/** The assistant, beside every page. */
export function ChatPanel({ shut }: { shut: () => void }) {
  const { items, thinking, offline: cut } = useLeadChat(), { leads, offline: unread } = useFound(), saved = leads?.length ?? null, offline = cut || unread, [text, type] = useKept('chat:draft', ''), log = useRef<HTMLDivElement>(null), last = items.at(-1), before = items.at(-2), asked = before?.kind === 'me' ? before.text : '';
  const me = useMe();
  const [width, setWidth] = useState<number | null>(() => Number(localStorage.getItem(WIDTH)) || null);
  useEffect(() => { if (width) localStorage.setItem(WIDTH, String(width)); else localStorage.removeItem(WIDTH); }, [width]);
  const send = (t: string) => { if (thinking || !t.trim()) return; type(''); void ask(t); };
  // New things come into view. A long answer is shown from its start.
  useEffect(() => { const el = log.current!; const b = last?.kind === 'bot' && !thinking ? [...el.querySelectorAll<HTMLElement>('.bot')].at(-1) : null; el.scrollTop = b ? Math.max(0, b.offsetTop - 60) : el.scrollHeight; }, [items.length, thinking]);
  return <aside className="chat" aria-label="Wayland, your assistant" style={width ? { '--chat': `${width}px` } as CSSProperties : undefined} onKeyDown={(e) => { if (e.key === 'Escape') shut(); }}>
    <Edge width={width} set={setWidth} />
    <header><span className="face"><Mark /></span><div><h2 tabIndex={-1}>Wayland</h2><p role="status" className={offline ? 'cut' : ''}>{offline ? 'Not connected' : saved === null ? 'Connecting…' : `${saved} ${saved === 1 ? 'lead' : 'leads'} saved`}</p></div>{offline && <button className="btn small" onClick={() => { loadFound(); void loadChat(); }}>Try again</button>}{items.length > 0 && <button className="btn icon" aria-label="New conversation" title="New conversation" disabled={thinking} onClick={() => void restart()}><SquarePen aria-hidden className="i" /></button>}<button className="btn icon" aria-label="Close Agent" title="Close" onClick={shut}><X aria-hidden className="i" /></button></header>
    <div className="chatlog" ref={log} role="log" aria-label="Conversation" tabIndex={0}>
      {!items.length && <div className="hello"><h3>Who should we find today?</h3><p>{saved ? `Ask about your ${saved} saved leads, or describe who you want next.` : me.workspace.searches === false ? 'Ask about your enquiries, customers and bookings.' : 'Tell me what you do and where, and I’ll look for people who might hire you.'}</p>
        <ul>{TIPS.map(([t, I]) => <li key={t}><button disabled={thinking} onClick={() => send(t)}><I aria-hidden className="i" /><strong>{t}</strong></button></li>)}</ul></div>}
      {items.map((x) => <Row key={x.id} x={x} busy={thinking} again={x === last && x.kind === 'bot' && x.bad && !x.paused && asked ? () => void ask(asked) : undefined} />)}
      {thinking && <p className="dots" role="status"><i /><i /><i /><span className="sr">Wayland is thinking</span></p>}
      {!thinking && last?.kind === 'bot' && <div className="nexts">{TIPS.filter(([t]) => !items.some((x) => x.kind === 'me' && x.text === t)).slice(0, 2).map(([t]) => <button key={t} onClick={() => send(t)}>{t}</button>)}</div>}
    </div>
    <form className="chatbox" onSubmit={(e) => { e.preventDefault(); send(text); }}>
      <textarea autoFocus={matchMedia('(min-width: 761px)').matches} aria-label="Message" rows={1} maxLength={4000} placeholder="Message Wayland" value={text} onChange={(e) => type(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(text); } }} />
      <button aria-label="Send" title="Send" disabled={thinking || !text.trim()}><ArrowUp aria-hidden className="i" /></button>
    </form>
  </aside>;
}
