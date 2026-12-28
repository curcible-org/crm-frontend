// The first thing a new owner sees, at #/onboarding: one question a screen. Wayland reads the website, suggests the choices,
// and suggests choices. It opens once; after that they land on Today or Find.
import { useEffect, useState, type ReactNode } from 'react';
import { Check, CircleAlert, Plus } from 'lucide-react';
import { post, said } from '../app/api.ts';
import { Mark } from '../app/parts.tsx';
import { changeWorkspace, signOut, spaceOf, useMe, type Workspace } from '../app/session.ts';

interface Setup { trade: string; services: string[]; city: string; radius_miles: number; country?: 'CA' | 'US' | null; website?: string | null; target_clients: string[] }
interface Answer { reply: string; setup: Setup; options: string[]; read: { pages: number } | null }
interface Line { role: 'user' | 'assistant'; text: string }
type Step = 'site' | 'trade' | 'sell' | 'where' | 'customers' | 'goals';
/** One of Wayland's own questions, asked once it knows the basics. */

const STEPS: Step[] = ['site', 'where', 'trade', 'sell', 'customers', 'goals'];
/** The main steps the bar counts. A step can ask more than one question. */
const AREAS: { name: string; steps: Step[] }[] = [
  { name: 'Website', steps: ['site'] }, { name: 'Target location', steps: ['where'] }, { name: 'Your business', steps: ['trade', 'sell'] },
  { name: 'Customers', steps: ['customers'] }, { name: 'Goals', steps: ['goals'] },
];
const EMPTY: Setup = { trade: '', services: [], city: '', radius_miles: 25, target_clients: [] };
const SITE = /^(?:https?:\/\/)?(?:www\.)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?$/i;
const MILES = [10, 25, 50, 100];
// When Wayland has no better idea. Most of these businesses sell to people at a moment in their life.
const CUSTOMERS = ['Families', 'Couples', 'Local businesses', 'Event planners'];
const GOALS = ['Find new customers', 'Follow up with leads', 'Send quotes', 'Book jobs', 'Get paid on time', 'Something else'];
const FIND = GOALS[0];

