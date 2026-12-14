// What the second stage adds to the studio's records. The server decides everything; here is only what the pages need to show it.
import { formatCents, readAmount, stored } from './money.ts';
import { longDate, type EventRec } from './model.ts';
import type { Studio } from './studio.ts';
import type { Merge } from './customers.ts';
import type { MoneyExtra } from './payments.ts';
import type { AfterExtra } from './after.ts';
import type { TemplateExtra } from './templates.ts';

export type Money = 'CAD' | 'USD';
export interface Package { id: string; name: string; service: string | null; includes: string[]; cents: number; currency: Money; active: boolean }
export interface QuoteLine { text: string; cents: number }
/** A full copy of what was sent. It never changes: a correction is a new version. */
export interface SentQuote { version: number; package: string | null; /* its name at that time */ lines: QuoteLine[]; cents: number; currency: Money; issued: string; expires: string; by?: string | null }
export interface Extra extends MoneyExtra, AfterExtra, TemplateExtra { packages?: Package[]; quotes?: Record<string, SentQuote[]>; merges?: Merge[]; notSame?: string[][] }

/** A line as it is typed. `from` is the package it was taken from. */
export interface Typed { text: string; amount: string; less: boolean; from?: string }
export const blankLine = (text = ''): Typed => ({ text, amount: '', less: false });

/** Amounts with a sign. A reduction reads "-100". */
export const signed = (cents: number) => `${cents < 0 ? '-' : ''}${formatCents(Math.abs(cents))}`;
/** Every quote that was sent, newest first. One from before lines were kept shows only its amount. */
export function quotesOf(s: Studio, e: Pick<EventRec, 'id' | 'quote'>): SentQuote[] {
  const all = s.quotes?.[e.id]; if (all?.length) return [...all].sort((a, b) => b.version - a.version);
  const was = e.quote && stored(e.quote.amount); return was ? [{ version: e.quote!.version, package: null, lines: [], cents: was.cents, currency: was.currency as Money, issued: e.quote!.issued, expires: e.quote!.expires }] : [];
}
/** What is included goes into the words of the line, so the quote still says it after the package changes. */
export function lineOf(p: Package): Typed {
  const all = p.includes.length ? `${p.name}: ${p.includes.join(', ')}` : p.name;
  return { text: all.length > 200 ? p.name : all, amount: formatCents(p.cents), less: false, from: p.id };
}
/** The sum of the lines. `bad` is the first line whose amount cannot be read. */
export function total(lines: Typed[]): { cents: number; bad: number; error?: string } {
  let cents = 0;
  for (const [i, l] of lines.entries()) { const a = readAmount(l.amount); if (a.error !== undefined) return { cents, bad: i, error: a.error }; cents += l.less ? -a.cents : a.cents; }
  return { cents, bad: -1 };
}
/** Plain text to paste into a message. */
export function quoteText(q: { title: string; lines: QuoteLine[]; cents: number; currency: string; expires: string; studio: string }) {
  return [`${q.title}, quote from ${q.studio}`, '', ...q.lines.map((l) => `${l.text}: ${l.cents < 0 ? '-' : ''}${q.currency} ${formatCents(Math.abs(l.cents))}`), ...(q.lines.length ? [''] : []), `Total: ${q.currency} ${signed(q.cents)}`, ...(q.expires ? [`This quote ends on ${longDate(q.expires)}, ${q.expires.slice(0, 4)}.`] : [])].join('\n');
}
