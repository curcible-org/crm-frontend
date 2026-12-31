// The first thing a new owner sees: a talk with Wayland, one on one, in place of a form. An owner can have it again later at #/onboarding.
// The server keeps the talk, so it goes on after a reload or on another device. What Wayland understood is a draft until the owner approves it.
import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, CircleAlert, Globe } from 'lucide-react';
import { ApiError, get, post, said } from '../app/api.ts';
import { Bones } from '../app/bones.tsx';
import { distance, fits, milesFrom, mostOf, shown, unitOf } from '../app/distance.ts';
import { Field, FormError, Tick, useErrorFocus } from '../app/forms.tsx';
import { nextSearch } from '../app/found.ts';
import { KnowsFields, Rows, knownRows } from '../app/knows.tsx';
import { By, Mark, Press } from '../app/parts.tsx';
import { changeWorkspace, keptFor, signOut, spaceOf, useMe, type Workspace } from '../app/session.ts';
import type { Errors } from '../app/store.tsx';
import { NOTHING, knownOf, linesOf, siteIn, tooMuch, typedOf, type Setup, type Talk } from '../core/setup.ts';

export function Onboarding({ again }: { /** the business was set up before */ again?: boolean }) {
  const me = useMe(), here = me.workspace;
  const [talk, setTalk] = useState<Talk | null>(null), [text, setText] = useState(''), [asked, setAsked] = useState(''), [problem, setProblem] = useState(''), [cut, setCut] = useState(false);
  const [typing, setByHand] = useState(false), [ready, setReady] = useState<Workspace | null>(null), [weekly, setWeekly] = useState(false);
  const byHand = typing || (!!talk?.form && !ready);
  const log = useRef<HTMLDivElement>(null), box = useRef<HTMLTextAreaElement>(null), wide = () => matchMedia('(min-width: 961px)').matches;
  const load = () => { setProblem(''); get<Talk>('/onboarding').then((t) => { setTalk(t); setCut(false); }, (e) => { setCut(true); setProblem(said(e)); }); };
  useEffect(load, []);
  useEffect(() => { document.title = again ? 'Talk with Wayland' : 'Meet Wayland'; }, [again]);
  useEffect(() => { if (talk && !talk.done && wide()) box.current?.focus({ preventScroll: true }); }, [talk]);
  // The newest words come into view, with what belongs to them under them.
  useEffect(() => { const bad = log.current?.querySelector('.meetlog > .problem'); (bad ?? log.current?.querySelector('.now'))?.scrollIntoView({ block: bad ? 'nearest' : 'start' }); }, [talk, asked, problem, byHand, ready]);
  useEffect(() => { if (ready) log.current?.querySelector<HTMLElement>('.now')?.focus({ preventScroll: true }); }, [ready]);

  const say = async (words: string) => {
    const t = words.trim(); if (!t || asked || !talk) return;
    setAsked(t); setText(''); setProblem('');
    try { setTalk(await post<Talk>('/onboarding', { text: t })); }
    catch (e) {
      // The answer may have been lost on its way back, after the server had kept it.
      const now = await get<Talk>('/onboarding').catch(() => null);
      if (now && (now.form || now.lines.length > talk.lines.length)) setTalk(now);
      else { setProblem(said(e)); setText((x) => (x.trim() ? x : t)); if (e instanceof ApiError && e.code === 'long') setByHand(true); }
    } finally { setAsked(''); }
  };
  const leave = (to: string, w: Workspace) => { location.hash = to; changeWorkspace(w); };
  const approve = async (setup: Setup) => {
    const w = await post<Workspace>('/onboarding/finish', { setup }), forms = keptFor(spaceOf(me));
    // Settings that were open before still hold the old values, and a save there would bring them back.
    for (const k of [...forms.keys()]) if (/^s:(studio|knows):/.test(k)) forms.delete(k);
    setReady(w); setTalk((t) => ({ lines: [], options: [], ...t, setup, done: true })); setByHand(false); setProblem('');
  };
  const skip = async () => { try { leave('#/', await post<Workspace>('/onboarding/finish')); } catch (e) { setProblem(said(e)); } };
  const find = async () => {
    // Only when they ticked it. If it can't be saved, Find customers offers it again.
    if (weekly && search) await post('/saved-searches', { search, every: 'week' }).catch(() => undefined);
    leave('#/finder', ready!);
  };
  const next = ready && nextSearch(ready, []), search = next?.city && next.services.length ? next : null;

  const lines = talk ? [...talk.lines, ...(asked ? [{ role: 'user' as const, text: asked }] : [])] : [], last = ready || typing ? -1 : lines.map((l) => l.role).lastIndexOf('assistant');
  const reading = asked && !lines.some((l) => l.pages) ? siteIn(asked) : '', start = !!talk && lines.length === 1 && !byHand && !ready;
  const setup = talk?.setup ?? NOTHING;
  return <div className="meet" data-start={start || undefined}>
    <header><span className="meetname"><Mark size={20} />Wayland</span>
      {!ready && (again ? <a className="btn quiet" href="#/settings/knows">Close</a> : <Press className="btn quiet" go={skip}>Skip for now</Press>)}
      <Press className="btn quiet" go={() => signOut().catch((e) => setProblem(said(e)))}>Sign out</Press></header>
    <main ref={log}><h1 className="sr">Talk with Wayland</h1><div className="meetlog">
      <div className="meetlines" role="log" aria-label="What was said">{lines.map((l, i) => (l.role === 'user' ? <p key={i} className="mine">{l.text}</p>
        : <div key={i} className={i === last ? 'its now' : 'its'}>{!!l.pages && <p className="readnote"><Globe aria-hidden className="i" />Read {l.pages} {l.pages === 1 ? 'page' : 'pages'} of your website</p>}<p>{l.text}</p></div>))}</div>
      {!talk && !cut && <Bones what="your talk with Wayland" shape="rows" />}
      {asked && <p className="meetwait" role="status"><span className="dots" aria-hidden><i /><i /><i /></span><span className={reading ? '' : 'sr'}>{reading ? `Reading ${reading}` : 'Wayland is thinking'}</span></p>}
      {byHand ? <ByHand setup={setup} country={here.country} approve={approve} back={talk?.form ? undefined : () => { setByHand(false); setProblem(''); if (!talk) load(); }} />
        : talk?.done && <Understood setup={setup} country={here.country} approved={!!ready} busy={!!asked} approve={() => approve(setup)} change={() => setByHand(true)} />}
      {problem && !byHand && <div className="problem" role="alert"><CircleAlert aria-hidden className="i" /><div><p>{problem}</p><p className="acts"><button type="button" className="btn small" onClick={() => (talk ? void say(text) : load())}>Try again</button><button type="button" className="btn small quiet" onClick={() => setByHand(true)}>Fill it in myself</button></p></div></div>}
      {ready && <div className="its now" tabIndex={-1}><p>{again ? 'Thank you. I’ll work from this from now on.' : `Good to know you${setup.person ? `, ${setup.person.split(' ')[0]}` : ''}. What would you like to do first?`}</p></div>}
    </div></main>
    {ready ? <footer><div className="meetfoot">{again ? <p className="acts"><button type="button" className="btn main" onClick={() => leave('#/settings/knows', ready)}>Back to Settings</button></p> : <>
        {search && <Tick label="Also look for new customers every week" checked={weekly} set={setWeekly} />}
        <p className="acts">{search && <Press className="btn main" go={find}>Find customers now</Press>}<button type="button" className={search ? 'btn' : 'btn main'} onClick={() => leave('#/settings/email', ready)}>Connect my email first</button><button type="button" className="btn quiet" onClick={() => leave('#/', ready)}>Look around first</button></p></>}</div></footer>
      : talk && !byHand && <footer><div className="meetfoot">
        {!asked && !problem && talk.options.length > 0 && <div className="nexts" role="group" aria-label="Answers to pick">{talk.options.map((x) => <button key={x} type="button" onClick={() => void say(x)}>{x}</button>)}</div>}
        <form className="meetbox" onSubmit={(e) => { e.preventDefault(); void say(text); }}>
          <textarea ref={box} aria-label="Your answer" rows={1} maxLength={2000} placeholder={talk.done ? 'Something not right? Tell me' : 'Type your answer'} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void say(text); } }} />
          <button aria-label="Send" title="Send" disabled={!text.trim() || !!asked}><ArrowUp aria-hidden className="i" /></button></form>
      </div></footer>}
  </div>;
}

