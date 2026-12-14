// Invented people, 555-01xx numbers and example.com addresses. Only tests and the practice server use this file.
import { ASK } from '../src/core/asks.ts';
import { LOST } from '../src/core/crm.ts';
import { ASSUMED } from '../src/core/capacity.ts';
import { TODAY, addDays, setNow, setStudio, shortDate, weekday, type Channel, type EventRec, type State, type Task } from '../src/core/model.ts';
import { setTeam, type Msg, type Stray, type Studio } from '../src/core/studio.ts';

export const SAMPLE_NOW = '2026-12-14T10:00';
setNow(SAMPLE_NOW); setStudio('Photo Factory');
setTeam([{ id: 'you', name: 'You', role: 'owner', role_title: 'Owner and photographer', shoots: true, signs_in: true }, { id: 'kiran', name: 'Kiran Dsouza', role: 'member', role_title: 'Photographer', shoots: true, signs_in: true }, { id: 'mel', name: 'Mel Tran', role: 'member', role_title: 'Studio manager', shoots: false, signs_in: true }]);
const PLANNERS = ['Juniper Lane Events', 'Harbour & Vine Planning'];
/** One number is one person, so a block on it covers calls and texts. */
const block = (channel: Channel, address: string, on: string, reason: string) => (channel === 'text' || channel === 'phone' ? (['text', 'phone'] as const) : [channel]).map((c) => ({ channel: c, address, by: 'You', on, reason }));

