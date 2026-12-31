// The actions and views the consolidated product adds: ownership, quotes, reminders, the inbox, the finder, capacity settings, reports and large lists.
// rules.ts stays untouched. Every action here follows the same contract: one key per action, refused with words, nothing is ever sent.
import { ASK } from './asks.ts';
import { NOW, TODAY, daysBetween, shortDate, type Channel, type EventRec } from './model.ts';
import { blockOn, nameOf, openTasks, owesAnswer, restrictionFor } from './rules.ts';
import { formatCents, isCurrency, readAmount, stored } from './money.ts';
import type { TypedPart } from './payments.ts';
import { capacityProblem, closeExtra, daysOf, roomOn } from './capacity.ts';
import { TEAM, act as studioAct, learn, leadsFor, memo, ownerOf, type Lead, type Msg, type Studio, type StudioCommand, type StudioResult } from './studio.ts';

type K = { key: string };
type Ours =
  | (K & { type: 'assign'; eventIds: string[]; to: string })
  | (K & { type: 'remind'; eventId: string; on: string; why: string; internal?: boolean })
  | (K & { type: 'quote'; eventId: string; amount: string; currency: 'CAD' | 'USD' | ''; expires: string; next: string; confirmed: boolean; packageId?: string; lines?: { text: string; amount: string; less?: boolean }[] })
  | (K & { type: 'lose'; eventId: string; reason: string })
  | (K & { type: 'restrict'; eventId: string; reason: string })
  | (K & { type: 'deposit'; eventId: string; confirmed: boolean })
  | (K & { type: 'settle'; strayId: string; eventId: string })
  | (K & { type: 'discard'; strayId: string })
  | (K & { type: 'capacity'; usual: number; most: number })
  | (K & { type: 'day'; day: string; limit: number | null; why: string })
  | (K & { type: 'signOff'; text: string })
  | (K & { type: 'learn'; eventId: string; answers: Record<string, string>; day: string; more: string[]; place: string; heard?: string })
  | (K & { type: 'cancel'; eventId: string; reason: string; keep: boolean })
  | (K & { type: 'reopen'; archivedId: string });
export type CrmCommand = StudioCommand | Ours;
/** Only the server can decide these, because they need records that are not on this screen. */
export type ServerCommand =
  | (K & { type: 'takeLead'; leadId: string; contactId?: string; sure?: boolean })
  | (K & { type: 'dismissLead' | 'restrictLead'; leadId: string; reason: string })
  | (K & { type: 'deferLead'; leadId: string; on: string; reason: string })
  | (K & { type: 'restoreLead' | 'untakeLead'; leadId: string })
  | (K & { type: 'call'; eventId: string; at: string })
  | (K & { type: 'note'; eventId: string; text: string })
  | (K & { type: 'contact'; eventId: string; name: string; channel: Channel; address: string })
  | (K & { type: 'addMessage'; eventId?: string; channel: Channel; from: string; at: string; text: string })
  | (K & { type: 'addPartner' | 'removePartner'; name: string })
  | (K & { type: 'package'; id?: string; name: string; service: string | null; includes: string[]; amount: string; currency: 'CAD' | 'USD' | '' })
  | (K & { type: 'packageOff'; id: string; off: boolean })
  | (K & { type: 'unrestrict'; channel: Channel | 'profile'; address: string; reason: string; confirmed: boolean })
  | (K & { type: 'customer'; contactId?: string; name: string; ways: { id?: string; kind: 'phone' | 'email'; address: string }[]; note: string; sure?: boolean })
  | (K & { type: 'merge'; keepId: string; otherId: string; name: string; confirmed: boolean })
  | (K & { type: 'unmerge'; mergeId: string })
  | (K & { type: 'notSame'; contactIds: string[] })
  | (K & { type: 'pay'; eventId: string; kind: 'payment' | 'refund'; on: string; amount: string; how: string; note: string; over?: boolean; confirmed: boolean })
  | (K & { type: 'crossOut'; eventId: string; paymentId: string; reason: string })
  | (K & { type: 'plan'; eventId: string; parts: TypedPart[] })
  | (K & { type: 'done'; eventId: string; done: boolean })
  | (K & { type: 'step'; eventId: string; stepId: string; done: boolean })
  | (K & { type: 'steps'; eventId: string; steps: { id?: string; text: string; due: string }[] })
  | (K & { type: 'checklist'; items: { id?: string; text: string; days: number; money?: boolean }[] })
  | (K & { type: 'template'; id?: string; name: string; for: 'any' | 'email' | 'text'; use: string; subject: string; text: string })
  | (K & { type: 'templateOff'; id: string });
