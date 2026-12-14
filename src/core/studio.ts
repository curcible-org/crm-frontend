// What the product design adds on top of the unchanged CRM rules: more invented records, conversations, views, bookings and dates. Carried over from crm-design-v2; booking is now capacity-aware.
import { makeState, ASK } from './fixtures.ts';
import { NOW, PLANNERS, TODAY, addDays, clock as clock24, daysBetween, longDate, shortDate, stamp as stamp24 } from './model.ts';
import type { Channel, Conditions, EventRec, State, Task } from './model.ts';
import { formatCents, isCurrency, readAmount } from './money.ts';
import { ASSUMED, closeExtra, daysOf, refuse, roomOn, type Capacity, type Extra } from './capacity.ts';
import { apply, buildToday as build, digits, draftFor, emptyMessage, factsFor as facts, historyFor as history, nameOf, notices as rawNotices, openTasks, type Command, type Filter, type Notice, type Result, type Row } from './rules.ts';

/** Every save makes a new state object, so what is worked out from one can be kept with it. Needed at 500 leads. */
export function memo<T>(f: (s: Studio) => T): (s: Studio) => T { const at = new WeakMap<Studio, T>(); return (s) => { if (!at.has(s)) at.set(s, f(s)); return at.get(s)!; }; }

// ---- plain words on top of the unchanged rules: times as people say them, messages without system language ----
export const t12 = (text: string) => text.replace(/\b([01]\d|2[0-3]):([0-5]\d)\b/g, (_, h, m) => `${+h % 12 || 12}:${m} ${+h < 12 ? 'AM' : 'PM'}`);
export const clock = (t: string) => t12(clock24(t));
export const stamp = (t: string) => t12(stamp24(t));
export const historyFor = (s: State, r: Row) => history(s, r).map((h) => ({ ...h, text: t12(h.text) }));
export const factsFor = (s: State, r: Row) => facts(s, r).map((f) => ({ ...f, value: t12(f.value) }));
const days = new WeakMap<State, ReturnType<typeof build>>();
export function buildToday(s: State, filter?: Filter) {
  if (!filter && days.has(s)) return days.get(s)!;
  const t = build(s, filter);
  for (const r of t.queue) r.owed = { ...r.owed, big: t12(r.owed.big) };
  if (!filter) days.set(s, t);
  return t;
}
const PLAIN: Record<string, (s: State, n: Notice) => [string, string]> = {
  'intake ok': (_, n) => ['Website form is working', n.detail], 'intake warn': (_, n) => ['The website form may not be working', n.detail],
  'alert ok': (s, n) => ['Last alert reached you', `About ${person(s, n)}`], 'alert warn': (s, n) => ['An alert did not reach you', `Nobody was told about ${person(s, n)}. The enquiry itself is saved here.`],
  'finder ok': () => ['Finder finished', 'No new requests at 07:06'], 'finder failed': () => ['Finder failed today', 'It stopped at 07:04, so there may be requests we did not see. The cost was not reported.'],
  'finder unknown': () => ['Finder gave no result today', 'It started at 07:00 and never reported back. It may have found requests. The cost is unknown.'],
};
const person = (s: State, _: Notice) => { const e = s.events.find((x) => x.ref === s.jobs[0]?.ref); return e ? nameOf(s, e) : 'an enquiry'; };
export const notices = (s: State): Notice[] => rawNotices(s).map((n) => { const [title, detail] = PLAIN[`${n.id} ${n.id === 'finder' && n.level === 'warn' ? s.conditions.finder : n.level}`](s, n); return { ...n, title, detail: t12(detail) }; });
export function nothingDue(s: State, filter: Filter) {
  const m = emptyMessage(s, filter);
  return filter !== 'all' ? m : { ...m, detail: m.clear ? 'The website form is working, and the finder found no new requests.' : `${notices(s).filter((n) => n.level === 'warn' && n.id !== 'alert').map((n) => n.title).join('. ')}.` };
}
/** The rules report what happened in system words. This says the same thing the way a person would. */
export function said(s: State, c: Command, r: Result): string {
  const e = 'eventId' in c ? s.events.find((x) => x.id === c.eventId) : undefined, first = e?.contactId ? nameOf(s, e).split(' ')[0] : 'The author';
  switch (c.type) {
    case 'claim': return `It is yours now. ${first} is still waiting for a reply.`;
    case 'logContact': return `Saved. ${'on' in c.next ? `We will remind you ${shortDate(c.next.on)}` : 'No reminder is set'}. This app sent nothing.`;
    case 'recordReply': return r.message.replace('Reply recorded.', 'Reply saved.').replace('follow-up', 'reminder');
    case 'closeFollowUp': return 'Follow-up closed. Nothing was sent.';
    case 'verify': return 'It is now an event. Next, reply to the post.';
    case 'defer': return `Put off until ${shortDate(c.on)}.`;
    case 'dismiss': return 'Dismissed. You can still find it under Archived.';
    case 'resolvePartial': return c.decision === 'link' ? 'Linked. It is still one event.' : 'Kept separate.';
    case 'addEnquiry': return 'Enquiry added. Nothing was sent.';
    default: return r.message;
  }
}
const WILL: [RegExp, string][] = [[/^Finishes/, 'This task is done'], [/^Cancels/, 'The old reminder is cancelled'], [/reply review$/, 'Their reply goes on your list for today'], [/post reply$/, 'Replying to the post goes on your list'], [/^Opens/, 'A first reply goes on your list for today'], [/^Adds one line/, ''], [/^Sends nothing/, 'Nothing is sent']];
/** What saving will change, as one sentence. */
export const willSay = (will: string[]) => { const out = [...new Set(will.map((w) => WILL.find(([re]) => re.test(w))?.[1] ?? w.replace('Reminds you', 'We remind you')).filter(Boolean))]; return out.length ? `${out.join('. ')}.` : ''; };

