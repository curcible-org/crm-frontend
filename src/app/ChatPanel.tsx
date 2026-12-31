import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowUp, Check, ChevronDown, CircleAlert, Clock, Copy, ExternalLink, Eye, Globe, Mail, Maximize2, Minimize2, PenLine, Phone, Search, SquarePen, Star, User, X, type LucideIcon } from 'lucide-react';
import { labelOf } from '../core/rules.ts';
import { contactBasis } from './basis.ts';
import { Decide } from './Opportunities.tsx';
import { Doing } from './Doing.tsx';
import { Opening } from './Opening.tsx';
import { DidList } from './Did.tsx';
import { Work, canWork, toWork, type Open } from './Work.tsx';
import { rowFor } from '../core/studio.ts';
import { nextSearch, type Stage } from './found.ts';
import { useMe } from './session.ts';
import { By, Mark, Seg, Warnings } from './parts.tsx';
import { freshLeads, loadFound, useFound } from './found.ts';
import { fillWords, useKept, useStore } from './store.tsx';
import { again as askAgain, cancel, ask, draftTo, begin, clients, decline, edit, full, loadChat, openRecord, over, propose, restart, service, useLeadChat, words, type FoundLead, type Item, type Run, type Search as Wanted } from './leadchat.ts';
import { postOf, profileOf, saidIt, town, web } from './reallead.ts';

export const TIPS: [string, LucideIcon][] = [['What needs me today?', Star], ['Which leads should I call first?', Phone], ['Draft a message to my top lead', PenLine], ['Find new clients for me', Search]];
// Each stage: its name, what it does in words, and the percent where it starts and ends.
const STAGES: [Stage, string, string, number, number][] = [['planning', 'Plan', 'Planning the search', 0, 15], ['searching', 'Search', 'Searching for leads', 15, 75], ['checking', 'Check', 'Checking the leads', 75, 85], ['scoring', 'Score', 'Picking the best ones', 85, 100]];
// From here on it looks a second time (the server's number for it).
const SECOND = 94;

