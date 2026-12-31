// What Wayland did by itself, as the server's log tells it: never a name, a number or anybody's words.
export interface Did { id: string; at: string; kind: string; what: string; subject: { id: string; name: string } | null }

/** What came after the entry somebody saw last. The list has the newest first; a last one that is no longer in it means that all of it is new. */
export const newSince = (list: Did[], last: string) => { const i = list.findIndex((x) => x.id === last); return i < 0 ? list : list.slice(0, i); };
/** The keys the device keeps for one person, `did:<business>:<person>`, in every business of theirs. `today:` keys, their layout of Today, are made the same way. */
export const seenKeys = (keys: string[], person: string, kinds = ['did']) => keys.filter((k) => kinds.includes(k.split(':')[0]) && k.endsWith(`:${person}`));

// shortcut: the kind of step is read from the server's wording (what the back end passes to activity.note without a person); a reworded or new step counts as "other step" until it is added here.
const STEPS: [RegExp, string, string][] = [
  [/^wrote a draft/, 'draft written', 'drafts written'],
  [/^read an email that asks to stop/, 'request to stop handled', 'requests to stop handled'],
  [/^read an answer/, 'email read', 'emails read'],
  [/^sent a confirmation/, 'confirmation sent', 'confirmations sent'],
  [/^sent a follow-up/, 'follow-up sent', 'follow-ups sent'],
  [/^ran a saved search/, 'search run', 'searches run'],
  [/from the website form$/, 'website enquiry added', 'website enquiries added'],
  [/^/, 'other step', 'other steps'],
];
/** How many steps of each kind, in the order above, without the kinds that did not happen. */
export function tally(list: Did[]) {
  const n = STEPS.map(() => 0); for (const x of list) n[STEPS.findIndex(([r]) => r.test(x.what))]++;
  return STEPS.flatMap(([, one, many], i) => (n[i] ? [{ n: n[i], one, many }] : []));
}
/** "2 drafts written, 3 emails read and 1 search run". Nothing for an empty list. */
export function inShort(list: Did[]) {
  const parts = tally(list).map((t) => `${t.n} ${t.n === 1 ? t.one : t.many}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0] ?? '';
}

/** Every step in one month (YYYY-MM) of the studio's calendar, read a page at a time from the newest.
 *  shortcut: it stops after 10 pages (500 steps) and then says `more`; count on the server when a business passes that in a month. */
export async function stepsIn(month: string, monthOf: (at: string) => string, read: (before: string) => Promise<{ entries: Did[]; more: boolean }>) {
  const list: Did[] = []; let before = '', more = true;
  for (let page = 0; more && page < 10; page++) {
    const a = await read(before), last = a.entries.at(-1);
    list.push(...a.entries.filter((x) => monthOf(x.at) === month));
    more = a.more && !!last && monthOf(last.at) >= month; before = last?.id ?? '';
  }
  return { list, more };
}
