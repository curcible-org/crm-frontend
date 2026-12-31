// Who is signed in, and in which studio. It lives outside React so a request can end the session from anywhere.
import { useSyncExternalStore } from 'react';
import { seenKeys } from '../core/did.ts';
import type { Profile } from '../core/setup.ts';
import { setStudio, setTrade } from '../core/model.ts';
import { openFound } from './found.ts';
import { setCountry } from './distance.ts';
import { openChat } from './leadchat.ts';
import type { Place } from '../core/places.ts';
import { ApiError, get, onRefused, onSignedOut, post, setWorkspace } from './api.ts';

export type Role = 'owner' | 'member';
/** The least a studio works for. One for each currency and way of paying. */
export interface Lowest { currency: 'CAD' | 'USD'; per: 'job' | 'hour' | 'day'; cents: number }
export interface Workspace { id: string; name: string; role: Role; timezone: string; country: 'CA' | 'US'; currency: 'CAD' | 'USD'; /** false: the server has the assistant and searches off */ assistant?: boolean; /** what they do, such as photographer */ trade?: string; services?: string[]; service_areas?: Place[]; portfolio_url?: string | null; lowest?: Lowest[]; /** it is being deleted: until this moment an owner can keep it */ deleted_on?: string | null; /** when the place, the kinds of work or the website last changed */ search_changed_at?: string | null; /** false: the owner has not set the business up with Wayland yet */ onboarded?: boolean; /** who they want to reach, said while setting up */ target_clients?: string[]; /** what else Wayland learnt in that talk, approved by the owner */ profile?: Profile }
/** The studio of somebody who is in no other, while an owner can still bring it back. */
export interface Deleted { said: string; name?: string; deleted_on?: string; owners?: string[] }
export interface Me { /** runs the service: sees what no customer needs. Missing for everybody else */ operator?: boolean; /** somebody asked them to be an owner of the open business too */ offer?: string | null; user: { id: string; name: string; email: string }; workspace: Workspace; workspaces: { id: string; name: string; role: Role; deleted_on?: string | null }[] }
interface Session { status: 'loading' | 'out' | 'in' | 'offline' | 'none'; me: Me | null; ended: boolean; left: string; deleted?: Deleted | null } // ended: it stopped while somebody was working. none: signed in, but in no studio. left: why another studio is open now

let session: Session = { status: 'loading', me: null, ended: false, left: '' };
const listeners = new Set<() => void>();
const set = (s: Partial<Session>) => { session = { ...session, ...s }; listeners.forEach((f) => f()); };
export const useSession = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => session);
export const useMe = () => useSession().me!;
/** Whether the assistant and searches are on. Both need Claude, so one setting on the server hides them. */
export const useAgent = () => useSession().me?.workspace.assistant !== false;
/** Everything kept for one person in one studio starts with this, so another studio never sees it. */
export const spaceOf = (me: Me) => `${me.user.id}:${me.workspace.id}`;
export const space = () => (session.me ? spaceOf(session.me) : '');

// What was typed stays while the page is open, also when the session ends and the same person signs in again.
const typed = new Map<string, Map<string, unknown>>();
export const keptFor = (where: string) => { if (!typed.has(where)) typed.set(where, new Map()); return typed.get(where)!; };

