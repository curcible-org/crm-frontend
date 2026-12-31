// When a person is busy by their own calendar. The server gives [from, to] in the studio's own time, and nothing else about an entry.
import { addDays } from './model.ts';
import { clock } from './studio.ts';

export type Busy = [from: string, to: string];
/** What one day holds of it, in words: '' when nothing, 'all day', or '9:00 AM to 10:30 AM and from 4:00 PM'. */
export function busyOn(busy: Busy[], day: string): string {
  const start = `${day}T00:00`, end = `${addDays(day, 1)}T00:00`, parts = busy.filter(([a, b]) => a < end && b > start).map(([a, b]) => [a < start ? start : a, b > end ? end : b]);
  if (parts.some(([a, b]) => a === start && b === end)) return 'all day';
  const words = parts.map(([a, b]) => (a === start ? `until ${clock(b)}` : b === end ? `from ${clock(a)}` : `${clock(a)} to ${clock(b)}`));
  return words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0] ?? '';
}
