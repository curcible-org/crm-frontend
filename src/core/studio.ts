// What the product adds on top of the rules: conversations, the team, views, bookings and dates.
import type { Extra as Stage2 } from './stage2.ts';
import { ASK } from './asks.ts';
import { NOW, STUDIO, TODAY, addDays, clock as clock24, daysBetween, longDate, shortDate, stamp as stamp24 } from './model.ts';
import type { Channel, EventRec, State } from './model.ts';
import { formatCents, isCurrency, readAmount } from './money.ts';
import { closeExtra, daysOf, refuse, roomOn, type Capacity, type Extra } from './capacity.ts';
import { apply, buildToday as build, digits, draftFor, factsFor as facts, historyFor as history, inWords, nameOf, openTasks, owesAnswer, type Command, type Filter, type Result, type Row } from './rules.ts';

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
  for (const r of [...t.queue, ...t.held]) r.owed = { ...r.owed, big: t12(r.owed.big) };
  if (!filter) days.set(s, t);
  return t;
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

export interface Msg { at: string; from: 'customer' | 'studio'; channel: Channel; text: string; via?: string; by?: string; doubt?: boolean }  // doubt: the mail provider could not confirm the sender; via: it came from an address that is not on the record. by: who in the studio, by name, or "you" until it is saved
export interface Booking { amount: string; evidence: string; deposit: 'received' | 'not recorded'; by?: string; done?: { on: string; by: string } | null }  // by is a team member's id
export interface Member { id: string; name: string; role: 'owner' | 'member'; role_title: string; shoots: boolean; signs_in: boolean; /** the name behind "You" */ full?: string }
/** Who works here. The person looking at the screen always has the id "you". The server sends the list. */
export let TEAM: Member[] = [];
export const setTeam = (team: Member[]) => { TEAM = team; };
/** Records can name somebody who has left since. */
/** The row above a record. There is always one, because the way back and Agent are in it.
 *  `list`: one of several on today's list. `finished`: just done with. `back`: everybody else, also the only one on the list. */
export const topRow = (at: number, waiting: number, justDone: boolean): 'list' | 'finished' | 'back' => (at >= 0 && waiting > 1 ? 'list' : at < 0 && justDone ? 'finished' : 'back');
/** Who in the studio said it: the server keeps the name, which also stays when somebody leaves. An old line without one is not read as "you" when more than one person signs in, and neither is a name that two people have. */
export const speaker = (m: Pick<Msg, 'by'>) => {
  if (!m.by) return TEAM.filter((x) => x.signs_in).length > 1 ? 'The business' : 'You';
  const of = TEAM.find((x) => x.id === m.by) ?? (TEAM.filter((x) => (x.full ?? x.name) === m.by).length === 1 ? TEAM.find((x) => x.full === m.by) : undefined); return of?.name ?? m.by;
};
/** The same in the middle of a sentence. Only "you" is small, a name never is. */
export const byWhom = (by?: string) => { const who = speaker({ by }); return who === 'You' || who === 'The business' ? who.toLowerCase() : who; };
export const memberName = (id = 'you') => TEAM.find((m) => m.id === id)?.name ?? (id === 'you' ? 'You' : 'Someone who left');
export interface Archived { id: string; name: string; title: string; place: string; date: string; reason: string; on: string; origin?: string; event?: EventRec; booking?: Booking }
/** A message that could not be tied to one customer. It waits for a person, it is never guessed. */
export interface Stray { id: string; channel: Channel; from: string; at: string; text: string; maybe: string[]; doubt?: boolean }
/** Something a customer told us that answers one of our questions. */
export interface Known { label: string; ask: string; value: string }
export type Studio = State & { capacity: Capacity; moreDays: Record<string, string[]>; known: Record<string, Known[]>; looksAfter: Record<string, string>; strays: Stray[]; partners: string[]; signOff: string; threads: Record<string, Msg[]>; bookings: Record<string, Booking>; archive: Archived[]; /** An answer the assistant wrote when a message came in, until anything else is said. */ drafts?: Record<string, { text: string; at: string }> } & Stage2;

