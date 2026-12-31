// People, with everything about them in one place, and the search over people, events, found leads and messages.
// It only reads what the server already gave. Nothing here decides that two people are the same.
import { cash, sums } from './payments.ts';
import { TODAY, daysBetween, eventDate, type Channel, type EventRec } from './model.ts';
import { stored } from './money.ts';
import { digits, labelOf, placed, restrictionFor, type Row } from './rules.ts';
import type { Archived, Msg, Studio } from './studio.ts';

export interface Way { id: string; kind: 'phone' | 'email'; address: string }
/** `name` is the name of the record that was joined into the other one. */
export interface Merge { id: string; keep_id: string; name: string; other_id?: string; event_ids: string[]; at: string; by: string }
export const kindOfWay = (c: Channel): Way['kind'] => (c === 'email' ? 'email' : 'phone');
export const sameWay = (a: Pick<Way, 'kind' | 'address'>, b: Pick<Way, 'kind' | 'address'>) => a.kind === b.kind && (a.kind === 'email' ? a.address.trim().toLowerCase() === b.address.trim().toLowerCase() : digits(a.address) === digits(b.address));
export const blockedWay = (s: Studio, w: Way) => restrictionFor(s, w.kind === 'email' ? 'email' : 'text', w.address) ?? restrictionFor(s, w.kind, w.address);
/** The number to call about an enquiry: the customer's own, or the one they wrote from. Never one that is marked do not contact, also when the enquiry came another way. */
export function phoneToCall(s: Studio, row: Row): string {
  const e = row.event;
  if (!e || row.blocked) return '';
  const ways: Way[] = [...(customers(s).get(e.contactId ?? '')?.ways ?? []), ...(e.address && (e.channel === 'phone' || e.channel === 'text') ? [{ id: '', kind: 'phone' as const, address: e.address }] : [])];
  return ways.find((w) => w.kind === 'phone' && !blockedWay(s, w))?.address ?? '';
}

export interface Part { event: EventRec; closed: Archived | null }
export interface Customer { id: string; name: string; ways: Way[]; note: string; from: string; parts: Part[]; next: Part | null; last: string; lists: List[]; open: string }
export type List = 'everyone' | 'enquiry' | 'upcoming' | 'past' | 'none';
export const LISTS: [List, string][] = [['everyone', 'Everyone'], ['enquiry', 'Open enquiry'], ['upcoming', 'Upcoming job'], ['past', 'Past customers'], ['none', 'Nothing open']];

