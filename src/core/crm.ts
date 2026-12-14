// The actions and views the consolidated product adds: ownership, quotes, reminders, the inbox, the finder, capacity settings, reports and large lists.
// rules.ts stays untouched. Every action here follows the same contract: one key per action, refused with words, nothing is ever sent.
import { ASK } from './fixtures.ts';
import { NOW, TODAY, addDays, daysBetween, shortDate, weekday, type Channel, type EventRec, type Source } from './model.ts';
import { nameOf, openTasks, restrictionFor } from './rules.ts';
import { formatCents, isCurrency, readAmount, stored } from './money.ts';
import { capacityProblem, closeExtra, daysOf, roomOn } from './capacity.ts';
import { TEAM, act as studioAct, learn, leadsFor, makeStudio, memo, ownerOf, type Lead, type Msg, type Run, type Studio, type StudioCommand, type StudioResult } from './studio.ts';

type K = { key: string };
type Ours =
  | (K & { type: 'assign'; eventIds: string[]; to: string })
  | (K & { type: 'remind'; eventId: string; on: string; why: string })
  | (K & { type: 'quote'; eventId: string; amount: string; currency: 'CAD' | 'USD' | ''; expires: string; next: string; confirmed: boolean })
  | (K & { type: 'lose'; eventId: string; reason: string })
  | (K & { type: 'restrict'; eventId: string; reason: string })
  | (K & { type: 'deposit'; eventId: string; confirmed: boolean })
  | (K & { type: 'settle'; strayId: string; eventId: string })
  | (K & { type: 'discard'; strayId: string })
  | (K & { type: 'search'; country: string; place: string; what: string; again?: boolean })
  | (K & { type: 'found'; runId: string })
  | (K & { type: 'capacity'; usual: number; most: number })
  | (K & { type: 'day'; day: string; limit: number | null; why: string })
  | (K & { type: 'signOff'; text: string })
  | (K & { type: 'learn'; eventId: string; answers: Record<string, string>; day: string; more: string[]; place: string })
  | (K & { type: 'cancel'; eventId: string; reason: string; keep: boolean })
  | (K & { type: 'reopen'; archivedId: string });
export type CrmCommand = StudioCommand | Ours;
const OURS = new Set(['assign', 'remind', 'quote', 'lose', 'restrict', 'deposit', 'settle', 'discard', 'search', 'found', 'capacity', 'day', 'signOff', 'learn', 'cancel', 'reopen']);
const isOurs = (c: CrmCommand): c is Ours => OURS.has(c.type);

export const LOST = ['Chose another photographer', 'Price was too high', 'We were not free', 'Event cancelled', 'They stopped replying', 'Other'];
export const CANCELLED = ['The customer cancelled', 'We cannot do it', 'The date changed and no new date is set', 'Booked by mistake', 'Other'];
export const ALLOWANCE = 5; // US dollars a month, shared by every search (from the PRD)
const firstName = (s: Studio, e: EventRec) => (e.contactId ? nameOf(s, e).split(' ')[0] : 'The author');

