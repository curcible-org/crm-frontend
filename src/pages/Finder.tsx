// Lead Finder: look for public posts from people who want a photographer, then check each one by hand.
import { useEffect } from 'react';
import { LoaderCircle, Search, TriangleAlert } from 'lucide-react';
import { TODAY } from '../core/model.ts';
import type { Row } from '../core/rules.ts';
import { ALLOWANCE, POST_STATE, spend } from '../core/crm.ts';
import { rowFor, stamp, type Run } from '../core/studio.ts';
import { Empty, Flag, Head, Pager, Ready } from '../app/parts.tsx';
import { Field, FormError, Tick, useErrorFocus } from '../app/forms.tsx';
import { useForm, useKept, useStore } from '../app/store.tsx';

const WHAT = ['Any celebration', 'Weddings', 'Birthdays', 'Baby showers', 'Anniversaries'], PER_PAGE = 25;
const result = (r: Run) => (r.state === 'running' ? 'Looking now' : r.state === 'failed' ? 'Failed. Posts may have been missed' : r.state === 'unknown' ? 'No answer. It may have found posts' : r.found === 0 ? 'Finished, no posts found' : `Finished, ${r.fresh} new and ${r.found - r.fresh} already here`);

export function Finder() {
  const { state, href, go, open, load } = useStore(), [tab, setTab] = useKept<'posts' | 'runs'>('d:tab', 'posts'), [show, setShow] = useKept('d:show', 'To check'), [place, setPlace] = useKept('d:in', ''), [page, setPage] = useKept('d:page', 0), cost = spend(state), running = state.runs.find((r) => r.state === 'running');
  const posts = state.sources.filter((s) => s.post), places = [...new Set(posts.map((p) => p.post!.searchedCity))].sort(), list = posts.filter((p) => (!show || POST_STATE[p.status] === show) && (!place || p.post!.searchedCity === place)), n = (x: string) => posts.filter((p) => POST_STATE[p.status] === x).length, left = n('To check'), pages = Math.ceil(list.length / PER_PAGE), at = Math.min(page, Math.max(0, pages - 1));
  useEffect(() => { if (running) { setTab('posts'); setShow('To check'); setPlace(''); } }, [running?.id]);
  return <div className="page finder">
    <Head title="Lead Finder" sub={load === 'ready' ? `${left} ${left === 1 ? 'post' : 'posts'} to check` : ' '} />
    <Ask />
    <p className="meter"><strong>US${cost.known.toFixed(2)} of US${ALLOWANCE}.00</strong> used this month, shared by every search.{cost.unknown > 0 && ` ${cost.unknown} ${cost.unknown === 1 ? 'search' : 'searches'} did not report a cost, so the real amount may be higher.`}</p>
    {!running && (state.runs[0]?.state === 'failed' || state.runs[0]?.state === 'unknown') && <p className="note care"><TriangleAlert aria-hidden className="i" /><span>The last search, in {state.runs[0].place}, {state.runs[0].state === 'failed' ? 'failed. Posts may have been missed.' : 'did not answer. It may have found posts and may have cost money.'} <button className="link" onClick={() => setTab('runs')}>See searches</button></span></p>}
    {running && <p className="running" role="status"><LoaderCircle aria-hidden className="i spin" />Looking in {running.place}. You can keep working.</p>}
    <nav className="tabs" aria-label="Show"><button aria-pressed={tab === 'posts'} onClick={() => setTab('posts')}>Posts<span className="n">{posts.length}</span></button><button aria-pressed={tab === 'runs'} onClick={() => setTab('runs')}>Searches<span className="n">{state.runs.length}</span></button></nav>
    <Ready what="posts">{tab === 'posts' ? <>
      <div className="tools"><label><select aria-label="State" value={show} onChange={(e) => { setShow(e.target.value); setPage(0); }}><option value="">Every state</option>{['To check', 'Put off', 'Became a lead', 'Dismissed'].map((x) => <option key={x} value={x}>{x} ({n(x)})</option>)}</select></label><label><select aria-label="Found by a search in" value={place} onChange={(e) => { setPlace(e.target.value); setPage(0); }}><option value="">Every search</option>{places.map((x) => <option key={x}>{x}</option>)}</select></label></div>
      {!list.length ? <Empty title={show === 'To check' && !place ? 'Every post has been checked' : 'No posts here'} action={show !== '' || place ? <button className="btn" onClick={() => { setShow(''); setPlace(''); }}>Show every post</button> : undefined}>{show === 'To check' && !place ? 'New ones appear here after a search.' : ''}</Empty>
        : <><table className="grid posts"><caption className="sr">Posts found, newest first</caption><thead><tr><th scope="col">What they ask for</th><th scope="col">Where</th><th scope="col">When</th><th scope="col">Found in</th><th scope="col">State</th><th scope="col"><span className="sr">What you can do</span></th></tr></thead>
          <tbody>{list.slice(at * PER_PAGE, (at + 1) * PER_PAGE).map((s) => {
            const p = s.post!, row: Row | undefined = rowFor(state, s.status === 'linked' ? s.eventId! : s.id), to = s.status === 'dismissed' ? undefined : row?.id;
            return <tr key={s.id} className={to ? '' : 'still'} onClick={(e) => { if (to && !(e.target as HTMLElement).closest('a, button')) go('record', to); }}><th scope="row">{to ? <a href={href('record', to)}>{p.celebration}</a> : p.celebration}<small>{p.excerpt}</small></th><td className="ev">{p.eventCity}{p.eventCity.split(',')[0] !== p.searchedCity && <small>by a {p.searchedCity} search</small>}</td><td className="dt">{p.dateText}</td><td className="evd">{p.foundIn}{row && s.status !== 'linked' && <Flag row={row} />}</td><td className="stg">{POST_STATE[s.status]}{s.reason && <small>{s.reason}</small>}</td>
              <td className="act">{row && (s.status === 'unverified' || s.status === 'deferred') && (p.access === 'open' ? <button className="btn small" onClick={() => open('verify', row)} aria-label={`Check it, ${p.celebration} in ${p.eventCity}`}>Check it</button> : <button className="btn small" onClick={() => open('dismiss', row)} aria-label={`Dismiss the ${p.celebration} post in ${p.eventCity}`}>Dismiss</button>)}{s.status === 'linked' && row && <a className="btn small" href={href('record', row.id)}>Open lead</a>}</td></tr>;
          })}</tbody></table><Pager page={at} pages={pages} set={setPage} label="Pages of posts" /></>}
    </> : <table className="grid runs"><caption className="sr">Searches, newest first</caption><thead><tr><th scope="col">Where</th><th scope="col">Looking for</th><th scope="col">Started</th><th scope="col">Result</th><th scope="col" className="num">Cost</th></tr></thead>
      <tbody>{state.runs.map((r) => <tr key={r.id} className="still"><th scope="row">{r.place}<small>{r.country}</small></th><td className="ev">{r.what}</td><td className="dt">{stamp(r.at)}</td><td className={`nx ${r.state}`}>{(r.state === 'failed' || r.state === 'unknown') && <TriangleAlert aria-hidden className="i" />}{result(r)}</td><td className="num">{r.cost === null ? (r.state === 'running' ? '' : 'Not reported') : `US$${r.cost.toFixed(2)}`}</td></tr>)}</tbody></table>}
    </Ready>
  </div>;
}
function Ask() {
  const { state } = useStore(), f = useForm('find:', () => undefined), ref = useErrorFocus(f.errors), [country, setCountry] = useKept('find:c', 'Canada'), [place, setPlace] = useKept('find:p', ''), [what, setWhat] = useKept('find:w', WHAT[0]), [again, setAgain] = useKept('find:a', false), busy = state.runs.some((r) => r.state === 'running');
  const silent = state.runs.some((r) => r.state === 'unknown' && r.at.slice(0, 10) === TODAY && r.place.toLowerCase() === place.trim().toLowerCase());
  return <form ref={ref} className="ask" data-form="search" noValidate onSubmit={(e) => { e.preventDefault(); f.send({ type: 'search', key: f.key, country, place, what, again }); }}>
    <FormError text={f.errors?.form} />
    <Field label="Country" error={f.errors?.country}>{(a) => <select {...a} value={country} onChange={(e) => setCountry(e.target.value)}><option>Canada</option><option>United States</option></select>}</Field>
    <Field label="City" error={f.errors?.place}>{(a) => <input {...a} value={place} placeholder="One city at a time" onChange={(e) => setPlace(e.target.value)} />}</Field>
    <Field label="Looking for">{(a) => <select {...a} value={what} onChange={(e) => setWhat(e.target.value)}>{WHAT.map((w) => <option key={w}>{w}</option>)}</select>}</Field>
    <button className="btn main" type="submit" disabled={busy}><Search aria-hidden className="i" />Find posts</button>
    {(silent || f.errors?.again) && <Tick label="Search again, even if it costs twice" checked={again} set={setAgain} error={f.errors?.again} />}
    <p className="hint">Practice search. The posts and the cost shown are invented, and no money is spent. The real one looks at public posts and uses the monthly allowance.</p>
  </form>;
}