/** "6 customers", "3 with an open enquiry": how many there are, in words. `of` is all of them while somebody searches. */
export const countText = (list: List, n: number, of?: number) => {
  const all = of ?? n, words: Record<List, string> = { everyone: all === 1 ? 'customer' : 'customers', enquiry: 'with an open enquiry', upcoming: 'with a job to come', past: all === 1 ? 'past customer' : 'past customers', none: 'with nothing open' };
  return `${of === undefined ? n : `${n} of ${of}`} ${words[list]}`;
};
/** Addresses on their events, for a server that does not send `ways` yet. */
export function collect(parts: Part[], have: Way[] = []): Way[] {
  const out = [...have];
  for (const { event: e } of parts) for (const [channel, address] of [[e.channel, e.address], [e.onFile?.channel, e.onFile?.address]] as [Channel | undefined, string | null | undefined][]) if (channel && channel !== 'public' && address) { const w = { id: `${e.id}-${kindOfWay(channel)}`, kind: kindOfWay(channel), address }; if (!out.some((x) => sameWay(x, w))) out.push(w); }
  return out;
}
const dayOf = (p: Part) => p.event.day ?? '', cache = new WeakMap<Studio, Map<string, Customer>>();
export function customers(s: Studio): Map<string, Customer> {
  const was = cache.get(s); if (was) return was;
  const parts = new Map<string, Part[]>(), add = (p: Part) => { const id = p.event.contactId; if (id) parts.set(id, [...(parts.get(id) ?? []), p]); };
  for (const event of s.events) add({ event, closed: null }); for (const a of s.archive) if (a.event) add({ event: a.event, closed: a });
  const out = new Map<string, Customer>();
  for (const c of s.contacts) {
    const mine = (parts.get(c.id) ?? []).sort((a, b) => Number(!!a.closed) - Number(!!b.closed) || dayOf(b).localeCompare(dayOf(a))), live = mine.filter((p) => !p.closed), enquiry = live.filter((p) => p.event.stage !== 'booked'), booked = live.filter((p) => p.event.stage === 'booked'), upcoming = booked.filter((p) => !p.event.day || p.event.day >= TODAY), past = booked.filter((p) => p.event.day && p.event.day < TODAY);
    const ahead = live.filter((p) => dayOf(p) >= TODAY && dayOf(p)).sort((a, b) => dayOf(a).localeCompare(dayOf(b))), behind = mine.filter((p) => dayOf(p) && dayOf(p) < TODAY).sort((a, b) => dayOf(b).localeCompare(dayOf(a)));
    // On their page: what is still to come, the soonest first, then days that are not known, then the past, the newest first.
    mine.sort((a, b) => { const rank = (p: Part) => (!dayOf(p) ? 1 : dayOf(p) >= TODAY ? 0 : 2); return Number(!!a.closed) - Number(!!b.closed) || rank(a) - rank(b) || (rank(a) === 0 ? dayOf(a).localeCompare(dayOf(b)) : dayOf(b).localeCompare(dayOf(a))); });
    const next = ahead[0] ?? live[0] ?? behind[0] ?? mine[0] ?? null, owed = sums(s, live.map((p) => p.event.id)).filter((m) => m.owed > 0).map((m) => `${m.unsure ? 'up to ' : ''}${cash(m.owed, m.currency)} owed`);
    const lists: List[] = ['everyone', ...(enquiry.length ? ['enquiry' as const] : []), ...(upcoming.length ? ['upcoming' as const] : []), ...(past.length ? ['past' as const] : []), ...(!enquiry.length && !upcoming.length ? ['none' as const] : [])];
    out.set(c.id, { id: c.id, name: c.name, ways: c.ways ?? collect(mine), note: c.note ?? '', from: c.from ?? mine[0]?.event.origin ?? '', parts: mine, next, last: mine.map((p) => s.threads[p.event.id]?.at(-1)?.at ?? p.event.receivedAt).sort().at(-1) ?? c.created_at ?? '', lists, open: [...enquiry.filter((p) => p !== next).map((p) => p.event.title), ...upcoming.filter((p) => p !== next).map((p) => `${p.event.title}, booked`), ...owed].join('; ') });
  }
  cache.set(s, out); return out;
}
/** Others with the same number or email. Never because of the name. */
export function perhapsSame(s: Studio, id: string): Customer[] {
  const all = customers(s), me = all.get(id); if (!me) return [];
  return [...all.values()].filter((c) => c.id !== id && !(s.notSame ?? []).some((p) => p.includes(id) && p.includes(c.id)) && c.ways.some((w) => me.ways.some((x) => sameWay(w, x))));
}
/** A merge can be undone for 30 days. */
export const mergesOf = (s: Studio, id: string) => (s.merges ?? []).filter((m) => m.keep_id === id && daysBetween(m.at.slice(0, 10), TODAY) <= 30).sort((a, b) => b.at.localeCompare(a.at));
/** What was agreed on bookings, for each currency. For a server that does not send `money` yet. */
export function agreed(s: Studio, c: Customer): { currency: string; cents: number }[] {
  const sum = new Map<string, number>();
  for (const p of c.parts) { const m = !p.closed && s.bookings[p.event.id] ? stored(s.bookings[p.event.id].amount) : null; if (m) sum.set(m.currency, (sum.get(m.currency) ?? 0) + m.cents); }
  return [...sum].map(([currency, cents]) => ({ currency, cents }));
}
export const talkOf = (s: Studio, c: Customer): { m: Msg; event: EventRec }[] => c.parts.flatMap((p) => (s.threads[p.event.id] ?? []).map((m) => ({ m, event: p.event }))).sort((a, b) => a.m.at.localeCompare(b.m.at));