export interface Msg { at: string; from: 'customer' | 'studio'; channel: Channel; text: string; via?: string }  // via: it came from an address that is not on the record
export interface Booking { amount: string; evidence: string; deposit: 'received' | 'not recorded'; by?: string }  // by is a team member's id
export interface Member { id: string; name: string; role: string; shoots: boolean }
export const TEAM: Member[] = [{ id: 'you', name: 'You', role: 'Owner and photographer', shoots: true }, { id: 'kiran', name: 'Kiran Dsouza', role: 'Photographer', shoots: true }, { id: 'mel', name: 'Mel Tran', role: 'Studio manager', shoots: false }];
export interface Archived { id: string; name: string; title: string; place: string; date: string; reason: string; on: string; origin?: string; event?: EventRec; booking?: Booking }
/** A message that could not be tied to one customer. It waits for a person, it is never guessed. */
export interface Stray { id: string; channel: Channel; from: string; at: string; text: string; maybe: string[] }
export interface Run { id: string; at: string; country: string; place: string; what: string; state: 'running' | 'done' | 'failed' | 'unknown'; found: number; fresh: number; cost: number | null }
/** Something a customer told us that answers one of our questions. */
export interface Known { label: string; ask: string; value: string }
export type Studio = State & { capacity: Capacity; moreDays: Record<string, string[]>; known: Record<string, Known[]>; looksAfter: Record<string, string>; strays: Stray[]; runs: Run[]; nextSearch: 'some' | 'none' | 'failed' | 'unknown'; signOff: string; threads: Record<string, Msg[]>; bookings: Record<string, Booking>; archive: Archived[] };

