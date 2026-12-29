// The first thing a new owner sees, at #/onboarding: one question a screen. After their name and website, Wayland (the agent
// of the setup chat) asks its own questions, each as a page with its choices. It opens once; after that they land on Today or Find.
import { useEffect, useState, type ReactNode } from 'react';
import { Check, CircleAlert, Plus } from 'lucide-react';
import { patch, post, put, said } from '../app/api.ts';
import { Mark } from '../app/parts.tsx';
import { changeWorkspace, signOut, spaceOf, studioChanged, useMe, type Workspace } from '../app/session.ts';
import { FIRST_NAME, FIRST_STUDIO } from './Gate.tsx';

interface Setup { trade: string; services: string[]; city: string; radius_miles: number; country?: 'CA' | 'US' | null; website?: string | null; target_clients: string[] }
type Part = 'where' | 'business' | 'customers';
interface Answer { reply: string; setup: Setup; options: string[]; done: boolean; read: { pages: number } | null; step?: Part | 'done' | null }
interface Line { role: 'user' | 'assistant'; text: string }
/** About you and the website are asked here; then Wayland, the same agent as the setup chat, asks its own questions one page at a time. */
type Step = 'you' | 'business' | 'site' | 'review' | 'ask' | 'goals';
/** One of Wayland's questions as it asked it, with the choices it gave. */
interface Asked { reply: string; options: string[]; setup: Setup; note?: string; step?: Part | 'done' | null }
/** Pages asked here after the website, filled in with what Wayland already knows; its own questions come after them. */
type Page = 'where' | 'trade' | 'sell' | 'customers';
interface Review { pages: Page[]; at: number; then: Asked | 'done'; was: Setup; offers: string[]; note?: string }
const AREA_OF: Record<Page, number> = { where: 2, trade: 3, sell: 3, customers: 4 };
const PART_AREA: Record<Part, number> = { where: 2, business: 3, customers: 4 };
/** The step a page ends, when Wayland may ask extra questions about it before the next one. */
const ENDS: Partial<Record<Page, Part>> = { where: 'where', sell: 'business', customers: 'customers' };
/** Extra questions of Wayland's about the step just answered: the page they came from, and what follows them. */
interface Extra { from: Review; next: Review | null; base: number }

const STEPS: Step[] = ['you', 'business', 'site', 'review', 'ask', 'goals'];
/** The main steps the bar counts. Where they work is asked here right after the website; then Wayland asks what it still needs. */
const AREAS = ['About you', 'Website', 'Target location', 'Your business', 'Customers', 'Goals'];
const EMPTY: Setup = { trade: '', services: [], city: '', radius_miles: 25, target_clients: [] };
const SITE = /^(?:https?:\/\/)?(?:www\.)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?$/i;
const MILES = [10, 25, 50, 100];
const GOALS = ['Find new customers', 'Follow up with leads', 'Send quotes', 'Book jobs', 'Get paid on time', 'Something else'];
const FIND = GOALS[0];

/** Which main step a question of Wayland's belongs to: the first thing it still needs. */
const areaOf = (s: Setup) => (!s.city ? 2 : !s.trade || !s.services.length ? 3 : !s.target_clients.length ? 4 : 5);
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
/** Its reply as a page: the question is the heading, anything said before it the line under. */
const split = (reply: string) => {
  const parts = reply.replace(/^Mock:\s*/, '').match(/[^.?!]+[.?!]*/g)?.map((x) => x.trim()).filter(Boolean) ?? [reply];
  const at = parts.map((x) => x.endsWith('?')).lastIndexOf(true);
  return at < 0 ? { title: parts.join(' '), sub: '' } : { title: parts.slice(at).join(' '), sub: parts.slice(0, at).join(' ') };
};

