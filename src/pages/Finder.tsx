// Lead Finder: look for people who may want what the business sells, then decide about each one by hand.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, LoaderCircle, Search as Glass, TriangleAlert } from 'lucide-react';
import { del, patch, post, said } from '../app/api.ts';
import { changed, emptyText, loadSearches, missing, nextSearch, over, startSearch, suggest, usualTime, useFound, type Run, type Saved, type Search } from '../app/found.ts';
import { distance, fits, milesFrom, mostOf, shown, unitOf } from '../app/distance.ts';
import { service, words, serviceCode, SERVICES } from '../app/leadchat.ts';
import { Progress } from '../app/ChatPanel.tsx';
import { Brief, Decide, Opportunities, Order, useOrder } from '../app/Opportunities.tsx';
import { Empty, Head, Ready, Seg, openFirst, useNew } from '../app/parts.tsx';
import { Bones } from '../app/bones.tsx';
import { Field, FormError, useErrorFocus } from '../app/forms.tsx';
import { LISTS, first, listOf, seen, titleOf } from '../app/reallead.ts';
import { useAgent, useMe, whenAt } from '../app/session.ts';
import { useKept, useStore } from '../app/store.tsx';

/** How many small cards the row at the top holds. The rest are in the list below. */
const CARDS = 12;
const usd = (n: number) => `US$${n.toFixed(2)}`;
const result = (r: Run) => (!over(r) ? 'Looking now' : r.status === 'failed' ? `Failed. ${(r.errors[0] ?? 'Leads may have been missed').replace(/\.$/, '')}` : r.new_leads === undefined ? 'Finished' : r.new_leads === 0 ? 'Finished, nothing new found' : `Finished, ${r.new_leads} new`);
/** The same in a few words, for the label beside the page's title. */
const short = (r: Run) => (r.status === 'failed' ? 'failed' : r.new_leads ? `${r.new_leads} new` : r.new_leads === 0 ? 'nothing new' : 'finished');
const again = (r: Run) => r.status === 'failed' || !!r.partial;
/** The same search once more, for what the last one could not read. */
function Again({ search }: { search: Search }) {
  const { say } = useStore(), [busy, setBusy] = useState(false);
  return <button className="btn small" disabled={busy} onClick={async () => { setBusy(true); const a = await startSearch(search); setBusy(false); if ('problem' in a) say(a.problem, true); }}>Search again</button>;
}