type Seed = [id: string, name: string, title: string, place: string, day: string | null, channel: Channel, address: string, stage: EventRec['stage'], receivedAt: string, owner: 'you' | null, words: string, extra?: Partial<EventRec>];
const SEEDS: Seed[] = [
  ['e8', 'Priya Raval', 'Wedding', 'Vaughan', '2027-06-12', 'email', 'priya@example.com', 'replied', '2026-12-05T19:22', 'you', 'The hall confirmed June 12. Haldi is at my parents’ house the day before. Can one team cover both?', { missing: [ASK.budget, ASK.hours] }],
  ['e9', 'Sana Sheikh', 'Wedding', 'Mississauga', '2027-06-12', 'phone', '(905) 555-0151', 'quoted', '2026-12-01T11:05', 'you', 'Nikah in the afternoon, dinner after. Two hundred people, mostly family.', { quote: { version: 1, amount: 'CAD 4,200', issued: '2026-12-10', expires: '2026-12-24' }, waitingOn: 'Sana is showing the quote to her parents' }],
  ['e10', 'Grace Owusu', 'Maternity shoot', 'Toronto', '2027-01-16', 'text', '(416) 555-0136', 'contacted', '2026-12-06T20:14', 'you', 'I will be 34 weeks. Somewhere warm please, I get tired standing.', { missing: [ASK.place] }],
  ['e11', 'Lakshmi Iyer', 'Godh bharai', 'Scarborough', '2027-02-13', 'phone', '(647) 555-0122', 'new', '2026-12-14T07:52', 'you', 'It is for my daughter. My mother is flying in from Chennai and I want good pictures of the two of them.', { ref: 'PF-4M7V', missing: [ASK.guests, ASK.budget] }],
  ['e12', 'Daniel Park', 'Engagement shoot', 'Toronto Islands', '2027-05-22', 'email', 'daniel@example.com', 'contacted', '2026-12-07T09:40', 'you', 'She thinks it is a picnic. I need you already there with a camera.', { missing: [ASK.budget], waitingOn: 'Daniel is checking ferry times' }],
  ['e14', 'Sofia Marchetti', 'Wedding', 'King City', '2027-09-18', 'email', 'sofia@example.com', 'quoted', '2026-11-27T16:30', 'you', 'Outdoor ceremony, and my nonno does not walk far.', { quote: { version: 1, amount: 'CAD 3,900', issued: '2026-12-04', expires: '2026-12-21' }, waitingOn: 'Sofia is comparing two quotes' }],
  ['e15', 'Jaspreet Gill', 'Wedding', 'Brampton', '2027-08-21', 'phone', '(905) 555-0149', 'booked', '2026-09-30T13:10', 'you', 'Anand Karaj at ten in the morning, reception the same night.', { origin: 'Added by hand' }],
  ['e16', 'Bela Shah', 'Couple shoot', 'Toronto', '2026-12-27', 'text', '(416) 555-0158', 'booked', '2026-11-19T18:45', 'you', 'It is our tenth anniversary and we never had proper photographs.'],
  ['e17', 'Olivia Chen', 'Gender reveal', 'Richmond Hill', '2027-02-06', 'text', '(647) 555-0190', 'contacted', '2026-12-11T12:25', 'you', 'Backyard, coloured smoke, about twenty people. Is smoke a problem for your gear?', { missing: [ASK.budget] }],
  ['e18', 'Amara Nwosu', 'Wedding', 'Toronto', '2027-07-10', 'email', 'amara@example.com', 'booked', '2026-10-12T10:00', 'you', 'Traditional ceremony Friday, church on Saturday.', { origin: 'Added by hand' }],
  ['e19', 'Hassan Mirza', '50th anniversary', 'Oakville', '2027-04-17', 'phone', '(905) 555-0174', 'quoted', '2026-11-30T14:00', 'you', 'My parents hate posing. Please just catch them.', { quote: { version: 1, amount: 'CAD 1,400', issued: '2026-12-09', expires: '2027-01-08' }, waitingOn: 'Hassan is asking his sister' }],
  ['e20', 'Ruth Adeyemi', 'First birthday', 'Toronto', '2027-01-09', 'email', 'ruth@example.com', 'contacted', '2026-12-09T21:30', 'you', 'He has just started walking, so it may be chaos.', { missing: [ASK.hours], waitingOn: 'Ruth is confirming the start time' }],
];
const TASKS: [string, Task['purpose'], string, boolean, string][] = [
  ['e8', 'review-reply', '2026-12-14T08:40', true, 'Priya replied. Read it and answer'], ['e9', 'check-back', '2026-12-17T23:59', false, 'Check what her parents said'],
  ['e10', 'follow-up', '2026-12-12T23:59', false, 'You said you would suggest two warm places'], ['e11', 'respond', '2026-12-14T07:52', true, 'Complete enquiry, no reply yet'],
  ['e12', 'check-back', '2026-12-16T23:59', false, 'Check the ferry times'], ['e14', 'check-back', '2026-12-18T23:59', false, 'Her quote ends on Monday. Ask if she has questions'],
  ['e17', 'follow-up', '2026-12-14T16:30', true, 'Tell her whether smoke is a problem'], ['e19', 'check-back', '2026-12-21T23:59', false, 'Check what his sister said'], ['e20', 'check-back', '2026-12-17T23:59', false, 'Check the start time'],
];
// Earlier messages for records where the conversation matters. Every other thread starts from the customer's first words.
const TALK: Record<string, Msg[]> = {
  e2: [
    { at: '2026-12-03T13:40', from: 'customer', channel: 'email', text: 'Two hours outdoors, then a few frames indoors if it snows.' },
    { at: '2026-12-04T10:15', from: 'studio', channel: 'email', text: 'Hi Meera, congratulations to you both. Two hours by the lake is plenty in February. I will send a quote with an indoor hour in case of snow.' },
    { at: '2026-12-05T18:02', from: 'customer', channel: 'email', text: 'Perfect. Could you also add a small album? My grandmother does not use a phone.' },
    { at: '2026-12-08T16:10', from: 'studio', channel: 'email', text: 'Here is the new quote with the album added: CAD 1,850, valid until Tuesday, December 22.' },
  ],
  e4: [
    { at: '2026-12-10T11:20', from: 'customer', channel: 'phone', text: 'The room has no windows. Can we talk about light?' },
    { at: '2026-12-11T15:45', from: 'studio', channel: 'phone', text: 'Spoke for five minutes. She will send pictures of the room. I promised to call on Monday at 2:00 PM about lighting.' },
  ],
  e8: [
    { at: '2026-12-05T19:22', from: 'customer', channel: 'email', text: 'We are getting married in June, about 250 people. Do you do two days?' },
    { at: '2026-12-06T09:30', from: 'studio', channel: 'email', text: 'Hi Priya, congratulations. Yes, we often photograph two days. Which dates is the hall holding for you?' },
    { at: '2026-12-14T08:40', from: 'customer', channel: 'email', text: 'The hall confirmed June 12. Haldi is at my parents’ house the day before. Can one team cover both?' },
  ],
  e9: [
    { at: '2026-12-01T11:05', from: 'customer', channel: 'phone', text: 'Nikah in the afternoon, dinner after. Two hundred people, mostly family.' },
    { at: '2026-12-10T17:20', from: 'studio', channel: 'phone', text: 'Went through the quote on the phone. CAD 4,200, valid until December 24. She will show her parents.' },
  ],
  e10: [
    { at: '2026-12-06T20:14', from: 'customer', channel: 'text', text: 'I will be 34 weeks. Somewhere warm please, I get tired standing.' },
    { at: '2026-12-09T09:10', from: 'studio', channel: 'text', text: 'Of course. I will find two places with seating and good light and send them to you by Saturday.' },
  ],
  e17: [
    { at: '2026-12-11T12:25', from: 'customer', channel: 'text', text: 'Backyard, coloured smoke, about twenty people. Is smoke a problem for your gear?' },
    { at: '2026-12-11T17:40', from: 'studio', channel: 'text', text: 'Good question. Let me check with the team and get back to you Monday at 4:30 PM.' },
  ],
};