export function Onboarding() {
  const me = useMe(), name = me.workspace.name, key = `setup:${spaceOf(me)}`;
  // A reload in the middle carries on where it was.
  const [kept] = useState(() => { try { return JSON.parse(sessionStorage.getItem(key) ?? 'null'); } catch { return null; } });
  const [step, setStep] = useState<Step>(STEPS.includes(kept?.step) ? kept.step : kept?.step ? 'where' : 'site'), [setup, setSetup] = useState<Setup>({ ...EMPTY, ...kept?.setup });
  const [lines, setLines] = useState<Line[]>(kept?.lines ?? []), [ideas, setIdeas] = useState<string[]>(kept?.ideas ?? []), [goals, setGoals] = useState<string[]>(kept?.goals ?? []), [offers, setOffers] = useState<string[]>(kept?.offers ?? []);
  const [site, setSite] = useState(kept?.setup?.website ?? ''), [busy, setBusy] = useState(''), [problem, setProblem] = useState(''), [note, setNote] = useState('');
  useEffect(() => { sessionStorage.setItem(key, JSON.stringify({ step, setup, lines, ideas, goals, offers })); }, [step, setup, lines, ideas, goals, offers]);
  useEffect(() => { document.title = `Set up ${name}`; if (location.hash !== '#/onboarding') history.replaceState(null, '', '#/onboarding'); }, [name]);
  useEffect(() => { setProblem(''); document.querySelector<HTMLElement>('.onb2 h1')?.focus(); }, [step]);

  /** One line to Wayland. What it learns goes into the setup; what it says comes back. */
  const talk = async (text: string, waiting: string, now: Setup = setup) => {
    const all: Line[] = [...lines, { role: 'user', text }];
    setBusy(waiting); setProblem('');
    try {
      const a = await post<Answer>('/onboarding', { messages: all.slice(-40), setup: now });
      setLines([...all, { role: 'assistant', text: a.reply }]); setSetup({ ...EMPTY, ...a.setup }); return a;
    } catch (e) { setProblem(said(e)); return null; } finally { setBusy(''); }
  };
  const go = (to: Step) => { if (to !== 'where') setNote(''); setStep(to); };
  const back = () => go(STEPS[Math.max(0, STEPS.indexOf(step) - 1)]);
  /** Saves what is known so far, also when they skip, and opens the app. */
  const finish = async (to: string) => {
    if (busy) return; setBusy('Opening your workspace'); setProblem('');
    try { const w = await post<Workspace>('/onboarding/finish', { setup }); sessionStorage.removeItem(key); location.hash = to; changeWorkspace(w); } catch (e) { setProblem(said(e)); setBusy(''); }
  };

  const next = async () => {
    if (busy) return;
    if (step === 'site') {
      const address = site.trim();
      if (!address) return go('where');
      if (!SITE.test(address)) return setProblem('Enter a website address, such as yourbusiness.com.');
      const a = await talk(address, `Reading ${address.replace(/^https?:\/\//, '')}`, { ...setup, website: null });
      if (a) { go('where'); setNote(a.read?.pages ? `Read ${a.read.pages} ${a.read.pages === 1 ? 'page' : 'pages'} of your website` : ''); }
    } else if (step === 'trade') {
      // Without a website Wayland suggests what this kind of business usually sells.
      if (setup.services.length) return go('sell');
      const a = await talk(`I am a ${setup.trade.trim()}.`, 'Thinking about what you sell');
      if (a) { setOffers(a.options); go('sell'); }
    } else if (step === 'sell') {
      // Wayland now knows enough to suggest who their best customers are.
      const a = await talk(`I sell ${setup.services.join(', ')}. I work from ${setup.city.trim()}, up to ${setup.radius_miles} miles away.`, 'Thinking about your customers');
      if (a) { setIdeas(a.options); go('customers'); }
    } else if (step === 'goals') await finish(goals.includes(FIND) ? '#/finder' : '#/today');
    else go(STEPS[STEPS.indexOf(step) + 1]);
  };
  const ready = { site: true, trade: !!setup.trade.trim(), sell: setup.services.length > 0, where: !!setup.city.trim(), customers: setup.target_clients.length > 0, goals: goals.length > 0 }[step];
  const change = (more: Partial<Setup>) => setSetup((s) => ({ ...s, ...more }));
  const at = AREAS.findIndex((a) => a.steps.includes(step)), area = AREAS[at];

  return <main className="onb2">
    <header>
      <span className="ob-brand"><Mark size={20} /><b>Wayland</b><span className="ob-who">{name}</span></span>
      <nav className="ob-top"><button className="onblink" disabled={!!busy} onClick={() => void finish('#/today')}>Skip setup</button><button className="onblink" onClick={() => void signOut()}>Sign out</button></nav>
    </header>
    <div className="ob-bar" role="progressbar" aria-label="Setting up" aria-valuemin={1} aria-valuemax={AREAS.length} aria-valuenow={at + 1} aria-valuetext={`Step ${at + 1} of ${AREAS.length}, ${area.name}`}><i style={{ width: `${((at + 1) / AREAS.length) * 100}%` }} /></div>
    <section className="onbq" key={step}>
      <p className="ob-count">Step {at + 1} of {AREAS.length} · {area.name}</p>
      {step === 'site' && <Screen title="What’s your website?" sub="I’ll read it and fill in what I can.">
        <input className="ob-big" type="url" inputMode="url" autoComplete="url" aria-label="Website" placeholder="yourbusiness.com" value={site} onChange={(e) => setSite(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void next(); }} autoFocus />
        <button className="onblink" disabled={!!busy} onClick={() => { setSite(''); go('where'); }}>I don’t have a website yet</button>
      </Screen>}
      {step === 'trade' && <Screen title="What kind of business is it?" sub="One or two words.">
        <input className="ob-big" maxLength={40} aria-label="Kind of business" placeholder="Photographer, baker, plumber" value={setup.trade} onChange={(e) => change({ trade: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter' && ready) void next(); }} autoFocus />
      </Screen>}
      {step === 'sell' && <Screen title="What do you sell?" sub="Choose all that fit, or add your own.">
        <Pick options={[...new Set([...offers, ...setup.services])]} chosen={setup.services} many onChange={(services) => change({ services })} add="Add something you sell" max={12} />
      </Screen>}
      {step === 'where' && <Screen title="Where do you want customers?" sub={note || 'The town you work from, and how far you go.'} done={!!note}>
        <input className="ob-big" maxLength={80} aria-label="Town" placeholder="Austin, TX" value={setup.city} onChange={(e) => change({ city: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter' && ready) void next(); }} autoFocus />
        <div className="ob-chips" role="radiogroup" aria-label="How far you go">{MILES.map((m) => <button key={m} role="radio" aria-checked={setup.radius_miles === m} onClick={() => change({ radius_miles: m })}>{m} miles</button>)}</div>
      </Screen>}
      {step === 'customers' && <Screen title="Who are your best customers?" sub="Choose all that fit.">
        <Pick options={[...new Set([...(ideas.length ? ideas : CUSTOMERS), ...setup.target_clients])]} chosen={setup.target_clients} many onChange={(target_clients) => change({ target_clients })} add="Someone else" max={8} />
      </Screen>}
      {step === 'goals' && <Screen title="What should I help with first?" sub="Choose all that interest you. You can change everything later in Settings.">
        <Pick options={GOALS} chosen={goals} many onChange={setGoals} />
      </Screen>}
      {busy && <p className="ob-wait" role="status"><i /><i /><i /><span>{busy}</span></p>}
      {problem && <p className="problem" role="alert"><CircleAlert aria-hidden className="i" />{problem}</p>}
    </section>
    <footer><div>
      {at > 0 ? <button className="onblink" disabled={!!busy} onClick={back}>Back</button> : <span />}
      <button className="btn main ob-go" disabled={!!busy || !ready} onClick={() => void next()}>{step === 'goals' ? 'Finish' : 'Continue'}</button>
    </div></footer>
  </main>;
}

function Screen({ title, sub, done, children }: { title: string; sub: string; done?: boolean; children: ReactNode }) {
  return <><h1 tabIndex={-1}>{title}</h1><p className={done ? 'ob-sub ob-read' : 'ob-sub'}>{done && <Check aria-hidden className="i" />}{sub}</p><div className="ob-answer">{children}</div></>;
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