// ---- search ----
/** Capitals and accents make no difference: "gráce" finds Grace. */
export const plain = (x: string) => x.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘]/g, "'").toLowerCase();
export interface Hit { key: string; title: string; detail: string; page: 'customers' | 'record'; id: string }
export interface Found { id: string; name: string; location: string | null; phone: string | null; email: string | null; matched_service: string | null; status?: string | null }
export interface Index { group: string; rows: { text: string; numbers: string[]; hit: Hit }[] }
export function index(s: Studio, leads: Found[], kind: (code: string) => string): Index[] {
  const people = [...customers(s).values()], part = (e: EventRec) => placed(e.title, e.place, ' in '), whole = [...s.events.map((e) => ({ e, name: labelOf(s, e), closed: false })), ...s.archive.flatMap((a) => (a.event ? [{ e: a.event, name: a.name, closed: true }] : []))];
  return [
    { group: 'Customers', rows: people.map((c) => ({ text: plain([c.name, ...c.ways.filter((w) => w.kind === 'email').map((w) => w.address)].join(' ')), numbers: c.ways.filter((w) => w.kind === 'phone').map((w) => digits(w.address)), hit: { key: `c${c.id}`, title: c.name, detail: c.next ? `${c.next.event.title}, ${eventDate(c.next.event)}` : c.ways[0]?.address ?? 'No event yet', page: 'customers', id: c.id } })) },
    { group: 'Events', rows: whole.map(({ e, name, closed }) => ({ text: plain([part(e), eventDate(e), e.day ?? '', e.headline ?? '', e.ref ?? ''].join(' ')), numbers: [], hit: { key: `e${e.id}`, title: part(e), detail: `${name}, ${eventDate(e)}${closed ? ', closed' : ''}`, page: 'record', id: e.id } })) },
    { group: 'Found leads', rows: leads.filter((l) => l.status !== 'taken').map((l) => ({ text: plain([l.name, l.location, l.email].filter(Boolean).join(' ')), numbers: l.phone ? [digits(l.phone)] : [], hit: { key: `l${l.id}`, title: l.name.split(' | ')[0], detail: [l.matched_service && kind(l.matched_service), l.location].filter(Boolean).join(', '), page: 'record', id: l.id } })) },
    { group: 'Messages', rows: whole.flatMap(({ e, name }) => (s.threads[e.id] ?? []).map((m, i) => ({ text: plain(m.text), numbers: [], hit: { key: `m${e.id}-${i}`, title: m.text, detail: `${m.from === 'customer' ? name : `You to ${name}`}, ${e.title}`, page: 'record' as const, id: e.id } }))).reverse() },
  ];
}
/** Every word has to be there. Four digits or more also look inside phone numbers. A name that starts with it comes first. */
export function search(all: Index[], q: string): { group: string; hits: Hit[] }[] {
  const t = plain(q.trim()), words = t.split(/\s+/).filter(Boolean), number = /^[\d\s()+.-]+$/.test(t) ? digits(t) : ''; if (t.length < 2) return [];
  return all.map(({ group, rows }) => ({ group, hits: rows.filter((r) => words.every((w) => r.text.includes(w)) || (number.length >= 4 && r.numbers.some((n) => n.includes(number)))).sort((a, b) => Number(b.text.startsWith(t)) - Number(a.text.startsWith(t))).map((r) => r.hit) })).filter((g) => g.hits.length);
}
/** The part of a message around the words that were looked for. */
export function around(text: string, q: string) { const i = plain(text).indexOf(plain(q.trim()).split(/\s+/)[0] ?? ''), from = Math.max(0, i - 30); return `${from ? '… ' : ''}${text.slice(from, from + 110)}${from + 110 < text.length ? ' …' : ''}`; }
