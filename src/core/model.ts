// The data model. Times are studio-local strings ("YYYY-MM-DDTHH:MM"), so the time zone of this computer changes nothing.
// The server says what time it is in the studio and what the studio is called. Importers always read the latest value.
export let NOW = '2026-01-01T00:00';
export let TODAY = '2026-01-01';
export let TOMORROW = '2026-01-02';
export let STUDIO = 'the business';
export const setNow = (now: string) => { NOW = now.slice(0, 16); TODAY = now.slice(0, 10); TOMORROW = addDays(TODAY, 1); };
/** What one of them is, such as "photographer" or "event planner". It stands in messages to leads. */
export let TRADE = 'photographer';
export const setTrade = (trade?: string) => { TRADE = trade || 'photographer'; };
/** shortcut: by the first letter, so "an hourly" would come out wrong; let the owner type it if a trade ever needs that. */
export const aTrade = () => `${/^[aeiou]/i.test(TRADE) ? 'an' : 'a'} ${TRADE}`;
export const trades = () => (/[^aeiou]y$/i.test(TRADE) ? `${TRADE.slice(0, -1)}ies` : /s$/i.test(TRADE) ? TRADE : `${TRADE}s`);
export const setStudio = (name: string) => { STUDIO = name; };

/** How a customer found the studio, beside how the enquiry came in. The same list is in rules.py. */
export const HEARD = ['Google search', 'Google Maps', 'Instagram', 'Facebook', 'An ad', 'A friend or family member', 'Another business', 'Was a customer before', 'Somewhere else'];
export type Channel = 'text' | 'email' | 'phone' | 'public';
export type Purpose = 'respond' | 'review-reply' | 'public-reply' | 'introduce' | 'quote-review' | 'call' | 'follow-up' | 'check-back' | 'internal'; // internal: the studio's own work, never something owed to the customer

export interface Contact { id: string; name: string; ways?: { id: string; kind: 'phone' | 'email'; address: string }[]; note?: string; created_at?: string; from?: string }
export interface EventRec {
  id: string; title: string; place: string; contactId: string | null;
  day: string | null; dayNote?: string;             // day is null when the date is approximate or unknown
  owner: 'you' | null; channel: Channel; address: string | null;
  onFile?: { channel: Channel; address: string };   // a second address we hold; never offered in place of a blocked one
  stage: 'new' | 'contacted' | 'replied' | 'quoted' | 'booked';
  receivedAt: string; origin: string; ref?: string;
  headline?: string | null;                         // the post's title, for somebody whose name is not known
  words?: string;                                   // what the customer wrote or said
  missing: { label: string; ask: string }[];
  quote?: { version: number; amount: string; issued: string; expires: string };
  heard?: string;                                   // how they found the studio, one of HEARD
  referral?: string; waitingOn?: string;
  call?: { at: string; minutes: number };           // a call at an agreed time, in the studio's own time
  profile?: string;                                 // as the server writes it, such as facebook.com/nia
  leadId?: string; hasPost?: boolean;               // when it came from a search: the lead, and whether its post can be opened
}
export interface Task { id: string; eventId: string; purpose: Purpose; state: 'open' | 'done' | 'cancelled'; due: string; timed: boolean; why: string }
export interface Source {
  id: string; kind: 'web' | 'post' | 'manual'; ref: string; receivedAt: string; eventId: string | null;
  status: 'partial' | 'unverified' | 'deferred' | 'dismissed' | 'linked' | 'separate';
  phone?: string; possibleMatch?: string;
  post?: { title: string; excerpt: string; foundIn: string; searchedCity: string; eventCity: string; dateText: string; access: 'open' | 'restricted'; celebration: string };
  revisitOn?: string; reason?: string;
}
export interface Restriction { channel: Channel | 'profile'; address: string; by: string; on: string; reason: string }
export interface Job { id: string; ref: string; kind: 'studio-alert' }
export interface Entry { id: string; subjectId: string; at: string; by: string; text: string }


export interface State {
  contacts: Contact[]; events: EventRec[]; tasks: Task[]; sources: Source[]; restrictions: Restriction[]; jobs: Job[]; history: Entry[];
  receipts: Record<string, string>;                 // command key -> digest of what was sent
  failNextSave: boolean; seq: number;
}

export const channelWord: Record<Channel, string> = { text: 'text', email: 'email', phone: 'phone call', public: 'public reply' };
export const aChannel = (c: Channel) => `${c === 'email' ? 'an' : 'a'} ${channelWord[c]}`;

// ---- dates ----
const utc = (d: string) => { const [y, m, n] = d.slice(0, 10).split('-').map(Number); return new Date(Date.UTC(y, m - 1, n)); };
export const daysBetween = (a: string, b: string) => Math.round((utc(b).getTime() - utc(a).getTime()) / 864e5);
export const addDays = (d: string, n: number) => { const x = utc(d); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
// Making a formatter is slow, and a long list needs thousands of dates, so each kind is made once.
const formats = new Map<string, Intl.DateTimeFormat>();
const part = (d: string, o: Intl.DateTimeFormatOptions) => { const k = JSON.stringify(o); if (!formats.has(k)) formats.set(k, new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', ...o })); return formats.get(k)!.format(utc(d)).replace('.', ''); };
export const weekday = (d: string, long = false) => part(d, { weekday: long ? 'long' : 'short' });
export const month = (d: string, long = false) => part(d, { month: long ? 'long' : 'short' });
export const dayNum = (d: string) => String(Number(d.slice(8, 10)));
export const shortDate = (d: string) => `${weekday(d)}, ${month(d)} ${dayNum(d)}${d.slice(0, 4) === TODAY.slice(0, 4) ? '' : ', ' + d.slice(0, 4)}`;
export const longDate = (d: string) => `${weekday(d, true)}, ${month(d, true)} ${dayNum(d)}`;
export const clock = (t: string) => t.slice(11, 16);
export const stamp = (t: string) => (t.slice(0, 10) === TODAY ? `Today ${clock(t)}` : `${shortDate(t)} ${clock(t)}`);
export const minutesSince = (t: string) => daysBetween(t, NOW) * 1440 + (+NOW.slice(11, 13) - +t.slice(11, 13)) * 60 + (+NOW.slice(14, 16) - +t.slice(14, 16));
export const awayText = (d: string) => { const n = daysBetween(TODAY, d); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n < 0 ? `${-n} days ago` : `in ${n} days`; };
/** A count with its word: "1 enquiry", "2 enquiries". */
export const counted = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const eventDate = (e: { day: string | null; dayNote?: string }) => (e.day ? shortDate(e.day) : e.dayNote || 'Date not confirmed');
