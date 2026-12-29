// What deleting somebody takes along, in words.
import type { Part } from './customers.ts';
import type { Studio } from './studio.ts';

/** What the server answers, before deleting and after it. An older one has no `lines` and `facts`. */
export interface Gone { removed: { events: number; messages: number; quotes: number; lines?: number; facts?: number }; kept: { payments: number; blocks: number; lines?: number; facts?: number } }
export const some = (n: number, one: string, many = `${one}s`) => (n ? [`${n} ${n === 1 ? one : many}`] : []);
export const sayList = (x: string[]) => (x.length > 1 ? `${x.slice(0, -1).join(', ')} and ${x.at(-1)}` : x[0] ?? '');
/** After "what Agent was told about them": nothing while it is not known. The numbers are only of the person's own talks: those of colleagues are private. */
export function talkText(g: Gone | null | undefined) {
  if (g?.removed.lines === undefined) return '';
  const all = [...some(g.removed.lines, 'line in your conversation', 'lines in your conversation'), ...some(g.removed.facts ?? 0, 'thing it remembers', 'things it remembers')];
  return `: ${all.length ? sayList(all) : 'nothing from you yet'}. What colleagues told it goes too`;
}
/** What names only somebody like them, and is left as it is. */
export function staysText({ lines = 0, facts = 0 }: Partial<Gone['kept']> = {}) {
  const all = [...some(lines, 'line in your conversation', 'lines in your conversation'), ...some(facts, 'thing Wayland remembers', 'things Wayland remembers')];
  return all.length ? `${sayList(all)} ${lines + facts === 1 ? 'has only a name like theirs, and stays' : 'have only a name like theirs, and stay'}.` : '';
}
/** The record of somebody who only wrote a public post: no name, number or email, so they are no customer. */
export function nameless(s: Studio, id: string): Part | undefined {
  const event = s.events.find((e) => e.id === id); if (event) return event.contactId ? undefined : { event, closed: null };
  const closed = s.archive.find((a) => a.event?.id === id); return closed && !closed.event!.contactId ? { event: closed.event!, closed } : undefined;
}
/** A search can meet them again. Marking helps only where a number or email is not marked yet. */
export const laterText = (ways: number, blocked: number) => `A later search can find a new public post by the same person.${ways > blocked ? ' Mark them do not contact first if you never want to write to them again.' : ''}`;