const strength = (n: number) => (n >= 0.7 ? ['strong', 'Strong match'] : n >= 0.5 ? ['fair', 'Possible match'] : ['low', 'Weak match']);
function LeadCard({ l, busy }: { l: FoundLead; busy: boolean }) {
  const [more, setMore] = useState(false), o = l.opportunity, score = o?.score ?? l.score, of = o ? 100 : 10, [level, meaning] = strength(score / of), phone = l.phone?.replace(/[^\d+]/g, '');
  const [name, ...rest] = l.name.split(' | '), links = ([[web(l.website), 'Website', Globe], [profileOf(l), 'Profile', User], [postOf(l), 'Original post', ExternalLink]] as const).filter(([u]) => u);
  return <li className={`lead1 ${more ? 'full' : ''}`}>
    <span className={`leadscore ${level}`} title={`${meaning}, ${score} out of ${of}`}><b aria-hidden>{score}</b><span className="sr">Score {score} of {of}</span></span>
    <div className="leadwho"><h3>{name}</h3><small>{[l.matched_service && service(l.matched_service), town(l.location)].filter(Boolean).join(' in ')}</small></div>
    <button className="leadmore" aria-expanded={more} aria-label={`${more ? 'Less' : 'More'} about ${name}`} onClick={() => setMore(!more)}><ChevronDown aria-hidden className="i" /></button>
    <div className={`need ${l.intent ?? 'unknown'}`}><strong>{l.intent === 'asked' ? 'Asked for this' : l.intent === 'likely' ? 'May need this' : l.intent === 'cold' ? 'Hasn’t asked' : 'Not checked'}</strong>{l.proof && saidIt(l) && !l.name.includes(l.proof) && <q>{l.proof}</q>}</div>
    {l.reason && <p>{l.reason}</p>}
    {more && <dl>{rest.length > 0 && <div><dt>Company</dt><dd>{rest.join(', ')}</dd></div>}{l.location && <div><dt>Address</dt><dd>{l.location}</dd></div>}{l.email && <div><dt>Email</dt><dd>{l.email}</dd></div>}<div><dt>Match</dt><dd>{meaning}, {score} out of {of}</dd></div></dl>}
    <div className="ways">{!l.blocked && phone && <a href={`tel:${phone}`}><Phone aria-hidden className="i" />{l.phone}</a>}{!l.blocked && l.email && <a href={`mailto:${encodeURIComponent(l.email)}`} title={l.email}><Mail aria-hidden className="i" />Email</a>}{!l.blocked && <button disabled={busy} onClick={() => draftTo(l, name)}><PenLine aria-hidden className="i" />Draft</button>}<a href={`#/record/${l.event_id ?? l.id}`}><User aria-hidden className="i" />Open</a>{links.map(([u, t, I]) => <a key={t} className="only" href={u!} title={t} aria-label={`${t} of ${name}`} target="_blank" rel="noopener noreferrer"><I aria-hidden className="i" /></a>)}</div>{l.status !== 'taken' && <Decide lead={l} />}</li>;
}
export function LeadCards({ leads, busy }: { leads: FoundLead[]; busy: boolean }) {
  const [all, setAll] = useState(leads.length <= 5);
  return <><ol className="leadlist">{(all ? leads : leads.slice(0, 4)).map((l) => <LeadCard key={l.id} l={l} busy={busy} />)}</ol>{!all && <button className="btn small" onClick={() => setAll(true)}>Show all {leads.length}</button>}</>;
}
/** Leads an answer is about. After a reload they come from the list of leads, as they are now. */
function Shown({ x, busy }: { x: Extract<Item, { kind: 'bot' }>; busy: boolean }) {
  const { leads } = useFound(), list = x.leads?.length ? x.leads.map((l) => leads?.find((y) => y.id === l.id) ?? l) : (x.show ?? []).flatMap((id) => leads?.find((l) => l.id === id) ?? []);
  return list.length ? <LeadCards leads={list} busy={busy} /> : null;
}
function Draft({ text, to, at, open }: { text: string; to?: string | null; at: string; open?: Open }) {
  const [state, set] = useState(''), box = useRef<HTMLParagraphElement>(null), { state: studio, offline: cut, fresh, say, kept, go } = useStore(), { leads, offline: unread } = useFound();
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
  // The words go into the reply to that customer. Copying or approving them there is still up to a person.
  const lead = to ? leads?.find((l) => l.id === to) : undefined, id = (lead ? lead.event_id : to) ?? '', row = id ? rowFor(studio, id) : undefined, key = `${at}:draft`;
  // Whom the words were written for: when the name or address changes later, the reply says so.
  const now = row?.event ? JSON.stringify([row.event.channel, row.event.address, row.who]) : '', [written] = useKept(`${key}:to`, now);
  const use = async () => {
    if (!row?.event || !(await sure())) return say('It could not be confirmed that they may be contacted.', true);
    const back = fillWords(kept, studio, row, text); if (written) kept.set(`${row.id}:to`, written);
    say('The draft is in the reply. Nothing is sent.', false, back);
    if (open) { open.set(key); toWork(); } else go('record', id);
  };
  // Somebody who was only found has no reply yet: the words go into the first message on their page.
  const found = lead && !lead.event_id && !lead.outreach_state && lead.status !== 'dismissed' ? lead : undefined;
  const write = async () => {
    if (!found || !(await sure())) return say('It could not be confirmed that they may be contacted.', true);
    kept.set(`${found.id}:write:text`, text); kept.set(`${found.id}:write:look`, false); if (open) kept.set('from', 'wayland');
    say('The draft is in the message to them. Nothing is sent.'); go('record', found.id);
  };
  if (barred) return <p className="problem"><CircleAlert aria-hidden className="i" />This draft is withheld: it can't be confirmed that they may be contacted.</p>;
  return <><section className="draft" aria-label="Drafted message"><By /><p className="words" ref={box}>{text}</p><p className="acts">{row?.event && !row.blocked && row.event.channel !== 'phone' && open?.at !== key && <button className="btn small main" onClick={() => void use()}>Use in the reply</button>}{found && <button className="btn small main" onClick={() => void write()}>Use in the message</button>}<button className="btn small" onClick={copy}>{state === 'Copied' ? <Check aria-hidden className="i" /> : <Copy aria-hidden className="i" />}<span role="status">{state || 'Copy'}</span></button></p></section>{open?.at === key && <Work id={id} />}</>;
}
/** Links to the customers an answer is about. */
function Opens({ ids, at, open }: { ids: string[]; at: string; open?: Open }) {
  const { state, href } = useStore(), { leads } = useFound();
  const list = [...new Set(ids)].flatMap((id) => { const e = state.events.find((x) => x.id === id), name = e ? labelOf(state, e) : state.archive.find((a) => a.id === id)?.name ?? leads?.find((l) => l.id === id)?.name.split(' | ')[0]; return name ? [{ id, name, what: e?.title }] : []; });
  const now = list.find((x) => open?.at === `${at}:${x.id}`);
  return list.length ? <><ul className="opens" aria-label="Open a record">{list.map((x) => <li key={x.id}>{open && canWork(state, x.id) ? <button className="btn small" aria-expanded={x === now} onClick={() => open.set(x === now ? '' : `${at}:${x.id}`)}><span>{x.name}{x.what && <small>, {x.what.toLowerCase()}</small>}</span></button> : <a className="btn small" href={href('record', x.id)}><span>{x.name}{x.what && <small>, {x.what.toLowerCase()}</small>}</span></a>}</li>)}</ul>{now && <Work id={now.id} />}</> : null;
}
function Offer({ id, search, busy }: { id: number; search: Wanted; busy?: boolean }) {
  return <section className="chatcard" aria-label="Proposed search"><h2>Start this search?</h2><p>{words(search)}</p>
    {clients(search).length > 0 && <p>Looking for {clients(search).join(', ')}</p>}
    <label className="also"><span>Details to look for</span><textarea rows={2} maxLength={500} disabled={busy} placeholder="Style, season, who to avoid…" value={search.details ?? ''} onChange={(e) => edit(id, { ...search, details: e.target.value })} /></label>
    <div className="workas"><span>You work as</span><Seg label="You work as" value={search.type} set={(t) => { if (!busy) edit(id, { ...search, type: t }); }} options={[['individual', 'Individual'], ['business', 'Company']]} /><small>{search.type === 'individual' ? 'Looks for people first' : 'Looks for businesses first'}</small></div>
    <small>Takes about 4 minutes and uses credits.</small>
    <div className="acts"><button className="btn main" disabled={busy} onClick={() => begin(id, search)}>{busy ? 'Starting…' : 'Start search'}</button><button className="btn" disabled={busy} onClick={() => decline(id)}>Not now</button></div></section>;
}
/** What a search is doing now, and how many leads it brought. Where it looks is not said. */
export function Progress({ search, run, brief }: { search: Wanted; run: Run; /** the page already says what is searched */ brief?: boolean }) {
  const done = over(run), [, tick] = useState(0), far = useRef(0), n = run.new_leads ?? 0;
  useEffect(() => { if (done) return; const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, [done]);
  // It looks a second time when it found little. The bar waits then, and never runs back.
  far.current = Math.max(far.current, run.progress?.percent ?? (done ? 100 : 2));
  const s = Math.max(0, Math.round(((run.finished_at ? Date.parse(run.finished_at) : Date.now()) - Date.parse(run.created_at)) / 1000)), at = Math.max(0, STAGES.findIndex(([id]) => id === run.progress?.stage)), failed = run.status === 'failed', second = far.current >= SECOND, wait = done ? 0 : run.progress?.minutes ?? 0, doing = second ? 'Looking for more leads' : wait ? 'Waiting for its turn' : STAGES[at][2];
  const time = <span className="took">{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</span>, count = <p className="sofar" role="status"><strong>{n}</strong> {n === 1 ? 'lead' : 'leads'} found</p>;
  return <section className="chatcard searching" aria-label="Search progress"><header><div><h2>{failed ? 'Search failed' : done ? 'Search finished' : doing}</h2><p>{!brief && <>{full(search)} · </>}{wait ? `Ready in about ${wait} ${wait === 1 ? 'minute' : 'minutes'}` : time}</p></div>{done && !failed && count}</header>
    {!done && <div className={`stages ${second ? 'more' : ''}`} role="progressbar" aria-label="How far the search is" aria-valuemin={0} aria-valuemax={100} aria-valuenow={far.current} aria-valuetext={doing}>{STAGES.map(([id, title, , from, to], i) => { const past = i < at || second; return <div key={id} className={i === at && !second ? 'now' : past ? 'did' : ''}><b><i style={{ width: `${past ? 100 : Math.max(0, Math.min(100, (far.current - from) / (to - from) * 100))}%` }} /></b><span>{past && <Check aria-hidden className="i" />}{title}</span></div>; })}</div>}
    {failed && <p className="err">{run.errors[0] ?? 'The search stopped.'}</p>}</section>;
}
const Row = ({ x, busy, again, open }: { x: Item; busy: boolean; again?: () => void; open?: Open }) => x.kind === 'me' ? <p className="me">{x.text}</p> : x.kind === 'bot' ? <div className="bot">{x.bad ? <p className="problem"><CircleAlert aria-hidden className="i" />{x.text}</p> : x.text && <p>{x.text}</p>}{again && <p><button className="btn small" disabled={busy} onClick={again}>Try again</button></p>}{x.actions?.map((a) => <Doing key={a.id} a={a} item={x.id} />)}{x.draft && <Draft text={x.draft} to={x.draftFor} at={`said:${x.id}`} open={open} />}{!!x.open?.length && <Opens ids={x.open} at={`said:${x.id}`} open={open} />}<Shown x={x} busy={busy} /></div> : x.kind === 'offer' ? <Offer {...x} /> : x.kind === 'run' ? <Progress {...x} /> : null;

// The panel is never too narrow to read, and always leaves the menu and a full page beside it (the same number is in app.css).
const MIN = 320, PAGE = 960, WIDTH = 'leadchat.width';
const fit = (w: number) => Math.round(Math.max(MIN, Math.min(w, innerWidth - PAGE)));
/** The panel's left edge: drag it, use the arrow keys, or double-click for the normal width. */
function Edge({ width, set }: { width: number | null; set: (w: number | null) => void }) {
  const now = (el: HTMLElement) => el.parentElement!.getBoundingClientRect();
  return <div className="edge" role="separator" aria-orientation="vertical" aria-label="Resize Wayland" aria-valuenow={width ?? 420} aria-valuemin={MIN} aria-valuemax={Math.max(MIN, innerWidth - PAGE)} tabIndex={0} title="Drag to resize. Double-click to reset."
    onPointerDown={(e) => { if (e.button) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); }}
    onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) set(fit(now(e.currentTarget).right - e.clientX)); }}
    onDoubleClick={() => set(null)}
    onKeyDown={(e) => { const by = { ArrowLeft: 24, ArrowRight: -24 }[e.key]; if (by) { e.preventDefault(); set(fit(now(e.currentTarget).width + by)); } }} />;
}

