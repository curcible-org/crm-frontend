// The second stage on the practice server. The real rules are in Python; these follow PHASE2.md closely enough to try the pages.
import { formatCents, isCurrency, readAmount } from '../src/core/money.ts';
import { collect, kindOfWay, sameWay, type Way } from '../src/core/customers.ts';
import type { EventRec } from '../src/core/model.ts';
import type { Package, SentQuote } from '../src/core/stage2.ts';
import { HOW, type Owing, type Part, type Payment } from '../src/core/payments.ts';
import type { Studio } from '../src/core/studio.ts';
import { addDays } from '../src/core/model.ts';
import { ASK, lastDay, type Item, type ToDo } from '../src/core/after.ts';
import { USES, WORDS, type Template } from '../src/core/templates.ts';

type Any = Record<string, any>;
type Done = { errors?: Record<string, string>; more?: Any; state?: Studio; message?: string; subject?: string; what?: string };
const no = (errors: Record<string, string>, more?: Any): Done => ({ errors, more }), OWNER = { form: 'Only an owner can change this.' };
const sum = (lines: Any[]) => lines.reduce((n, l) => n + (l.less ? -1 : 1) * (readAmount(l.amount).cents ?? NaN), 0);

const commands: Record<string, (s: Studio, c: Any, me: Any, id: (p: string) => string, now: string, w: Any) => Done> = {
  package(s, c, me, id, _now, w) {
    if (me.role !== 'owner') return no(OWNER);
    const errors: Record<string, string> = {}, price = readAmount(c.amount), was = s.packages?.find((p) => p.id === c.id);
    if (c.id && !was) return no({ form: 'This package is no longer here.' });
    if (!c.name) errors.name = 'Enter a name.'; if (price.error) errors.amount = price.error; if (!isCurrency(c.currency)) errors.currency = 'Choose CAD or USD.';
    if (c.service && !w.services.includes(c.service) && c.service !== was?.service) errors.service = 'Choose something you photograph.';
    if (Object.keys(errors).length) return no(errors);
    const p: Package = { id: was?.id ?? id('p'), name: c.name, service: c.service, includes: c.includes, cents: price.cents!, currency: c.currency, active: was?.active ?? true };
    s.packages = [...(s.packages ?? []).filter((x) => x.id !== p.id), p]; return { state: s, message: was ? 'Package saved. Quotes you already sent stay as they were.' : `${p.name} was added.` };
  },
  packageOff(s, c, me) {
    if (me.role !== 'owner') return no(OWNER);
    const p = s.packages?.find((x) => x.id === c.id); if (!p) return no({ form: 'This package is no longer here.' });
    p.active = !c.off; return { state: s, message: c.off ? `${p.name} is not offered any more.` : `${p.name} is offered again.` };
  },
  customer(s, c, me, id, now) {
    const errors: Record<string, string> = {}, was = s.contacts.find((x) => x.id === c.contactId); if (c.contactId && !was) return no({ form: 'This customer is no longer here.' });
    if (c.name.length < 2) errors.name = 'Enter a name.';
    const wrong = c.ways.find((w: Way) => (w.kind === 'email' ? !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(w.address) : w.address.replace(/\D/g, '').length < 10)); if (wrong) errors[`ways.${c.ways.indexOf(wrong)}`] = `${wrong.address} is not a full ${wrong.kind === 'email' ? 'email address' : 'number'}.`; if (c.ways.length > 10) errors.ways = 'Keep at most 10.';
    const uses = (e: EventRec, w: Way) => !!e.address && sameWay({ kind: kindOfWay(e.channel), address: e.address }, w);
    for (const w of was?.ways ?? []) if (!c.ways.some((x: Way) => x.id === w.id)) { const e = s.events.find((x) => x.contactId === was!.id && uses(x, w)); if (e) errors.ways = `${was!.name.split(' ')[0]}’s ${e.title.toLowerCase()} uses this ${w.kind === 'email' ? 'address' : 'number'}.`; }
    if (Object.keys(errors).length) return no(errors);
    const others = was ? [] : s.contacts.filter((x) => (x.ways ?? []).some((w) => c.ways.some((y: Way) => sameWay(w, y)))); if (others.length && !c.sure) return no({ match: 'This number or email is already on file. Is it the same person?' }, { matches: others.map((x) => ({ contactId: x.id, name: x.name, eventIds: s.events.filter((e) => e.contactId === x.id).map((e) => e.id) })) });
    if (!was) { const n = { id: id('c'), name: c.name, ways: c.ways.map((w: Way) => ({ ...w, id: id('w') })), note: c.note, created_at: now, from: 'Added by hand' }; s.contacts.push(n); return { state: s, message: `${c.name} was added.`, subject: n.id }; }
    let kept = ''; const all = [...s.events, ...s.archive.flatMap((a) => (a.event ? [a.event] : []))].filter((e) => e.contactId === was.id);
    for (const w of was.ways ?? []) { const next = c.ways.find((x: Way) => x.id === w.id); if (!next || sameWay(w, next)) continue; if (s.restrictions.some((r) => sameWay({ kind: kindOfWay(r.channel), address: r.address }, w))) kept = ` ${w.address} stays blocked.`; for (const e of all) if (uses(e, w)) { e.address = next.address; s.history.push({ id: id('h'), subjectId: e.id, at: now, by: me.name, text: 'Contact details changed' }); } }
    Object.assign(was, { name: c.name, note: c.note, ways: c.ways.map((w: Way) => ({ ...w, id: w.id ?? id('w') })) }); for (const a of s.archive) if (a.event?.contactId === was.id) a.name = c.name;
    return { state: s, message: `Customer saved.${kept}`, subject: was.id };
  },
  merge(s, c, me, id, now) {
    const keep = s.contacts.find((x) => x.id === c.keepId), other = s.contacts.find((x) => x.id === c.otherId); if (!keep || !other || keep === other) return no({ form: 'One of the two is no longer here.' });
    if (!c.confirmed) return no({ confirmed: 'Confirm that this is the same person.' }); if (!c.name) return no({ name: 'Choose the name that stays.' });
    const ids: string[] = []; for (const e of [...s.events, ...s.archive.flatMap((a) => (a.event ? [a.event] : []))]) if (e.contactId === other.id) { e.contactId = keep.id; ids.push(e.id); }
    (s.merges ??= []).push({ id: id('g'), keep_id: keep.id, name: other.name, other_id: other.id, other: structuredClone(other), event_ids: ids, at: now, by: me.name } as Any as any);
    for (const w of other.ways ?? []) if (!keep.ways!.some((x) => sameWay(x, w))) keep.ways!.push({ ...w, id: id('w') });
    keep.name = c.name; keep.note = [keep.note, other.note].filter(Boolean).join('\n'); s.contacts = s.contacts.filter((x) => x !== other); for (const a of s.archive) if (a.event?.contactId === keep.id) a.name = keep.name;
    return { state: s, message: 'They are one customer now. You can undo this for 30 days.', subject: keep.id };
  },
  unmerge(s, c) {
    const m = s.merges?.find((x) => x.id === c.mergeId) as Any; if (!m) return no({ form: 'This was already undone.' });
    if (s.merges!.some((x) => x.other_id === m.keep_id)) return no({ form: 'This customer was joined again since. Undo that first.' });
    s.contacts.push(m.other); for (const e of [...s.events, ...s.archive.flatMap((a) => (a.event ? [a.event] : []))]) if (m.event_ids.includes(e.id)) e.contactId = m.other.id; s.merges = s.merges!.filter((x) => x !== m);
    return { state: s, message: `${m.other.name} is a separate customer again. What was added since stays here.`, subject: m.keep_id };
  },
  notSame(s, c) { (s.notSame ??= []).push(c.contactIds); return { state: s, message: 'Saved. We will not ask this again.', subject: c.contactIds[0] }; },
  unrestrict(s, c, me, id, now) {
    if (me.role !== 'owner') return no(OWNER);
    const errors: Record<string, string> = {}; if (!c.reason) errors.reason = 'Say who asked for this, and how.'; if (!c.confirmed) errors.confirmed = 'Confirm that they agreed.'; if (Object.keys(errors).length) return no(errors);
    const hit = (a?: string | null) => a && (c.channel === 'profile' || a.includes('/') ? a === c.address : c.channel === 'email' ? a.toLowerCase() === c.address.toLowerCase() : !a.includes('@') && a.replace(/\D/g, '').slice(-10) === c.address.replace(/\D/g, '').slice(-10)), left = s.restrictions.filter((r) => !hit(r.address));
    if (left.length === s.restrictions.length) return no({ form: 'This is not blocked any more.' });
    s.restrictions = left; for (const e of s.events) if (hit(e.address) || hit(e.onFile?.address)) s.history.push({ id: id('h'), subjectId: e.id, at: now, by: me.name, text: `Contact allowed again for ${c.address}: ${c.reason}` });
    return { state: s, message: 'Contact is allowed again.' };
  },
  pay(s, c, me, id, now) {
    const b = s.bookings[c.eventId], m = owing(s, now.slice(0, 10))[c.eventId], refund = c.kind === 'refund', errors = payErrors(c, now);
    if (!(refund ? m?.paid : b)) return no({ form: refund ? 'Nothing was paid, so there is nothing to give back.' : 'A payment can only be added to a booking.' });
    if (!c.confirmed) errors.confirmed = 'Confirm that you have seen it yourself.';
    const cents = readAmount(c.amount).cents ?? 0;
    if (!errors.amount && refund && cents > m.paid) errors.amount = `Only ${formatCents(m.paid)} was paid.`;
    if (!errors.amount && !refund && cents > m.owed && !c.over) errors.amount = `${formatCents(m.owed)} is owed. If they paid more, tick the box below.`;
    if (Object.keys(errors).length) return no(errors);
    addPaid(s, c.eventId, { ...c, cents, currency: m.currency }, me, id, now);
    return { state: s, message: `${refund ? 'Refund' : 'Payment'} of ${m.currency} ${formatCents(cents)} recorded.`, subject: c.eventId, what: `recorded a ${c.kind} of ${formatCents(cents)} ${m.currency}` };
  },
  crossOut(s, c, me, id, now) {
    const p = s.payments?.[c.eventId]?.find((x) => x.id === c.paymentId); if (!p || p.crossed) return no({ form: 'This is already crossed out.' });
    if (!c.reason) return no({ reason: 'Say why.' });
    p.crossed = { by: me.name, at: now, reason: c.reason }; if ((owing(s, now.slice(0, 10))[c.eventId]?.paid ?? 0) < 0) return no({ form: 'A refund depends on this payment. Cross out the refund first.' });
    settleDeposit(s, c.eventId); s.history.push({ id: id('h'), subjectId: c.eventId, at: now, by: me.name, text: `Crossed out a ${p.kind} of ${p.currency} ${formatCents(p.cents)}: ${c.reason}` });
    return { state: s, message: 'Crossed out. It stays visible.', subject: c.eventId, what: `crossed out a ${p.kind} of ${formatCents(p.cents)} ${p.currency}` };
  },
  plan(s, c, me, id, now) {
    const b = s.bookings[c.eventId]; if (!b) return no({ form: 'This is not a booking any more.' });
    const errors = planErrors(c.parts, readAmount(b.amount.split(' ')[1]).cents!); if (errors) return no(errors);
    setPlan(s, c.eventId, c.parts, id); s.history.push({ id: id('h'), subjectId: c.eventId, at: now, by: me.name, text: c.parts.length ? 'Changed what is due when' : 'Removed what is due when' });
    return { state: s, message: c.parts.length ? 'Saved what is due when.' : 'There are no dates for payments any more.', subject: c.eventId };
  },
  done(s, c, me, id, now) {
    const e = s.events.find((x) => x.id === c.eventId), b = s.bookings[c.eventId], last = e && lastDay(s, e), say = (text: string) => s.history.push({ id: id('h'), subjectId: c.eventId, at: now, by: me.name, text }); if (!e || !b) return no({ form: 'This is not a booking any more.' });
    if (!c.done) { if (!b.done) return no({ form: 'This shoot is not marked as done.' }); b.done = null; say('Marked as not done'); return { state: s, message: 'Not done yet. What you ticked is kept.', subject: e.id }; }
    if (b.done) return no({ form: 'This shoot is already marked as done.' }); if (!last || last > now.slice(0, 10)) return no({ form: 'This shoot is not over yet.' });
    b.done = { on: now.slice(0, 10), by: me.name }; (s.steps ??= {})[e.id] ??= listOf(s).map((i) => ({ id: id('s'), text: i.text, due: addDays(last, i.days), ...(i.money && { money: true }), done: null })); say('Marked as done'); return { state: s, message: 'Marked as done. The next steps are on this record.', subject: e.id };
  },
  step(s, c, me, id, now) {
    const x = s.steps?.[c.eventId]?.find((y) => y.id === c.stepId); if (!x || !s.bookings[c.eventId]?.done) return no({ form: 'This step is no longer here.' }); if (x.money) return no({ form: 'This step is done by itself when nothing is owed.' });
    x.done = c.done ? { at: now, by: me.name } : null; s.history.push({ id: id('h'), subjectId: c.eventId, at: now, by: me.name, text: `${c.done ? 'Done' : 'Not done'}: ${x.text}` }); return { state: s, message: c.done ? `Done: ${x.text}.` : `Open again: ${x.text}.`, subject: c.eventId };
  },
  steps(s, c, me, id, now) {
    const was = s.steps?.[c.eventId]; if (!was || !s.bookings[c.eventId]?.done) return no({ form: 'Mark the shoot as done first.' }); if (c.steps.length > 20) return no({ steps: 'Keep at most 20 steps.' });
    for (const [i, x] of c.steps.entries()) if (!x.text.trim() || !x.due) return no({ [`steps.${i}`]: `Step ${i + 1}: ${x.text.trim() ? 'Choose a day.' : 'Say what to do.'}` });
    s.steps![c.eventId] = c.steps.map((x: Any) => ({ done: null, ...was.find((y) => y.id === x.id), id: x.id ?? id('s'), text: x.text.trim(), due: x.due })); s.history.push({ id: id('h'), subjectId: c.eventId, at: now, by: me.name, text: 'Changed the steps after the shoot' }); return { state: s, message: 'Steps saved.', subject: c.eventId };
  },
  checklist(s, c, me, id) {
    if (me.role !== 'owner') return no(OWNER); if (c.items.length > 20) return no({ items: 'Keep at most 20 steps.' });
    for (const [i, x] of c.items.entries()) if (!x.text.trim() || !Number.isInteger(x.days) || x.days < 0 || x.days > 730) return no({ [`items.${i}`]: `Step ${i + 1}: ${x.text.trim() ? 'Enter a number of days from 0 to 730.' : 'Say what to do.'}` });
    s.checklist = c.items.map((x: Any) => ({ id: x.id ?? id('i'), text: x.text.trim(), days: x.days, ...(x.money && { money: true }) })); return { state: s, message: 'Saved. Shoots already marked as done keep their steps.' };
  },
  template(s, c, _me, id) {
    const all = s.templates ?? [], was = all.find((t) => t.id === c.id), errors: Record<string, string> = {}; if (c.id && !was) return no({ form: 'This template is no longer here.' }); if (!was && all.length >= 50) return no({ form: 'There are 50 templates already. Remove one first.' });
    if (!c.name.trim()) errors.name = 'Enter a name.'; if (!c.text.trim()) errors.text = 'Write the message.'; if (!USES.includes(c.use)) errors.use = 'Choose when you use it.';
    for (const k of ['subject', 'text']) { const bad = [...c[k].matchAll(/\{([^{}]*)\}/g)].find((m) => !WORDS.includes(m[1].trim().toLowerCase() as any)); if (bad) errors[k] = `${bad[0]} is not something we can fill in.`; }
    if (Object.keys(errors).length) return no(errors);
    const t: Template = { id: was?.id ?? id('l'), name: c.name.trim(), for: c.for, use: c.use, subject: c.for === 'text' ? '' : c.subject.trim(), text: c.text.trim() }; s.templates = [...all.filter((x) => x !== was), t]; return { state: s, message: was ? 'Template saved.' : `${t.name} was added.` };
  },
  templateOff(s, c) { if (!s.templates?.some((t) => t.id === c.id)) return no({ form: 'This template is no longer here.' }); s.templates = s.templates.filter((t) => t.id !== c.id); return { state: s, message: 'Template removed.' }; },
};
const FIRST: Item[] = [{ id: 'i1', text: 'Edit the pictures', days: 14 }, { id: 'i2', text: 'Deliver the gallery', days: 21 }, { id: 'i3', text: 'Collect the balance', days: 21, money: true }, { id: 'i4', text: 'Ask for a review', days: 30 }];
export const listOf = (s: Studio) => s.checklist ?? FIRST;
/** Steps that are still open, and shoots nobody has said anything about since their last day. */
export function dueSteps(s: Studio, today: string): ToDo[] {
  const m = owing(s, today), out: ToDo[] = [];
  for (const e of s.events) { const b = s.bookings[e.id], last = lastDay(s, e); if (!b || e.stage !== 'booked' || !last) continue;
    if (!b.done) { if (last < today) { const on = addDays(last, 1); out.push({ eventId: e.id, stepId: ASK, text: 'Did this shoot happen?', on, late: on < today }); } }
    else for (const x of s.steps?.[e.id] ?? []) if (x.money ? m[e.id]?.owed : !x.done) out.push({ eventId: e.id, stepId: x.id, text: x.text, on: x.due, late: x.due < today }); }
  return out;
}
const eventsOf = (s: Studio) => [...s.events, ...s.archive.flatMap((a) => (a.event ? [a.event] : []))];
function payErrors(c: Any, now: string, before = ''): Record<string, string> {
  const errors: Record<string, string> = {}, a = readAmount(c.amount); if (a.error) errors[`${before}amount`] = a.error; if (!HOW.includes(c.how)) errors[`${before}how`] = 'Choose how it was paid.';
  if (!c.on) errors[`${before}on`] = 'Choose the day.'; else if (c.on > now.slice(0, 10)) errors[`${before}on`] = 'This day has not come yet.'; return errors;
}
function addPaid(s: Studio, eventId: string, c: Any, me: Any, id: (p: string) => string, now: string) {
  const kind = c.kind ?? 'payment'; ((s.payments ??= {})[eventId] ??= []).push({ id: id('m'), kind, on: c.on, cents: c.cents, currency: c.currency, how: c.how, note: c.note ?? '', by: me.name, at: now } as Payment); settleDeposit(s, eventId);
  s.history.push({ id: id('h'), subjectId: eventId, at: now, by: me.name, text: `${kind === 'refund' ? 'Refund' : 'Payment'} of ${c.currency} ${formatCents(c.cents)}, ${c.how}` });
}
function settleDeposit(s: Studio, id: string) { const b = s.bookings[id]; if (b && s.payments?.[id]) b.deposit = s.payments[id].some((p) => p.kind === 'payment' && !p.crossed) ? 'received' : 'not recorded'; }
function planErrors(parts: Any[], agreed: number): Record<string, string> | null {
  if (!parts.length) return null; if (parts.length > 6) return { parts: 'Use at most 6 parts.' };
  for (const [i, p] of parts.entries()) { const a = readAmount(p.amount), e = !p.what.trim() ? 'Say what it is.' : a.error ?? (!p.due ? 'Choose a day.' : ''); if (e) return { [`parts.${i}`]: `Part ${i + 1}: ${e}` }; }
  const all = parts.reduce((n, p) => n + readAmount(p.amount).cents!, 0); return all === agreed ? null : { parts: `The parts add up to ${formatCents(all)}, and ${formatCents(agreed)} was agreed.` };
}
const setPlan = (s: Studio, eventId: string, parts: Any[], id: (p: string) => string) => { s.plans ??= {}; if (parts.length) s.plans[eventId] = parts.map((p): Part => ({ id: id('q'), what: p.what.trim(), cents: readAmount(p.amount).cents!, due: p.due })); else delete s.plans[eventId]; };
/** Agreed, paid, owed and late of every booking, and of everything that was ever paid. */
export function owing(s: Studio, today: string): Record<string, Owing> {
  const out: Record<string, Owing> = {};
  for (const e of eventsOf(s)) {
    const open = s.events.includes(e), b = open ? s.bookings[e.id] : undefined, list = (s.payments?.[e.id] ?? []).filter((p) => !p.crossed); if (!b && !s.payments?.[e.id]?.length) continue;
    const [currency, amount] = b ? b.amount.split(' ') : [s.payments![e.id][0].currency, ''], agreed = b ? readAmount(amount).cents ?? null : null, paid = list.reduce((n, p) => n + (p.kind === 'refund' ? -p.cents : p.cents), 0), due = b ? (s.plans?.[e.id] ?? []).filter((p) => p.due < today).sort((x, y) => x.due.localeCompare(y.due)) : [];
    let sum = 0, since: string | null = null; for (const p of due) { sum += p.cents; if (sum > paid) since ??= p.due; }
    out[e.id] = { agreed, paid, owed: Math.max((agreed ?? 0) - paid, 0), late: Math.max(sum - paid, 0), late_since: since, over: agreed === null ? 0 : Math.max(paid - agreed, 0), currency: currency as 'CAD' };
  }
  return out;
}
/** What the activity log says. Never a name, a number, an address or anybody's words. */
const TOLD: Record<string, [string, string | ((c: Any) => string)]> = {
  addEnquiry: ['customer', 'added an enquiry'], takeLead: ['customer', 'took a found lead'], untakeLead: ['customer', 'put a lead back'], dismissLead: ['customer', 'dismissed a found lead'], deferLead: ['customer', 'put off a found lead'], restrictLead: ['contact', 'marked a found lead do not contact'], restoreLead: ['customer', 'brought back a found lead'], note: ['customer', 'wrote a note'], contact: ['customer', 'changed contact details'], addMessage: ['customer', 'added a message'], learn: ['customer', 'changed the details'], assign: ['customer', 'changed who looks after an enquiry'], remind: ['customer', 'set a reminder'], lose: ['customer', 'closed an enquiry'], reopen: ['customer', 'opened a closed enquiry again'], settle: ['customer', 'matched a message to a customer'], discard: ['customer', 'put a message away'], logContact: ['customer', 'recorded a contact'], recordReply: ['customer', 'recorded a reply'], closeFollowUp: ['customer', 'closed a follow-up'], claim: ['customer', 'took over an enquiry'],
  book: ['booking', (c) => (c.change ? 'changed a booking' : 'confirmed a booking')], cancel: ['booking', 'cancelled a booking'], deposit: ['money', 'recorded a deposit'], quote: ['money', (c) => `recorded a quote of ${c.amount} ${c.currency}`], restrict: ['contact', 'marked someone do not contact'], unrestrict: ['contact', 'allowed contact again'],
  customer: ['customer', (c) => (c.contactId ? 'changed a customer' : 'added a customer')], merge: ['customer', 'joined two customers'], unmerge: ['customer', 'undid joining two customers'], notSame: ['customer', 'said two customers are not the same'],
  pay: ['money', 'recorded a payment'], crossOut: ['money', 'crossed out a payment'], plan: ['money', 'changed what is due when'],
  done: ['booking', (c) => (c.done ? 'marked a shoot as done' : 'marked a shoot as not done')], step: ['booking', (c) => (c.done ? 'ticked a step after a shoot' : 'opened a step after a shoot again')], steps: ['booking', 'changed the steps after a shoot'], checklist: ['settings', 'changed the steps after every shoot'], template: ['settings', (c) => (c.id ? 'changed a message template' : 'added a message template')], templateOff: ['settings', 'removed a message template'],
  package: ['settings', (c) => (c.id ? 'changed a package in the price list' : 'added a package to the price list')], packageOff: ['settings', (c) => (c.off ? 'stopped offering a package' : 'offered a package again')], capacity: ['settings', (c) => `changed the shoots on one day to ${c.usual}, never more than ${c.most}`], day: ['settings', 'changed one day'], signOff: ['settings', 'changed the message ending'], addPartner: ['settings', 'added a partner'], removePartner: ['settings', 'removed a partner'],
};
export const told = (c: Any): [string, string] => { const [kind, what] = TOLD[c.type] ?? ['customer', 'changed a record']; return [kind, typeof what === 'string' ? what : what(c)]; };
/** Every address on somebody's events is one of their ways. */
export function ensureWays(s: Studio) {
  for (const c of s.contacts) { const mine = [...s.events, ...s.archive.flatMap((a) => (a.event ? [a.event] : []))].filter((e) => e.contactId === c.id); c.ways = collect(mine.map((event) => ({ event, closed: null })), c.ways ?? []).map((w) => ({ ...w })); c.note ??= ''; c.from ??= mine[0]?.origin ?? 'Added by hand'; }
  return s;
}
export const later = {
  has: (type: string) => type in commands,
  run: (s: Studio, c: Any, me: Any, id: (p: string) => string, now: string, w: Any) => commands[c.type](s, c, me, id, now, w),
  /** What the old command does not check yet. */
  before(s: Studio, c: Any, _me: Any, now: string): Record<string, string> | null {
    if ((c.type === 'cancel' || (c.type === 'book' && c.change)) && s.bookings[c.eventId]?.done) { const e = s.events.find((x) => x.id === c.eventId)!; if (c.type === 'cancel' || c.day !== e.day || JSON.stringify([...c.more].sort()) !== JSON.stringify([...(s.moreDays[e.id] ?? [])].sort())) return { [c.type === 'cancel' ? 'form' : 'day']: 'This shoot is done. Mark it as not done first.' }; }
    if (c.type === 'book') {
      const errors = c.paid ? payErrors(c.paid, now, 'paid.') : {}, price = readAmount(c.amount).cents, got = c.paid ? readAmount(c.paid.amount).cents : undefined, was = s.bookings[c.eventId]?.amount.split(' '), plan = s.plans?.[c.eventId];
      if (got && price && got > price) errors['paid.amount'] = `Only ${formatCents(price)} was agreed.`;
      if (c.change && was && was[0] !== c.currency && (s.payments?.[c.eventId] ?? []).some((p) => !p.crossed)) errors.currency = `Payments are recorded in ${was[0]}, so the currency can’t change.`;
      if (price && (c.parts ?? (plan && plan.reduce((n, p) => n + p.cents, 0) !== price))) Object.assign(errors, c.parts ? planErrors(c.parts, price) : { parts: 'The amount changed. Say again what is due when.' });
      return Object.keys(errors).length ? errors : null;
    }
    if (c.type !== 'quote' || !c.lines) return null;
    if (c.lines.length < 1 || c.lines.length > 20) return { lines: 'A quote has 1 to 20 lines.' };
    if (c.lines.some((l: Any) => !l.text)) return { lines: 'Say what each line is for.' };
    const cents = sum(c.lines), p = c.packageId && s.packages?.find((x) => x.id === c.packageId);
    if (Number.isNaN(cents)) return { lines: 'One of the amounts is not clear.' }; if (cents <= 0) return { lines: 'The total must be more than 0.' };
    if (c.amount && readAmount(c.amount).cents !== cents) return { lines: 'The total does not fit the lines.' };
    if (c.packageId && !p?.active) return { lines: 'This package is not offered any more.' }; if (p && p.currency !== c.currency) return { currency: 'This package is in another currency.' };
    return null;
  },
  after(s: Studio, c: Any, me: Any, now: string, id: (p: string) => string, done?: any) {
    if (c.type === 'book' && done && s.bookings[c.eventId]) s.bookings[c.eventId].done = done;
    if (c.type === 'book') { if (c.paid) addPaid(s, c.eventId, { ...c.paid, cents: readAmount(c.paid.amount).cents, currency: c.currency }, me, id, now); if (c.parts) setPlan(s, c.eventId, c.parts, id); settleDeposit(s, c.eventId); }
    if (c.type !== 'quote') return;
    const e = s.events.find((x) => x.id === c.eventId)!, all: SentQuote[] = ((s.quotes ??= {})[c.eventId] ??= []), cents = readAmount(c.amount).cents!;
    all.push({ version: e.quote!.version, package: s.packages?.find((p) => p.id === c.packageId)?.name ?? null, lines: (c.lines ?? []).map((l: Any) => ({ text: l.text, cents: readAmount(l.amount).cents! * (l.less ? -1 : 1) })), cents, currency: c.currency, issued: now.slice(0, 10), expires: c.expires, by: me.name });
    e.quote!.amount = `${c.currency} ${formatCents(cents)}`;
  },
};
/** What a lead may pay, from packages of the same kind that are offered. An amount they named stays. */
export function worthOf(l: Any, s: Studio) {
  const o = l.opportunity, fit = (s.packages ?? []).filter((p) => p.active && p.service && p.service === l.matched_service); if (!o || o.basis === 'stated' || !fit.length) return o;
  const same = fit.filter((p) => p.currency === fit[0].currency).map((p) => p.cents); return { ...o, basis: 'studio', value_low: Math.min(...same), value_high: Math.max(...same), currency: fit[0].currency, per: 'job' };
}