// ---- booking: date, amount, currency, owner and evidence are all required; the deposit is a separate fact ----
export interface BookCommand { type: 'book'; key: string; eventId: string; day: string; amount: string; currency: 'CAD' | 'USD' | ''; evidence: string; deposit: boolean; by?: string; extra?: Extra; more?: string[]; change?: boolean; paid?: { amount: string; on: string; how: string }; parts?: { what: string; amount: string; due: string }[] }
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
  if (cmd.type === 'logContact') add(cmd.eventId, { at: cmd.at, from: 'studio', by: 'you', channel: cmd.channel, text: sent.trim() || (cmd.channel === 'phone' ? 'Phone call' : 'Sent outside the app. The words were not kept') });
  if (cmd.type === 'recordReply' && cmd.note.trim()) add(cmd.eventId, { at: cmd.at, from: 'customer', channel: prev.events.find((e) => e.id === cmd.eventId)!.channel, text: cmd.note.trim() });
  if (cmd.type === 'addEnquiry' && cmd.words.trim()) add(r.subjectId!, { at: NOW, from: 'customer', channel: cmd.via, text: cmd.words.trim(), ...(cmd.strayId && prev.strays.find((x) => x.id === cmd.strayId)?.doubt && { doubt: true }) });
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
  if (clash && !errors.room) errors.by = `${by === 'you' ? 'You are' : `${memberName(by)} is`} already booked for ${nameOf(prev, clash)} that day. Choose someone else.`;
  if (!TEAM.find((m) => m.id === by)?.shoots) errors.by = 'Choose someone who takes jobs.';
  // shortcut: only the main day can ask for an extra place. A full second day is refused; open a place for it in Settings first. Ask for each day once the studio has a capacity policy.
  const more = [...new Set((c.more ?? []).filter((d) => d && d !== c.day))].sort();
  for (const d of more) {
    const r2 = roomOn(prev, d, c.eventId), busy = r2.booked.find((x) => (prev.bookings[x.id]?.by ?? 'you') === by);
    const had = held.includes(d);
    errors.more ??= !had && d < TODAY ? `${shortDate(d)} has passed.` : !had && r2.limit === 0 ? `The business is closed on ${shortDate(d)}: ${r2.why}.` : !had && r2.left === 0 ? `${shortDate(d)} is full. ${r2.booked.map((x) => nameOf(prev, x)).join(' and ')} ${r2.booked.length === 1 ? 'is' : 'are'} booked. Add an opening for that day in Settings first.` : busy ? `${by === 'you' ? 'You are' : `${memberName(by)} is`} already booked for ${nameOf(prev, busy)} on ${shortDate(d)}.` : '';
    if (!errors.more) delete errors.more;
  }
  if (Object.keys(errors).length) return stop(errors);
  const before = daysOf(prev, e), was = prev.bookings[e.id];
  e.stage = 'booked'; e.day = c.day; e.dayNote = undefined; e.waitingOn = undefined; s.moreDays[e.id] = more; e.missing = e.missing.filter((m) => m.label !== ASK.date.label);
  // A question nobody has answered yet stays on the list. Booking does not answer it.
  if (!c.change) for (const t of s.tasks) if (t.eventId === e.id && t.state === 'open' && t.purpose !== 'review-reply' && t.purpose !== 'internal') t.state = 'done';
  const waiting = !c.change && s.tasks.some((t) => t.eventId === e.id && t.state === 'open' && t.purpose === 'review-reply');
  s.bookings[e.id] = { amount: `${c.currency} ${formatCents(price.cents!)}`, evidence: c.evidence.trim(), deposit: c.deposit ? 'received' : 'not recorded', by };
  if (!keeps && room.left === 0 && c.extra) { const own = prev.capacity.days[c.day], was = own?.from === 'booking' ? own.was : own; s.capacity.days[c.day] = { limit: c.extra.limit, why: c.extra.why.trim(), from: 'booking', ...(was && { was }) }; s.history.push({ id: `h${++s.seq}`, subjectId: e.id, at: NOW, by: 'You', text: `${shortDate(c.day)} now takes ${c.extra.limit} jobs. ${c.extra.why.trim()}` }); }
  const after = daysOf(s, e), now = s.bookings[e.id], say = (d: string[]) => d.map(shortDate).join(' and ');
  for (const d of before) if (!after.includes(d)) closeExtra(s, d);
  if (c.change) {
    const name = memberName, diff = [say(before) !== say(after) && `Day: ${say(before)} to ${say(after)}`, was?.amount !== now.amount && `Amount: ${was?.amount ?? 'not recorded'} to ${now.amount}`, name(was?.by) !== name(now.by) && `Who does it: ${name(was?.by)} to ${name(now.by)}`, was?.evidence !== now.evidence && `Confirmed by: ${now.evidence}`, was?.deposit !== now.deposit && `Deposit ${now.deposit}`].filter(Boolean);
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
export const VIEWS = [['found', 'Opportunities'], ['enquiries', 'Enquiries'], ['all', 'All'], ['unassigned', 'Unassigned'], ['partners', 'Partners'], ['archived', 'Archived']] as const;
export type View = (typeof VIEWS)[number][0] | 'website' | 'requests' | 'review';
export const STAGE: Record<EventRec['stage'], string> = { new: 'New', contacted: 'Contacted', replied: 'Replied', quoted: 'Quoted', booked: 'Booked' };
export interface Lead {
  id: string; open: string | null; name: string; title: string; place: string; date: string; day: string | null; days: string[]; stage: string; owner: string; next: string;
  due: string; when: 'late' | 'now' | 'later' | 'none'; turn: 'you' | 'them' | 'booked' | 'none'; value: string; received: string; contact: string; views: View[]; row?: Row; origin?: string; words?: string;
}
const who = (s: Studio, e: EventRec) => (!e.owner ? 'Nobody' : memberName(s.looksAfter[e.id]));
export const ownerOf = who;
export const leadsFor = memo(list);
function list(s: Studio): Lead[] {
  const t = buildToday(s), mine = new Set([...t.queue, ...t.held].map((r) => r.id)), blank = { place: '', date: '', day: null, days: [] as string[], owner: '', due: '', when: 'none', turn: 'none', value: '', contact: '', open: null } as const;
  const out: Lead[] = [...t.queue, ...t.held, ...t.waiting, ...t.upcoming].map((r) => {
    const e = r.event, booked = e?.stage === 'booked', due = r.task?.due.slice(0, 10) ?? r.source?.revisitOn ?? '', views: View[] = e ? ['all', 'enquiries'] : ['requests', 'review'];
    if (e?.origin === 'Website form') views.push('website');
    if (e?.origin === 'Public post') views.push('requests');
    if (e && !e.owner) views.push('unassigned');
    return {
      id: r.id, open: r.id, name: r.who, title: r.title, place: r.place, date: r.date, day: r.day, days: e ? daysOf(s, e) : [], stage: e ? STAGE[e.stage] : 'Not checked', owner: e ? who(s, e) : '', next: inWords(r.why), due,
      when: !due ? 'none' : due < TODAY ? 'late' : mine.has(r.id) ? 'now' : 'later', turn: booked ? 'booked' : mine.has(r.id) ? 'you' : 'them',
      value: e ? s.bookings[e.id]?.amount ?? e.quote?.amount ?? '' : '', received: r.receivedAt, contact: e ? { text: 'Text', email: 'Email', phone: 'Phone', public: 'Public reply' }[e.channel] : '', views, row: r,
    };
  });
  for (const p of s.sources) if (p.status === 'partial') { const m = s.events.find((e) => e.id === p.possibleMatch); out.push({ ...blank, id: p.id, open: m?.id ?? null, name: 'Unfinished form', title: p.ref, stage: 'Not checked', next: m ? `Same phone as ${nameOf(s, m)}. Not merged` : 'Stopped part way', received: p.receivedAt, views: ['review'] }); }
  for (const p of s.partners) { const n = s.events.filter((e) => e.referral === p).length; out.push({ ...blank, id: `partner-${p}`, name: p, title: 'Sends you customers', stage: 'Partner', next: n ? `Referred ${n} ${n === 1 ? 'event' : 'events'}` : 'No referrals recorded', received: '', views: ['partners'] }); }
  for (const a of s.archive) out.push({ ...blank, id: a.id, open: a.event ? a.id : null, name: a.name, title: a.title, place: a.place, date: a.date, stage: 'Archived', next: a.reason, received: a.on, views: ['archived'] });
  for (const x of s.sources) if (x.status === 'dismissed' && x.post) out.push({ ...blank, id: x.id, name: 'Author not known', title: x.post.celebration, place: x.post.eventCity, date: x.post.dateText, stage: 'Archived', next: x.reason ?? '', received: x.receivedAt, views: ['archived'] });
  return out;
}
export type Sort = 'next' | 'due' | 'day' | 'name' | 'received';
export function pick(list: Lead[], o: { view: View; q: string; stage: string; sort: Sort; desc?: boolean }): Lead[] {
  const q = o.q.trim().toLowerCase(), dir = o.desc ? -1 : 1, key = (l: Lead) => (o.sort === 'name' ? l.name : o.sort === 'day' ? l.day ?? '' : o.sort === 'received' ? l.received : o.sort === 'due' ? l.due : '');  // 'next' keeps the order Today uses
  const hit = (l: Lead) => !q || [l.name, l.title, l.place, l.date, l.next, l.row?.event?.ref ?? '', l.words ?? ''].join(' ').toLowerCase().includes(q) || (digits(q).length > 3 && digits(l.row?.event?.address ?? l.words ?? '').includes(digits(q)));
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
  const e = r.event!, hi = `${e.contactId ? `Hi ${r.who.split(' ')[0]}` : 'Hello'}, this is ${STUDIO}`, why = e.channel === 'public' ? '' : r.task?.purpose;
  if (e.stage === 'booked' && why !== 'review-reply') return `${hi}, about your ${e.title.toLowerCase()}${e.day ? ` on ${longDate(e.day)}` : ''}. [Write your message here]`;
  if (why === 'review-reply') return `${hi}. Thank you for your reply about your ${e.title.toLowerCase()}. [Write your answer here]`;
  if (why === 'follow-up') return `${hi}, getting back to you about your ${e.title.toLowerCase()}. [Write what you promised here]`;
  return draftFor(s, e);
}
export interface Due { /** what kind of work this is, so that a note to oneself never looks like a message that is owed */ kind: 'answer' | 'first' | 'follow' | 'own' | 'shoot'; id: string; day: string; time: string; sort: string; row: Row; why: string; late: boolean }
/** Every open promise to a customer, oldest first. Posts have none. */
export const promises = memo(due);
function due(s: Studio): Due[] {
  const t = buildToday(s), rows = new Map([...t.queue, ...t.held, ...t.waiting, ...t.upcoming].map((r) => [r.id, r]));
  return s.tasks.filter((x) => x.state === 'open' && rows.get(x.eventId)?.event).map((x): Due => ({ kind: owesAnswer(x) ? 'answer' : x.purpose === 'internal' ? 'own' : x.purpose === 'public-reply' || x.purpose === 'introduce' ? 'first' : 'follow', id: x.id, day: x.due.slice(0, 10), time: x.timed ? clock(x.due) : '', sort: x.due.slice(0, 10) + (x.timed ? x.due.slice(11, 16) : '99'), row: rows.get(x.eventId)!, why: x.why, late: x.due.slice(0, 10) < TODAY }))
    .sort((a, b) => a.sort.localeCompare(b.sort));
}
export interface Mark { day: string; label: string; kind: 'past' | 'due' | 'quote' | 'event' | 'booked' | 'today' }
/** The dates that matter on one record, kept apart: the follow-up, the end of the quote and the event itself. */
export function milestones(s: Studio, e: EventRec): Mark[] {
  const due = openTasks(s, e.id).filter((t) => !owesAnswer(t)), out: Mark[] = [{ day: e.receivedAt.slice(0, 10), label: 'Enquiry', kind: 'past' }];
  if (e.quote) out.push({ day: e.quote.issued, label: 'Quote sent', kind: 'past' }, ...(e.stage === 'booked' ? [] : [{ day: e.quote.expires, label: 'Quote ends', kind: 'quote' as const }]));
  const booked = e.stage === 'booked' && s.history.filter((h) => h.subjectId === e.id && h.text.startsWith('Booking confirmed')).map((h) => h.at.slice(0, 10)).sort().at(-1); if (booked) out.push({ day: booked, label: 'Booked', kind: 'booked' });
  for (const t of due) { const day = t.due.slice(0, 10), own = t.purpose === 'internal'; if (day !== TODAY) out.push({ day, label: own ? `Reminder for you: ${t.why}` : day < TODAY ? 'Follow-up was due' : 'Follow up', kind: 'due' }); }
  out.push({ day: TODAY, label: 'Today', kind: 'today' });
  for (const d of daysOf(s, e)) out.push({ day: d, label: d === e.day ? e.title : `${e.title}, other day`, kind: 'event' });
  return out.sort((a, b) => a.day.localeCompare(b.day));
}
const rows = memo((s) => { const t = buildToday(s); return new Map([...t.queue, ...t.held, ...t.waiting, ...t.upcoming].map((r) => [r.id, r])); });
/** A first name, or the whole title of a post whose author is not known. */
export const shortOf = (l: Lead) => (l.row?.event && !l.row.event.contactId ? l.name : l.name.split(' ')[0]);
export const rowFor = (s: Studio, id: string): Row | undefined => rows(s).get(id);
export const daysLeft = (d: string) => { const n = daysBetween(TODAY, d); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n < 0 ? `${-n} ${n === -1 ? 'day' : 'days'} ago` : n < 60 ? `in ${n} days` : `in ${Math.round(n / 30.4)} months`; };