const STRAYS: Stray[] = [
  { id: 'n1', channel: 'text', from: '(416) 555-0187', at: '2026-12-14T09:36', text: 'Hi, this is Harold’s daughter. Could someone ring me about the birthday on the 30th? Dad is not good with his phone.', maybe: ['e5'] },
  { id: 'n2', channel: 'email', from: 'bookings@example.com', at: '2026-12-13T18:20', text: 'June 12 is confirmed on our side. Please send your arrival time for the hall.', maybe: ['e8', 'e9'] },
  { id: 'n3', channel: 'email', from: 'offers@example.com', at: '2026-12-12T08:02', text: 'Your studio could be on page one. Reply YES for a free website check.', maybe: [] },
];
const RUNS = (c: Conditions): Run[] => [
  { id: 'r4', at: '2026-12-14T07:00', country: 'Canada', place: 'Toronto', what: 'Any celebration', state: c.finder === 'zero' ? 'done' : c.finder, found: 0, fresh: 0, cost: c.finder === 'zero' ? 0.18 : null },
  { id: 'r3', at: '2026-12-13T07:00', country: 'United States', place: 'Dallas', what: 'Any celebration', state: 'done', found: 2, fresh: 2, cost: 0.22 },
  { id: 'r2', at: '2026-12-11T07:00', country: 'Canada', place: 'Hamilton', what: 'Weddings', state: 'failed', found: 0, fresh: 0, cost: null },
  { id: 'r1', at: '2026-12-09T07:00', country: 'Canada', place: 'Mississauga', what: 'Birthdays', state: 'done', found: 3, fresh: 0, cost: 0.2 },
];

export function makeStudio(c: Partial<Conditions> = {}): Studio {
  const s = makeState(c), threads: Record<string, Msg[]> = {};
  if (s.conditions.queue === 'full') {
    for (const [id, name, title, place, day, channel, address, stage, receivedAt, owner, words, extra] of SEEDS) {
      const byHand = extra?.origin === 'Added by hand';
      s.contacts.push({ id: `c-${id}`, name });
      s.events.push({ id, title, place, contactId: `c-${id}`, day, owner, channel, address, stage, receivedAt, origin: 'Website form', words, missing: [], ...extra });
      s.history.push({ id: `h-${id}`, subjectId: id, at: receivedAt, by: byHand ? 'You' : 'Website form', text: byHand ? 'Enquiry added by hand' : 'Enquiry received' });
      if (stage === 'booked') s.history.push({ id: `hb-${id}`, subjectId: id, at: `${receivedAt.slice(0, 8)}30T12:00`, by: 'You', text: 'Booking confirmed with a signed agreement' });
    }
    TASKS.forEach(([eventId, purpose, due, timed, why], i) => s.tasks.push({ id: `u${i}`, eventId, purpose, state: 'open', due, timed, why }));
  }
  const old = (id: string, name: string, title: string, place: string, day: string, channel: Channel, address: string, receivedAt: string): EventRec => { s.contacts.push({ id: `c-${id}`, name }); return { id, title, place, contactId: `c-${id}`, day, owner: 'you', channel, address, stage: 'contacted', receivedAt, origin: 'Website form', missing: [] }; };
  for (const e of s.events) threads[e.id] = TALK[e.id] ?? (e.words ? [{ at: e.receivedAt, from: 'customer', channel: e.channel, text: e.words }] : []);
  return {
    ...s, threads, capacity: structuredClone(ASSUMED), known: {}, moreDays: s.conditions.queue === 'full' ? { e8: ['2027-06-11'], e18: ['2027-07-09'] } : {}, looksAfter: {}, signOff: '', nextSearch: 'some',
    strays: s.conditions.queue === 'full' ? STRAYS : [], runs: RUNS(s.conditions),
    bookings: { e6: { amount: 'CAD 3,600', evidence: 'Signed agreement', deposit: 'received' }, e15: { amount: 'CAD 4,800', evidence: 'Signed agreement', deposit: 'received' }, e16: { amount: 'CAD 650', evidence: 'Signed agreement', deposit: 'not recorded' }, e18: { amount: 'CAD 5,100', evidence: 'Signed agreement', deposit: 'received' } },
    archive: [
      { id: 'x1', name: 'Peter Novak', title: 'Family shoot', place: 'Guelph', date: 'Sun, Nov 29', reason: 'Chose another photographer', on: '2026-11-20', event: old('x1', 'Peter Novak', 'Family shoot', 'Guelph', '2026-11-29', 'email', 'peter@example.com', '2026-11-09T18:20') },
      { id: 'x2', name: 'Yasmin Haddad', title: 'Baby shower', place: 'Ajax', date: 'Sat, Dec 5', reason: 'Event cancelled', on: '2026-11-24', event: old('x2', 'Yasmin Haddad', 'Baby shower', 'Ajax', '2026-12-05', 'phone', '(289) 555-0163', '2026-11-12T12:05') },
      { id: 'x3', name: 'Name not known', title: 'Birthday party', place: 'Frisco, Texas', date: 'Early December', reason: 'Post was already answered', on: '2026-12-02' },
    ],
  };
}