export function act(prev: Studio, c: CrmCommand, sent = ''): StudioResult {
  if (!isOurs(c)) return studioAct(prev, c, sent);
  const digest = JSON.stringify(c);
  const stop = (errors: Record<string, string>, state = prev): StudioResult => ({ state, ok: false, message: Object.values(errors)[0], errors });
  if (prev.receipts[c.key]) return prev.receipts[c.key] === digest ? { state: prev, ok: true, replayed: true, message: 'Already saved. Nothing was repeated.' } : stop({ form: 'This action was already used with different details.' });
  if (prev.failNextSave) return stop({ form: 'Not saved. What you typed is still here. Try again.' }, { ...prev, failNextSave: false });
  const s = structuredClone(prev);
  const e = 'eventId' in c ? s.events.find((x) => x.id === c.eventId) : undefined;
  const stray = 'strayId' in c ? s.strays.find((x) => x.id === c.strayId) : undefined;
  if ('strayId' in c && !stray) return stop({ form: 'This message was already sorted.' });
  if ('eventId' in c && !e) return stop(c.type === 'settle' ? { eventId: 'Choose who this is from.' } : { form: 'This record is no longer here.' });
  const id = (p: string) => `${p}${++s.seq}`, errors: Record<string, string> = {}, bad = () => Object.keys(errors).length > 0;
  const note = (subjectId: string, text: string) => { s.history.push({ id: id('h'), subjectId, at: NOW, by: 'You', text }); };
  const done = (message: string, subjectId?: string): StudioResult => { s.receipts[c.key] = digest; return { state: s, ok: true, message, subjectId }; };
  const endTasks = (eventId: string, state: 'done' | 'cancelled') => { for (const t of s.tasks) if (t.eventId === eventId && t.state === 'open') t.state = state; };
  const dayError = (d: string) => (!d ? 'Choose a day.' : d <= TODAY ? 'Choose a day after today.' : e?.day && d >= e.day ? 'Choose a day before the event.' : '');

  switch (c.type) {
    case 'assign': {
      const to = TEAM.find((m) => m.id === c.to), list = s.events.filter((x) => c.eventIds.includes(x.id) && x.stage !== 'booked');
      if (!to) return stop({ to: 'Choose who looks after this.' });
      if (!list.length) return stop({ form: 'Choose at least one open enquiry.' });
      for (const x of list) { x.owner = 'you'; s.looksAfter[x.id] = to.id; note(x.id, `Given to ${to.id === 'you' ? 'you' : to.name}. No contact recorded`); }
      const them = to.id === 'you' ? 'You look' : `${to.name} looks`;
      return done(list.length === 1 ? `${them} after ${nameOf(s, list[0])} now. ${firstName(s, list[0])} was not told.` : `${them} after ${list.length} enquiries now. Nobody was told.`, list[0].id);
    }
    case 'remind': {
      const block = restrictionFor(s, e!.channel, e!.address), mine = openTasks(s, e!.id);
      if (block) return stop({ form: `Do not contact: ${block.reason}. No reminder to write to them is set.` });
      if (!e!.owner) return stop({ form: 'Choose who looks after this first.' });
      if (mine.some((t) => t.purpose === 'respond' || t.purpose === 'review-reply')) return stop({ form: `${firstName(s, e!)} is waiting for an answer. Answer first, then set a reminder.` });
      const d = dayError(c.on);
      if (d) errors.on = d;
      if (!c.why.trim()) errors.why = 'Say what to do on that day.';
      if (bad()) return stop(errors);
      endTasks(e!.id, 'cancelled');
      s.tasks.push({ id: id('t'), eventId: e!.id, purpose: 'check-back', state: 'open', due: `${c.on}T23:59`, timed: false, why: c.why.trim() });
      note(e!.id, `Reminder set for ${shortDate(c.on)}: ${c.why.trim()}`);
      return done(`We will remind you ${shortDate(c.on)}.${mine.length ? ' The old reminder is replaced.' : ''}`, e!.id);
    }
    case 'quote': {
      const block = restrictionFor(s, e!.channel, e!.address), price = readAmount(c.amount);
      if (block) return stop({ form: `Do not contact: ${block.reason}. No other way is offered instead.` });
      if (!e!.owner) return stop({ form: 'Choose who looks after this first.' });
      if (e!.stage === 'booked') return stop({ form: 'This event is already booked.' });
      if (e!.channel === 'public') return stop({ form: 'A price must not go in a public reply. Ask them to write to you in private first.' });
      if (price.error) errors.amount = price.error;
      if (!isCurrency(c.currency)) errors.currency = 'Choose CAD or USD.';
      const x = dayError(c.expires), d = dayError(c.next);
      if (x) errors.expires = x;
      if (d) errors.next = d;
      if (!c.confirmed) errors.confirmed = 'Confirm that you sent this quote yourself.';
      if (bad()) return stop(errors);
      e!.quote = { version: (e!.quote?.version ?? 0) + 1, amount: `${c.currency} ${formatCents(price.cents!)}`, issued: TODAY, expires: c.expires };
      e!.stage = 'quoted'; e!.waitingOn = 'Waiting for an answer to the quote'; endTasks(e!.id, 'done');
      s.tasks.push({ id: id('t'), eventId: e!.id, purpose: 'quote-review', state: 'open', due: `${c.next}T23:59`, timed: false, why: 'Ask what they think of the quote' });
      (s.threads[e!.id] ??= []).push({ at: NOW, from: 'studio', channel: e!.channel, text: `Quote sent: ${e!.quote.amount}, valid until ${shortDate(c.expires)}.` });
      note(e!.id, `Quote version ${e!.quote.version} sent: ${e!.quote.amount}. Reported by staff`);
      return done(`Quote saved. We will remind you ${shortDate(c.next)}. This app sent nothing.`, e!.id);
    }
    case 'lose': {
      if (!c.reason.trim()) return stop({ reason: 'Choose why it ended.' });
      if (e!.stage === 'booked') return stop({ form: 'This is booked. A booking is not closed as a lost enquiry.' });
      endTasks(e!.id, 'cancelled'); note(e!.id, `Enquiry closed: ${c.reason.trim()}`);
      s.archive.unshift({ id: e!.id, name: nameOf(s, e!), title: e!.title, place: e!.place, date: e!.day ? shortDate(e!.day) : e!.dayNote ?? '', reason: c.reason.trim(), on: TODAY, origin: e!.origin, event: e! });
      s.events = s.events.filter((x) => x.id !== e!.id);
      return done(`Closed. You can still find ${nameOf(prev, e!)} in Leads, under Archived.`);
    }
    case 'restrict': {
      if (!e!.address) return stop({ form: 'There is no address on file to block.' });
      if (restrictionFor(s, e!.channel, e!.address)) return stop({ form: 'This address is already marked do not contact.' });
      if (!c.reason.trim()) return stop({ reason: 'Say who asked, and how.' });
      s.restrictions.push(...block(e!.channel, e!.address, TODAY, c.reason.trim()));
      note(e!.id, `Do not contact set for this ${e!.channel === 'email' ? 'email address' : 'number'}`);
      return done(`Marked do not contact. ${e!.channel === 'email' ? 'Emails to' : 'Calls and texts to'} ${e!.address} are now blocked on every event.`, e!.id);
    }
    case 'deposit': {
      const b = s.bookings[e!.id];
      if (e!.stage !== 'booked' || !b) return stop({ form: 'Only a booking can have a deposit.' });
      if (b.deposit === 'received') return stop({ form: 'This deposit is already recorded.' });
      if (!c.confirmed) return stop({ confirmed: 'Confirm that you have seen the payment yourself.' });
      b.deposit = 'received'; note(e!.id, 'Deposit received. Reported by staff');
      return done('Deposit recorded. This app did not check the payment.', e!.id);
    }
    case 'settle': {
      // A message older than the enquiry is recorded as arriving now, because the rules refuse a reply from before the enquiry.
      const m = stray!, r = studioAct(s, { type: 'recordReply', key: `${c.key}:r`, eventId: e!.id, at: m.at < e!.receivedAt ? NOW : m.at, note: m.text });
      if (!r.ok) return stop(r.errors ?? { form: r.message });
      const out = r.state;
      // The message keeps the channel and the sender it really had. Nothing is added to the customer's own contact details.
      Object.assign(out.threads[e!.id].at(-1)!, { channel: m.channel, via: m.from });
      out.strays = out.strays.filter((x) => x.id !== m.id); out.receipts[c.key] = digest;
      out.history.push({ id: `h${++out.seq}`, subjectId: e!.id, at: NOW, by: 'You', text: `Message from ${m.from} matched by hand. That address is not added to the record` });
      return { state: out, ok: true, message: `Added to ${nameOf(s, e!)}. It is on your list for today.`, subjectId: e!.id };
    }
    case 'discard':
      s.strays = s.strays.filter((x) => x.id !== stray!.id);
      return done('Removed. It was not a customer.');
    case 'search': {
      const place = c.place.trim(), same = s.runs.find((r) => r.place.toLowerCase() === place.toLowerCase() && r.at.slice(0, 10) === TODAY);
      if (!c.country) errors.country = 'Choose a country.';
      if (place.length < 2) errors.place = 'Enter one city.';
      if (bad()) return stop(errors);
      if (s.runs.some((r) => r.state === 'running')) return stop({ form: 'A search is still running. Wait for it to finish.' });
      if (same?.state === 'unknown' && !c.again) return stop({ again: `Today’s ${same.place} search never reported back. It may have found posts and cost money. Tick this to pay for another one.` });
      s.runs.unshift({ id: id('r'), at: NOW, country: c.country, place, what: c.what || 'Any celebration', state: 'running', found: 0, fresh: 0, cost: null });
      return done(`Looking in ${place}. This is a practice search, nothing is looked up.`, s.runs[0].id);
    }
    case 'found': {
      const r = s.runs.find((x) => x.id === c.runId);
      if (!r || r.state !== 'running') return stop({ form: 'This search already finished.' });
      const how = s.nextSearch;
      s.nextSearch = 'some';
      if (how === 'failed' || how === 'unknown') { r.state = how; return { ...done(how === 'failed' ? `The ${r.place} search failed. It may still have cost something.` : `The ${r.place} search never reported back.`), ok: false }; }
      r.state = 'done'; r.cost = 0.2;
      if (how === 'none') return done(`No posts found in ${r.place}. The search itself worked.`);
      const posts = postsFor(r, s.seq);
      r.found = posts.length + 1; r.fresh = posts.length; s.seq += posts.length; s.sources.unshift(...posts);
      for (const p of posts) note(p.id, `Found by a ${r.place} search. Nobody has checked it`);
      return done(`${r.fresh} new posts in ${r.place}. One more was already here.`);
    }
    case 'capacity': {
      const p = capacityProblem({ ...s.capacity, usual: c.usual, most: c.most });
      if (Object.keys(p).length) return stop(p);
      s.capacity.usual = c.usual; s.capacity.most = c.most;
      const over = crowded(s).length;
      return done(`Saved. A usual day takes ${c.usual}, and never more than ${c.most}.${over ? ` ${over} ${over === 1 ? 'day already has' : 'days already have'} more. Those bookings are not changed.` : ''}`);
    }
    case 'day': {
      if (!c.day) errors.day = 'Choose a day.'; else if (c.day < TODAY) errors.day = 'This day has passed.';
      if (c.limit !== null) {
        if (!Number.isInteger(c.limit) || c.limit < 0) errors.limit = 'Enter a number, or 0 for closed.'; else if (c.limit > s.capacity.most) errors.limit = `The most you allow on one day is ${s.capacity.most}.`;
        if (!c.why.trim()) errors.why = 'Say why this day is different.';
      }
      if (bad()) return stop(errors);
      if (c.limit === null) delete s.capacity.days[c.day]; else s.capacity.days[c.day] = { limit: c.limit, why: c.why.trim() };
      const n = roomOn(s, c.day).booked.length, now = c.limit === null ? `back to ${s.capacity.usual}` : c.limit === 0 ? 'closed for new bookings' : `set to ${c.limit}`;
      return done(`${shortDate(c.day)} is ${now}.${n && c.limit === 0 ? ` ${n} ${n === 1 ? 'booking stays' : 'bookings stay'} on it.` : ''}`);
    }
    case 'learn': {
      const days = [...new Set(c.more.filter((d) => d && d !== c.day))].sort();
      if (e!.stage !== 'booked') {
        if (c.day && c.day < TODAY) errors.day = 'This date has passed.';
        if (!c.day && days.length) errors.day = 'Enter the main day first.';
        if (days.some((d) => d < TODAY)) errors.more = 'One of these days has passed.';
      }
      if (!c.place.trim()) errors.place = 'Enter the city or the place.';
      if (bad()) return stop(errors);
      const told = learn(s, e!.id, c.answers), was = daysOf(s, e!).join();
      if (e!.stage !== 'booked') {
        e!.day = c.day || null; if (c.day) { e!.dayNote = undefined; e!.missing = e!.missing.filter((m) => m.label !== ASK.date.label); } else e!.dayNote ??= 'Date not confirmed';
        s.moreDays[e!.id] = days;
      }
      const now = daysOf(s, e!);
      if (was !== now.join()) { note(e!.id, now.length ? `Event days: ${now.map(shortDate).join(' and ')}` : 'Event day not known any more'); told.push('day'); }
      if (e!.place !== c.place.trim()) { e!.place = c.place.trim(); note(e!.id, `Place: ${e!.place}`); told.push('place'); }
      return done(told.length ? 'Details saved.' : 'Nothing was changed.', e!.id);
    }
    case 'cancel': {
      if (e!.stage !== 'booked') return stop({ form: 'This is not a booking any more.' });
      if (!c.reason.trim()) return stop({ reason: 'Choose why.' });
      const held = daysOf(s, e!), b = s.bookings[e!.id], first = firstName(s, e!), paid = b?.deposit === 'received' ? ' A deposit is on record. Any refund is yours to arrange.' : '';
      const asked = s.tasks.find((t) => t.eventId === e!.id && t.state === 'open' && t.purpose === 'review-reply');
      endTasks(e!.id, 'cancelled'); delete s.bookings[e!.id]; e!.stage = c.keep && asked ? 'replied' : e!.quote ? 'quoted' : 'contacted'; e!.waitingOn = undefined;
      // Whoever stays open stays on the list, with their question if they asked one.
      if (c.keep && asked) asked.state = 'open'; else if (c.keep) s.tasks.push({ id: id('t'), eventId: e!.id, purpose: 'follow-up', state: 'open', due: `${TODAY}T23:59`, timed: false, why: 'Booking cancelled. Decide what happens next' });
      note(e!.id, `Booking cancelled: ${c.reason.trim()}. It was ${b ? `${b.amount}, deposit ${b.deposit}` : 'without an amount'}`);
      if (!c.keep) { s.archive.unshift({ id: e!.id, name: nameOf(s, e!), title: e!.title, place: e!.place, date: shortDate(held[0]), reason: `Booking cancelled. ${c.reason.trim()}`, on: TODAY, origin: e!.origin, event: e!, booking: b }); s.events = s.events.filter((x) => x.id !== e!.id); }
      for (const d of held) closeExtra(s, d);
      return done(`Booking cancelled. ${held.map(shortDate).join(' and ')} ${held.length === 1 ? 'is' : 'are'} free again. ${first} was not told.${c.keep ? ' They are on your list for today.' : asked ? ' Their last message was not answered.' : ''}${paid}`, c.keep ? e!.id : undefined);
    }
    case 'reopen': {
      const a = s.archive.find((x) => x.id === c.archivedId);
      if (!a?.event) return stop({ form: 'This one cannot be opened again.' });
      s.archive = s.archive.filter((x) => x !== a); s.events.push(a.event);
      s.tasks.push({ id: id('t'), eventId: a.id, purpose: 'follow-up', state: 'open', due: `${TODAY}T23:59`, timed: false, why: 'Opened again. Decide what happens next' });
      note(a.id, `Opened again. It was closed: ${a.reason}`);
      return done(`${a.name} is open again${a.booking ? ', as an enquiry. The day is not booked' : ''}. It is on your list for today.`, a.id);
    }
    case 'signOff':
      s.signOff = c.text.trim();
      return done(s.signOff ? 'Saved. New drafts end with these words.' : 'Saved. New drafts have no ending.');
  }
}