const tabs = typeof BroadcastChannel === 'undefined' || typeof window === 'undefined' ? null : new BroadcastChannel('crm-session');
const tell = () => tabs?.postMessage('changed');
export const enter = (me: Me) => { setWorkspace(me.workspace.id); setStudio(me.workspace.name); setTrade(me.workspace.trade); setCountry(me.workspace.country); openFound(spaceOf(me)); openChat(spaceOf(me)); set({ status: 'in', me, ended: false }); };
export async function loadMe() {
  try { enter(await get<Me>('/me')); }
  catch (e) { if (e instanceof ApiError && e.status === 401) set({ status: 'out', me: null }); else if (e instanceof ApiError && e.status === 403) { openFound(''); openChat(''); set({ status: 'none', me: null, deleted: e.code === 'studio_deleted' ? { ...e.more, said: e.message } : null }); } else if (session.status !== 'in') set({ status: 'offline' }); }
}
/** After signing in, or joining a studio. */
export const signedIn = async () => { set({ left: '' }); await loadMe(); tell(); };
/** What has to happen on this device first. Set by the page, so that this file needs no browser. */
let leaving = async () => {};
export const beforeLeaving = (f: () => Promise<void>) => { leaving = f; };
/** The device forgets which step of the app this person saw last. It names no customer, but it says who used which business here. */
const forgetSeen = (person?: string, kinds?: string[]) => { if (person) for (const s of [localStorage, sessionStorage]) for (const k of seenKeys(Object.keys(s), person, kinds)) s.removeItem(k); };
/** Nothing that somebody typed stays for the next person on this computer. */
const forget = (person?: string, kinds?: string[]) => { typed.clear(); forgetSeen(person, kinds); if (typeof sessionStorage !== 'undefined') for (const k of Object.keys(sessionStorage)) if (k.startsWith('setup:')) sessionStorage.removeItem(k); openFound(''); openChat(''); };
export async function signOut() {
  const was = space() || session.status === 'none', person = session.me?.user.id;
  await leaving();
  await post('/auth/sign-out');
  forget(person);
  if (was) set({ status: 'out', me: null, ended: false, left: '' });
  tell();
}
/** The studio was closed, or opened again. Every tab asks what is open now. */
export const studioChanged = async () => { await loadMe(); tell(); };
/** The account is gone. Nothing of this person stays in the page. */
export function accountGone() { forget(session.me?.user.id, ['did', 'today']); set({ status: 'out', me: null, ended: false, left: 'Your account was deleted.' }); tell(); }
export async function switchTo(id: string) { const me = await post<Me>('/workspace/switch', { id }); typed.clear(); location.hash = '#/'; enter(me); tell(); }
export const changeWorkspace = (workspace: Workspace) => enter({ ...session.me!, workspace, workspaces: session.me!.workspaces.map((w) => (w.id === workspace.id ? { ...w, name: workspace.name } : w)) });
onSignedOut(() => { if (session.status === 'in') set({ status: 'out', me: null, ended: true }); });
/** The server has another studio open: this person was removed from the old one, or changed studio in another tab. */
let asking = false;
onRefused(() => {
  if (asking || session.status !== 'in') return;
  asking = true; const old = session.me!.workspace;
  void loadMe().finally(() => { asking = false; if (session.me && session.me.workspace.id !== old.id) {
    const still = session.me.workspaces.some((x) => x.id === old.id); if (!still) typed.delete(`${session.me.user.id}:${old.id}`);
    location.hash = '#/'; set({ left: still ? `You changed business in another tab. Nothing was saved in ${old.name} just now.` : `You can no longer open ${old.name}.` });
  } });
});
export const sawLeft = () => set({ left: '' });
// The cookie is shared by every tab. Another tab that changed studio must not leave this one saving into the wrong one.
// Signed out there is signed out here: nothing that was typed stays.
if (tabs) tabs.onmessage = () => { const person = session.me?.user.id; void loadMe().then(() => { if (session.status === 'out') forget(person); }); };
/** The time zones a studio can choose, and the one this computer is in. */
export const ZONES = (Intl.supportedValuesOf?.('timeZone') ?? []).filter((z) => /^(America|Pacific\/Honolulu)/.test(z));
export const hereZone = () => { const z = Intl.DateTimeFormat().resolvedOptions().timeZone; return ZONES.includes(z) ? z : 'America/Toronto'; };
/** A moment with its time zone becomes the studio's own clock, like the times in the records. */
export const studioTime = (at: string, zone = session.me?.workspace.timezone) => (/(Z|[+-]\d\d:?\d\d)$/.test(at) ? new Date(at).toLocaleString('sv-SE', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(' ', 'T') : at);
/** A moment from the server, as the clock in the studio shows it. */
export const whenAt = (iso: string) => new Date(iso).toLocaleString('en-CA', { timeZone: session.me?.workspace.timezone, month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\./g, '');
