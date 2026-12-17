// Payments that people record by hand. The server works out every sum: the pages only show `money` and never add it up again.
import { formatCents } from './money.ts';
import { TODAY } from './model.ts';
import { openTasks } from './rules.ts';
import type { Studio } from './studio.ts';

export const HOW = ['Cash', 'E-transfer', 'Cheque', 'Card', 'Bank transfer', 'Other'];
export interface Payment { id: string; kind: 'payment' | 'refund'; on: string; cents: number; currency: 'CAD' | 'USD'; how: string; note: string; by: string; at: string; crossed?: { by: string; at: string; reason: string } | null }
export interface Part { id: string; what: string; cents: number; due: string }
/** In cents. `agreed` is null when it is not a booking any more. */
export interface Owing { agreed: number | null; paid: number; owed: number; late: number; late_since: string | null; over: number; currency: 'CAD' | 'USD' }
export interface MoneyExtra { payments?: Record<string, Payment[]>; plans?: Record<string, Part[]>; money?: Record<string, Owing>; /** what is left of customers who were deleted: no name, no shoot */ deletedPayments?: Pick<Payment, 'kind' | 'on' | 'cents' | 'currency' | 'how'>[] }
export interface TypedPart { what: string; amount: string; due: string }

export const cash = (cents: number, currency: string) => `${currency} ${formatCents(cents)}`;
/** A deposit was received, but nobody wrote down how much. Then less may be owed than the sum says. */
export const unsure = (s: Studio, id: string) => s.bookings[id]?.deposit === 'received' && !s.payments?.[id]?.some((p) => !p.crossed);
/** What is owed, said no more surely than it is known. */
export const owedText = (s: Studio, id: string, m: Owing, start = false) => `${unsure(s, id) ? (start ? 'Up to ' : 'up to ') : ''}${cash(m.owed, m.currency)}`;
/** How this customer paid last time. */
export function usual(s: Studio, id: string): string {
  const who = s.events.find((e) => e.id === id)?.contactId, ids = who ? [...s.events, ...s.archive.flatMap((a) => (a.event ? [a.event] : []))].filter((e) => e.contactId === who).map((e) => e.id) : [id];
  return ids.flatMap((x) => s.payments?.[x] ?? []).filter((p) => p.kind === 'payment' && !p.crossed).sort((a, b) => b.on.localeCompare(a.on) || b.at.localeCompare(a.at))[0]?.how ?? '';
}
/** Newest first. One that was crossed out stays in its place. */
export const paymentsOf = (s: Studio, id: string) => [...(s.payments?.[id] ?? [])].sort((a, b) => b.on.localeCompare(a.on) || b.at.localeCompare(a.at));
export const planOf = (s: Studio, id: string) => [...(s.plans?.[id] ?? [])].sort((a, b) => a.due.localeCompare(b.due));
/** What was paid fills the parts in the order of their dates. `missing` is what each part still waits for. */
export function filled(parts: Part[], paid: number): (Part & { missing: number })[] {
  let left = paid; return parts.map((p) => { const use = Math.min(Math.max(left, 0), p.cents); left -= use; return { ...p, missing: p.cents - use }; });
}
/** Late money for Today, the longest wait first. A reminder for a later day means that somebody has already asked. */
export const lateMoney = (s: Studio) => s.events.flatMap((e) => { const m = s.money?.[e.id]; return m && m.late > 0 && !openTasks(s, e.id).some((t) => t.purpose !== 'internal' && t.due.slice(0, 10) > TODAY) ? [{ event: e, money: m }] : []; }).sort((a, b) => (a.money.late_since ?? '').localeCompare(b.money.late_since ?? ''));
/** Paid and owed of some events, for each currency. */
export function sums(s: Studio, ids: string[]): { currency: string; paid: number; owed: number; late: number; unsure: boolean }[] {
  const out = new Map<string, { currency: string; paid: number; owed: number; late: number; unsure: boolean }>();
  for (const id of ids) { const m = s.money?.[id]; if (!m) continue; const x = out.get(m.currency) ?? { currency: m.currency, paid: 0, owed: 0, late: 0, unsure: false }; out.set(m.currency, { ...x, unsure: x.unsure || unsure(s, id), paid: x.paid + m.paid, owed: x.owed + m.owed, late: x.late + m.late }); }
  return [...out.values()].sort((a, b) => a.currency.localeCompare(b.currency));
}
/** What came in from customers who were deleted since, so the sums still match the bank. */
export function fromDeleted(s: Studio, period: Period) {
  const from = period === 'all' ? '' : TODAY.slice(0, period === 'month' ? 7 : 4), out = new Map<string, number>(); for (const p of s.deletedPayments ?? []) if (p.on.startsWith(from)) out.set(p.currency, (out.get(p.currency) ?? 0) + (p.kind === 'refund' ? -p.cents : p.cents));
  return [...out].map(([currency, cents]) => ({ currency, cents })).sort((a, b) => a.currency.localeCompare(b.currency));
}
export function withDeleted(rows: { currency: string; received: number; owed: number; late: number }[], gone: { currency: string; cents: number }[]) {
  const out = rows.map((r) => ({ ...r, received: r.received + (gone.find((g) => g.currency === r.currency)?.cents ?? 0) })); for (const g of gone) if (!out.some((r) => r.currency === g.currency)) out.push({ currency: g.currency, received: g.cents, owed: 0, late: 0 });
  return out.sort((a, b) => a.currency.localeCompare(b.currency));
}
export type Period = 'month' | 'year' | 'all';
/** What came in during this time, less refunds, by the day it was paid. Owed and late are as of now. */
export function received(s: Studio, ids: string[], period: Period) {
  const from = period === 'all' ? '' : TODAY.slice(0, period === 'month' ? 7 : 4), now = new Map(sums(s, ids).map((x) => [x.currency, { currency: x.currency, received: 0, owed: x.owed, late: x.late }]));
  for (const id of ids) for (const p of s.payments?.[id] ?? []) if (!p.crossed && p.on.startsWith(from)) { const x = now.get(p.currency) ?? { currency: p.currency, received: 0, owed: 0, late: 0 }; now.set(p.currency, { ...x, received: x.received + (p.kind === 'refund' ? -p.cents : p.cents) }); }
  return [...now.values()].sort((a, b) => a.currency.localeCompare(b.currency));
}
