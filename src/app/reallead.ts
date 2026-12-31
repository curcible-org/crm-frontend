// How a found lead reads on the pages. Only what is stored is shown: a missing date or amount stays empty.
import { formatCents } from '../core/money.ts';
import { whenAt } from './session.ts';
import { STUDIO, TODAY, TRADE, aTrade, longDate, shortDate, trades } from '../core/model.ts';
import { openAt } from './api.ts';
import { type FoundLead } from './found.ts';
import { service } from './leadchat.ts';

export const nameOf = (l: FoundLead) => l.name.split(' | ')[0];
export const eventOf = (l: FoundLead) => (l.matched_service ? service(l.matched_service) : 'Enquiry');
/** The kind of shoot and the name, without saying the same thing twice. */
export const titleOf = (l: FoundLead) => { const kind = eventOf(l), name = nameOf(l); return name.toLowerCase().includes(kind.toLowerCase().replace(/s$/, '')) ? name : `${kind}: ${name}`; };
export const isPost = (l: FoundLead) => l.asked_in === 'post';
/** What somebody published to ask for work: a post, or the notice of a public tender. Nothing for a business that was only found. */
export const askedIn = (l: FoundLead) => l.asked_in ?? null;
/** They wrote it themselves. A listing or a page about a business is not something it said to anybody. */
export const saidIt = (l: FoundLead) => isPost(l) || l.intent === 'asked';
export const stageOf = (l: FoundLead) => (l.outreach_state && l.status !== 'taken' && l.status !== 'dismissed' ? 'Contacted' : ({ new: 'Found', taken: 'Taken', deferred: 'Put off', dismissed: 'Dismissed' })[l.status ?? 'new'] ?? 'Found');
const STATES = /^(AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|AB|BC|MB|NB|NL|NS|NT|NU|ON|PE|QC|SK|YT)$/;
/** An address is read as its city and state. One without them is shown as it was written. */
export const town = (a: string | null) => {
  const parts = (a ?? '').split(',').map((x) => x.trim().replace(/\s+(\d{5}(-\d{4})?|[A-Z]\d[A-Z] ?\d[A-Z]\d)$/, '')).filter(Boolean), i = parts.findLastIndex((x) => STATES.test(x));
  return i > 0 ? `${parts[i - 1]}, ${parts[i]}` : parts.filter((x) => !/^(USA|United States|Canada)$/i.test(x)).slice(-2).join(', ');
};
export const web = (u: string | null) => (u && /^https?:\/\//i.test(u) ? u : null);
export const needOf = (l: FoundLead) => (l.intent === 'asked' ? `Asked for ${aTrade()}` : l.intent === 'likely' ? `May need ${aTrade()}` : l.intent === 'cold' ? 'Hasn’t asked yet' : 'Not checked yet');
export const stepOf = (l: FoundLead) => (l.phone ? 'Call' : l.email ? 'Email' : askedIn(l) && l.has_post ? `Read the ${askedIn(l)}` : web(l.website) ? 'Visit their website' : l.has_profile ? 'See their profile' : 'Find a contact');
const rank = (l: FoundLead) => (l.intent ? { asked: 3, likely: 2, cold: 1 }[l.intent] ?? 0 : 0);
/** Best first: the server's order. One without a place comes after, people who asked first. */
export const first = (a: FoundLead, b: FoundLead) => (a.place ?? 1e9) - (b.place ?? 1e9) || rank(b) - rank(a) || a.name.localeCompare(b.name);
export const matchOf = (l: FoundLead) => ({ strong: 'Strong match', fair: 'Possible match', weak: 'Weak match' })[l.match ?? 'weak'];
export const ORDERS = [['best', 'Best first'], ['new', 'Newest'], ['pays', 'Pays most']] as const;
export type Order = (typeof ORDERS)[number][0];
const since = (l: FoundLead) => l.posted_at ?? l.created_at ?? '', top = (l: FoundLead) => l.opportunity?.value_high ?? l.opportunity?.value_low ?? -1;
const PER = ['job', 'day', 'hour'];
const BY: Record<Order, (a: FoundLead, b: FoundLead) => number> = {
  best: first, new: (a, b) => since(b).localeCompare(since(a)) || first(a, b),
  // Amounts in two currencies, or a whole job and an hourly rate, are never compared: each kind is sorted on its own.
  pays: (a, b) => Number(top(b) >= 0) - Number(top(a) >= 0) || (a.opportunity?.currency ?? '').localeCompare(b.opportunity?.currency ?? '') || PER.indexOf(a.opportunity?.per ?? 'job') - PER.indexOf(b.opportunity?.per ?? 'job') || top(b) - top(a) || first(a, b),
};
/** The list as it was shown, without the ones that are gone. New ones are counted, not pushed in. */
export function settle(leads: FoundLead[], shown: string[], order: Order): { list: FoundLead[]; waiting: number } {
  const here = new Map(leads.map((l) => [l.id, l])), old = shown.flatMap((id) => here.get(id) ?? []);
  return old.length ? { list: old, waiting: leads.length - old.length } : { list: [...leads].sort(BY[order]), waiting: 0 };
}
/** An amount is shown only when the server says where it comes from. */
export const pays = (l: FoundLead) => {
  const o = l.opportunity; if (!o || o.basis === 'unknown' || (o.value_low == null && o.value_high == null)) return '';
  const low = o.value_low ?? o.value_high!, high = o.value_high ?? low;
  return `${o.currency ?? ''} ${formatCents(low)}${high > low ? ` to ${formatCents(high)}` : ''}${o.per === 'hour' ? ' an hour' : o.per === 'day' ? ' a day' : ''}`.trim();
};
export const paidBy = (l: FoundLead) => (pays(l) ? (l.opportunity!.basis === 'stated' ? 'They named it' : 'From your own prices') : '');
/** The reasons that add something. The label beside them already says whether this person asked. */
const SAME = /^(they asked for this|nothing says they[’']re looking)\.?$/i;
export const reasonsOf = (l: FoundLead) => (l.opportunity?.reasons ?? []).filter((r) => !SAME.test(r.trim()));
/** What speaks against this lead, the heaviest first, then what people did with ones like it. Those tell leads apart in a list. */
const TELLS = [/^it(['’]s (in .*outside|outside|unpaid)| goes against| isn['’]t work)|^they want .*don['’]t offer/i, /less than your lowest|well below your usual/i, /^there is no way/i, /^the post is from/i, /^you (dismissed|booked|took|sent)/i];
export const whyOf = (l: FoundLead) => TELLS.flatMap((t) => reasonsOf(l).find((r) => t.test(r)) ?? [])[0] ?? reasonsOf(l)[0] ?? (l.proof || `${needOf(l)}.`);
/** For a list: only what speaks against it or sets it apart. The lead's own page has every reason. */
export const againstOf = (l: FoundLead) => { const r = TELLS.flatMap((t) => reasonsOf(l).find((x) => t.test(x)) ?? [])[0] ?? ''; return /less than your lowest/i.test(r) ? 'Below your lowest price' : r; };
export const wantedOn = (l: FoundLead) => (l.wanted_on ? (/^\d{4}-\d\d-\d\d$/.test(l.wanted_on) ? shortDate(l.wanted_on) : l.wanted_on) : '');
/** A post is as fresh as the day it was written. A business did not ask for anything: it was only found. */
export const seen = (l: FoundLead, now = Date.now()) => { const t = age(l, now); return l.posted_at || t === 'Not known' ? t : /hour/.test(t) ? 'Found today' : `Found ${t.toLowerCase()}`; };
export const age = (l: FoundLead, now = Date.now()) => {
  const h = Math.max(0, (now - Date.parse(since(l))) / 36e5); if (Number.isNaN(h)) return 'Not known';
  const say = (n: number, x: string) => `${n} ${x}${n === 1 ? '' : 's'} ago`; return h < 1 ? 'Within the hour' : h < 24 ? say(Math.floor(h), 'hour') : h < 24 * 60 ? say(Math.floor(h / 24), 'day') : say(Math.floor(h / 24 / 30), 'month');
};
/** Midnight in UTC means that only the day is known: it stays that day in every timezone. */
export const on = (iso?: string | null) => (iso ? whenAt(iso.replace(/T00:00:00(\.0+)?(Z|\+00:00)$/, 'T12:00:00Z')).split(',').slice(0, 2).join(',') : '');
/** Found leads somebody still has to decide about. One that was put off comes back on its day. */
export const toCheck = (l: FoundLead) => (l.status ?? 'new') === 'new' || (l.status === 'deferred' && (l.revisit_on ?? '') <= TODAY);
/** For Today. The server decides. Until it says, only people who asked and fit well count. */
export const goodNew = (l: FoundLead) => l.good_new ?? (l.intent === 'asked' && l.match !== 'weak');
export const kept = (l: FoundLead) => l.status !== 'taken' && l.status !== 'dismissed';
/** Found this long ago and never looked at: it leaves the ones to check, and stays in the list under its own name. Nothing is stored for it. */
const OLD_DAYS = 30, old = (l: FoundLead, now: number) => (l.status ?? 'new') === 'new' && now - Date.parse(l.created_at ?? '') > OLD_DAYS * 864e5;
/** The lists on Find customers. The first that fits is the lead's state, so the order matters. */
export const LISTS: [string, (l: FoundLead, now?: number) => boolean][] = [['New', (l, now = Date.now()) => toCheck(l) && !l.blocked && !l.outreach_state && !old(l, now)], ['Set aside', (l) => l.status === 'deferred' && !toCheck(l) && !l.blocked], ['Contacted', (l) => !!l.outreach_state && kept(l) && !l.blocked], ['Taken', (l) => l.status === 'taken'], ['Not a fit', (l) => l.status === 'dismissed'], ['Too old', (l, now = Date.now()) => old(l, now) && !l.blocked], ['Do not contact', (l) => !!l.blocked]];
export const listOf = (l: FoundLead, now = Date.now()) => LISTS.find(([, f]) => f(l, now))?.[0] ?? '';
/** Buttons go through the server, which knows the address: the pages never hold it. */
export const postOf = (l: FoundLead) => (l.has_post ? openAt(l.id, 'post') : null);
export const profileOf = (l: FoundLead) => (l.has_profile ? openAt(l.id, 'profile') : null);
export const chatOf = (l: FoundLead) => (l.has_chat ? openAt(l.id, 'chat') : null);
const kindIn = (l: FoundLead) => (l.matched_service && !/^(photograph\w*|other)$/i.test(l.matched_service) ? eventOf(l).toLowerCase().replace(/(ing|event)s$/, '$1') : '');
/** The first message to somebody who was found. Only what the lead says, and never that a day is free. */
export function draftTo(l: FoundLead, studio: string, ending = ''): string {
  const hi = `Hello${l.contact?.name ? ` ${l.contact.name.split(' ')[0]}` : ''}, this is ${studio}.`, kind = kindIn(l), day = /^\d{4}-\d\d-\d\d$/.test(l.wanted_on ?? '') ? ` on ${longDate(l.wanted_on!)}` : '', end = `${l.form_link ? `\n\nYou can reply here, or send us the details on our short form: ${l.form_link}` : ''}${ending.trim() && `\n\n${ending.trim()}`}`;
  if (l.intent !== 'asked') return `${hi} I am writing to introduce us: we are ${trades()}. May I send you a few examples of our work?${end}`;
  return `${hi} I saw your ${askedIn(l) ?? 'request'} looking for ${aTrade()}${kind ? ` for your ${kind}` : ''}${day}. Are you still looking? If so, I can send you examples of our work and a price.${end}`;
}
export const subjectTo = (l: FoundLead) => (l.intent !== 'asked' ? `An introduction from ${STUDIO}` : kindIn(l) ? `${TRADE[0].toUpperCase()}${TRADE.slice(1)} for your ${kindIn(l)}` : `Your search for ${aTrade()}`);
/** An email address and a phone number in what somebody wrote. */
export const foundIn = (text: string) => ({ email: text.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/i)?.[0] ?? '', phone: text.match(/(?<!\d)(?:\+?1[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}(?!\d)/)?.[0].trim() ?? '' });
/** A gap the assistant left for the user to fill, such as [your rate]. It must not go out like that. */
export const gapIn = (text: string) => text.match(/\[[^\]\n]{1,40}\]/)?.[0] ?? '';