// ---- booking: date, amount, currency, owner and evidence are all required; the deposit is a separate fact ----
export interface BookCommand { type: 'book'; key: string; eventId: string; day: string; amount: string; currency: 'CAD' | 'USD' | ''; evidence: string; deposit: boolean; by?: string; extra?: Extra; more?: string[]; change?: boolean }
/** Answers learned while talking are saved together with the call or the reply, never as a separate step that can be lost. */
export type StudioCommand = (Command & { learned?: Record<string, string> }) | BookCommand;
export type StudioResult = Omit<Result, 'state'> & { state: Studio };

/** Runs a rule command and keeps the conversation in step. `sent` is the text the owner copied before saying it was sent. */
export function act(prev: Studio, cmd: StudioCommand, sent = ''): StudioResult {
  if (cmd.type === 'book') return book(prev, cmd);
  const day = cmd.learned?.[ASK.date.label];
  if (day && day < TODAY) return { state: prev, ok: false, message: 'The event date you entered has passed.', errors: { form: 'The event date you entered has passed. Go back and check it.' } };
  const r = apply(prev, cmd) as StudioResult;
  if (!r.ok || r.replayed) return r;
  // Hearing from a customer, or writing to one, never undoes a booking. The shared rules only know enquiries.
  for (const was of prev.events) if (was.stage === 'booked') { const e = r.state.events.find((x) => x.id === was.id); if (e) { e.stage = 'booked'; e.day = was.day; } }
  if (cmd.learned && 'eventId' in cmd) learn(r.state, cmd.eventId, cmd.learned);
  if (cmd.type === 'logContact' && cmd.channel === 'phone') for (const t of r.state.tasks) if (t.eventId === cmd.eventId && t.state === 'open' && t.purpose === 'check-back') t.why = 'Follow up on your call';
  const add = (id: string, m: Msg) => { (r.state.threads[id] ??= []).push(m); };
  if (cmd.type === 'logContact') add(cmd.eventId, { at: cmd.at, from: 'studio', channel: cmd.channel, text: sent.trim() || (cmd.channel === 'phone' ? 'Phone call' : 'Sent outside the app. The words were not kept') });
  if (cmd.type === 'recordReply' && cmd.note.trim()) add(cmd.eventId, { at: cmd.at, from: 'customer', channel: prev.events.find((e) => e.id === cmd.eventId)!.channel, text: cmd.note.trim() });
  if (cmd.type === 'addEnquiry' && cmd.words.trim()) add(r.subjectId!, { at: NOW, from: 'customer', channel: cmd.via, text: cmd.words.trim() });
  if (cmd.type === 'verify') { const e = r.state.events.find((x) => x.id === r.subjectId)!; add(e.id, { at: e.receivedAt, from: 'customer', channel: 'public', text: e.words ?? '' }); }
  return { ...r, message: said(prev, cmd, r) };
}
/** Moves answers from what we still have to ask to what we know. An emptied answer becomes a question again. */
export function learn(s: Studio, eventId: string, answers: Record<string, string>): string[] {
  const e = s.events.find((x) => x.id === eventId)!, list = (s.known[eventId] ??= []), told: string[] = [];
  for (const [label, text] of Object.entries(answers)) {
    if (label === ASK.date.label) { if (text && e.stage !== 'booked') { e.day = text; e.dayNote = undefined; e.missing = e.missing.filter((m) => m.label !== label); s.history.push({ id: `h${++s.seq}`, subjectId: eventId, at: NOW, by: 'You', text: `Event days: ${shortDate(text)}` }); told.push(label); } continue; }
    const value = text.trim(), have = list.find((k) => k.label === label), open = e.missing.find((m) => m.label === label);
    if (have && value && have.value !== value) { have.value = value; told.push(label); }
    else if (have && !value) { list.splice(list.indexOf(have), 1); e.missing.push({ label, ask: have.ask }); told.push(label); }
    else if (open && value) { list.push({ ...open, value }); e.missing = e.missing.filter((m) => m !== open); told.push(label); }
  }
  const facts = told.filter((l) => l !== ASK.date.label);
  if (facts.length) s.history.push({ id: `h${++s.seq}`, subjectId: eventId, at: NOW, by: 'You', text: facts.map((l) => `${l}: ${list.find((k) => k.label === l)?.value ?? 'not known any more'}`).join('. ') });
  return told;
}
/** Everyone else with the same exact event date. */
export const sameDay = (s: Studio, day: string | null | undefined, except: string) => (day ? leadsFor(s).filter((l) => l.row?.event && l.days.includes(day) && l.id !== except) : []);
function book(prev: Studio, c: BookCommand): StudioResult {
  const digest = JSON.stringify(c), stop = (errors: Record<string, string>, state = prev): StudioResult => ({ state, ok: false, message: Object.values(errors)[0], errors });
  if (prev.receipts[c.key]) return prev.receipts[c.key] === digest ? { state: prev, ok: true, replayed: true, message: 'Already recorded. Nothing was repeated.' } : stop({ form: 'This action was already used with different details.' });
  if (prev.failNextSave) return stop({ form: 'Not saved. Your text is still here. Try again.' }, { ...prev, failNextSave: false });
  const s = structuredClone(prev), e = s.events.find((x) => x.id === c.eventId), errors: Record<string, string> = {}, price = readAmount(c.amount);
  if (!e) return stop({ form: 'This record is no longer here.' });
  if (e.stage === 'booked' && !c.change) return stop({ form: 'This event is already booked.' });
  if (e.stage !== 'booked' && c.change) return stop({ form: 'This is not booked any more. Close this form and look again.' });
  if (!e.owner) return stop({ form: 'Claim this enquiry first.' });
  const held = c.change ? daysOf(prev, e) : [], keeps = held.includes(c.day);
  if (!c.day) errors.day = 'A booking needs an exact date.'; else if (c.day < TODAY && !keeps) errors.day = 'This date has passed.';
  if (price.error) errors.amount = price.error;
  if (!isCurrency(c.currency)) errors.currency = 'Choose CAD or USD.';
  if (!c.evidence.trim()) errors.evidence = 'Say what confirms it, for example a signed agreement.';
  const by = c.by || 'you', room = roomOn(prev, c.day, c.eventId), no = c.day && !keeps ? refuse(room, prev.capacity.most, room.booked.map((x) => nameOf(prev, x)), c.extra) : null;
  if (no) errors[no.field] = no.text;
  const clash = room.booked.find((x) => (prev.bookings[x.id]?.by ?? 'you') === by);
  if (clash && !errors.room) errors.by = `${by === 'you' ? 'You are' : `${TEAM.find((m) => m.id === by)?.name} is`} already photographing ${nameOf(prev, clash)} that day. Choose someone else.`;
  if (!TEAM.find((m) => m.id === by)?.shoots) errors.by = 'Choose someone who takes photographs.';
  // shortcut: only the main day can ask for an extra place. A full second day is refused; open a place for it in Settings first. Ask for each day once the studio has a capacity policy.
  const more = [...new Set((c.more ?? []).filter((d) => d && d !== c.day))].sort();
  for (const d of more) {
    const r2 = roomOn(prev, d, c.eventId), busy = r2.booked.find((x) => (prev.bookings[x.id]?.by ?? 'you') === by);
    const had = held.includes(d);
    errors.more ??= !had && d < TODAY ? `${shortDate(d)} has passed.` : !had && r2.limit === 0 ? `The studio is closed on ${shortDate(d)}: ${r2.why}.` : !had && r2.left === 0 ? `${shortDate(d)} is full. ${r2.booked.map((x) => nameOf(prev, x)).join(' and ')} ${r2.booked.length === 1 ? 'is' : 'are'} booked. Add an opening for that day in Settings first.` : busy ? `${by === 'you' ? 'You are' : `${TEAM.find((m) => m.id === by)?.name} is`} already photographing ${nameOf(prev, busy)} on ${shortDate(d)}.` : '';
    if (!errors.more) delete errors.more;
  }
  if (Object.keys(errors).length) return stop(errors);
  const before = daysOf(prev, e), was = prev.bookings[e.id];
  e.stage = 'booked'; e.day = c.day; e.dayNote = undefined; e.waitingOn = undefined; s.moreDays[e.id] = more; e.missing = e.missing.filter((m) => m.label !== ASK.date.label);
  // A question nobody has answered yet stays on the list. Booking does not answer it.
  if (!c.change) for (const t of s.tasks) if (t.eventId === e.id && t.state === 'open' && t.purpose !== 'review-reply') t.state = 'done';
  const waiting = !c.change && s.tasks.some((t) => t.eventId === e.id && t.state === 'open');
  s.bookings[e.id] = { amount: `${c.currency} ${formatCents(price.cents!)}`, evidence: c.evidence.trim(), deposit: c.deposit ? 'received' : 'not recorded', by };
  if (!keeps && room.left === 0 && c.extra) { const own = prev.capacity.days[c.day], was = own?.from === 'booking' ? own.was : own; s.capacity.days[c.day] = { limit: c.extra.limit, why: c.extra.why.trim(), from: 'booking', ...(was && { was }) }; s.history.push({ id: `h${++s.seq}`, subjectId: e.id, at: NOW, by: 'You', text: `${shortDate(c.day)} now takes ${c.extra.limit} shoots. ${c.extra.why.trim()}` }); }
  const after = daysOf(s, e), now = s.bookings[e.id], say = (d: string[]) => d.map(shortDate).join(' and ');
  for (const d of before) if (!after.includes(d)) closeExtra(s, d);
  if (c.change) {
    const name = (id = 'you') => TEAM.find((m) => m.id === id)?.name, diff = [say(before) !== say(after) && `Day: ${say(before)} to ${say(after)}`, was?.amount !== now.amount && `Amount: ${was?.amount ?? 'not recorded'} to ${now.amount}`, name(was?.by) !== name(now.by) && `Photographer: ${name(was?.by)} to ${name(now.by)}`, was?.evidence !== now.evidence && `Confirmed by: ${now.evidence}`, was?.deposit !== now.deposit && `Deposit ${now.deposit}`].filter(Boolean);
    if (!diff.length) return stop({ form: 'Nothing is different yet.' });
    const late = say(before) !== say(after) && s.tasks.find((t) => t.eventId === e.id && t.state === 'open' && t.due.slice(0, 10) > after.at(-1)!);
    s.history.push({ id: `h${++s.seq}`, subjectId: e.id, at: NOW, by: 'You', text: `Booking changed. ${diff.join('. ')}` }); s.receipts[c.key] = digest;
    return { state: s, ok: true, message: `Booking changed. ${nameOf(s, e).split(' ')[0]} was not told.${late ? ` A reminder is set for ${shortDate(late.due.slice(0, 10))}, after the event.` : ''}`, subjectId: e.id };
  }
  s.history.push({ id: `h${++s.seq}`, subjectId: e.id, at: NOW, by: 'You', text: `Booking confirmed. ${c.evidence.trim()}. Deposit ${c.deposit ? 'received' : 'not recorded'}` });
  s.receipts[c.key] = digest;
  return { state: s, ok: true, message: `Booked for ${say(after)}. ${waiting ? `${nameOf(s, e).split(' ')[0]} is still waiting for an answer.` : 'Its follow-ups are finished.'}`, subjectId: e.id };
}

