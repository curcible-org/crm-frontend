// What words for a customer were written against. A copy is good only while this stays the same.
import { restrictionFor } from '../core/rules.ts';
import { rowFor, type Studio } from '../core/studio.ts';

/** Who the words go to and how, and what was last heard. Null when this customer may not be written to, or is gone. */
export function contactBasis(s: Studio, id: string): string | null {
  const row = rowFor(s, id), e = row?.event; if (!row || !e || row.blocked) return null;
  return JSON.stringify([e.channel, e.address, row.who, e.stage, row.task?.id ?? null, (s.threads[e.id] ?? []).filter((m) => m.from === 'customer').length]);
}
/** A quote can always be read. It is copied only for somebody who may be written to, and nobody unknown. */
export function quoteBarred(s: Studio, id: string): boolean {
  const e = s.events.find((x) => x.id === id) ?? s.archive.find((a) => a.event?.id === id)?.event;
  return !e || !!restrictionFor(s, e.channel, e.address);
}
