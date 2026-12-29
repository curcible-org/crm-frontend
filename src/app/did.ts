// What Wayland did by itself, for everybody in the business that is open. What is new is counted from this person's last visit on this device.
import { useEffect, useSyncExternalStore } from 'react';
import { get, said } from './api.ts';
import { useMe } from './session.ts';
import { newSince, type Did } from '../core/did.ts';

interface Seen { who: string; list: Did[] | null; fresh: Did[]; more: boolean; problem: string }
const none = (who: string): Seen => ({ who, list: null, fresh: [], more: false, problem: '' }), listeners = new Set<() => void>();
let seen = none('');
const set = (s: Seen) => { seen = s; listeners.forEach((f) => f()); };
/** `who` is the business and the person in it: what one of them saw says nothing about another. */
export async function loadDid(who: string) {
  if (seen.who !== who) set(none(who));
  try {
    const a = await get<{ entries: Did[]; more: boolean }>('/activity/app'); if (seen.who !== who) return; // another business or person is open now
    const key = `did:${who}`, newest = a.entries[0]?.id ?? '';
    // Counted from the last visit, and the same until this tab is closed. Only the id of an entry is kept on the device.
    let last = sessionStorage.getItem(key); if (last === null) { last = localStorage.getItem(key) ?? newest; sessionStorage.setItem(key, last); }
    localStorage.setItem(key, newest || last);
    set({ who, list: a.entries, fresh: newSince(a.entries, last), more: a.more, problem: '' });
  } catch (e) { if (seen.who === who) set({ ...seen, problem: said(e) }); }
}
export function useDid() {
  const me = useMe(), who = `${me.workspace.id}:${me.user.id}`;
  useEffect(() => { if (seen.who !== who) void loadDid(who); }, [who]);
  const now = useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => seen);
  return { ...(now.who === who ? now : none(who)), again: () => void loadDid(who) };
}