/** One number is one person, so a block on it covers calls and texts. An email address is separate. */
const block = (channel: Channel, address: string, on: string, reason: string) => (channel === 'text' || channel === 'phone' ? (['text', 'phone'] as const) : [channel]).map((c) => ({ channel: c, address, by: 'You', on, reason }));

/** Days holding more bookings than they take. A setting never removes a booking, so a person has to look at these. */
export const crowded = memo((s) => [...new Set(s.events.filter((e) => e.stage === 'booked').flatMap((e) => daysOf(s, e)))].map((d) => roomOn(s, d)).filter((r) => r.booked.length > r.limit));

// ---- leads: the extra filters a long list needs ----
export interface Narrow { owner: string; origin: string; stage: string }
export const originOf = (l: Lead) => l.row?.event?.origin ?? (l.row?.source ? 'Finder post' : '');
export const narrow = (list: Lead[], f: Narrow) => list.filter((l) => (!f.owner || l.owner === f.owner) && (!f.origin || originOf(l) === f.origin) && (!f.stage || l.stage === f.stage));

// ---- inbox ----
export interface Talk { id: string; lead: Lead; last: Msg; needs: boolean }
export const inbox = memo((s): Talk[] => leadsFor(s).flatMap((l) => {
  const last = l.row?.event && s.threads[l.id]?.at(-1);
  if (!last) return [];
  return [{ id: l.id, lead: l, last, needs: last.from === 'customer' && openTasks(s, l.id).some((t) => t.purpose === 'respond' || t.purpose === 'review-reply') }];
}).sort((a, b) => b.last.at.localeCompare(a.last.at)));

