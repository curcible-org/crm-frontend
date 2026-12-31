// Pure rules shared by every study. No study has its own ordering, validation or transitions.
import { trades, NOW, STUDIO, TODAY, aChannel, clock, daysBetween, eventDate, longDate, minutesSince, shortDate } from './model.ts';
import type { Channel, EventRec, Restriction, Source, State, Task } from './model.ts';
import { ASK } from './asks.ts';
export { TOMORROW } from './model.ts';

export type GroupId = 'answer' | 'overdue' | 'today' | 'verify';
export type Filter = 'all' | 'mine' | 'unassigned';
export interface Row {
  id: string; kind: 'event' | 'source'; title: string; place: string; who: string; why: string;
  event?: EventRec; source?: Source; task?: Task; blocked: Restriction | null; otherTasks: number;
  due: string; receivedAt: string; owner: 'you' | null; date: string; day: string | null;
  owed: { big: string; small: string };
}
/** Where a day begins: the first one that somebody may contact. */
export const startWith = (queue: Row[], from = 0) => queue.find((r, i) => i >= from && !r.blocked);
export interface Today { groups: { id: GroupId; label: string; rows: Row[] }[]; queue: Row[]; /** due, but these customers may not be written to. Read, never worked through */ held: Row[]; waiting: Row[]; upcoming: Row[]; partials: Source[] }

export const GROUP_LABEL: Record<GroupId, string> = { answer: 'Answer first', overdue: 'Overdue', today: 'Due today', verify: 'Check the post' };

export const digits = (s: string) => s.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
/** Opens the phone's own texting app with the number and the words filled in. The person still presses Send. Empty for a number that cannot be dialled. */
export const smsLink = (address: string, text: string) => { const d = digits(address), to = d.length === 10 ? `+1${d}` : address.trim().startsWith('+') && d.length > 7 ? `+${d}` : ''; return to && `sms:${to}?&body=${encodeURIComponent(text)}`; };
const sameAddress = (channel: Channel, a: string, b: string) => (channel === 'email' ? a.trim().toLowerCase() === b.trim().toLowerCase() : digits(a) === digits(b));
export const restrictionFor = (s: State, channel: Channel, address: string | null) =>
  (address && s.restrictions.find((r) => r.channel === channel && sameAddress(channel, r.address, address))) || null;
/** The same for whoever an event is about. The server writes a profile in one way, so it is compared as it is. */
export const blockOn = (s: State, e: EventRec) => restrictionFor(s, e.channel, e.address) ?? s.restrictions.find((r) => r.channel === 'profile' && r.address === e.profile) ?? null;