/** The assistant. It sits to the right of the open page, and can be opened as a whole page of its own. */
export function ChatPanel({ home, shut, page = '' }: { home: boolean; shut: () => void; /** the name of the page beside it */ page?: string }) {
  const { items, waiting, thinking, offline: cut } = useLeadChat(), { leads, offline: unread } = useFound(), saved = leads?.length ?? null, offline = cut || unread, [text, type] = useKept('chat:draft', ''), log = useRef<HTMLDivElement>(null), last = items.at(-1), before = items.at(-2), asked = before?.kind === 'me' ? before.text : '';
  const [width, setWidth] = useState<number | null>(() => Number(localStorage.getItem(WIDTH)) || null);
  useEffect(() => { if (width) localStorage.setItem(WIDTH, String(width)); else localStorage.removeItem(WIDTH); }, [width]);
  const send = (t: string) => { if (!t.trim()) return; type(''); void ask(t, rec, home ? '' : page); };
  // A question, from here or from a page, brings the conversation back into view.
  const [tab, setTab] = useKept<'ask' | 'did'>('chat:tab', 'ask');
  useEffect(() => { const f = () => setTab('did'); addEventListener('agent-did', f); return () => removeEventListener('agent-did', f); }, []);
  useEffect(() => { if (thinking) setTab('ask'); }, [thinking]);
  // It opens on today's list. Once somebody has asked something, new things come into view, and a long answer is shown from its start.
  const { kept, href, state: studio } = useStore(), Name = home ? 'h1' : 'h2', [working, setWorking] = useKept('w:open', ''), open = home ? { at: working, set: setWorking } : undefined;
  // Who is open beside it: the record of the page, or the one in front on Today. Wayland is asked with that record, so it answers about them.
  const [, looked] = useState(0);
  useEffect(() => { const f = () => looked((n) => n + 1); addEventListener('agent-look', f); return () => removeEventListener('agent-look', f); }, []);
  const rec = home ? undefined : openRecord() ?? ((kept.get('look') as string) || undefined), who = rec ? rowFor(studio, rec)?.who ?? leads?.find((l) => l.id === rec)?.name.split(' | ')[0] : undefined;
  const forThem = [...(rec && studio.drafts?.[rec] ? ['Make the draft shorter'] : []), 'What do we know about them?', 'What should I say to them?'];
  // The last search once more. Nothing is asked of the assistant, and it starts only after a yes.
  const { searches } = useFound(), w = useMe().workspace, usual = searches && !searches.paused && searches.runs.every(over) ? nextSearch(w, searches.runs) : null, again = usual?.city && usual.services.length && !items.some((x) => x.kind === 'offer') ? usual : null, repeat = again && <button onClick={() => { kept.set('chat:began', true); propose(again); }}><Search aria-hidden className="i" />Search {again.city} for new leads</button>;
  if (thinking) kept.set('chat:began', true); if (!items.length) kept.delete('chat:began');
  useEffect(() => { const el = log.current!; if (!kept.has('chat:began')) return; const b = last?.kind === 'bot' && !thinking ? [...el.querySelectorAll<HTMLElement>('.bot')].at(-1) : null; el.scrollTop = b ? Math.max(0, b.offsetTop - 60) : el.scrollHeight; }, [items.length, waiting.length, thinking]);
  return <section className={`chat ${home ? 'whole' : ''}`} role={home ? 'main' : 'complementary'} aria-label="Wayland, your assistant" style={width ? { '--chat': `${width}px` } as CSSProperties : undefined} onKeyDown={(e) => { if (e.key === 'Escape' && !home) shut(); }}>
    {!home && <Edge width={width} set={setWidth} />}
    <header><span className="face"><Mark /></span><div><Name className="name" tabIndex={-1}>Wayland</Name><p role="status" className={offline ? 'cut' : 'ctx'}>{offline ? 'Not connected' : saved === null ? 'Connecting…' : !home && page ? <><Eye aria-hidden className="i" /><span>Looking at: {[page, who].filter(Boolean).join(', ')}</span></> : `${saved} ${saved === 1 ? 'lead' : 'leads'} saved`}</p></div>{offline && <button className="btn small" onClick={() => { loadFound(); void loadChat(); }}>Try again</button>}{items.length > 0 && <button className="btn icon" aria-label="New conversation" title="New conversation" disabled={thinking} onClick={() => void restart()}><SquarePen aria-hidden className="i" /></button>}{home ? <a className="btn icon grow" href={(kept.get('wayland:last') as string) || href('today')} aria-label="Put Wayland beside the page" title="Put Wayland beside the page"><Minimize2 aria-hidden className="i" /></a> : <a className="btn icon grow" href={href('wayland')} aria-label="Open Wayland as a whole page" title="Open Wayland as a whole page"><Maximize2 aria-hidden className="i" /></a>}{!home && <button className="btn icon" aria-label="Close Wayland" title="Close Wayland" onClick={shut}><X aria-hidden className="i" /></button>}</header>
    {home && <Warnings />}
    <Seg label="Ask Wayland, or see what it did" value={tab} set={setTab} options={[['ask', 'Ask'], ['did', 'What it did']]} />
    {tab === 'did' && <DidList />}
    <div className="chatlog" hidden={tab === 'did'} ref={log} tabIndex={0} role="group" aria-label="Today and the conversation">
      {/* The day's list is the page Today. Beside a page, Wayland opens ready for a question. */}
      {home ? <Opening home open={open} /> : !items.length && <p className="hint">{who ? 'I can see what you have open. Ask about it, or tell me what to change on it.' : 'Ask anything about your business, or say what you did.'}</p>}
      <div className="talked" role="log" aria-label="Conversation">
      {!items.length && !thinking && <div className="nexts first"><small>{who ? 'For what is open' : 'Try asking'}</small>{who ? forThem.map((t) => <button key={t} onClick={() => send(t)}>{t}</button>) : <>{TIPS.slice(1).filter(([t]) => !repeat || !t.startsWith('Find')).map(([t, I]) => <button key={t} onClick={() => send(t)}><I aria-hidden className="i" />{t}</button>)}{repeat}</>}</div>}
      {items.map((x) => <Row key={x.id} x={x} busy={thinking} open={open} again={x === last && x.kind === 'bot' && x.bad && !x.paused && asked ? () => void askAgain() : undefined} />)}
      {thinking && <p className="dots" role="status"><i /><i /><i /><span className="sr">Wayland is thinking</span></p>}
      {waiting.map((q) => <div key={q.id} className="me waits" title="It goes after this answer"><Clock role="img" aria-label="Waiting" className="i" /><span>{q.shown ?? q.text}</span><button type="button" aria-label={`Cancel: ${q.shown ?? q.text}`} onClick={() => { const t = cancel(q.id); if (!text.trim()) type(t); }}>Cancel</button></div>)}
      {!thinking && last?.kind === 'bot' && <div className="nexts">{TIPS.filter(([t]) => !items.some((x) => x.kind === 'me' && x.text === t)).slice(0, 2).map(([t]) => <button key={t} onClick={() => send(t)}>{t}</button>)}{repeat}</div>}
      </div>
    </div>
    <form className="chatbox" hidden={tab === 'did'} onSubmit={(e) => { e.preventDefault(); send(text); }}>
      <textarea autoFocus={matchMedia('(min-width: 961px)').matches} aria-label="Message" rows={1} maxLength={4000} placeholder="Ask, or say what you did" value={text} onChange={(e) => type(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(text); } }} />
      <button aria-label="Send" title="Send" disabled={!text.trim()}><ArrowUp aria-hidden className="i" /></button>
    </form>
  </section>;
}