export function makeState(c: { queue?: 'full' | 'clear' } = {}): State {
  const s: State = {
    failNextSave: false, seq: 100, receipts: {},
    contacts: [
      { id: 'c1', name: 'Nadia Rahman' }, { id: 'c2', name: 'Meera Joshi' }, { id: 'c3', name: 'Colette Abara' },
      { id: 'c4', name: 'Harold Osei' }, { id: 'c5', name: 'Anika Sen' }, { id: 'c6', name: 'Tomas Lindqvist' },
    ],
    events: [
      { id: 'e1', title: 'Family shoot', place: 'Toronto', contactId: 'c1', day: '2027-01-09', owner: null, channel: 'text', address: '(416) 555-0142', stage: 'new',
        receivedAt: '2026-12-14T09:18', origin: 'Website form', ref: 'PF-7Q2M', words: 'Grandparents are visiting. There are twelve of us. Afternoon if possible.', missing: [ASK.budget, ASK.place] },
      { id: 'e2', title: 'Engagement shoot', place: 'Niagara-on-the-Lake', contactId: 'c2', day: '2027-02-20', owner: 'you', channel: 'email', address: 'meera@example.com', stage: 'quoted',
        receivedAt: '2026-12-03T13:40', origin: 'Website form', ref: 'PF-5H8C', words: 'Two hours outdoors, then a few frames indoors if it snows.', missing: [ASK.place],
        quote: { version: 2, amount: 'CAD 1,850', issued: '2026-12-08', expires: '2026-12-22' } },
      { id: 'e3', title: 'Parents’ 40th anniversary', place: 'Mississauga', contactId: 'c2', day: '2027-03-13', owner: 'you', channel: 'email', address: 'meera@example.com', stage: 'contacted',
        receivedAt: '2026-12-09T17:05', origin: 'Added by hand', words: 'A surprise dinner for my parents. I am still choosing the hall.', missing: [ASK.place, ASK.guests], waitingOn: 'Meera is choosing the hall' },
      { id: 'e4', title: 'Baby shower', place: 'Markham', contactId: 'c3', day: '2027-01-24', owner: 'you', channel: 'phone', address: '(905) 555-0117', stage: 'contacted',
        receivedAt: '2026-12-10T11:20', origin: 'Website form', ref: 'PF-9W4T', words: 'The room has no windows. Can we talk about light?', missing: [ASK.budget, ASK.hours] },
      { id: 'e5', title: '80th birthday', place: 'Brampton', contactId: 'c4', day: '2027-01-30', owner: 'you', channel: 'email', address: 'harold@example.com', onFile: { channel: 'phone', address: '(905) 555-0163' }, stage: 'contacted',
        receivedAt: '2026-12-07T15:30', origin: 'Website form', ref: 'PF-2N6R', words: 'For my mother. Four generations in one room.', missing: [ASK.budget] },
      { id: 'e6', title: 'Wedding', place: 'Hamilton', contactId: 'c5', day: '2026-12-19', owner: 'you', channel: 'email', address: 'anika@example.com', stage: 'booked',
        receivedAt: '2026-09-21T10:10', origin: 'Added by hand', missing: [] },
      { id: 'e7', title: 'Pre-wedding shoot', place: 'Ottawa', contactId: 'c6', day: null, dayNote: 'Date not confirmed', owner: 'you', channel: 'text', address: '(613) 555-0128', stage: 'contacted',
        receivedAt: '2026-12-08T12:00', origin: 'Website form', ref: 'PF-8B1K', missing: [ASK.date], waitingOn: 'Tomas is choosing a weekend' },
    ],
    tasks: [
      { id: 't1', eventId: 'e1', purpose: 'respond', state: 'open', due: '2026-12-14T09:18', timed: true, why: 'Complete enquiry, no reply yet' },
      { id: 't2', eventId: 'e2', purpose: 'quote-review', state: 'open', due: '2026-12-13T23:59', timed: false, why: 'Quote review was due yesterday' },
      { id: 't3', eventId: 'e3', purpose: 'check-back', state: 'open', due: '2026-12-18T23:59', timed: false, why: 'Check whether the hall is chosen' },
      { id: 't4', eventId: 'e4', purpose: 'call', state: 'open', due: '2026-12-14T14:00', timed: true, why: 'You promised a call about indoor light' },
      { id: 't5', eventId: 'e5', purpose: 'follow-up', state: 'open', due: '2026-12-14T23:59', timed: false, why: 'Follow-up due today' },
      { id: 't7', eventId: 'e7', purpose: 'check-back', state: 'open', due: '2026-12-16T23:59', timed: false, why: 'Check whether a weekend is chosen' },
    ],
    sources: [
      { id: 'w1', kind: 'web', ref: 'PF-7Q2M', receivedAt: '2026-12-14T09:18', eventId: 'e1', status: 'linked', phone: '4165550142' },
      { id: 'p1', kind: 'web', ref: 'PF-3KD8', receivedAt: '2026-12-14T09:11', eventId: null, status: 'partial', phone: '4165550142', possibleMatch: 'e1' },
      { id: 's1', kind: 'post', ref: 'post-plano-1', receivedAt: '2026-12-13T07:06', eventId: null, status: 'unverified',
        post: { celebration: 'Quinceañera', title: 'Photographer wanted for a quinceañera', excerpt: 'Looking for someone to photograph my daughter’s quinceañera in Plano, late January. Church first, then the hall. Who do you recommend?', foundIn: 'Public community page', searchedCity: 'Dallas', eventCity: 'Plano, Texas', dateText: 'Late January', access: 'open' } },
      { id: 's2', kind: 'post', ref: 'post-plano-2', receivedAt: '2026-12-13T07:06', eventId: null, status: 'unverified',
        post: { celebration: 'Anniversary party', title: 'Need a photographer for an anniversary party', excerpt: 'Anniversary party in Plano, sometime in February. Need a photographer for the evening…', foundIn: 'Members-only group', searchedCity: 'Dallas', eventCity: 'Plano, Texas', dateText: 'Some time in February', access: 'restricted' } },
    ],
    restrictions: [{ channel: 'email', address: 'harold@example.com', by: 'You', on: '2026-12-10', reason: 'Harold asked by phone not to be emailed' }],
    jobs: [{ id: 'j1', ref: 'PF-7Q2M', kind: 'studio-alert' }],
    history: [
      { id: 'h1', subjectId: 'e1', at: '2026-12-14T09:18', by: 'Website form', text: 'Enquiry received, reference PF-7Q2M' },
      { id: 'h2', subjectId: 'e2', at: '2026-12-03T13:40', by: 'Website form', text: 'Enquiry received, reference PF-5H8C' },
      { id: 'h3', subjectId: 'e2', at: '2026-12-08T16:10', by: 'You', text: 'Quote version 2 sent by email. Reported by staff' },
      { id: 'h4', subjectId: 'e3', at: '2026-12-09T17:05', by: 'You', text: 'Enquiry added by hand from a phone call' },
      { id: 'h5', subjectId: 'e3', at: '2026-12-11T09:30', by: 'You', text: 'Emailed about the hall. Reported by staff' },
      { id: 'h6', subjectId: 'e4', at: '2026-12-10T11:20', by: 'Website form', text: 'Enquiry received, reference PF-9W4T' },
      { id: 'h7', subjectId: 'e4', at: '2026-12-11T15:45', by: 'You', text: 'Spoke by phone. Promised a call on Monday at 14:00. Reported by staff' },
      { id: 'h8', subjectId: 'e5', at: '2026-12-07T15:30', by: 'Website form', text: 'Enquiry received, reference PF-2N6R' },
      { id: 'h9', subjectId: 'e5', at: '2026-12-08T10:05', by: 'You', text: 'Emailed. Reported by staff' },
      { id: 'h10', subjectId: 'e5', at: '2026-12-10T12:30', by: 'You', text: 'Do not contact set for this email address' },
      { id: 'h11', subjectId: 'e6', at: '2026-11-02T14:00', by: 'You', text: 'Booking confirmed with a signed agreement' },
      { id: 'h12', subjectId: 'e7', at: '2026-12-08T12:00', by: 'Website form', text: 'Enquiry received, reference PF-8B1K' },
      { id: 'h13', subjectId: 'e7', at: '2026-12-09T10:15', by: 'You', text: 'Texted to ask for a date. Reported by staff' },
      { id: 'h14', subjectId: 's1', at: '2026-12-13T07:06', by: 'Finder', text: 'Found by a Dallas search. The event is in Plano' },
      { id: 'h15', subjectId: 's2', at: '2026-12-13T07:06', by: 'Finder', text: 'Found by a Dallas search. The event is in Plano' },
    ],
  };
  if (c.queue === 'clear') {             // a day with nothing due: the same records without open work
    const gone = new Set(['e1', 'e2', 'e4', 'e5']);
    s.events = s.events.filter((e) => !gone.has(e.id));
    s.tasks = s.tasks.filter((t) => !gone.has(t.eventId));
    s.sources = []; s.jobs = [];
  }
  return s;
}