export type AnyCommand = CrmCommand | ServerCommand;
const REMOTE = new Set(['takeLead', 'dismissLead', 'deferLead', 'restoreLead', 'untakeLead', 'restrictLead', 'call', 'note', 'contact', 'addMessage', 'addPartner', 'removePartner', 'package', 'packageOff', 'unrestrict', 'customer', 'merge', 'unmerge', 'notSame', 'pay', 'crossOut', 'plan', 'done', 'step', 'steps', 'checklist', 'template', 'templateOff']);
export const isRemote = (c: AnyCommand): c is ServerCommand => REMOTE.has(c.type);
const OURS = new Set(['assign', 'remind', 'quote', 'lose', 'restrict', 'deposit', 'settle', 'discard', 'capacity', 'day', 'signOff', 'learn', 'cancel', 'reopen']);
const isOurs = (c: CrmCommand): c is Ours => OURS.has(c.type);

export const LOST = ['Chose somebody else', 'Price was too high', 'We were not free', 'Event cancelled', 'They stopped replying', 'Other'];
export const CANCELLED = ['The customer cancelled', 'We cannot do it', 'The date changed and no new date is set', 'Booked by mistake', 'Other'];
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
  /** Ends what is owed to the customer. The studio's own reminder stays, unless `own`. */
  const endTasks = (eventId: string, state: 'done' | 'cancelled', own = false) => { for (const t of s.tasks) if (t.eventId === eventId && t.state === 'open' && (own || t.purpose !== 'internal')) t.state = state; };
  const dayError = (d: string) => (!d ? 'Choose a day.' : d <= TODAY ? 'Choose a day after today.' : e?.day && e.stage !== 'booked' && d >= e.day ? 'Choose a day before the event.' : '');

  switch (c.type) {
    case 'assign': {
      const to = TEAM.find((m) => m.id === c.to), list = s.events.filter((x) => c.eventIds.includes(x.id));
      if (!to) return stop({ to: 'Choose who looks after this.' });
      if (!list.length) return stop({ form: 'Choose at least one enquiry.' });
      for (const x of list) { x.owner = 'you'; s.looksAfter[x.id] = to.id; note(x.id, `Given to ${to.id === 'you' ? 'you' : to.name}. No contact recorded`); }
      const them = to.id === 'you' ? 'You look' : `${to.name} looks`;
      return done(list.length === 1 ? `${them} after ${nameOf(s, list[0])} now. ${firstName(s, list[0])} was not told.` : `${them} after ${list.length} enquiries now. Nobody was told.`, list[0].id);
    }
    case 'remind': {
      const block = blockOn(s, e!), tasks = openTasks(s, e!.id), mine = tasks.filter((t) => (t.purpose === 'internal') === !!c.internal), waits = tasks.some(owesAnswer);
      if (block) return stop({ form: `Do not contact: ${block.reason}. No reminder to write to them is set.` });
      if (!e!.owner) return stop({ form: 'Choose who looks after this first.' });
      if (waits && !c.internal) return stop({ form: `${firstName(s, e!)} is waiting for an answer. Answer first, then set a reminder.` });
      const d = dayError(c.on);
      if (d) errors.on = d;
      if (!c.why.trim()) errors.why = 'Say what to do on that day.';
      if (bad()) return stop(errors);
      for (const t of mine) t.state = 'cancelled';
      const old = mine.length ? ' The old reminder is replaced.' : '';
      s.tasks.push({ id: id('t'), eventId: e!.id, purpose: c.internal ? 'internal' : 'check-back', state: 'open', due: `${c.on}T23:59`, timed: false, why: c.why.trim() });
      if (c.internal) {
        note(e!.id, `Own reminder set for ${shortDate(c.on)}: ${c.why.trim()}. No contact recorded`);
        return done(`We will remind you ${shortDate(c.on)}.${old}${waits ? ` ${firstName(s, e!)} still needs an answer.` : ''} Nothing was sent.`, e!.id);
      }
      note(e!.id, `Reminder set for ${shortDate(c.on)}: ${c.why.trim()}`);
      return done(`We will remind you ${shortDate(c.on)}.${old}`, e!.id);
    }
    case 'quote': {
      const block = blockOn(s, e!), price = readAmount(c.amount);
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
      (s.threads[e!.id] ??= []).push({ at: NOW, from: 'studio', by: 'you', channel: e!.channel, text: `Quote sent: ${e!.quote.amount}, valid until ${shortDate(c.expires)}.` });
      note(e!.id, `Quote version ${e!.quote.version} sent: ${e!.quote.amount}. Reported by staff`);
      return done(`Quote saved. We will remind you ${shortDate(c.next)}. This app sent nothing.`, e!.id);
    }
    case 'lose': {
      if (!c.reason.trim()) return stop({ reason: 'Choose why it ended.' });
      if (e!.stage === 'booked') return stop({ form: 'This is booked. A booking is not closed as a lost enquiry.' });
      endTasks(e!.id, 'cancelled', true); note(e!.id, `Enquiry closed: ${c.reason.trim()}`);
      s.archive.unshift({ id: e!.id, name: nameOf(s, e!), title: e!.title, place: e!.place, date: e!.day ? shortDate(e!.day) : e!.dayNote ?? '', reason: c.reason.trim(), on: TODAY, origin: e!.origin, event: e! });
      s.events = s.events.filter((x) => x.id !== e!.id);
      return done(`Closed. You can still find ${nameOf(prev, e!)} in Leads, under Archived.`);
    }
    case 'restrict': {
      const { address, channel, profile } = e!, way = !!address && !restrictionFor(s, channel, address), page = !!profile && !s.restrictions.some((r) => r.address === profile);
      if (!address && !profile) return stop({ form: 'There is no address on file to block.' });
      if (!way && !page) return stop({ form: 'This address is already marked do not contact.' });
      if (!c.reason.trim()) return stop({ reason: 'Say who asked, and how.' });
      if (way) s.restrictions.push(...block(channel, address, TODAY, c.reason.trim()));
      if (page) s.restrictions.push(...block('profile', profile, TODAY, c.reason.trim()));
      note(e!.id, `Do not contact set for this ${[way && (channel === 'email' ? 'email address' : 'number'), page && 'profile'].filter(Boolean).join(' and ')}`);
      return done(`Marked do not contact. ${reachText(e!)} are now blocked on every event.`, e!.id);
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
      Object.assign(out.threads[e!.id].at(-1)!, { channel: m.channel, via: m.from, ...(m.doubt && { doubt: true }) });
      out.strays = out.strays.filter((x) => x.id !== m.id); out.receipts[c.key] = digest;
      out.history.push({ id: `h${++out.seq}`, subjectId: e!.id, at: NOW, by: 'You', text: `Message from ${m.from} matched by hand. That address is not added to the record` });
      return { state: out, ok: true, message: `Added to ${nameOf(s, e!)}. It is on your list for today.`, subjectId: e!.id };
    }
    case 'discard':
      s.strays = s.strays.filter((x) => x.id !== stray!.id);
      return done('Removed. It was not a customer.');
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
      if (c.heard !== undefined && c.heard !== (e!.heard ?? '')) { if (c.heard) e!.heard = c.heard; else delete e!.heard; note(e!.id, `Found you through: ${c.heard || 'not known'}`); told.push('heard'); }
      return done(told.length ? 'Details saved.' : 'Nothing was changed.', e!.id);
    }
    case 'cancel': {
      if (e!.stage !== 'booked') return stop({ form: 'This is not a booking any more.' });
      if (!c.reason.trim()) return stop({ reason: 'Choose why.' });
      const held = daysOf(s, e!), b = s.bookings[e!.id], first = firstName(s, e!), paid = b?.deposit === 'received' ? ' A deposit is on record. Any refund is yours to arrange.' : '';
      const asked = s.tasks.find((t) => t.eventId === e!.id && t.state === 'open' && t.purpose === 'review-reply');
      endTasks(e!.id, 'cancelled', !c.keep); delete s.bookings[e!.id]; e!.stage = c.keep && asked ? 'replied' : e!.quote ? 'quoted' : 'contacted'; e!.waitingOn = undefined;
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
/** What a block on this event stops. */
export const reachText = (e: EventRec) => [e.address && `${e.channel === 'email' ? 'Emails to' : 'Calls and texts to'} ${e.address}`, e.profile && `${e.address ? 'messages' : 'Messages'} to their profile`].filter(Boolean).join(' and ');
const block = (channel: Channel | 'profile', address: string, on: string, reason: string) => (channel === 'text' || channel === 'phone' ? (['text', 'phone'] as const) : [channel]).map((c) => ({ channel: c, address, by: 'You', on, reason }));

/** Days holding more bookings than they take. A setting never removes a booking, so a person has to look at these. */
export const crowded = memo((s) => [...new Set(s.events.filter((e) => e.stage === 'booked').flatMap((e) => daysOf(s, e)))].map((d) => roomOn(s, d)).filter((r) => r.booked.length > r.limit));

// ---- leads: the extra filters a long list needs ----
export interface Narrow { owner: string; origin: string; stage: string }
/** Where a customer came from: what they said, a partner who sent them, or else the way the enquiry arrived. */
export const cameFrom = (e: EventRec) => e.heard ?? (e.referral ? 'Referral' : e.origin);
export const originOf = (l: Lead) => (l.row?.event && cameFrom(l.row.event)) ?? l.origin ?? (l.row?.source ? 'Finder post' : '');
export const narrow = (list: Lead[], f: Narrow) => list.filter((l) => (!f.owner || l.owner === f.owner) && (!f.origin || originOf(l) === f.origin) && (!f.stage || l.stage === f.stage));

// ---- inbox ----
export interface Talk { id: string; lead: Lead; last: Msg; needs: boolean }
export const inbox = memo((s): Talk[] => leadsFor(s).flatMap((l) => {
  const last = l.row?.event && s.threads[l.id]?.at(-1);
  if (!last) return [];
  return [{ id: l.id, lead: l, last, needs: last.from === 'customer' && !l.row!.blocked && openTasks(s, l.id).some(owesAnswer) }];
}).sort((a, b) => b.last.at.localeCompare(a.last.at)));

// ---- reports: counts of records, never an estimate. Money is kept apart by currency. ----
export interface Report {
  rows: { origin: string; asked: number; quoted: number; booked: number; closed: number }[];
  money: { currency: string; booked: number; bookings: number; quoted: number; quotes: number }[]; /* booked and quoted are cents */ noAmount: number;
  reply: { hours: number | null; known: number; none: number }; why: [string, number][]; stages: [string, number][];
}
const NONE = 'Not recorded';
export const closedFrom = (a: Studio['archive'][number]) => (a.event ? cameFrom(a.event) : a.origin ?? NONE);
export function report(s: Studio, f: { owner: string; origin: string }): Report {
  const ev = s.events.filter((e) => (!f.owner || ownerOf(s, e) === f.owner) && (!f.origin || cameFrom(e) === f.origin));
  const arch = f.owner ? [] : s.archive.filter((a) => !f.origin || closedFrom(a) === f.origin); // closed records do not keep who looked after them
  const rows = [...new Set([...ev.map(cameFrom), ...arch.map(closedFrom)])].map((origin) => {
    const x = ev.filter((e) => cameFrom(e) === origin), closed = arch.filter((a) => closedFrom(a) === origin).length;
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

/** Days since anybody wrote, which is what makes a card in the pipeline go cold. */
export const quietDays = (s: Studio, e: EventRec) => daysBetween((s.threads[e.id]?.at(-1)?.at ?? e.receivedAt).slice(0, 10), TODAY);
