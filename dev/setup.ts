// The setup talk on the practice server: always the same questions, and no Claude. The real one is in Python, app/routes/onboarding.py.
import { NOTHING, siteIn, type Known, type Setup, type Talk } from '../src/core/setup.ts';
type Any = Record<string, any>;
/** The next question, its answers to tap, and what the answer to it fills in. */
const ASKS: [string, string[], (s: Setup, said: string) => Partial<Setup>][] = [
  ['Hi, I’m Wayland. I find customers for small businesses and help you answer them. Give me a few minutes to get to know yours. Who am I talking to, and what do you do?', [], () => ({ person: 'Maya', trade: 'florist', about: 'Makes flower arrangements for weddings and events.' })],
  ['Weddings plan flowers months ahead, so finding couples early is what will help you, and I can do that. Do you have a website I can look at?', ['I don’t have one'], (_, said) => ({ website: siteIn(said) || null, business: 'Rosewood Flowers', services: ['weddings', 'events'] })],
  ['You do whole weddings as well as single bouquets. Which kind would you like more of?', ['Whole weddings', 'Company events', 'Both'], (_, said) => ({ wants: [said], target_clients: ['couples planning a wedding'] })],
  ['Which town do you work from, and how far do you drive for a wedding?', [], (_, said) => ({ city: said.split(',')[0].slice(0, 80), radius_miles: 40, country: 'US' })],
  ['Is there work you would rather not get?', ['No, anything goes', 'Funerals'], (_, said) => (said.startsWith('No') ? {} : { avoids: [said] })],
];
const start = (w: Any): Talk => ({ lines: [{ role: 'assistant', text: w.onboarded === false ? ASKS[0][0] : 'Hello again. What has changed in your business, or what did I get wrong?' }], options: [], done: false,
  setup: { ...NOTHING, ...w.profile, target_clients: w.target_clients ?? [], ...(w.onboarded !== false && { business: w.name, trade: w.trade ?? 'photographer', services: w.services.map((x: string) => x.replaceAll('_', ' ')), city: w.service_areas[0]?.city ?? '', country: w.country }) } });
const learn = (w: Any, { target_clients, about, wants, avoids, different, goals }: Known) => Object.assign(w, { target_clients, profile: { about, wants, avoids, different, goals }, search_changed_at: new Date().toISOString() });

/** Undefined: not one of these. */
export function setup(s: Any, me: Any, method: string, path: string, body: Any): Any | undefined {
  if (!/^\/(onboarding|profile)\b/.test(path)) return undefined;
  if (me.role !== 'owner') throw { status: 403, detail: 'Only an owner can do this.' };
  const talk: Talk = s.setup ?? start(s.w);
  if (path === '/onboarding' && method === 'GET') return talk;
  if (path === '/onboarding') {
    const said = String(body.text ?? '').trim(); if (!said) throw { status: 422, detail: 'Write something first.' };
    // The real one asks first, and never sends such words to the assistant.
    if (/clinic|lawyer/i.test(said)) return (s.setup = { ...talk, form: true, options: [], lines: [{ role: 'assistant', text: 'Your work is about health, legal or money matters, so let’s use a form. A talk goes to our AI provider, and nothing we said here is kept. Write about the work, never about the people you help.' }] } satisfies Talk);
    // For looking at the page when Claude does not answer.
    if (said === 'fail') throw { status: 502, detail: 'I could not answer just now. Try again.' };
    const at = s.w.onboarded === false ? talk.lines.filter((l) => l.role === 'user').length : ASKS.length, fill = ASKS[at]?.[2], next = ASKS[at + 1], known = { ...talk.setup, ...(fill ? fill(talk.setup, said) : { goals: [said.slice(0, 80)] }) };
    return (s.setup = { lines: [...talk.lines, { role: 'user', text: said }, { role: 'assistant', text: next?.[0] ?? (talk.done ? 'I changed that. Is it right now?' : 'I think I’ve got it. This is what I’ll work from.'), pages: at === 1 && known.website ? 3 : null }], setup: known, options: next?.[1] ?? [], done: !next } satisfies Talk);
  }
  if (path === '/onboarding/finish') {
    const x: Setup | null = body.setup ?? (s.w.onboarded === false ? talk.setup : null);
    if (x) { learn(s.w, x); Object.assign(s.w, { name: x.business || s.w.name, trade: x.trade || s.w.trade, services: x.services.map((k) => k.toLowerCase().replace(/\W+/g, '_')), service_areas: x.city ? [{ city: x.city, radius_miles: x.radius_miles }] : [], country: x.country ?? s.w.country, portfolio_url: x.website }); }
    s.w.onboarded = true; delete s.setup;
  } else learn(s.w, body as Known);
  return { ...s.w, role: me.role };
}