// ---- finder ----
const POSTS: [string, string, string][] = [
  ['Wedding', 'Photographer needed for a small wedding in {place}. About sixty guests. Ceremony and dinner in the same hall.', 'Some time in May'],
  ['Birthday party', 'My son turns one. Looking for somebody to take pictures for two hours in {place}, indoors.', 'End of January'],
  ['Baby shower', 'Can anyone recommend a photographer in {place}? Surprise shower for my sister, she cannot see this post.', 'A Sunday in March'],
];
const postsFor = (r: Run, seq: number): Source[] => POSTS.map(([celebration, text, dateText], i) => ({
  id: `f${seq + i + 1}`, kind: 'post', ref: `post-${r.id}-${i}`, receivedAt: NOW, eventId: null, status: 'unverified',
  post: { celebration, title: `${celebration}, photographer wanted`, excerpt: text.replace('{place}', r.place), foundIn: i === 1 ? 'Members-only group' : 'Public community page', searchedCity: r.place, eventCity: r.place, dateText, access: i === 1 ? 'restricted' : 'open' },
}));
export const POST_STATE: Record<Source['status'], string> = { unverified: 'To check', deferred: 'Put off', linked: 'Became a lead', dismissed: 'Dismissed', partial: '', separate: '' };
export const spend = (s: Studio) => { const mine = s.runs.filter((r) => r.at.slice(0, 7) === TODAY.slice(0, 7) && r.state !== 'running'); return { known: Math.round(mine.reduce((a, r) => a + (r.cost ?? 0), 0) * 100) / 100, unknown: mine.filter((r) => r.cost === null).length }; };

