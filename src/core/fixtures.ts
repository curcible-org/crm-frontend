// Invented people, 555-01xx numbers and example.com addresses only. Nothing here belongs to a real customer.
import { PLANNERS } from './model.ts';
import type { Conditions, State } from './model.ts';

const ask = {
  budget: { label: 'Budget', ask: 'Do you have a budget in mind?' },
  place: { label: 'Venue or place', ask: 'Do you have a place in mind?' },
  guests: { label: 'Guest count', ask: 'About how many people will be there?' },
  date: { label: 'Exact date', ask: 'What is the exact date?' },
  hours: { label: 'Hours of coverage', ask: 'How many hours would you like us there?' },
};
export const ASK = ask;

export const DEFAULT_CONDITIONS: Conditions = { intake: 'receiving', alert: 'sent', finder: 'zero', queue: 'full' };

export function makeState(c: Partial<Conditions> = {}): State {
  const conditions = { ...DEFAULT_CONDITIONS, ...c };
  const s: State = {
    conditions, failNextSave: false, seq: 100, receipts: {},
    contacts: [
      { id: 'c1', name: 'Nadia Rahman' }, { id: 'c2', name: 'Meera Joshi' }, { id: 'c3', name: 'Colette Abara' },
      { id: 'c4', name: 'Harold Osei' }, { id: 'c5', name: 'Anika Sen' }, { id: 'c6', name: 'Tomas Lindqvist' },
    ],
    events: [
      { id: 'e1', title: 'Family shoot', place: 'Toronto', contactId: 'c1', day: '2027-01-09', owner: null, channel: 'text', address: '(416) 555-0142', stage: 'new',
        receivedAt: '2026-12-14T09:18', origin: 'Website form', ref: 'PF-7Q2M', words: 'Grandparents are visiting. There are twelve of us. Afternoon if possible.', missing: [ask.budget, ask.place] },
      { id: 'e2', title: 'Engagement shoot', place: 'Niagara-on-the-Lake', contactId: 'c2', day: '2027-02-20', owner: 'you', channel: 'email', address: 'meera@example.com', stage: 'quoted',
        receivedAt: '2026-12-03T13:40', origin: 'Website form', ref: 'PF-5H8C', words: 'Two hours outdoors, then a few frames indoors if it snows.', missing: [ask.place],
        quote: { version: 2, amount: 'CAD 1,850', issued: '2026-12-08', expires: '2026-12-22' } },
      { id: 'e3', title: 'Parents’ 40th anniversary', place: 'Mississauga', contactId: 'c2', day: '2027-03-13', owner: 'you', channel: 'email', address: 'meera@example.com', stage: 'contacted',
        receivedAt: '2026-12-09T17:05', origin: 'Added by hand', words: 'A surprise dinner for my parents. I am still choosing the hall.', missing: [ask.place, ask.guests], waitingOn: 'Meera is choosing the hall' },
      { id: 'e4', title: 'Baby shower', place: 'Markham', contactId: 'c3', day: '2027-01-24', owner: 'you', channel: 'phone', address: '(905) 555-0117', stage: 'contacted',
        receivedAt: '2026-12-10T11:20', origin: 'Website form', ref: 'PF-9W4T', words: 'The room has no windows. Can we talk about light?', missing: [ask.budget, ask.hours] },
      { id: 'e5', title: '80th birthday', place: 'Brampton', contactId: 'c4', day: '2027-01-30', owner: 'you', channel: 'email', address: 'harold@example.com', onFile: { channel: 'phone', address: '(905) 555-0163' }, stage: 'contacted',
        receivedAt: '2026-12-07T15:30', origin: 'Website form', ref: 'PF-2N6R', words: 'For my mother. Four generations in one room.', missing: [ask.budget] },
      { id: 'e6', title: 'Wedding', place: 'Hamilton', contactId: 'c5', day: '2026-12-19', owner: 'you', channel: 'email', address: 'anika@example.com', stage: 'booked',
        receivedAt: '2026-09-21T10:10', origin: 'Added by hand', missing: [] },
      { id: 'e7', title: 'Pre-wedding shoot', place: 'Ottawa', contactId: 'c6', day: null, dayNote: 'Date not confirmed', owner: 'you', channel: 'text', address: '(613) 555-0128', stage: 'contacted',
        receivedAt: '2026-12-08T12:00', origin: 'Website form', ref: 'PF-8B1K', missing: [ask.date], waitingOn: 'Tomas is choosing a weekend' },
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
  if (conditions.queue === 'clear') {             // a day with nothing due: the same records without open work
    const gone = new Set(['e1', 'e2', 'e4', 'e5']);
    s.events = s.events.filter((e) => !gone.has(e.id));
    s.tasks = s.tasks.filter((t) => !gone.has(t.eventId));
    s.sources = []; s.jobs = [];
  }
  return s;
}

export const REFERRAL_EXAMPLE = { name: 'Rosa Delgado', via: 'phone', address: '(647) 555-0171', celebration: 'Gender reveal', city: 'Oakville', day: '2027-02-06', referral: PLANNERS[0], words: 'Garden party for about thirty people.' };
