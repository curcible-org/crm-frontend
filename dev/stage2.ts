// The second stage on the practice server. The real rules are in Python; these follow PHASE2.md closely enough to try the pages.
import { formatCents, isCurrency, readAmount } from '../src/core/money.ts';
import { collect, kindOfWay, sameWay, type Way } from '../src/core/customers.ts';
import type { EventRec } from '../src/core/model.ts';
import type { Package, SentQuote } from '../src/core/stage2.ts';
import type { Studio } from '../src/core/studio.ts';

type Any = Record<string, any>;
type Done = { errors?: Record<string, string>; more?: Any; state?: Studio; message?: string; subject?: string };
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
    const wrong = c.ways.find((w: Way) => (w.kind === 'email' ? !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(w.address) : w.address.replace(/\D/g, '').length < 10)); if (wrong) errors.ways = `${wrong.address} is not a full ${wrong.kind === 'email' ? 'email address' : 'number'}.`; if (c.ways.length > 10) errors.ways = 'Keep at most 10.';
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
    (s.merges ??= []).push({ id: id('g'), keep_id: keep.id, other: structuredClone(other), event_ids: ids, at: now, by: me.name });
    for (const w of other.ways ?? []) if (!keep.ways!.some((x) => sameWay(x, w))) keep.ways!.push({ ...w, id: id('w') });
    keep.name = c.name; keep.note = [keep.note, other.note].filter(Boolean).join('\n'); s.contacts = s.contacts.filter((x) => x !== other); for (const a of s.archive) if (a.event?.contactId === keep.id) a.name = keep.name;
    return { state: s, message: 'They are one customer now. You can undo this for 30 days.', subject: keep.id };
  },
  unmerge(s, c) {
    const m = s.merges?.find((x) => x.id === c.mergeId); if (!m) return no({ form: 'This was already undone.' });
    if (s.merges!.some((x) => x.other.id === m.keep_id)) return no({ form: 'This customer was joined again since. Undo that first.' });
    s.contacts.push(m.other); for (const e of [...s.events, ...s.archive.flatMap((a) => (a.event ? [a.event] : []))]) if (m.event_ids.includes(e.id)) e.contactId = m.other.id; s.merges = s.merges!.filter((x) => x !== m);
    return { state: s, message: `${m.other.name} is a separate customer again. What was added since stays here.`, subject: m.keep_id };
  },
  notSame(s, c) { (s.notSame ??= []).push(c.contactIds); return { state: s, message: 'Saved. We will not ask this again.', subject: c.contactIds[0] }; },
  unrestrict(s, c, me, id, now) {
    if (me.role !== 'owner') return no(OWNER);
    const errors: Record<string, string> = {}; if (!c.reason) errors.reason = 'Say who asked for this, and how.'; if (!c.confirmed) errors.confirmed = 'Confirm that they agreed.'; if (Object.keys(errors).length) return no(errors);
    const hit = (a?: string | null) => a && (c.channel === 'email' ? a.toLowerCase() === c.address.toLowerCase() : !a.includes('@') && a.replace(/\D/g, '').slice(-10) === c.address.replace(/\D/g, '').slice(-10)), left = s.restrictions.filter((r) => !hit(r.address));
    if (left.length === s.restrictions.length) return no({ form: 'This is not blocked any more.' });
    s.restrictions = left; for (const e of s.events) if (hit(e.address) || hit(e.onFile?.address)) s.history.push({ id: id('h'), subjectId: e.id, at: now, by: me.name, text: `Contact allowed again for ${c.address}: ${c.reason}` });
    return { state: s, message: 'Contact is allowed again.' };
  },
};
/** What the activity log says. Never a name, a number, an address or anybody's words. */
const TOLD: Record<string, [string, string | ((c: Any) => string)]> = {
  addEnquiry: ['customer', 'added an enquiry'], takeLead: ['customer', 'took a found lead'], untakeLead: ['customer', 'put a lead back'], dismissLead: ['customer', 'dismissed a found lead'], deferLead: ['customer', 'put off a found lead'], restoreLead: ['customer', 'brought back a found lead'], note: ['customer', 'wrote a note'], contact: ['customer', 'changed contact details'], addMessage: ['customer', 'added a message'], learn: ['customer', 'changed the details'], assign: ['customer', 'changed who looks after an enquiry'], remind: ['customer', 'set a reminder'], lose: ['customer', 'closed an enquiry'], reopen: ['customer', 'opened a closed enquiry again'], settle: ['customer', 'matched a message to a customer'], discard: ['customer', 'put a message away'], logContact: ['customer', 'recorded a contact'], recordReply: ['customer', 'recorded a reply'], closeFollowUp: ['customer', 'closed a follow-up'], claim: ['customer', 'took over an enquiry'],
  book: ['booking', (c) => (c.change ? 'changed a booking' : 'confirmed a booking')], cancel: ['booking', 'cancelled a booking'], deposit: ['money', 'recorded a deposit'], quote: ['money', (c) => `recorded a quote of ${c.amount} ${c.currency}`], restrict: ['contact', 'marked someone do not contact'], unrestrict: ['contact', 'allowed contact again'],
  customer: ['customer', (c) => (c.contactId ? 'changed a customer' : 'added a customer')], merge: ['customer', 'joined two customers'], unmerge: ['customer', 'undid joining two customers'], notSame: ['customer', 'said two customers are not the same'],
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
  before(s: Studio, c: Any, _me: Any): Record<string, string> | null {
    if (c.type !== 'quote' || !c.lines) return null;
    if (c.lines.length < 1 || c.lines.length > 20) return { lines: 'A quote has 1 to 20 lines.' };
    if (c.lines.some((l: Any) => !l.text)) return { lines: 'Say what each line is for.' };
    const cents = sum(c.lines), p = c.packageId && s.packages?.find((x) => x.id === c.packageId);
    if (Number.isNaN(cents)) return { lines: 'One of the amounts is not clear.' }; if (cents <= 0) return { lines: 'The total must be more than 0.' };
    if (c.amount && readAmount(c.amount).cents !== cents) return { lines: 'The total does not fit the lines.' };
    if (c.packageId && !p?.active) return { lines: 'This package is not offered any more.' }; if (p && p.currency !== c.currency) return { currency: 'This package is in another currency.' };
    return null;
  },
  after(s: Studio, c: Any, me: Any, now: string) {
    if (c.type !== 'quote') return;
    const e = s.events.find((x) => x.id === c.eventId)!, all: SentQuote[] = ((s.quotes ??= {})[c.eventId] ??= []), cents = readAmount(c.amount).cents!;
    all.push({ version: e.quote!.version, package: c.packageId ?? null, lines: (c.lines ?? []).map((l: Any) => ({ text: l.text, cents: readAmount(l.amount).cents! * (l.less ? -1 : 1) })), cents, currency: c.currency, issued: now.slice(0, 10), expires: c.expires, by: me.name });
    e.quote!.amount = `${c.currency} ${formatCents(cents)}`;
  },
};
/** What a lead may pay, from packages of the same kind that are offered. An amount they named stays. */
export function worthOf(l: Any, s: Studio) {
  const o = l.opportunity, fit = (s.packages ?? []).filter((p) => p.active && p.service && p.service === l.matched_service); if (!o || o.basis === 'stated' || !fit.length) return o;
  const same = fit.filter((p) => p.currency === fit[0].currency).map((p) => p.cents); return { ...o, basis: 'studio', value_low: Math.min(...same), value_high: Math.max(...same), currency: fit[0].currency, per: 'job' };
}
