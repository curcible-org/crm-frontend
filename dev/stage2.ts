// The second stage on the practice server. The real rules are in Python; these follow PHASE2.md closely enough to try the pages.
import { formatCents, isCurrency, readAmount } from '../src/core/money.ts';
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
};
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
