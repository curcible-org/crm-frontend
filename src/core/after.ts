// After the shoot: a shoot is marked as done, and then the studio's own list is worked through. The server works out what is due.
import { TODAY, type EventRec } from './model.ts';
import { daysOf } from './capacity.ts';
import { promises, rowFor, type Due, type Studio } from './studio.ts';

/** One line of the studio's own list. The `money` one is done by itself when nothing is owed. */
export interface Item { id: string; text: string; days: number; money?: boolean }
export interface Step { id: string; text: string; due: string; money?: boolean; done?: { at: string; by: string } | null }
/** Something that is due because of a shoot. `stepId` is "done?" when nobody has said yet that the shoot happened. */
export interface ToDo { eventId: string; stepId: string; text: string; on: string; late: boolean }
export interface AfterExtra { checklist?: Item[]; steps?: Record<string, Step[]>; due?: ToDo[] }
export const ASK = 'done?';

export const lastDay = (s: Studio, e: EventRec) => daysOf(s, e).at(-1) ?? null;
export const isDone = (s: Studio, id: string) => !!s.bookings[id]?.done;
export const stepsOf = (s: Studio, id: string) => [...(s.steps?.[id] ?? [])].sort((a, b) => a.due.localeCompare(b.due));
export const ticked = (s: Studio, id: string, x: Step) => (x.money ? !s.money?.[id]?.owed : !!x.done);
/** Upcoming until somebody says that it happened. Once the last day is over it waits for that answer under "After the shoot". */
export function partOf(s: Studio, e: EventRec): 'next' | 'after' | 'finished' {
  if (!isDone(s, e.id)) { const d = lastDay(s, e); return !d || d >= TODAY ? 'next' : 'after'; }
  return stepsOf(s, e.id).every((x) => ticked(s, e.id, x)) ? 'finished' : 'after';
}
/** A shoot can be marked as done from its last day on. */
export const canBeDone = (s: Studio, e: EventRec) => { const d = lastDay(s, e); return e.stage === 'booked' && !isDone(s, e.id) && !!d && d <= TODAY; };
export const dueNow = (s: Studio) => (s.due ?? []).filter((d) => d.on <= TODAY).sort((a, b) => a.on.localeCompare(b.on));
/** Promises to customers and steps after a shoot, in one order. */
export const allDue = (s: Studio): (Due & { step?: string })[] => [...promises(s), ...(s.due ?? []).flatMap((d) => { const row = rowFor(s, d.eventId); return row ? [{ kind: 'shoot' as const, id: `${d.eventId}:${d.stepId}`, day: d.on, time: '', sort: `${d.on}99`, row, why: d.text, late: d.late, step: d.stepId }] : []; })].sort((a, b) => a.sort.localeCompare(b.sort));
