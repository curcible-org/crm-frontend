// The studio's own message templates. A template only fills in words: it sends, saves and changes nothing.
import { TODAY, longDate } from './model.ts';
import type { Row } from './rules.ts';
import { cash, filled, lateMoney, planOf, unsure } from './payments.ts';
import { isDone } from './after.ts';
import { quotesOf } from './stage2.ts';
import { GAP, memberName, type Studio } from './studio.ts';

/** How a use is shown. The saved word stays, so older templates still fit. */
export const useName = (use: string) => use.replace('shoot', 'job');
export const USES = ['First answer', 'Follow-up', 'Quote', 'Payment', 'After the shoot', 'Other'] as const;
export interface Template { id: string; name: string; for: 'any' | 'email' | 'text'; use: string; subject: string; text: string }
export interface TemplateExtra { templates?: Template[] }
export const WORDS = ['first name', 'event', 'date', 'place', 'studio', 'my name', 'quote', 'quote ends', 'package', 'owed', 'due', 'due amount', 'photographer'] as const;
type Word = (typeof WORDS)[number];

const day = (d?: string | null) => (d ? `${longDate(d)}${d.slice(0, 4) === TODAY.slice(0, 4) ? '' : `, ${d.slice(0, 4)}`}` : '');
/** What is known for one customer. Nothing is invented: what is not known is left out here and becomes a gap. */
export function known(s: Studio, row: Row, studio: string, me: string): Partial<Record<Word, string>> {
  const e = row.event!, m = s.money?.[e.id], q = e.quote ? quotesOf(s, e)[0] : undefined, b = s.bookings[e.id], open = e.channel === 'public';
  const parts = m && m.owed > 0 ? filled(planOf(s, e.id), m.paid).filter((p) => p.missing) : [], next = parts[0], by = b && memberName(b.by);
  return { event: e.title.toLowerCase(), date: day(e.day), place: e.place, studio, 'my name': me, 'quote ends': day(q?.expires), due: day(next?.due), photographer: by === 'You' ? me : by,
    // `owed` is everything that is open. Next to `due` belongs only what is open for that day.
    // Anybody can read a public reply, so it never gets a name or a price.
    ...(!open && { 'first name': e.contactId ? row.who.split(' ')[0] : '', quote: q && cash(q.cents, q.currency), package: q?.package ?? '', /* Not when a deposit came in without its amount: the sum would be too high. */ owed: '', ...(m && m.owed > 0 && !unsure(s, e.id) && { owed: cash(m.owed, m.currency), 'due amount': next && cash(Math.min(m.owed, parts.filter((p) => p.due === next.due).reduce((n, p) => n + p.missing, 0)), m.currency) }) }) };
}
/** One pass over the template, so braces inside a customer's own name stay as they are. */
export const fill = (text: string, has: Partial<Record<string, string>>) => text.replace(/\{([^{}]*)\}/g, (_, w: string) => has[w.trim().toLowerCase()] || `[${w.trim()}]`);
export const hasGap = (text: string) => GAP.test(text);
/** Templates that fit how this customer is written to, the likely ones first. */
export function templatesFor(s: Studio, row: Row): Template[] {
  const e = row.event!, p = row.task?.purpose, likely = isDone(s, e.id) ? 'After the shoot' : lateMoney(s).some((x) => x.event.id === e.id) ? 'Payment' : p === 'respond' ? 'First answer' : e.stage === 'quoted' ? 'Quote' : 'Follow-up', rank = (t: Template) => (t.use === likely ? -1 : USES.indexOf(t.use as 'Other'));
  return (s.templates ?? []).filter((t) => t.for === 'any' || t.for === e.channel).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}