export const REFERRAL_EXAMPLE = { name: 'Rosa Delgado', via: 'phone', address: '(647) 555-0171', celebration: 'Gender reveal', city: 'Oakville', day: '2027-02-06', referral: PLANNERS[0], words: 'Garden party for about thirty people.' };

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
export function makeStudio(c: { queue?: 'full' | 'clear' } = {}): Studio {
  const s = makeState(c), full = c.queue !== 'clear', threads: Record<string, Msg[]> = {};
  if (full) {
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
    ...s, threads, capacity: structuredClone(ASSUMED), known: {}, moreDays: full ? { e8: ['2027-06-11'], e18: ['2027-07-09'] } : {}, looksAfter: {}, signOff: '', partners: [...PLANNERS],
    strays: full ? STRAYS : [],
    bookings: { e6: { amount: 'CAD 3,600', evidence: 'Signed agreement', deposit: 'received' }, e15: { amount: 'CAD 4,800', evidence: 'Signed agreement', deposit: 'received' }, e16: { amount: 'CAD 650', evidence: 'Signed agreement', deposit: 'not recorded' }, e18: { amount: 'CAD 5,100', evidence: 'Signed agreement', deposit: 'received' } },
    archive: [
      { id: 'x1', name: 'Peter Novak', title: 'Family shoot', place: 'Guelph', date: 'Sun, Nov 29', reason: 'Chose another photographer', on: '2026-11-20', event: old('x1', 'Peter Novak', 'Family shoot', 'Guelph', '2026-11-29', 'email', 'peter@example.com', '2026-11-09T18:20') },
      { id: 'x2', name: 'Yasmin Haddad', title: 'Baby shower', place: 'Ajax', date: 'Sat, Dec 5', reason: 'Event cancelled', on: '2026-11-24', event: old('x2', 'Yasmin Haddad', 'Baby shower', 'Ajax', '2026-12-05', 'phone', '(289) 555-0163', '2026-11-12T12:05') },
      { id: 'x3', name: 'Name not known', title: 'Birthday party', place: 'Frisco, Texas', date: 'Early December', reason: 'Post was already answered', on: '2026-12-02' },
    ],
  };
}

