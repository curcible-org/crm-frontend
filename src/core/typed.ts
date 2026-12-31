// What something typed means: a value in a field that cannot be right, and a key pressed outside any field.
import { TODAY, longDate } from './model.ts';

/** What cannot be right about something typed, in the app's words. An empty box says nothing: what is missing is for the save to say. */
export function wrong(el: { value: string; type: string; min?: string; max?: string; validity?: Partial<ValidityState> }): string {
  const v = el.validity, day = el.type === 'date' || el.type === 'datetime-local';
  if (!v || v.valid || (!el.value?.trim() && !v.badInput)) return '';
  if (v.badInput) return day ? 'This is not a whole date.' : 'Type a number.';
  if (v.typeMismatch) return el.type === 'email' ? 'This is not a whole email address.' : el.type === 'url' ? 'This is not a whole web address. Start it with https://' : '';
  if (v.rangeOverflow && el.max) return day ? (el.max.slice(0, 10) === TODAY ? 'This is in the future.' : `Choose ${longDate(el.max.slice(0, 10))} or earlier.`) : `At most ${el.max}.`;
  if (v.rangeUnderflow && el.min) return day ? (el.min.slice(0, 10) === TODAY ? 'This is in the past.' : `Choose ${longDate(el.min.slice(0, 10))} or later.`) : `At least ${el.min}.`;
  if (v.stepMismatch) return 'Type a whole number.';
  return '';
}

/** The pages a key leads to after G: the key, the page, its name. */
export const GO: [string, string, string][] = [['t', 'today', 'Today'], ['i', 'inbox', 'Inbox'], ['p', 'leads', 'People'], ['c', 'calendar', 'Calendar'], ['f', 'finder', 'Find customers'], ['r', 'reports', 'Reports'], ['s', 'settings', 'Settings']];
export type Key = { go: string } | 'wait' | 'find' | 'help' | 'new' | 'next' | 'prev' | 'remind' | 'ask' | null;
/** What a key means. `after` is the key before it, when that was G. */
export const keyOf = (key: string, after = ''): Key => {
  const k = key.length === 1 ? key.toLowerCase() : key, page = GO.find(([x]) => x === k);
  if (after === 'g') return page ? { go: page[1] } : null;
  return k === 'g' ? 'wait' : k === '/' ? 'find' : key === '?' ? 'help' : k === 'n' ? 'new' : k === 'j' ? 'next' : k === 'k' ? 'prev' : k === 'r' ? 'remind' : k === 'w' ? 'ask' : null;
};