export function Finder() {
  const { href } = useStore(), { leads, searches, offline } = useFound(), me = useMe(), w = me.workspace, agent = useAgent(), all = leads ?? [], runs = searches?.runs ?? [], running = runs.find((r) => !over(r));
  const [tab, setTab] = useKept<'leads' | 'runs'>('d:tab', 'leads'), [show, setShow] = useKept('d:show', ''), order = useOrder('d:opps');
  const list = all.filter((l) => !show || listOf(l) === show), n = (x: string) => all.filter((l) => listOf(l) === x).length, fresh = all.filter((l) => listOf(l) === 'New').sort(first), left = fresh.length;
  // Every lead is in the list, whatever was decided about it. A group with nothing in it is left out, so the row stays short. The open one always stays.
  const groups = ['', ...LISTS.map(([x]) => x).filter((x) => x === show || n(x) > 0)], came = useNew(all.map((l) => l.id), !!leads), usual = running ? usualTime(runs) : '';
  return <div className="page finder">
    {/* How the last search went, in a few words beside the title. The whole of it is one press away, under Searches. */}
    <Head title="Find customers" sub={leads ? `${left} ${left === 1 ? 'lead' : 'leads'} to check` : ' '} aside={runs[0] && <span role="status"><button type="button" className={`badge runstate ${running ? 'accent' : runs[0].status === 'failed' ? 'warn' : ''}`} title="See the searches" onClick={() => { setTab('runs'); setTimeout(() => document.querySelector('.allleads')?.scrollIntoView({ block: 'start' }), 60); }}>{running ? <><LoaderCircle aria-hidden className="i spin" />Searching{running.search && ` ${running.search.city}`}{usual && <small>, usually {usual}</small>}</> : <>{runs[0].status === 'failed' && <TriangleAlert aria-hidden className="i" />}Last search: {short(runs[0])}</>}</button></span>} />
    {agent && searches?.paused && <p className="note care" role="status">{searches.paused}{searches.saved?.some((s) => s.every !== 'off') && ' Saved searches wait until then too.'}</p>}
    {!agent ? null : searches ? <Ask last={nextSearch(w, runs)} busy={!!running} paused={!!searches.paused} /> : !offline && <Bones shape="line" what="your searches" />}
    {running?.search && <Progress key={running.run_id} search={running.search} run={running} brief />}
    {agent && searches && <p className="meter"><strong>{usd(searches.spent_usd)} of {usd(searches.allowance_usd)}</strong> used this month.{searches.unknown_cost_runs > 0 && ` ${searches.unknown_cost_runs} ${searches.unknown_cost_runs === 1 ? 'search' : 'searches'} did not report a cost, so the most ${searches.unknown_cost_runs === 1 ? 'it' : 'they'} could have cost is set aside.`}{searches.allowance_usd < me.workspace.allowance_usd && running && ' Some is set aside for the search that is running.'}{searches.allowance_usd < me.workspace.allowance_usd && !running && (!searches.unknown_cost_runs || me.workspaces.filter((x) => x.role === 'owner').length > 1) && ` Your setting is ${usd(me.workspace.allowance_usd)}, but the owner’s businesses together have less left this month.`}{me.workspace.role === 'owner' && <> <a className="link" href={href('settings', 'studio')} aria-label="Change the allowance">Change</a></>}</p>}
    {agent && searches && w.role === 'owner' && w.allowance_usd > 0 && <Weekly saved={searches.saved ?? []} search={nextSearch(w, runs)} most={w.allowance_usd} />}
    {/* The ones that need a look now: one row of small cards that scrolls sideways, so it has the same height for three leads or thirty. */}
    {fresh.length > 0 && <section className="checknow"><Sideways title={<>Check these now <span className="n">{fresh.length}</span></>}>{fresh.slice(0, CARDS).map((l) => <li key={l.id} className={came.has(l.id) ? 'arrived' : undefined}><small>{seen(l)}</small><a href={href('record', l.id)}>{titleOf(l)}</a><Brief l={l} /><Decide lead={l} later /></li>)}</Sideways>{fresh.length > CARDS && <p className="hint">The other {fresh.length - CARDS} are in the list below, under New.</p>}</section>}
    <section className="card allleads" aria-label="All leads"><header className="cardhead"><h2>All leads</h2></header>
    <nav className="tabs" aria-label="Show">{groups.map((x) => <button key={x} aria-pressed={tab === 'leads' && show === x} onClick={() => { setTab('leads'); setShow(x); }}>{x || 'All'}<span className="n">{x ? n(x) : all.length}</span></button>)}<button aria-pressed={tab === 'runs'} onClick={() => setTab('runs')}>Searches<span className="n">{runs.length}</span></button></nav>
    <Ready what="found leads">{offline && (!leads || !searches) ? <Empty title="Could not read found leads">The server is not answering. It is tried again when you come back to this page.</Empty> : tab === 'leads' ? <>
      {list.length > 0 && <div className="tools row"><Order of={order} /></div>}
      {!list.length ? <Empty title={!all.length ? emptyText(runs)[0] : show === 'New' ? 'Every lead has been checked' : 'No leads here'} action={all.length && show ? <button className="btn" onClick={() => { setShow(''); }}>Show every lead</button> : undefined}>{!all.length ? emptyText(runs)[1] : show === 'New' ? agent ? 'New ones appear here after a search.' : 'New ones appear here by themselves.' : ''}</Empty>
        : <Opportunities key={show} order={order[0]} leads={list} kept="d:opps" label="leads" />}
    </> : <>{searches?.saved && <SavedSearches saved={searches.saved} owner={me.workspace.role === 'owner'} last={runs.find((r) => r.search)?.search ?? null} />}{!running && runs[0]?.search && again(runs[0]) && <p className="acts runagain"><Again search={runs[0].search} /></p>}{!runs.length ? <Empty title="No searches yet">Each search is listed here with what it found and what it cost.</Empty> : <table className="grid runs"><caption className="sr">Searches, newest first</caption><thead><tr><th scope="col">Where</th><th scope="col">Looking for</th><th scope="col">Started</th><th scope="col">Result</th><th scope="col" className="num">Cost</th></tr></thead>
      <tbody>{runs.map((r) => <tr key={r.run_id} className="still"><th scope="row">{r.search?.city ?? 'Not recorded'}{r.search && <small>within {distance(r.search.radius_miles)}</small>}</th><td className="ev">{r.search ? r.search.services.map(service).join(', ') : 'Not recorded'}</td><td className="dt">{whenAt(r.created_at)}</td><td className={`nx ${r.status}`}>{r.status === 'failed' && <TriangleAlert aria-hidden className="i" />}{result(r)}{missing(r).map((x) => <small key={x}>{x}</small>)}</td><td className="num">{r.cost_usd == null ? (over(r) ? 'Not reported' : '') : usd(r.cost_usd)}</td></tr>)}</tbody></table>}</>}
    </Ready></section>
  </div>;
}