// ---- a busier studio: the same records plus enough invented ones to test long lists. The same size always gives the same list. ----
const FIRST = ['Aisha', 'Ben', 'Camila', 'Dev', 'Elena', 'Farid', 'Gita', 'Hannah', 'Imran', 'Julia', 'Karim', 'Leila', 'Marco', 'Noor', 'Omar', 'Petra', 'Ravi', 'Simone', 'Tara', 'Victor', 'Wendy', 'Yusuf', 'Zara', 'Chidi', 'Maryam'];
const LAST = ['Ahmadi', 'Bianchi', 'Chen', 'Desai', 'Eze', 'Fernandes', 'Grewal', 'Hussain', 'Ivanova', 'Jain', 'Kowalski', 'Lam', 'Mensah', 'Nguyen', 'Okafor', 'Pereira', 'Qureshi', 'Rossi', 'Singh', 'Tremblay'];
const WHAT = ['Wedding', 'Wedding', 'Wedding', 'Engagement shoot', 'Maternity shoot', 'Family shoot', 'First birthday', 'Baby shower', 'Anniversary', 'Reception', 'Mehndi', 'Graduation'];
const WHERE = ['Toronto', 'Mississauga', 'Brampton', 'Markham', 'Vaughan', 'Hamilton', 'Oakville', 'Scarborough', 'Richmond Hill', 'Burlington', 'Ajax'];
const SAID = ['Are you free on our date, and what would it cost?', 'A friend gave me your name. We would like some pictures outside.', 'We need about four hours. The hall is quite dark.', 'Could you send some examples from a similar event?', 'It is a small family gathering, nothing too formal.'];
export function makeBusy(size: number): Studio {
  const s = makeStudio(), full = new Set(s.events.filter((e) => e.stage === 'booked').map((e) => e.day));
  let x = 7;
  const n = (m: number) => { x = (x * 48271) % 2147483647; return Math.floor((x / 2147483647) * m); }, of = <T,>(a: T[]) => a[n(a.length)], two = (v: number) => String(v).padStart(2, '0');
  for (let i = 1; s.events.length < size; i++) {
    const id = `z${i}`, name = `${of(FIRST)} ${of(LAST)}`, roll = n(100), channel: Channel = of<Channel>(['email', 'email', 'text', 'phone']), usd = n(9) === 0;
    let day = addDays(TODAY, 20 + n(500));
    if (n(8)) while (!['Sat', 'Sun'].includes(weekday(day))) day = addDays(day, 1);
    const stage: EventRec['stage'] = roll < 12 && !full.has(day) ? 'booked' : roll < 30 ? 'quoted' : roll < 34 ? 'replied' : roll < 38 ? 'new' : 'contacted';
    if (stage === 'booked') full.add(day);
    const received = `${addDays(TODAY, -(stage === 'new' ? 1 + n(2) : 4 + n(90)))}T${two(9 + n(9))}:${10 + n(49)}`, nobody = stage === 'new' && n(2) === 0;
    const amount = `${usd ? 'USD' : 'CAD'} ${(600 + n(88) * 50).toLocaleString('en-CA')}`;
    const e: EventRec = {
      id, title: of(WHAT), place: usd ? 'Buffalo, New York' : of(WHERE), contactId: `c-${id}`, day: n(14) || stage === 'booked' ? day : null, dayNote: 'Date not confirmed', owner: nobody ? null : 'you', channel, stage,
      receivedAt: received, origin: of(['Website form', 'Website form', 'Website form', 'Added by hand']), words: of(SAID), missing: n(2) ? [ASK.budget] : [],
      address: channel === 'email' ? `${name.toLowerCase().replace(' ', '.')}${i}@example.com` : `(${of(['416', '647', '905', '437', '289'])}) 555-01${two(i % 100)}`,
      quote: stage === 'quoted' ? { version: 1, amount, issued: addDays(received, 2), expires: addDays(TODAY, 3 + n(25)) } : undefined,
    };
    const talk: Msg[] = [{ at: received, from: 'customer', channel, text: e.words! }];
    if (stage !== 'new') talk.push({ at: `${addDays(received, 1 + n(2))}T${two(9 + n(8))}:15`, from: 'studio', channel, text: channel === 'phone' ? 'Spoke on the phone about the day.' : 'Thank you for writing. We will check the calendar and reply with a price.' });
    if (stage === 'replied') talk.push({ at: `${TODAY}T0${6 + n(3)}:${10 + n(49)}`, from: 'customer', channel, text: 'Thank you. That sounds good. What happens next?' });
    s.events.push(e); s.contacts.push({ id: e.contactId!, name }); s.threads[id] = talk;
    if (!nobody && n(3) === 0) s.looksAfter[id] = of(['kiran', 'mel']);
    s.history.push({ id: `h-${id}`, subjectId: id, at: received, by: e.origin === 'Website form' ? 'Website form' : 'You', text: 'Enquiry received' });
    const task = (purpose: 'respond' | 'review-reply' | 'check-back', due: string, timed: boolean, why: string) => s.tasks.push({ id: `t-${id}`, eventId: id, purpose, state: 'open', due, timed, why });
    if (stage === 'booked') s.bookings[id] = { amount, evidence: 'Signed agreement', deposit: n(3) ? 'received' : 'not recorded', by: 'you' };
    else if (stage === 'new') task('respond', received, true, 'Complete enquiry, no reply yet');
    else if (stage === 'replied') task('review-reply', talk.at(-1)!.at, true, `${name.split(' ')[0]} replied. Read it and answer`);
    else if (n(5)) task('check-back', `${addDays(TODAY, n(14) === 0 ? -1 - n(3) : 1 + n(30))}T23:59`, false, of(['Check whether they replied', 'Ask if they have questions', 'Ask if the date is settled']));
    if (n(40) === 0 && stage !== 'booked') s.restrictions.push(...block(channel, e.address!, addDays(TODAY, -2), 'They asked us to stop writing'));
    if (n(7) === 0) { const on = addDays(TODAY, -n(80)), was = { id: `a${i}`, name: `${of(FIRST)} ${of(LAST)}`, title: of(WHAT), place: of(WHERE), date: shortDate(addDays(on, 60)), reason: of(LOST), on, origin: of(['Website form', 'Added by hand']) }; s.contacts.push({ id: `c-a${i}`, name: was.name }); s.archive.push({ ...was, event: { id: was.id, title: was.title, place: was.place, contactId: `c-a${i}`, day: addDays(on, 60), owner: 'you', channel: 'email', address: `closed${i}@example.com`, stage: 'contacted', receivedAt: `${addDays(on, -14)}T10:30`, origin: was.origin, missing: [] } }); }
  }
  return s;
}