// ---- leads: one row type for events, posts, unfinished forms, partners and the archive ----
export const VIEWS = [['all', 'All'], ['website', 'Website'], ['requests', 'Public posts'], ['partners', 'Partners'], ['review', 'Needs review'], ['unassigned', 'Unassigned'], ['archived', 'Archived']] as const;
export type View = (typeof VIEWS)[number][0];
export const STAGE: Record<EventRec['stage'], string> = { new: 'New', contacted: 'Contacted', replied: 'Replied', quoted: 'Quoted', booked: 'Booked' };
export interface Lead {
  id: string; open: string | null; name: string; title: string; place: string; date: string; day: string | null; days: string[]; stage: string; owner: string; next: string;
  due: string; when: 'late' | 'now' | 'later' | 'none'; turn: 'you' | 'them' | 'booked' | 'none'; value: string; received: string; contact: string; views: View[]; row?: Row;
}
const who = (s: Studio, e: EventRec) => (!e.owner ? 'Nobody' : TEAM.find((m) => m.id === s.looksAfter[e.id])?.name ?? 'You');
export const ownerOf = who;
export const leadsFor = memo(list);
function list(s: Studio): Lead[] {
  const t = buildToday(s), mine = new Set(t.queue.map((r) => r.id)), blank = { place: '', date: '', day: null, days: [] as string[], owner: '', due: '', when: 'none', turn: 'none', value: '', contact: '', open: null } as const;
  const out: Lead[] = [...t.queue, ...t.waiting, ...t.upcoming].map((r) => {
    const e = r.event, booked = e?.stage === 'booked', due = r.task?.due.slice(0, 10) ?? r.source?.revisitOn ?? '', views: View[] = e ? ['all'] : ['requests', 'review'];
    if (e?.origin === 'Website form') views.push('website');
    if (e?.origin === 'Public post') views.push('requests');
    if (e && !e.owner) views.push('unassigned');
    return {
      id: r.id, open: r.id, name: r.who, title: r.title, place: r.place, date: r.date, day: r.day, days: e ? daysOf(s, e) : [], stage: e ? STAGE[e.stage] : 'Not checked', owner: e ? who(s, e) : '', next: r.why, due,
      when: !due ? 'none' : due < TODAY ? 'late' : mine.has(r.id) ? 'now' : 'later', turn: booked ? 'booked' : mine.has(r.id) ? 'you' : 'them',
      value: e ? s.bookings[e.id]?.amount ?? e.quote?.amount ?? '' : '', received: r.receivedAt, contact: e ? { text: 'Text', email: 'Email', phone: 'Phone', public: 'Public reply' }[e.channel] : '', views, row: r,
    };
  });
  for (const p of s.sources) if (p.status === 'partial') { const m = s.events.find((e) => e.id === p.possibleMatch); out.push({ ...blank, id: p.id, open: m?.id ?? null, name: 'Unfinished form', title: p.ref, stage: 'Not checked', next: m ? `Same phone as ${nameOf(s, m)}. Not merged` : 'Stopped part way', received: p.receivedAt, views: ['review'] }); }
  for (const p of PLANNERS) { const n = s.events.filter((e) => e.referral === p).length; out.push({ ...blank, id: `partner-${p}`, name: p, title: 'Event planner', stage: 'Partner', next: n ? `Referred ${n} ${n === 1 ? 'event' : 'events'}` : 'No referrals recorded', received: '', views: ['partners'] }); }
  for (const a of s.archive) out.push({ ...blank, id: a.id, open: a.event ? a.id : null, name: a.name, title: a.title, place: a.place, date: a.date, stage: 'Archived', next: a.reason, received: a.on, views: ['archived'] });
  for (const x of s.sources) if (x.status === 'dismissed' && x.post) out.push({ ...blank, id: x.id, name: 'Author not known', title: x.post.celebration, place: x.post.eventCity, date: x.post.dateText, stage: 'Archived', next: x.reason ?? '', received: x.receivedAt, views: ['archived'] });
  return out;
}
export type Sort = 'next' | 'due' | 'day' | 'name' | 'received';
export function pick(list: Lead[], o: { view: View; q: string; stage: string; sort: Sort; desc?: boolean }): Lead[] {
  const q = o.q.trim().toLowerCase(), dir = o.desc ? -1 : 1, key = (l: Lead) => (o.sort === 'name' ? l.name : o.sort === 'day' ? l.day ?? '' : o.sort === 'received' ? l.received : o.sort === 'due' ? l.due : '');  // 'next' keeps the order Today uses
  const hit = (l: Lead) => !q || [l.name, l.title, l.place, l.date, l.next, l.row?.event?.ref ?? ''].join(' ').toLowerCase().includes(q) || (digits(q).length > 3 && digits(l.row?.event?.address ?? '').includes(digits(q)));
  return list.filter((l) => l.views.includes(o.view) && (!o.stage || l.stage === o.stage) && hit(l)).map((l, i) => [l, i] as const)
    .sort(([a, i], [b, j]) => { const x = key(a), y = key(b); return !x && !y ? i - j : !x ? 1 : !y ? -1 : dir * x.localeCompare(y) || i - j; }).map(([l]) => l);  // blanks stay last in both directions
}