/** A row of cards that scrolls sideways, with two buttons for people who have only a mouse wheel. They show when the row is wider than the page. */
function Sideways({ title, children }: { title: ReactNode; children: ReactNode }) {
  const row = useRef<HTMLUListElement>(null), [can, setCan] = useState({ back: false, on: false });
  const look = () => { const el = row.current; if (!el) return; const back = el.scrollLeft > 4, on = el.scrollLeft + el.clientWidth < el.scrollWidth - 4; setCan((c) => (c.back === back && c.on === on ? c : { back, on })); };
  useEffect(look);
  useEffect(() => { const seen = new ResizeObserver(look); seen.observe(row.current!); return () => seen.disconnect(); }, []);
  // Whole cards at a time. The row does not snap by itself: it would hold on to a card, and run sideways when better leads come in before it.
  const go = (way: 1 | -1) => { const el = row.current!, [a, b] = [...el.children] as HTMLElement[], one = b ? b.offsetLeft - a.offsetLeft : el.clientWidth, many = Math.max(1, Math.floor(el.clientWidth / one)); el.scrollTo({ left: (Math.round(el.scrollLeft / one) + way * many) * one, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  return <><div className="sidehead"><h2>{title}</h2>{(can.back || can.on) && <span className="ways"><button type="button" className="btn small" aria-label="Previous cards" disabled={!can.back} onClick={() => go(-1)}><ChevronLeft aria-hidden className="i" /></button><button type="button" className="btn small" aria-label="More cards" disabled={!can.on} onClick={() => go(1)}><ChevronRight aria-hidden className="i" /></button></span>}</div>
    <ul className="qcards" ref={row} onScroll={look}>{children}</ul></>;
}

/** One press, and the search of this business runs every week by itself. What it finds waits on Today, and the month's allowance is its limit. */
function Weekly({ saved, search, most }: { saved: Saved[]; search: Search | null; most: number }) {
  const { say, href } = useStore(), [busy, setBusy] = useState(false), on = saved.filter((s) => s.every !== 'off');
  if (on.length) return <p className="note weekly" role="status"><span><strong>Wayland looks by itself.</strong> {on.map((s) => `${words(s.search)}, every ${s.every}${s.next_at ? `, next ${whenAt(s.next_at)}` : ''}`).join('. ')}, within {usd(most)} a month. <a className="link" href={href('settings', 'alone')}>Change</a></span></p>;
  if (!search?.city || !search.services.length) return null;
  const same = saved.find((s) => words(s.search) === words(search));
  const start = async () => { setBusy(true); try { await (same ? patch(`/saved-searches/${encodeURIComponent(same.id)}`, { every: 'week' }) : post('/saved-searches', { search, every: 'week' })); await loadSearches(); say('Saved. Wayland looks every week, within the allowance.'); } catch (e) { say(said(e), true); } finally { setBusy(false); } };
  return <p className="note weekly"><span>Wayland can look for this every week by itself, within {usd(most)} a month.</span><button className="btn small" disabled={busy} onClick={() => void start()}>Look every week</button></p>;
}
const LEVELS = [['', 'Not said'], ['beginner', 'Starting out'], ['intermediate', 'Some experience'], ['expert', 'Very experienced']] as const;
const EVERY = [['off', 'Only when I ask'], ['day', 'Every day'], ['week', 'Every week']] as const;
/** Searches that can run by themselves. They are off until an owner turns one on, and stay within the allowance. */
function SavedSearches({ saved, owner, last }: { saved: Saved[]; owner: boolean; last: Search | null }) {
  const { say } = useStore(), [busy, setBusy] = useState(false), going = useRef(false);
  const act = async (f: () => Promise<unknown>, text: string) => { if (going.current) return; going.current = true; setBusy(true); try { await f(); await loadSearches(); say(text); } catch (e) { say(said(e), true); void loadSearches(); } finally { going.current = false; setBusy(false); } };
  if (!saved.length && !(owner && last)) return null;
  return <details className="plainopen savedones" open={saved.some((s) => s.note) || undefined}><summary>Saved searches{saved.length > 0 && ` (${saved.length})`}</summary>
    {saved.length > 0 && <ul className="people">{saved.map((s) => <li key={s.id}><strong>{words(s.search)}</strong><span>{[s.every !== 'off' && s.next_at && `Next ${whenAt(s.next_at)}`, s.spent_usd != null && `${usd(s.spent_usd)} this month`].filter(Boolean).join('. ')}{s.note && <em className="whynot">{s.note}</em>}</span>
      {owner ? <span className="rowacts"><select onKeyDown={openFirst} aria-label={`When to run: ${words(s.search)}`} disabled={busy} value={s.every} onChange={(e) => { const every = e.target.value; void act(() => patch(`/saved-searches/${encodeURIComponent(s.id)}`, { every }), every === 'off' ? 'It runs only when you ask.' : 'Saved. It stays within the allowance.'); }}>{EVERY.map(([id, t]) => <option key={id} value={id}>{t}</option>)}</select><button className="btn small" disabled={busy} aria-label={`Remove: ${words(s.search)}`} onClick={() => void act(() => del(`/saved-searches/${encodeURIComponent(s.id)}`), 'Saved search removed. The leads it found stay.')}>Remove</button></span> : <span>{EVERY.find(([id]) => id === s.every)?.[1]}</span>}</li>)}</ul>}
    {owner && last && !saved.some((s) => words(s.search) === words(last)) && <p className="acts"><button className="btn small" disabled={busy} onClick={() => void act(() => post('/saved-searches', { search: last, every: 'off' }), 'Saved. Choose how often it runs.')}>Save the last search</button></p>}
  </details>;
}
/** What to look for. It starts from the last search of this studio, or from what Settings says it does. */
function Ask({ last: newest, busy, paused }: { last: Search | null; busy: boolean; paused: boolean }) {
  const { kept } = useStore(), unit = unitOf(), far = `find:${unit}`, from = useRef(newest);
  // A colleague's search can arrive while somebody fills this in. Then every field stays, so nobody pays for a mix of two searches.
  if (!changed(kept, ['find:city', far, 'find:kinds', 'find:type', 'find:who', 'find:level', 'find:site', 'find:details']) && !kept.get('find:other')) from.current = newest;
  const last = from.current, first = { 'find:city': last?.city ?? '', [far]: shown(last?.radius_miles ?? 25), 'find:kinds': last?.services ?? [], 'find:type': last?.type ?? 'individual', 'find:who': last?.target_clients?.join(', ') ?? '', 'find:level': last?.experience_level ?? '', 'find:site': last?.portfolio_url ?? '', 'find:details': last?.details ?? '' };
  suggest(kept, first);
  const [errors, setErrors] = useKept<Record<string, string> | undefined>('find:errors', undefined), [sending, setSending] = useKept('find:sending', false), ref = useErrorFocus(errors);
  const [city, setCity] = useKept('find:city', ''), [miles, setMiles] = useKept(far, shown(25)), [kinds, setKinds] = useKept<string[]>('find:kinds', []), [other, setOther] = useKept('find:other', '');
  const [type, setType] = useKept<Search['type']>('find:type', 'individual'), [who, setWho] = useKept('find:who', ''), [level, setLevel] = useKept('find:level', ''), [site, setSite] = useKept('find:site', ''), [details, setDetails] = useKept('find:details', '');
  const list = (x: string) => x.split(',').map((y) => y.trim()).filter(Boolean), services = [...new Set([...kinds, ...list(other).map(serviceCode)])], shop = useMe().workspace;
  // The kinds of work the business itself sells. A photographer who named none gets the usual four.
  const choices = [...new Set([...(shop.services?.length ? shop.services : (shop.trade ?? 'photographer') === 'photographer' ? Object.keys(SERVICES) : []), ...(last?.services ?? [])])];
  useEffect(() => { if (errors) setErrors(undefined); setSending(false); }, []);
  const send = async () => {
    const e: Record<string, string> = {}, r = milesFrom(miles, last?.radius_miles ?? 25);
    if (city.trim().length < 2) e.city = 'Enter one city.';
    if (!services.length) e.services = 'Choose at least one.';
    if (!fits(miles)) e.miles = `Enter a distance from 1 to ${mostOf()}.`;
    if (site.trim() && !/^https?:\/\/\S+\.\S+/i.test(site.trim())) e.site = 'Start with https://';
    if (Object.keys(e).length) return setErrors(e);
    setSending(true);
    const s: Search = { type, city: city.trim(), radius_miles: r, services, details: details.trim(), target_clients: list(who), experience_level: level || null, portfolio_url: site.trim() || null }, a = await startSearch(s);
    setSending(false);
    if ('problem' in a) setErrors({ form: a.problem }); else { for (const k of [...Object.keys(first), 'find:other']) kept.delete(k); setErrors(undefined); setWide(false); } // the next one starts from this one. The line below the form says that it looks
  };
  const [wide, setWide] = useKept('find:wide', !last?.city || !last.services.length), plain = !wide && !errors;
  return <form ref={ref} className={plain ? 'ask plain' : 'ask'} data-form="search" noValidate onSubmit={(e) => { e.preventDefault(); if (!busy && !sending && !paused) void send(); }}>
    <FormError text={errors?.form} />
    {plain && <p className="brief"><strong>{services.map(service).join(' and ')} in {city}</strong>, within {miles} {unit === 'miles' && Number(miles) === 1 ? 'mile' : unit}. <button type="button" className="link" onClick={() => setWide(true)}>Change</button></p>}
    {!plain && <><Field label="City" error={errors?.city}>{(a) => <input {...a} value={city} placeholder="One city at a time" autoComplete="off" onChange={(e) => setCity(e.target.value)} />}</Field>
    <Field label={`Within, ${unit}`} error={errors?.miles}>{(a) => <input {...a} type="number" min={1} max={mostOf()} step="any" inputMode="decimal" value={miles} onChange={(e) => setMiles(e.target.value)} />}</Field>
    <fieldset className="opts kinds"><legend>Looking for</legend>{choices.map((k) => <label key={k}><input type="checkbox" checked={kinds.includes(k)} aria-invalid={errors?.services ? true : undefined} onChange={(e) => setKinds(e.target.checked ? [...kinds, k] : kinds.filter((x) => x !== k))} /><span>{service(k)}</span></label>)}{errors?.services && <p className="err"><TriangleAlert aria-hidden className="i" />{errors.services}</p>}</fieldset>
    <details className="plainopen" open={!!errors?.site || undefined}><summary>Say more about it</summary><div className="pair">
      <Field label="Something else you do" hint="Separate with commas">{(a) => <input {...a} value={other} onChange={(e) => setOther(e.target.value)} />}</Field>
      <Field label="Who you want as clients" hint="Separate with commas. Empty means the usual ones">{(a) => <input {...a} value={who} onChange={(e) => setWho(e.target.value)} />}</Field>
      <Field label="Your experience">{(a) => <select {...a} value={level} onChange={(e) => setLevel(e.target.value)}>{LEVELS.map(([id, t]) => <option key={id} value={id}>{t}</option>)}</select>}</Field>
      <Field label="Your portfolio" error={errors?.site}>{(a) => <input {...a} type="url" placeholder="https://" value={site} onChange={(e) => setSite(e.target.value)} />}</Field></div>
      <Field label="Details to look for" hint="For example a date, a style, or the least this one should pay">{(a) => <textarea {...a} rows={2} maxLength={500} value={details} onChange={(e) => setDetails(e.target.value)} />}</Field>
      <div className="workas"><span>You work as</span><Seg label="You work as" value={type} set={setType} options={[['individual', 'Individual'], ['business', 'Company']]} /></div></details></>}
    <button className="btn main" type="submit" disabled={paused} aria-disabled={busy || sending || undefined}><Glass aria-hidden className="i" />{busy ? 'Looking…' : sending ? 'Starting…' : 'Find leads'}</button>
  </form>;
}