// ---- reports: counts of records, never an estimate. Money is kept apart by currency. ----
export interface Report {
  rows: { origin: string; asked: number; quoted: number; booked: number; closed: number }[];
  money: { currency: string; booked: number; bookings: number; quoted: number; quotes: number }[]; /* booked and quoted are cents */ noAmount: number;
  reply: { hours: number | null; known: number; none: number }; why: [string, number][]; stages: [string, number][];
}
const NONE = 'Not recorded';
export function report(s: Studio, f: { owner: string; origin: string }): Report {
  const ev = s.events.filter((e) => (!f.owner || ownerOf(s, e) === f.owner) && (!f.origin || e.origin === f.origin));
  const arch = f.owner ? [] : s.archive.filter((a) => !f.origin || (a.origin ?? NONE) === f.origin); // closed records do not keep who looked after them
  const rows = [...new Set([...ev.map((e) => e.origin), ...arch.map((a) => a.origin ?? NONE)])].map((origin) => {
    const x = ev.filter((e) => e.origin === origin), closed = arch.filter((a) => (a.origin ?? NONE) === origin).length;
    return { origin, asked: x.length + closed, quoted: x.filter((e) => e.stage === 'quoted').length, booked: x.filter((e) => e.stage === 'booked').length, closed };
  }).sort((a, b) => Number(a.origin === NONE) - Number(b.origin === NONE) || b.asked - a.asked);
  const sums = new Map<string, Report['money'][number]>();
  const at = (c: string) => { if (!sums.has(c)) sums.set(c, { currency: c, booked: 0, bookings: 0, quoted: 0, quotes: 0 }); return sums.get(c)!; };
  let noAmount = 0;
  for (const e of ev) {
    if (e.stage === 'booked') { const m = stored(s.bookings[e.id]?.amount); if (m) { at(m.currency).booked += m.cents; at(m.currency).bookings++; } else noAmount++; }
    else if (e.quote) { const m = stored(e.quote.amount); if (m) { at(m.currency).quoted += m.cents; at(m.currency).quotes++; } }
  }
  const waits = ev.flatMap((e) => { const r = s.threads[e.id]?.find((m) => m.from === 'studio' && m.at >= e.receivedAt); return r ? [(Date.parse(`${r.at}Z`) - Date.parse(`${e.receivedAt}Z`)) / 36e5] : []; }).sort((a, b) => a - b);
  const why = new Map<string, number>();
  for (const a of arch) why.set(a.reason, (why.get(a.reason) ?? 0) + 1);
  const count = (x: EventRec['stage']) => ev.filter((e) => e.stage === x).length;
  return {
    rows, money: [...sums.values()].sort((a, b) => a.currency.localeCompare(b.currency)), noAmount,
    reply: { hours: waits.length ? waits[Math.floor((waits.length - 1) / 2)] : null, known: waits.length, none: ev.length - waits.length },
    why: [...why].sort((a, b) => b[1] - a[1]), stages: [['New', count('new')], ['Contacted', count('contacted')], ['Replied', count('replied')], ['Quoted', count('quoted')], ['Booked', count('booked')]],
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
/** Days since anybody wrote, which is what makes a card in the pipeline go cold. */
export const quietDays = (s: Studio, e: EventRec) => daysBetween((s.threads[e.id]?.at(-1)?.at ?? e.receivedAt).slice(0, 10), TODAY);