/** What Wayland understood. A draft until the owner says it is right. */
function Understood({ setup: s, country, approved, busy, approve, change }: { setup: Setup; country: Workspace['country']; approved: boolean; busy: boolean; approve: () => Promise<void>; change: () => void }) {
  const [bad, setBad] = useState('');
  return <section className={approved ? 'draft settled' : 'draft'} aria-label="What Wayland understood"><By sent={approved && 'Approved by you'} is="Draft by Wayland, not saved yet" />
    <Rows rows={[['You', s.person], ['Business', s.business], ['Works as', s.trade, true], ['Offers', s.services, true], ['Works in', s.city && `${s.city}, ${distance(s.radius_miles, s.country ?? country)} around`, true], ['Website', s.website], ...knownRows(s, 'target_clients')]} />
    <FormError text={bad} />
    {!approved && <p className="acts"><Press className="btn main" disabled={busy} go={() => approve().catch((e) => setBad(said(e)))}><Check aria-hidden className="i" />That’s right</Press><button type="button" className="btn" disabled={busy} onClick={change}>Change something</button></p>}</section>;
}

/** The same, typed. It works without the assistant, so nobody is stuck. */
function ByHand({ setup: s, country, approve, back }: { setup: Setup; country: Workspace['country']; approve: (s: Setup) => Promise<void>; back?: () => void }) {
  const [c, setC] = useState(s.country ?? country), [plain, setPlain] = useState({ person: s.person, business: s.business, trade: s.trade, city: s.city, website: s.website ?? '' }), [services, setServices] = useState(s.services.join('\n')), [far, setFar] = useState(shown(s.radius_miles, c)), [knows, setKnows] = useState(typedOf(s));
  const [errors, setErrors] = useState<Errors>(), [busy, setBusy] = useState(false), ref = useErrorFocus(errors);
  const one = (key: keyof typeof plain, label: string, most: number, hint?: string) => <Field label={label} hint={hint} error={errors?.[key]}>{(a) => <input {...a} type="text" maxLength={most} value={plain[key]} onChange={(e) => setPlain({ ...plain, [key]: e.target.value })} />}</Field>;
  const save = async () => {
    const trade = plain.trade.trim(), kinds = linesOf(services);
    const wrong = Object.entries({ trade: !/^\p{L}[\p{L} &'’/-]{1,39}$/u.test(trade) && 'Enter a few words, such as event planner.', services: (kinds.length > 12 && 'Keep the 12 that matter most.') || (kinds.some((x) => x.length > 40) && 'Keep each line under 40 letters.'), far: !fits(far, c) && `Enter a distance from 1 to ${mostOf(c)} ${unitOf(c)}.`, ...tooMuch(knows) }).filter(([, v]) => v);
    if (wrong.length) return setErrors(Object.fromEntries(wrong) as Record<string, string>);
    setBusy(true); setErrors(undefined);
    try { await approve({ ...plain, trade, country: c, website: plain.website.trim() || null, services: kinds, radius_miles: milesFrom(far, s.radius_miles, c), ...knownOf(knows) }); } catch (e) { setErrors({ form: said(e) }); setBusy(false); }
  };
  return <form ref={ref} className="card meetform now" noValidate onSubmit={(e) => { e.preventDefault(); if (!busy) void save(); }}><h2>Your business</h2><FormError text={errors?.form} />
    <div className="pair">{one('person', 'Your name', 80)}{one('business', 'Business name', 120)}</div>
    <div className="pair">{one('trade', 'Works as', 40, 'Such as photographer or plumber')}{one('website', 'Website', 500, 'Optional')}</div>
    <Field label="Offers" hint="One kind of work per line" error={errors?.services}>{(a) => <textarea {...a} rows={3} value={services} onChange={(e) => setServices(e.target.value)} />}</Field>
    <div className="pair">{one('city', 'Town', 80)}<Field label={`How far, in ${unitOf(c)}`} error={errors?.far}>{(a) => <input {...a} type="text" inputMode="decimal" value={far} onChange={(e) => setFar(e.target.value)} />}</Field>
      <Field label="Country">{(a) => <select {...a} value={c} onChange={(e) => { const to = e.target.value as typeof c; if (Number(far)) setFar(shown(milesFrom(far, s.radius_miles, c), to)); setC(to); }}><option value="US">United States</option><option value="CA">Canada</option></select>}</Field></div>
    <KnowsFields value={knows} put={setKnows} errors={errors} />
    <p className="acts"><button type="submit" className="btn main" disabled={busy} aria-busy={busy || undefined}>That’s right</button>{back && <button type="button" className="btn quiet" onClick={back}>Back to the talk</button>}</p></form>;
}
