// How many shoots a day can take. Every number here is an assumption to be approved, see docs/OPEN-DECISIONS.md.
import type { EventRec } from './model.ts';

interface Own { limit: number; why: string; from?: 'booking'; was?: Own }  // was: the number somebody set before a place was added for one extra shoot
export interface Capacity {
  usual: number;                                       // shoots a normal day takes
  most: number;                                        // the ceiling no single booking can pass
  days: Record<string, Own>; // days that differ, 0 means closed. 'booking' marks a place added for one extra shoot
}
export const ASSUMED: Capacity = { usual: 1, most: 2, days: {} };

export interface Room { day: string; limit: number; booked: EventRec[]; left: number; state: 'open' | 'full' | 'over' | 'closed'; mayAdd: boolean; why?: string }

/** Every day an event takes, in order. A wedding can need the day before as well. */
export const daysOf = (s: { moreDays?: Record<string, string[]> }, e: EventRec): string[] => [...new Set([...(e.day ? [e.day] : []), ...(s.moreDays?.[e.id] ?? [])])].sort();

/** Counts the bookings that exist now, on every day each one takes. Enquiries and quotes do not use a place. */
export function roomOn(s: { events: EventRec[]; capacity: Capacity; moreDays?: Record<string, string[]> }, day: string, except = ''): Room {
  const own = s.capacity.days[day], limit = Math.min(own?.limit ?? s.capacity.usual, s.capacity.most);
  const booked = s.events.filter((e) => e.stage === 'booked' && e.id !== except && daysOf(s, e).includes(day)), n = booked.length;
  return { day, limit, booked, left: Math.max(0, limit - n), state: n > limit ? 'over' : own?.limit === 0 ? 'closed' : n === limit ? 'full' : 'open', mayAdd: own?.limit !== 0 && n >= limit && n < s.capacity.most, why: own?.why };
}

/** One more shoot than the day takes. It names the exact number it allows and the exact bookings it was answered about, so it can never be used for the next one, or beside somebody else. */
export interface Extra { limit: number; why: string; beside: string[] }

/** Why a booking cannot go on this day, or null when it can. Run against the latest records at the moment of saving. */
export function refuse(room: Room, most: number, names: string[], extra?: Extra): { field: 'room' | 'extra'; text: string } | null {
  const who = names.join(' and '), n = room.booked.length;
  if (room.limit === 0) return { field: 'room', text: `The studio is closed on this day: ${room.why}. Open the day in Settings first.` };
  if (room.left > 0) return null;
  if (!room.mayAdd) return { field: 'room', text: `This day is full. ${who} ${n === 1 ? 'is' : 'are'} booked, and ${most} is the most you allow on one day.` };
  if (!extra) return { field: 'room', text: `This day is full. ${who} ${n === 1 ? 'is' : 'are'} already booked.` };
  if (extra.limit !== n + 1 || [...(extra.beside ?? [])].sort().join() !== room.booked.map((e) => e.id).sort().join()) return { field: 'room', text: `The bookings on this day have changed. It now has ${n}. Look again before you book.` };
  if (!extra.why.trim()) return { field: 'extra', text: 'Say how both shoots will be covered.' };
  return null;
}
/** When a booking leaves a day, the extra place that was opened for a second shoot closes again, so the next booking is asked the same question. */
export function closeExtra(s: { events: EventRec[]; capacity: Capacity; moreDays?: Record<string, string[]> }, day: string) {
  const own = s.capacity.days[day], n = roomOn(s, day).booked.length, before = own?.was;
  if (own?.from !== 'booking' || n >= own.limit) return;
  if (n > (before?.limit ?? s.capacity.usual)) own.limit = n; else if (before) s.capacity.days[day] = before; else delete s.capacity.days[day];
}
/** Checks a change made in Settings. */
export function capacityProblem(c: Capacity): Record<string, string> {
  const whole = (n: number) => Number.isInteger(n) && n >= 0, e: Record<string, string> = {};
  if (!whole(c.most) || c.most < 1 || c.most > 9) e.most = 'Enter a number from 1 to 9.';
  if (!whole(c.usual) || c.usual < 1) e.usual = 'Enter 1 or more. To close a day, add it below.';
  else if (!e.most && c.usual > c.most) e.usual = 'A usual day cannot take more than the most you allow.';
  return e;
}