// ---- dates ----
export interface DayUse { day: string; leads: Lead[]; booked: number; shared: boolean }
/** Every exact event date on file, and whether more than one customer wants it. It says nothing about dates the studio holds elsewhere. */
export function dayUse(leads: Lead[]): DayUse[] {
  const by = new Map<string, Lead[]>();
  for (const l of leads) if (l.row) for (const d of l.days) by.set(d, [...(by.get(d) ?? []), l]);
  return [...by].map(([day, x]) => ({ day, leads: x, booked: x.filter((l) => l.turn === 'booked').length, shared: x.length > 1 })).sort((a, b) => a.day.localeCompare(b.day));
}
/** The Saturday a date belongs to, so weekday events sit in the week of the weekend that follows and Sundays stay with their Saturday. */
export const weekendOf = (d: string) => { const n = new Date(`${d}T00:00Z`).getUTCDay(); return addDays(d, n === 0 ? -1 : 6 - n); };
/** When an answer or a promise is owed, the draft leaves a marked gap for it. The gap has to be filled before the words can be copied. */
export const GAP = /\[[^\]]*\]/;
export function openingFor(s: Studio, r: Row): string { const t = opening(s, r); return s.signOff.trim() && r.event!.channel !== 'public' ? `${t}\n\n${s.signOff.trim()}` : t; }
function opening(s: Studio, r: Row): string {
  const e = r.event!, hi = `Hi ${r.who.split(' ')[0]}, this is Photo Factory`, why = e.channel === 'public' ? '' : r.task?.purpose;
  if (e.stage === 'booked' && why !== 'review-reply') return `${hi}, about your ${e.title.toLowerCase()}${e.day ? ` on ${longDate(e.day)}` : ''}. [Write your message here]`;
  if (why === 'review-reply') return `${hi}. Thank you for your reply about your ${e.title.toLowerCase()}. [Write your answer here]`;
  if (why === 'follow-up') return `${hi}, getting back to you about your ${e.title.toLowerCase()}. [Write what you promised here]`;
  return draftFor(s, e);
}
export interface Due { id: string; day: string; time: string; sort: string; row: Row; why: string; late: boolean }
/** Every open promise to a customer, oldest first. Posts have none. */
export const promises = memo(due);
function due(s: Studio): Due[] {
  const t = buildToday(s), rows = new Map([...t.queue, ...t.waiting, ...t.upcoming].map((r) => [r.id, r]));
  return s.tasks.filter((x) => x.state === 'open' && rows.get(x.eventId)?.event).map((x) => ({ id: x.id, day: x.due.slice(0, 10), time: x.timed ? clock(x.due) : '', sort: x.due.slice(0, 10) + (x.timed ? x.due.slice(11, 16) : '99'), row: rows.get(x.eventId)!, why: x.why, late: x.due.slice(0, 10) < TODAY }))
    .sort((a, b) => a.sort.localeCompare(b.sort));
}
export interface Mark { day: string; label: string; kind: 'past' | 'due' | 'quote' | 'event' | 'today' }
/** The dates that matter on one record, kept apart: the follow-up, the end of the quote and the event itself. */
export function milestones(s: Studio, e: EventRec): Mark[] {
  const due = openTasks(s, e.id)[0]?.due.slice(0, 10), out: Mark[] = [{ day: e.receivedAt.slice(0, 10), label: 'Enquiry', kind: 'past' }];
  if (e.quote) out.push({ day: e.quote.issued, label: 'Quote sent', kind: 'past' }, { day: e.quote.expires, label: 'Quote ends', kind: 'quote' });
  if (due && due < TODAY) out.push({ day: due, label: 'Was due', kind: 'due' });
  out.push({ day: TODAY, label: 'Today', kind: 'today' });
  if (due && due > TODAY) out.push({ day: due, label: 'Check again', kind: 'due' });
  for (const d of daysOf(s, e)) out.push({ day: d, label: d === e.day ? e.title : `${e.title}, other day`, kind: 'event' });
  return out.sort((a, b) => a.day.localeCompare(b.day));
}
const rows = memo((s) => { const t = buildToday(s); return new Map([...t.queue, ...t.waiting, ...t.upcoming].map((r) => [r.id, r])); });
export const rowFor = (s: Studio, id: string): Row | undefined => rows(s).get(id);
export const daysLeft = (d: string) => { const n = daysBetween(TODAY, d); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n < 0 ? `${-n} ${n === -1 ? 'day' : 'days'} ago` : n < 60 ? `in ${n} days` : `in ${Math.round(n / 30.4)} months`; };