export const openTasks = (s: State, eventId: string) => s.tasks.filter((t) => t.eventId === eventId && t.state === 'open').sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id));
/** "No reply yet" can be read as the customer's silence. On screen it says whose turn it is. */
export const inWords = (why: string) => why.replace(/no reply yet$/, 'you have not answered yet');
/** Somebody wrote and has no answer yet. */
export const owesAnswer = (t?: Task) => t?.purpose === 'respond' || t?.purpose === 'review-reply';
/** The studio's own reminder. There is at most one on an enquiry, and it stands apart from what the customer is owed. */
export const ownOf = (s: State, eventId: string) => openTasks(s, eventId).find((t) => t.purpose === 'internal');
/** The kind of shoot and where. A visitor’s form may leave the place open. */
export const placed = (title: string, place: string, between = ', ') => (place && place !== 'Place not known' ? `${title}${between}${place}` : `${title}, place not known`); // the server writes those words for a found post without a place
export const nameOf = (s: State, e: EventRec) => s.contacts.find((c) => c.id === e.contactId)?.name ?? 'Name not known';
/** What to call an enquiry on screen. A post's title is not a name, so it is never written to a customer. */
export const labelOf = (s: State, e: EventRec) => (e.contactId ? nameOf(s, e) : e.headline || 'Name not known');
const hello = (s: State, e: EventRec, word = 'Hi') => (e.contactId ? `${word} ${word === 'Hi' ? nameOf(s, e).split(' ')[0] : nameOf(s, e)}` : 'Hello');

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
function owedText(group: GroupId | 'waiting' | 'upcoming', due: string, timed: boolean, since: string) {
  if (group === 'answer') { const m = minutesSince(since); if (m < 1) return { big: 'Received', small: 'just now' }; return { big: m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h` : plural(Math.floor(m / 1440), 'day'), small: 'waiting' }; }
  if (group === 'overdue') return { big: plural(daysBetween(due, TODAY), 'day'), small: 'overdue' };
  if (group === 'today') return timed ? { big: clock(due), small: 'today' } : { big: 'Today', small: 'no set time' };
  if (group === 'verify') { const n = daysBetween(since, TODAY); return n === 0 ? { big: 'Today', small: 'found' } : { big: plural(n, 'day'), small: 'since found' }; }
  return { big: due ? shortDate(due) : 'No date', small: group === 'waiting' ? 'check again' : 'confirmed' };
}

const byUrgency = (a: Row, b: Row) => a.due.localeCompare(b.due) || a.receivedAt.localeCompare(b.receivedAt) || a.id.localeCompare(b.id);

/** UX-01 order: replies and unanswered complete enquiries, overdue promises, today's tasks, unverified sources. One row per subject. */
export function buildToday(s: State, filter: Filter = 'all'): Today {
  const bucket: Record<GroupId, Row[]> = { answer: [], overdue: [], today: [], verify: [] };
  const waiting: Row[] = [], upcoming: Row[] = [], held: Row[] = [];
  for (const e of s.events) {
    const tasks = openTasks(s, e.id), answer = tasks.find(owesAnswer);
    const task = answer ?? tasks[0];             // a reply or an unanswered enquiry outranks the event's other tasks
    const group = answer ? 'answer' : task && task.due.slice(0, 10) < TODAY ? 'overdue' : task && task.due.slice(0, 10) === TODAY ? 'today' : e.stage === 'booked' ? 'upcoming' : 'waiting';
    const due = group === 'upcoming' ? `${e.day}T00:00` : task?.due ?? '';
    const row: Row = {
      id: e.id, kind: 'event', title: e.title, place: e.place, who: labelOf(s, e), event: e, task, otherTasks: Math.max(0, tasks.length - 1),
      why: group === 'upcoming' ? 'Booking confirmed' : group === 'waiting' ? e.waitingOn ?? task?.why ?? 'No reminder set' : task!.why,
      blocked: blockOn(s, e), due, receivedAt: e.receivedAt, owner: e.owner, date: eventDate(e), day: e.day,
      owed: owedText(group, due, task?.timed ?? false, answer?.due ?? e.receivedAt),
    };
    (group === 'waiting' ? waiting : group === 'upcoming' ? upcoming : row.blocked ? held : bucket[group]).push(row);
  }
  for (const src of s.sources) {
    if (!src.post || (src.status !== 'unverified' && src.status !== 'deferred')) continue;
    const later = src.status === 'deferred' && (src.revisitOn ?? '') > TODAY;
    (later ? waiting : bucket.verify).push({
      id: src.id, kind: 'source', title: src.post.celebration, place: src.post.eventCity, who: 'Author not known', source: src, blocked: null, otherTasks: 0,
      why: later ? `Post put off: ${src.reason}` : src.post.access === 'restricted' ? 'The original is in a members-only group' : 'The original post is not checked yet',
      due: later ? `${src.revisitOn}T23:59` : src.receivedAt, receivedAt: src.receivedAt, owner: null, date: src.post.dateText, day: null,
      owed: later ? { big: shortDate(src.revisitOn!), small: 'look again' } : owedText('verify', src.receivedAt, false, src.receivedAt),
    });
  }
  const keep = (r: Row) => filter === 'all' || (filter === 'mine' ? r.owner === 'you' : r.owner === null);
  const groups = (['answer', 'overdue', 'today', 'verify'] as GroupId[]).map((id) => ({ id, label: GROUP_LABEL[id], rows: bucket[id].filter(keep).sort(byUrgency) })).filter((g) => g.rows.length);
  return {
    groups, queue: groups.flatMap((g) => g.rows), held: held.filter(keep).sort(byUrgency),
    waiting: waiting.filter(keep).sort((a, b) => Number(!a.due) - Number(!b.due) || byUrgency(a, b)),
    upcoming: upcoming.filter(keep).sort(byUrgency), partials: s.sources.filter((x) => x.status === 'partial'),
  };
}

// ---- what can be done ----
export type ActionId = 'claim' | 'write' | 'log' | 'reply' | 'close' | 'verify' | 'defer' | 'dismiss' | 'restriction';
export interface Action { id: ActionId; label: string }
const writeLabel: Record<Channel, string> = { text: 'Prepare text', email: 'Prepare email', phone: 'Log call', public: 'Prepare reply' };
export const logLabel: Record<Channel, string> = { text: 'Log text sent', email: 'Log email sent', phone: 'Log call', public: 'Log public reply' };

/** The first action is the primary one. Blocked or impossible actions are left out and explained in words, never shown as dead buttons. */
export function actionsFor(s: State, r: Row): Action[] {
  const dismiss: Action = { id: 'dismiss', label: 'Dismiss' }, defer: Action = { id: 'defer', label: 'Defer' }, check: Action = { id: 'verify', label: 'Review original' };
  if (r.source) return r.source.post!.access === 'restricted' ? [defer, dismiss] : [check, defer, dismiss];
  const e = r.event!, reply: Action = { id: 'reply', label: 'Record reply' };
  if (e.stage === 'booked') return [];
  const due = openTasks(s, e.id).some((t) => t.purpose !== 'internal' && t.due.slice(0, 10) <= TODAY);
  if (r.blocked) return due ? [{ id: 'restriction', label: 'See restriction' }, reply, { id: 'close', label: 'Close follow-up' }] : [reply];
  if (!due) return [reply];
  if (!e.owner) return [{ id: 'claim', label: 'Claim' }, reply];
  return e.channel === 'phone' ? [{ id: 'log', label: 'Log call' }, reply] : [{ id: 'write', label: writeLabel[e.channel] }, { id: 'log', label: logLabel[e.channel] }, reply];
}

// ---- drafts ----
/** The question for something that is still unknown. A place on the record is asked about by its name, not as if nothing was said. */
export const askOf = (e: Pick<EventRec, 'place'>, m: { label: string; ask: string }) => { const at = e.place.split(',')[0].trim(); return m.label === ASK.place.label && at ? `Is it still ${at}?` : m.ask; };
/** What a public reply still asks for. Nobody is asked again for what they already said. */
const openOnes = (e: EventRec) => { const x = [!e.day && 'the date', e.missing.some((m) => m.label === ASK.place.label) && 'the place'].filter(Boolean); return x.length ? ` with ${x.join(' and ')}` : ''; };
const ASKS_DAY = /\bavailab(?:le|ility)\b|\b(?:are|is|be|still)\b[^.?!]{0,30}\b(?:free|open|booked)\b/i, ASKS_PRICE = /\b(?:pric\w+|costs?|charges?|rates?|quotes?|packages?|how much)\b/i;
const BACK: Record<Channel, string> = { text: 'text you back here', email: 'email you back here', phone: 'call you back', public: '' };
/** What they asked comes first. It says what somebody will do, never that a day is free or what it costs. An answer the app cannot know is a marked gap. */
function firstReply(e: EventRec): string {
  const said = e.words ?? '', day = !!e.day && ASKS_DAY.test(said), price = ASKS_PRICE.test(said), will = [day && 'check whether we are free that day', price && 'work out a price'].filter(Boolean);
  if (will.length) return `We will ${will.join(' and ')}, and ${BACK[e.channel]}.`;
  return said.includes('?') ? '[Answer their question here]' : 'We will check the calendar and reply with a price.';
}
export function draftFor(s: State, e: EventRec): string {
  if (e.channel === 'public') return `Hello, ${STUDIO} here. We do work like this. Could you send us a private message${openOnes(e)}? We will reply there with a price.`;
  const hi = hello(s, e), asks = e.missing.map((m) => askOf(e, m)).join(' '), what = e.title.toLowerCase();
  if (openTasks(s, e.id).some((t) => t.purpose === 'review-reply')) return `${hi}, this is ${STUDIO}. Thank you for your reply about your ${what}. ${asks}`.trim();
  // They never wrote, so nothing may sound like an answer. The name can be a business, so it is used whole.
  if (openTasks(s, e.id).some((t) => t.purpose === 'introduce')) return `${hello(s, e, 'Hello')}, this is ${STUDIO}. I am writing to introduce us: we are ${trades()}. May I send you a few examples of our work?`;
  if (e.quote) return `${hi}, this is ${STUDIO}. I am checking in on the quote we sent on ${longDate(e.quote.issued)} for your ${what}. Would you like anything changed? It is valid until ${longDate(e.quote.expires)}. ${asks}`.trim();
  const about = `your ${what}${e.day ? ` on ${longDate(e.day)}` : ''}`;
  if (e.headline) return `${hi}, this is ${STUDIO}. I saw your post about ${about}. ${asks && `${asks} `}We will check the calendar and reply with a price.`;
  // Only what is really unknown, and a budget only when they talk about money. The rest can be ticked.
  const open = e.missing.filter((m) => (m.label !== ASK.place.label || !e.place.trim()) && (m.label !== ASK.budget.label || ASKS_PRICE.test(e.words ?? ''))).map((m) => askOf(e, m)).join(' ');
  return `${hi}, this is ${STUDIO}. Thank you for writing about ${about}. ${firstReply(e)} ${open}`.trim();
}
/** A price as people write it: "$900", "2500 CAD", "2000 dollars", "1.8k", "From 1,800 for a full day". A year, a count of guests or a number of hours is not one. */
const COUNT = String.raw`(?![\d,]|\s*(?:guests?|people|persons|photos?|pictures|images|hours?|minutes?|weddings?|events?|shoots?|miles|km|square|sq|st\b|rd\b|th\b))`;
const PRICE = [/(?:[$€£]|\b(?:CAD|USD))\s?\d/i, /\d\s?(?:[$€£]|k\b|(?:CAD|USD|dollars?|bucks|euros?)\b)/i, /\b(?:dollars?|bucks)\b/i, new RegExp(String.raw`(?<![\d,])\d{1,3}(?:,\d{3})+${COUNT}`, 'i'), new RegExp(String.raw`\b(?:from|at|for|is|only|about|around|under|pric\w+|costs?|charges?|rates?|fees?|budget)\W{1,3}(?!(?:19|20)\d\d\b)\d{3,}${COUNT}`, 'i')];
/** A street with its number, or a postal code. */
const ADDRESS = [/\b\d{1,5}\s+(?:[\p{L}.'’]+\s+){1,2}(?:street|st|avenue|ave|road|rd|boulevard|blvd|crescent|highway|hwy)\b/iu, /\b\d{1,5}\s+(?:\p{Lu}[\p{L}.'’]+\s+){1,3}(?:Drive|Dr|Lane|Ln|Cres|Court|Ct|Way|Place|Pl)\b/u, /\b[A-Z]\d[A-Z]\s?\d[A-Z]\d\b/i, /\b[A-Z]{2}\s+\d{5}(?:-\d{4})?\b/];
const MONTHS = /^(?:january|february|march|april|may|june|july|august|september|october|november|december)$/i;
/** One part of a name counts only with its capital, as a whole word, and not when it is also a month or in the studio's own name. */
const BUSINESS = /\b(?:the|and|hall|studios?|club|events?|company|co|inc|ltd|llc|church|school|hotel|venue|weddings?|planning|photo\w*|park|cent(?:re|er)|realty)\b|&/i;
const named = (text: string, name: string) => !BUSINESS.test(name) && name.split(/\s+/).map((n) => n.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).some((n) => n.length > 2 && !PLAIN.has(n.toLowerCase()) && !MONTHS.test(n) && !STUDIO.split(/\s+/).includes(n) && new RegExp(`(?<![\\p{L}])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'u').test(text));
/** The whole name as words of its own. Anybody can choose a name on the website form: two letters, or a word that every reply has, would stop all of them. */
const PLAIN = new Set('a about address all also an and any are as at back be been best but by call can check city come contact could date day days do does email event family find for free from full get give glad good great happy have hello help here hey hi hope hour hours how i if in into is it its just know let like location look looking love make many me message more much my near need new next no not now number of ok on one or other our out people phone photo photographer photographers photos pictures place please post price prices private quote ready reply see send share shoot so some soon sure take team tell text thank thanks that the their them then there they this time to today us use very want was we wedding what when where which who will with work would write year yes you your'.split(' '));
const plain = (name: string) => name.toLowerCase().split(/\s+/).every((w) => PLAIN.has(w.replace(/[^\p{L}\p{N}’']/gu, '')) || !/[\p{L}\p{N}]/u.test(w));
/** Every reply says who we are, so our own name gives nobody away. */
const ours = (name: string) => STUDIO.toLowerCase().includes(name.trim().toLowerCase());
const whole = (text: string, name: string) => name.length > 2 && !plain(name) && !ours(name) && new RegExp(`(?<![\\p{L}\\d])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'iu').test(text);
/** A public reply must not carry private details. Returns the reasons it cannot be copied yet. */
export function publicTextProblems(s: State, text: string): string[] {
  const out: string[] = [];
  if (/[\w.+-]+@[\w-]+\.\w+/.test(text)) out.push('an email address');
  if (/(?:\d[\s().-]*){7,}/.test(text)) out.push('a phone number');
  if (PRICE.some((p) => p.test(text))) out.push('a price');
  if (ADDRESS.some((p) => p.test(text))) out.push('an address');
  const who = s.contacts.find((c) => whole(text, c.name) || named(text, c.name)); if (who) out.push(`a customer’s name (${who.name})`);
  return out;
}

// ---- commands ----
export type Next = { on: string } | { none: string };
export type Command =
  | { type: 'receiveForm'; ref: string; completeness: 'complete' | 'partial'; phone: string; at: string }
  | { type: 'claim'; key: string; eventId: string }
  | { type: 'logContact'; key: string; eventId: string; channel: Channel; at: string; confirmed: boolean; next: Next; sent?: string }
  | { type: 'recordReply'; key: string; eventId: string; at: string; note: string }
  | { type: 'closeFollowUp'; key: string; eventId: string; reason: string; /** the studio's own reminder that is done */ taskId?: string }
  | { type: 'verify'; key: string; sourceId: string; confirmed: boolean }
  | { type: 'defer'; key: string; sourceId: string; on: string; reason: string }
  | { type: 'dismiss'; key: string; sourceId: string; reason: string }
  | { type: 'resolvePartial'; key: string; sourceId: string; decision: 'link' | 'separate' }
  | { type: 'addEnquiry'; key: string; name: string; via: Channel; address: string; celebration: string; city: string; day: string; referral: string; heard?: string; words: string; contactId?: string; sure?: boolean; strayId?: string };
export interface Result { state: State; ok: boolean; message: string; errors?: Record<string, string>; replayed?: boolean; subjectId?: string }

const no = (state: State, errors: Record<string, string>): Result => ({ state, ok: false, message: Object.values(errors)[0], errors });

export function apply(prev: State, cmd: Command): Result {
  const key = cmd.type === 'receiveForm' ? '' : cmd.key, digest = JSON.stringify(cmd);
  if (key && prev.receipts[key]) {
    return prev.receipts[key] === digest ? { state: prev, ok: true, replayed: true, message: 'Already recorded. Nothing was repeated.' } : no(prev, { form: 'This action was already used with different details.' });
  }
  if (key && prev.failNextSave) return no({ ...prev, failNextSave: false }, { form: 'Not saved. Your text is still here. Try again.' });
  const s: State = structuredClone(prev);
  const id = (p: string) => `${p}${++s.seq}`;
  const note = (subjectId: string, text: string, at = NOW, by = 'You') => { s.history.push({ id: id('h'), subjectId, at, by, text }); };
  const done = (message: string, subjectId?: string): Result => { if (key) s.receipts[key] = digest; return { state: s, ok: true, message, subjectId }; };
  const ev = 'eventId' in cmd ? s.events.find((e) => e.id === cmd.eventId) : undefined;
  const src = 'sourceId' in cmd ? s.sources.find((x) => x.id === cmd.sourceId) : undefined;
  if (('eventId' in cmd && !ev) || ('sourceId' in cmd && !src)) return no(prev, { form: 'This record is no longer here.' });

  switch (cmd.type) {
    case 'receiveForm': {
      const have = s.sources.find((x) => x.kind === 'web' && x.ref === cmd.ref);
      if (have) return { state: prev, ok: true, replayed: true, message: have.status === 'partial' ? `${cmd.ref} is already on file as unfinished.` : `${cmd.ref} was already received. No new task, no new alert.`, subjectId: have.eventId ?? undefined };
      // shortcut: new complete enquiries are not simulated; the fixture one arrives already stored.
      if (cmd.completeness === 'complete') return no(prev, { form: 'This form is not complete.' });
      const match = s.events.find((e) => e.address && e.channel !== 'email' && digits(e.address) === digits(cmd.phone) && daysBetween(e.receivedAt, cmd.at) <= 1);
      s.sources.push({ id: id('p'), kind: 'web', ref: cmd.ref, receivedAt: cmd.at, eventId: null, status: 'partial', phone: digits(cmd.phone), possibleMatch: match?.id });
      return done(`${cmd.ref} received unfinished. It stays out of the queue.`);
    }
    case 'claim': {
      if (ev!.owner) return no(prev, { form: 'This enquiry already has an owner.' });
      ev!.owner = 'you'; note(ev!.id, 'Claimed. No contact recorded');
      return done('Claimed. The customer is still waiting for a reply.', ev!.id);
    }
    case 'logContact': {
      const e = ev!, block = blockOn(s, e), errors: Record<string, string> = {};
      if (block) return no(prev, { form: `Do not contact: ${block.reason}. No other channel is offered instead.` });
      if (!e.owner) return no(prev, { form: 'Claim this enquiry first.' });
      if (cmd.channel !== e.channel) return no(prev, { form: `This customer asked for ${aChannel(e.channel)}. Another channel is not used in its place.` });
      if (!cmd.at) errors.at = 'Enter when you made contact.'; else if (cmd.at > NOW) errors.at = 'This time has not happened yet.'; else if (cmd.at < e.receivedAt) errors.at = 'This is before the enquiry arrived.';
      if ('on' in cmd.next) { if (!cmd.next.on) errors.next = 'Choose a day to check again.'; else if (cmd.next.on <= TODAY) errors.next = 'Choose a day after today.'; else if (e.stage !== 'booked' && e.day && cmd.next.on >= e.day) errors.next = 'Choose a day before the event.'; }
      else if (!cmd.next.none.trim()) errors.next = 'Say why no reminder is needed.';
      if (!cmd.confirmed) errors.confirmed = 'Confirm that you made this contact yourself.';
      if (Object.keys(errors).length) return no(prev, errors);
      for (const t of s.tasks) if (t.eventId === e.id && t.state === 'open' && t.purpose !== 'internal') t.state = 'done';
      if (e.stage !== 'quoted') e.stage = 'contacted';
      note(e.id, `${{ text: 'Text sent', email: 'Email sent', phone: 'Call made', public: 'Public reply posted' }[e.channel]}. Reported by staff`, cmd.at);
      if ('on' in cmd.next) {
        s.tasks.push({ id: id('t'), eventId: e.id, purpose: 'check-back', state: 'open', due: `${cmd.next.on}T23:59`, timed: false, why: 'Check whether they replied' });
        e.waitingOn = 'Waiting for the customer to reply';
        return done(`Contact reported. Check again ${shortDate(cmd.next.on)}. The app sent nothing.`, e.id);
      }
      e.waitingOn = `No reminder: ${cmd.next.none.trim()}`;
      return done('Contact reported. No reminder set. The app sent nothing.', e.id);
    }
    case 'recordReply': {
      const e = ev!, said = cmd.note.trim(), who = nameOf(s, e);
      if (!cmd.at) return no(prev, { at: 'Enter when the reply arrived.' });
      if (cmd.at > NOW) return no(prev, { at: 'This time has not happened yet.' });
      if (cmd.at < e.receivedAt) return no(prev, { at: 'This is before the enquiry arrived.' });
      const mine = s.tasks.filter((t) => t.eventId === e.id && t.state === 'open'), old = mine.filter((t) => t.purpose !== 'review-reply' && t.purpose !== 'internal');
      for (const t of old) t.state = 'cancelled';
      if (!mine.some((t) => t.purpose === 'review-reply')) s.tasks.push({ id: id('t'), eventId: e.id, purpose: 'review-reply', state: 'open', due: cmd.at, timed: true, why: e.contactId ? `${who.split(' ')[0]} replied. Read it and answer` : 'The author replied. Read it and answer' });
      if (e.stage !== 'quoted') e.stage = 'replied';
      if (said) e.words = said;
      e.waitingOn = undefined;
      note(e.id, `Reply received. ${old.length ? 'Old follow-up cancelled' : 'No follow-up was open'}${said ? `. “${said}”` : ''}`, cmd.at, e.contactId ? who : 'Post author');
      const others = s.events.filter((x) => x.contactId && x.contactId === e.contactId && x.id !== e.id).map((o) => o.title).join(', ');
      return done(`Reply recorded.${old.length ? ' Its old follow-up is cancelled.' : ''}${others ? ` ${others} is unchanged.` : ''}`, e.id);
    }
    case 'closeFollowUp': {
      const why = cmd.reason.trim(), own = cmd.taskId && ownOf(s, ev!.id);
      if (cmd.taskId) {
        if (!own || own.id !== cmd.taskId) return no(prev, { form: 'This reminder was already changed or done.' });
        own.state = 'done'; note(ev!.id, `Own reminder done: ${own.why}. No contact recorded`);
        return done('Reminder done. Nothing was sent.', ev!.id);
      }
      if (!why) return no(prev, { reason: 'Say why this follow-up is closed.' });
      for (const t of s.tasks) if (t.eventId === ev!.id && t.state === 'open' && t.purpose !== 'internal') t.state = 'cancelled';
      ev!.waitingOn = `Follow-up closed: ${why}`; note(ev!.id, `Follow-up closed: ${why}. No contact recorded`);
      return done('Follow-up closed. No contact recorded.', ev!.id);
    }
    case 'verify': {
      const p = src!.post;
      if (!p || (src!.status !== 'unverified' && src!.status !== 'deferred')) return no(prev, { form: 'This post was already handled.' });
      if (p.access === 'restricted') return no(prev, { form: 'The original cannot be opened, so it cannot be checked. Defer or dismiss it.' });
      if (!cmd.confirmed) return no(prev, { confirmed: 'Confirm that the original is a real request.' });
      const e: EventRec = { id: id('e'), title: p.celebration, place: p.eventCity, contactId: null, day: null, dayNote: p.dateText, owner: 'you', channel: 'public', address: null, stage: 'new', receivedAt: src!.receivedAt, origin: 'Public post', words: p.excerpt, missing: [ASK.date, ASK.budget, ASK.place] };
      s.events.push(e); src!.status = 'linked'; src!.eventId = e.id; src!.revisitOn = undefined;
      s.tasks.push({ id: id('t'), eventId: e.id, purpose: 'public-reply', state: 'open', due: `${TODAY}T23:59`, timed: false, why: 'Post checked. Reply there and ask for details in private' });
      note(e.id, 'Original post checked. Event created from it');
      return done('Post checked. It is now an event with one task: reply to the post.', e.id);
    }
    case 'defer': {
      const errors: Record<string, string> = {}, why = cmd.reason.trim();
      if (!cmd.on) errors.on = 'Choose a day to look again.'; else if (cmd.on <= TODAY) errors.on = 'Choose a day after today.';
      if (!why) errors.reason = 'Say why it is put off.';
      if (Object.keys(errors).length) return no(prev, errors);
      src!.status = 'deferred'; src!.revisitOn = cmd.on; src!.reason = why; note(src!.id, `Put off until ${shortDate(cmd.on)}: ${why}`);
      return done(`Put off until ${shortDate(cmd.on)}. No contact recorded.`, src!.id);
    }
    case 'dismiss': {
      const why = cmd.reason.trim();
      if (!why) return no(prev, { reason: 'Say why it is dismissed.' });
      src!.status = 'dismissed'; src!.reason = why; note(src!.id, `Dismissed: ${why}`);
      return done('Dismissed. No contact recorded.', src!.id);
    }
    case 'resolvePartial': {
      if (src!.status !== 'partial' || !src!.possibleMatch) return no(prev, { form: 'This was already settled.' });
      const target = src!.possibleMatch, link = cmd.decision === 'link';
      src!.status = link ? 'linked' : 'separate'; if (link) src!.eventId = target;
      note(target, `Unfinished enquiry ${src!.ref} ${link ? 'linked by hand' : 'kept separate'}`);
      return done(link ? 'Linked as a second source. Still one event and one task.' : 'Kept separate. It stays out of the queue.', target);
    }
    case 'addEnquiry': {
      const errors: Record<string, string> = {}, a = cmd.address.trim();
      if (cmd.name.trim().length < 2) errors.name = 'Enter the customer’s name.';
      if (cmd.via === 'email') { if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(a)) errors.address = 'Enter an address like name@example.com.'; } else if (digits(a).length !== 10) errors.address = 'Enter a 10-digit number.';
      if (!cmd.celebration.trim()) errors.celebration = 'Enter the event, such as a wedding.';
      if (!cmd.city.trim()) errors.city = 'Enter the city.';
      if (cmd.day && cmd.day < TODAY) errors.day = 'This date has passed.';
      if (Object.keys(errors).length) return no(prev, errors);
      const c = { id: id('c'), name: cmd.name.trim() }; s.contacts.push(c);
      const e: EventRec = {
        id: id('e'), title: cmd.celebration.trim(), place: cmd.city.trim(), contactId: c.id, day: cmd.day || null, dayNote: cmd.day ? undefined : 'Date not confirmed', owner: 'you', channel: cmd.via, address: a, stage: 'new',
        receivedAt: NOW, origin: 'Added by hand', words: cmd.words.trim() || undefined, referral: cmd.referral || undefined, ...(cmd.heard && { heard: cmd.heard }), missing: [...(cmd.day ? [] : [ASK.date]), ASK.budget, ASK.place],
      };
      s.events.push(e); s.sources.push({ id: id('m'), kind: 'manual', ref: key, receivedAt: NOW, eventId: e.id, status: 'linked' });
      s.tasks.push({ id: id('t'), eventId: e.id, purpose: 'respond', state: 'open', due: NOW, timed: true, why: cmd.referral ? `Referred by ${cmd.referral}, no reply yet` : 'Added by hand, no reply yet' });
      note(e.id, `Enquiry added by hand${cmd.referral ? `. Referred by ${cmd.referral}` : ''}`);
      return done('Enquiry added: one event, one task. No alert and no message sent.', e.id);
    }
  }
}

/** What a command would change, worked out by running it on a copy. */
export function consequences(s: State, cmd: Command): string[] {
  const r = apply({ ...s, failNextSave: false }, cmd);
  if (!r.ok || r.replayed) return [];
  const word: Record<Task['purpose'], string> = { respond: 'first reply', 'review-reply': 'reply review', 'public-reply': 'post reply', introduce: 'first introduction', 'quote-review': 'quote review', call: 'call', 'follow-up': 'follow-up', 'check-back': 'check-back', internal: 'own reminder' };
  const out: string[] = [];
  for (const t of r.state.tasks) {
    const before = s.tasks.find((x) => x.id === t.id);
    if (before && before.state !== t.state) out.push(`${t.state === 'done' ? 'Finishes' : 'Cancels'} the ${word[t.purpose]}`);
    if (!before) out.push(t.purpose === 'check-back' ? `Reminds you ${shortDate(t.due)}` : `Opens one task: ${word[t.purpose]}`);
  }
  return [...out, 'Adds one line to the history', 'Sends nothing'];
}

// ---- context, stated from the record ----
export interface Fact { label: string; value: string; from: string }
export function factsFor(s: State, r: Row): Fact[] {
  const p = r.source?.post;
  if (p) return [
    { label: 'Event date', value: `${p.dateText} (approximate)`, from: 'Read from the post' }, { label: 'Event place', value: p.eventCity, from: 'Read from the post' },
    { label: 'Found by', value: `A ${p.searchedCity} search`, from: `Finder, ${shortDate(r.receivedAt)}` },
    { label: 'Original', value: p.access === 'restricted' ? `${p.foundIn}. It cannot be opened` : `${p.foundIn}. Not checked yet`, from: 'Finder' },
    { label: 'Contact details', value: 'None. The author left no name, email or phone', from: 'Read from the post' },
  ];
  const e = r.event!, by = e.origin === 'Website form' ? 'Website form' : e.origin === 'Public post' ? 'Public post' : 'Added by you', out: Fact[] = [];
  out.push({ label: 'Event date', value: e.day ? `${longDate(e.day)}, ${e.day.slice(0, 4)}` : `${e.dayNote}${/confirmed/.test(e.dayNote ?? '') ? '' : ' (approximate)'}`, from: by }, { label: 'Place', value: e.place, from: by });
  if (e.stage !== 'booked') out.push({ label: 'Reply by', value: e.address ? `${{ text: 'Text', email: 'Email', phone: 'Phone', public: '' }[e.channel]}, ${e.address}${r.blocked ? '. Do not contact' : ''}` : 'Public reply to the post. No private address known', from: by });
  if (e.quote) out.push({ label: 'Quote', value: `Version ${e.quote.version}, ${e.quote.amount}. Sent ${shortDate(e.quote.issued)}, valid until ${shortDate(e.quote.expires)}`, from: 'Quote record' });
  if (e.referral) out.push({ label: 'Referred by', value: `${e.referral}. Kept as the source, not as a customer`, from: 'Added by you' });
  out.push({ label: 'Received', value: `${e.receivedAt.slice(0, 10) === TODAY ? 'Today' : shortDate(e.receivedAt)} at ${clock(e.receivedAt)}${e.ref ? `, ${e.ref}` : ''}`, from: e.origin });
  return out;
}
export function whyHere(t: Today, r: Row): string {
  const g = t.groups.find((x) => x.rows.some((y) => y.id === r.id))?.id;
  if (!g) return r.event?.stage === 'booked' ? 'Booked work sits outside the queue.' : 'Nothing is due from you today, so it sits outside the queue.';
  return { answer: 'Replies and complete enquiries come before everything else, longest wait first.', overdue: 'Overdue promises come after customers waiting for an answer.', today: 'Due today, so it comes after anything overdue. Set times come first.', verify: 'Posts nobody has checked come last. They are not customers yet.' }[g];
}
export const alsoFor = (s: State, r: Row) => (r.event?.contactId ? s.events.filter((e) => e.contactId === r.event!.contactId && e.id !== r.id) : []);
export const matchFor = (s: State, r: Row) => s.sources.find((x) => x.status === 'partial' && x.possibleMatch === r.id);
export const historyFor = (s: State, r: Row) => s.history.filter((h) => h.subjectId === r.id).sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id, 'en', { numeric: true }));