export function Onboarding() {
  const me = useMe(), name = me.workspace.name, key = `setup:${spaceOf(me)}`;
  // Sign-up only asked for an email and a password; these start empty until the owner names themself and the business.
  const [person, setPerson] = useState(me.user.name === FIRST_NAME(me.user.email) ? '' : me.user.name), [business, setBusiness] = useState(name === FIRST_STUDIO ? '' : name);
  // A reload in the middle carries on where it was.
  const [kept] = useState(() => { try { return JSON.parse(sessionStorage.getItem(key) ?? 'null'); } catch { return null; } });
  const [asked, setAsked] = useState<Asked[]>(kept?.asked ?? []), q = asked[asked.length - 1];
  const [step, setStep] = useState<Step>(STEPS.includes(kept?.step) && (kept.step !== 'ask' || q) && (kept.step !== 'review' || kept.review?.pages) ? kept.step : kept?.step ? 'site' : 'you'), [setup, setSetup] = useState<Setup>({ ...EMPTY, ...kept?.setup });
  const [lines, setLines] = useState<Line[]>(kept?.lines ?? []), [goals, setGoals] = useState<string[]>(kept?.goals ?? []);
  const [site, setSite] = useState(kept?.setup?.website ?? ''), [busy, setBusy] = useState(''), [problem, setProblem] = useState('');
  const [text, setText] = useState(''), [picked, setPicked] = useState<string[]>([]), [miles, setMiles] = useState(25);
  const [review, setReview] = useState<Review | null>(kept?.review?.pages ? kept.review : null), [extra, setExtra] = useState<Extra | null>(kept?.extra ?? null), [backward, setBackward] = useState(false);
  useEffect(() => { sessionStorage.setItem(key, JSON.stringify({ step: step === 'review' && !review ? 'site' : step, setup, lines, asked, goals, review, extra })); }, [step, setup, lines, asked, goals, review, extra]);
  useEffect(() => { document.title = name === FIRST_STUDIO ? 'Set up Wayland' : `Set up ${name}`; if (location.hash !== '#/onboarding') history.replaceState(null, '', '#/onboarding'); }, [name]);
  useEffect(() => { setProblem(''); setText(''); setPicked([]); document.querySelector<HTMLElement>('.onb2 h1')?.focus(); }, [step, asked.length, review?.at]);

  /** Saves what is known so far, also when they skip, and opens the app. */
  const finish = async (to: string) => {
    if (busy) return; setBusy('Opening your workspace'); setProblem('');
    try { const w = await post<Workspace>('/onboarding/finish', { setup }); sessionStorage.removeItem(key); location.hash = to; changeWorkspace(w); } catch (e) { setProblem(said(e)); setBusy(''); }
  };
  /** One answer to Wayland. When it has all it needs the last page follows; otherwise its next question is the next page. */
  const talk = async (said_: string, waiting: string, now: Setup = setup, website?: string) => {
    const all: Line[] = [...lines, { role: 'user', text: said_ }];
    setBusy(waiting); setProblem('');
    try {
      const a = await post<Answer>('/onboarding', { messages: all.slice(-40), setup: now, ...(website && { website }) });
      const known = { ...EMPTY, ...a.setup };
      setLines([...all, { role: 'assistant', text: a.reply }]); setSetup(known);
      const note = a.read?.pages ? `Read ${a.read.pages} ${a.read.pages === 1 ? 'page' : 'pages'} of your website.` : undefined;
      const then: Asked | 'done' = a.done ? 'done' : { reply: a.reply, options: a.options, setup: known, step: a.step };
      return { then, known, note, options: a.done ? [] : a.options };
    } catch (e) { setProblem(said(e)); return null; } finally { setBusy(''); }
  };
  /** After the website: where, what kind of business, what it sells, and the customers when the website named them. Nothing is passed by unseen. */
  const open = (r: { then: Asked | 'done'; known: Setup; note?: string; options: string[] } | null) => {
    if (!r) return;
    const pages: Page[] = ['where', 'trade', 'sell', ...(r.known.target_clients.length ? ['customers' as const] : [])];
    setReview({ pages, at: 0, then: r.then, was: r.known, offers: r.known.services.length ? [] : r.options, note: r.note }); setStep('review');
  };
  const land = (then: Asked | 'done', note?: string) => {
    setReview(null);
    if (then === 'done') return setStep('goals');
    setAsked((x) => [...x, { ...then, note }]); setStep('ask');
  };
  const back = () => {
    setBackward(true);
    if (step === 'goals') return setStep(q ? 'ask' : 'site');
    if (step === 'ask' && extra && asked.length <= extra.base + 1) { setAsked((x) => x.slice(0, extra.base)); setReview(extra.from); setExtra(null); return setStep('review'); }
    if (step === 'review' && review && review.at > 0) return setReview({ ...review, at: review.at - 1, was: setup });
    if (step === 'review' || (step === 'ask' && asked.length <= 1)) { setReview(null); setExtra(null); setAsked([]); return setStep('site'); }
    if (step === 'ask' && asked.length > 1) return setAsked((x) => x.slice(0, -1));
    setStep(STEPS[Math.max(0, STEPS.indexOf(step) - 1)]);
  };

  const next = async () => {
    if (busy) return;
    setBackward(false);
    if (step === 'you') {
      setBusy('Saving');
      try { if (person.trim() !== me.user.name) { await patch('/team/you', { name: person.trim() }); await studioChanged(); } setStep('business'); } catch (e) { setProblem(said(e)); } finally { setBusy(''); }
    } else if (step === 'business') {
      setBusy('Saving');
      // Optional: without one, the business goes by the owner's name, never by the stand-in.
      const called = business.trim() || (name === FIRST_STUDIO ? (person.trim() || me.user.name) : name);
      try { if (called !== name) changeWorkspace(await put<Workspace>('/workspace', { name: called })); setStep('site'); } catch (e) { setProblem(said(e)); } finally { setBusy(''); }
    } else if (step === 'site') {
      const address = site.trim();
      if (!address) return open(await talk('I don’t have a website yet.', 'One moment'));
      if (!SITE.test(address)) return setProblem('Enter a website address, such as yourbusiness.com.');
      open(await talk(address, `Reading ${address.replace(/^https?:\/\//, '')}`, { ...setup, website: null }, address));
    } else if (step === 'review' && review) {
      // Only a change goes back to Wayland, and what it says next replaces what it said before.
      const page = review.pages[review.at], was = review.was;
      const said_ = page === 'where' && (setup.city.trim() !== was.city || setup.radius_miles !== was.radius_miles) ? `I work from ${setup.city.trim()}, up to ${setup.radius_miles} miles away.`
        : page === 'trade' && (setup.trade.trim() !== was.trade || !setup.services.length) ? `I am a ${setup.trade.trim()}.`
        : page === 'sell' && !same(setup.services, was.services) ? `I sell ${setup.services.join(', ')}.`
        : page === 'customers' && !same(setup.target_clients, was.target_clients) ? `My best customers: ${setup.target_clients.join(', ')}.` : '';
      // The end of a step goes to Wayland even unchanged, so it can ask its extra questions about it.
      const part = ENDS[page], message = said_ || (part && part !== 'where' ? 'Yes, that is right.' : '');
      let r = { then: review.then, known: setup, offers: review.offers };
      if (message) {
        const a = await talk(message, 'Wayland is thinking');
        if (!a) return;
        r = { then: a.then, known: a.known, offers: page === 'trade' ? a.options : review.offers };
      }
      const following = review.at + 1 < review.pages.length ? { ...review, at: review.at + 1, then: r.then, was: r.known, offers: r.offers, note: undefined } : null;
      if (part && r.then !== 'done' && r.then.step === part) {
        setExtra({ from: review, next: following, base: asked.length });
        setAsked((x) => [...x, r.then as Asked]); return setStep('ask');
      }
      if (following) setReview(following); else land(r.then);
    } else if (step === 'ask') {
      const words = [...picked, text.trim()].filter(Boolean).join(', ');
      const r = await talk(where ? `${words}, up to ${miles} miles away.` : words, 'Wayland is thinking');
      if (!r) return;
      if (extra) {
        // More about the same step stays in it; then the pages after it carry on.
        if (r.then !== 'done' && r.then.step === q.step) return setAsked((x) => [...x, r.then as Asked]);
        setExtra(null);
        if (extra.next) { setReview({ ...extra.next, then: r.then, was: r.known }); return setStep('review'); }
      }
      land(r.then);
    } else if (step === 'goals') await finish(goals.includes(FIND) ? '#/finder' : '#/');
  };
  const at = step === 'you' || step === 'business' ? 0 : step === 'site' ? 1 : step === 'goals' ? 5 : step === 'review' && review ? AREA_OF[review.pages[review.at]] : q.step && q.step !== 'done' ? PART_AREA[q.step] : areaOf(q.setup);
  const where = step === 'ask' && at === 2 && !q.setup.city;
  const change = (more: Partial<Setup>) => setSetup((x) => ({ ...x, ...more }));
  const page_ = review?.pages[review.at];
  const checked = page_ === 'where' ? !!setup.city.trim() : page_ === 'trade' ? !!setup.trade.trim() : page_ === 'sell' ? setup.services.length > 0 : setup.target_clients.length > 0;
  const ready = { review: checked, you: person.trim().length > 1, business: business.trim().length !== 1, site: true, ask: picked.length > 0 || !!text.trim(), goals: goals.length > 0 }[step];
  const page = step === 'ask' ? split(q.reply) : null;
  // An extra question about the same step comes up from below; a main question comes in from the side.
  const extraQ = step === 'ask' && (!!extra || (asked.length > 1 && !!q.step && asked[asked.length - 2].step === q.step));

  return <main className="onb2">
    <header>
      <span className="ob-brand"><Mark size={20} /><b>Wayland</b>{name !== FIRST_STUDIO && <span className="ob-who">{name}</span>}</span>
      <nav className="ob-top"><button className="onblink" disabled={!!busy} onClick={() => void finish('#/')}>Skip setup</button><button className="onblink" onClick={() => { signOut().catch((e) => setProblem(said(e))); }}>Sign out</button></nav>
    </header>
    <div className="ob-bar" role="progressbar" aria-label="Setting up" aria-valuemin={1} aria-valuemax={AREAS.length} aria-valuenow={at + 1} aria-valuetext={`Step ${at + 1} of ${AREAS.length}, ${AREAS[at]}`}><i style={{ width: `${((at + 1) / AREAS.length) * 100}%` }} /></div>
    <section className="onbq" data-move={extraQ ? 'up' : 'side'} data-back={backward || undefined} key={`${step}${asked.length}${review?.at ?? ''}`}>
      <p className="ob-count">Step {at + 1} of {AREAS.length} · {AREAS[at]}</p>
      {step === 'you' && <Screen title="What’s your name?" sub="So I know what to call you.">
        <input className="ob-big" maxLength={120} autoComplete="name" aria-label="Your name" placeholder="Maya Patel" value={person} onChange={(e) => setPerson(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && ready) void next(); }} autoFocus />
      </Screen>}
      {step === 'business' && <Screen title="What’s your business called?" sub="Optional. Without one, customers see your name.">
        <input className="ob-big" maxLength={120} autoComplete="organization" aria-label="Business name" placeholder="Maple Lane Bakery" value={business} onChange={(e) => setBusiness(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && ready) void next(); }} autoFocus />
      </Screen>}
      {step === 'site' && <Screen title="What’s your website?" sub="I’ll read it and fill in what I can.">
        <input className="ob-big" type="url" inputMode="url" autoComplete="url" aria-label="Website" placeholder="yourbusiness.com" value={site} onChange={(e) => setSite(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void next(); }} autoFocus />
        <button className="onblink" disabled={!!busy} onClick={async () => { setSite(''); open(await talk('I don’t have a website yet.', 'One moment')); }}>I don’t have a website yet</button>
      </Screen>}
      {step === 'review' && review && page_ === 'trade' && <Screen title={review.was.trade ? 'Is this your kind of business?' : 'What kind of business is it?'} sub={review.was.trade ? 'Change it if it is not right.' : 'One or two words.'}>
        <input className="ob-big" maxLength={40} aria-label="Kind of business" placeholder="Photographer, baker, plumber" value={setup.trade} onChange={(e) => change({ trade: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter' && ready) void next(); }} autoFocus />
      </Screen>}
      {step === 'review' && review && page_ === 'sell' && <Screen title={review.was.services.length ? 'Is this what you sell?' : 'What do you sell?'} sub="Choose all that fit, or add your own.">
        <Pick options={[...new Set([...review.was.services, ...review.offers])]} chosen={setup.services} many onChange={(services) => change({ services })} add="Add something you sell" max={8} />
      </Screen>}
      {step === 'review' && review && page_ === 'where' && <Screen title={review.was.city ? 'Is this where you work?' : 'Where do you want customers?'} sub={review.note ?? (review.was.city ? 'Change anything that is not right.' : 'The town you work from, and how far you go.')} done={!!review.note}>
        <input className="ob-big" maxLength={80} aria-label="Town" placeholder="Austin, TX" autoFocus={!review.was.city} onKeyDown={(e) => { if (e.key === 'Enter' && ready) void next(); }} value={setup.city} onChange={(e) => change({ city: e.target.value })} />
        <div className="ob-chips" role="radiogroup" aria-label="How far you go">{MILES.map((m) => <button key={m} role="radio" aria-checked={setup.radius_miles === m} onClick={() => change({ radius_miles: m })}>{m} miles</button>)}</div>
      </Screen>}
      {step === 'review' && review && page_ === 'customers' && <Screen title="Are these your best customers?" sub={review.note ?? 'Change anything that is not right.'} done={!!review.note}>
        <Pick options={review.was.target_clients} chosen={setup.target_clients} many onChange={(target_clients) => change({ target_clients })} add="Someone else" max={8} />
      </Screen>}
      {step === 'ask' && page && <Screen title={page.title} sub={q.note ?? ''} done={!!q.note}>
        {q.options.length > 0
          ? <Pick options={q.options} chosen={picked} many onChange={setPicked} add="Add your own" max={8} key={q.reply} />
          : <input className="ob-big" maxLength={200} aria-label={page.title} placeholder="Type your answer" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && ready) void next(); }} autoFocus />}
        {where && <div className="ob-chips" role="radiogroup" aria-label="How far you go">{MILES.map((m) => <button key={m} role="radio" aria-checked={miles === m} onClick={() => setMiles(m)}>{m} miles</button>)}</div>}
      </Screen>}
      {step === 'goals' && <Screen title="What should I help with first?" sub="Choose all that interest you. You can change everything later in Settings.">
        <Pick options={GOALS} chosen={goals} many onChange={setGoals} />
      </Screen>}
      {busy && <p className="ob-wait" role="status"><i /><i /><i /><span>{busy}</span></p>}
      {problem && <p className="problem" role="alert"><CircleAlert aria-hidden className="i" />{problem}</p>}
    </section>
    <footer><div>
      {STEPS.indexOf(step) > 0 ? <button className="onblink" disabled={!!busy} onClick={back}>Back</button> : <span />}
      <button className="btn main ob-go" disabled={!!busy || !ready} onClick={() => void next()}>{step === 'goals' ? 'Finish' : 'Continue'}</button>
    </div></footer>
  </main>;
}

function Screen({ title, sub, done, children }: { title: string; sub: string; done?: boolean; children: ReactNode }) {
  return <><h1 tabIndex={-1}>{title}</h1>{sub && <p className={done ? 'ob-sub ob-read' : 'ob-sub'}>{done && <Check aria-hidden className="i" />}{sub}</p>}<div className="ob-answer">{children}</div></>;
}

/** Cards to tick, with one more of their own. */
function Pick({ options, chosen, onChange, many, add, max = 12 }: { options: string[]; chosen: string[]; onChange: (v: string[]) => void; many?: boolean; add?: string; max?: number }) {
  const [own, setOwn] = useState(''), [extra, setExtra] = useState<string[]>([]);
  const all = [...new Set([...options, ...extra])];
  const flip = (o: string) => onChange(chosen.includes(o) ? chosen.filter((x) => x !== o) : many ? [...chosen, o].slice(0, max) : [o]);
  // Type and press Enter: it becomes a chosen card, and the box stays ready for the next one.
  const keep = () => { const o = own.trim().slice(0, 60); if (!o) return; setExtra((x) => (x.includes(o) ? x : [...x, o])); if (!chosen.includes(o)) onChange([...chosen, o].slice(0, max)); setOwn(''); };
  return <div className="ob-cards" role="group">
    {all.map((o) => <button key={o} role="checkbox" aria-checked={chosen.includes(o)} onClick={() => flip(o)}><span>{o}</span><i aria-hidden>{chosen.includes(o) && <Check className="i" />}</i></button>)}
    {add && <label className="ob-own"><Plus aria-hidden className="i" /><input className="ob-add-input" maxLength={60} placeholder={add} value={own} onChange={(e) => setOwn(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); keep(); } if (e.key === 'Escape') setOwn(''); }} onBlur={keep} /></label>}
  </div>;
}
