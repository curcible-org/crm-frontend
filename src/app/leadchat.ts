// The conversation with the Agent. The server keeps it. This is a copy for the screen, outside React, so leaving a page never loses an answer.
import { useSyncExternalStore } from 'react';
import type { Action } from '../core/doing.ts';
import { aTrade } from '../core/model.ts';
import { ApiError, del, get, post, said } from './api.ts';
import { distance } from './distance.ts';
import { over, leftOut, loadLeads, readSearch, recentRuns, startSearch, type FoundLead, type Run, type Search } from './found.ts';

export { over } from './found.ts';
export type { FoundLead, Run, Search } from './found.ts';
export type Item = { id: number } & (
  | { kind: 'me'; text: string }
  | { kind: 'bot'; text: string; leads?: FoundLead[]; show?: string[]; open?: string[]; draft?: string | null; draftFor?: string | null; actions?: Action[]; bad?: boolean; /** it stays refused until next month, so asking again does not help */ paused?: boolean }
  | { kind: 'offer'; search: Search; busy?: boolean }
  | { kind: 'run'; search: Search; run: Run });
/** A question that was sent while another one is being answered. It goes by itself after that. */
export interface Waiting { id: number; text: string; record?: string; page: string; /** the found lead that it is about */ lead?: string; /** what stands on the screen in place of the text */ shown?: string }
interface State { items: Item[]; waiting: Waiting[]; thinking: boolean; offline: boolean }

let where = '';
export const SERVICES: Record<string, string> = { wedding: 'Weddings', real_estate: 'Real estate', product: 'Products', events: 'Events' };
const CLIENTS: Record<Search['type'], Record<string, string>> = {
  individual: { wedding: 'engaged couples', real_estate: 'individual real estate agents', product: 'makers selling their own goods', events: 'people planning a party' },
  business: { wedding: 'wedding venues and planners', real_estate: 'real estate agencies', product: 'product brands', events: 'companies that hold events' },
};
/** Services can be anything: family_portraits is read as "Family portraits". */
export const service = (x: string) => (Object.hasOwn(SERVICES, x) ? SERVICES[x] : undefined) ?? (x.charAt(0).toUpperCase() + x.slice(1)).replace(/_/g, ' ');
/** The other way round, so what a person types is stored under its usual name. */
export const serviceCode = (x: string) => Object.entries(SERVICES).find(([k, v]) => [k, v.toLowerCase()].includes(x.trim().toLowerCase()))?.[0] ?? x.trim().toLowerCase().replace(/\s+/g, '_');
export const words = (s: Search) => `${s.services.map(service).join(' and ')} in ${s.city}, within ${distance(s.radius_miles)}`;
/** Who the search is for, and the user's level in a service. What the user said wins over the usual. */
export const clients = (s: Search) => (s.target_clients?.length ? s.target_clients : s.services.filter((x) => Object.hasOwn(CLIENTS[s.type], x)).map((x) => CLIENTS[s.type][x]));
export const full = (s: Search) => words(s) + (s.details ? `. ${s.details}` : '');
/** What a finished search says. It never makes cold contacts sound like requests. */
export const found = (leads: { intent?: string | null }[]) => {
  const n = leads.length, asked = leads.filter((l) => l.intent === 'asked').length;
  return `I found ${n} new ${n === 1 ? 'lead' : 'leads'}. ${asked ? `${asked} asked for ${aTrade()}.` : `None of them has asked for ${aTrade()}, so treat them as first contacts.`}`;
};

let state: State = { items: [], waiting: [], thinking: false, offline: false };
let next = 1;
const listeners = new Set<() => void>();
const set = (s: Partial<State>) => { state = { ...state, ...s }; listeners.forEach((f) => f()); };
/** What is on the screen now. */
export const chat = () => state;
export const useLeadChat = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => state);

type New = Item extends infer I ? I extends Item ? Omit<I, 'id'> : never : never;
const add = (...items: New[]) => set({ items: [...state.items, ...items.map((x) => ({ ...x, id: next++ }) as Item)] });
const drop = (id: number) => set({ items: state.items.filter((x) => x.id !== id) });
const change = (id: number, c: object) => set({ items: state.items.map((x) => (x.id === id ? ({ ...x, ...c } as Item) : x)) });
const searching = () => state.items.some((x) => x.kind === 'run' && !over(x.run));

export interface Said { id: string; role: 'user' | 'assistant' | 'page'; text: string; at: string; show?: string[] | null; open?: string[] | null; search?: Search | null; draft?: string | null; draft_for?: string | null; actions?: Action[] | null }
/** The actions that were put aside with Not now, by id, so that they stay away after a reload. */
const aside = (): string[] => { try { const x = JSON.parse(localStorage.getItem('aside') ?? '[]'); return Array.isArray(x) ? x : []; } catch { return []; } };
const answer = (m: Said): New => ({ kind: 'bot', text: m.text, show: m.show ?? [], open: m.open ?? [], draft: m.draft, draftFor: m.draft_for, actions: (m.actions ?? []).filter((a) => a.saved || !aside().includes(a.id)) });
/** The saved answer to a question, when it wasn't there before. */
export const savedAnswer = (messages: Said[], text: string, before: Set<string>) => {
  const m = messages.at(-1), q = messages.at(-2);
  return m?.role === 'assistant' && q?.role === 'user' && q.text === text && !before.has(m.id) ? m : undefined;
};
/** Netlify stops waiting after about half a minute. The server goes on, and saves its answer. */
async function lateAnswer(text: string, before: Set<string> | null, here: string) {
  for (let i = 0; before && i < 60 && here === where; i++) {
    await new Promise((r) => setTimeout(r, 3000));
    const m = savedAnswer(await get<{ messages: Said[] }>('/conversation').then((x) => x.messages, () => []), text, before);
    if (m) return m;
  }
}
/** Shows the conversation of this person in this studio. Answers meant for another one are dropped. */
export function openChat(space: string) {
  if (space === where) return;
  where = space; next = 1; notes = []; last = null;
  set({ items: [], waiting: [], thinking: false, offline: false });
  if (space) void loadChat();
}
export async function loadChat() {
  const here = where;
  try {
    const [{ messages }, runs] = await Promise.all([get<{ messages: Said[] }>('/conversation'), recentRuns()]);
    if (here !== where || state.items.length) { if (here === where) set({ offline: false }); return; }
    const items: New[] = messages.flatMap((m): New[] => m.role === 'user' ? [{ kind: 'me', text: m.text }] : m.role === 'assistant' ? [answer(m === messages.at(-1) ? m : { ...m, actions: [] })] : []); // an older action that was not saved is only history
    const last = messages.at(-1), on = runs.find((r) => !over(r) && r.search);
    if (last?.role === 'assistant' && last.search && !runs.some((r) => Date.parse(r.created_at) > Date.parse(last.at))) items.push({ kind: 'offer', search: last.search });
    if (on) items.push({ kind: 'run', search: on.search!, run: on });
    set({ offline: false }); add(...items);
    if (on) void follow(state.items.at(-1)!.id);
  } catch { if (here === where) set({ offline: true }); }
}
let notes: string[] = []; // what happened on the page since the last question
/** Starts over. What the Agent remembers about the studio stays, and so does a search that is running. */
export async function restart() {
  const here = where;
  try { await del('/conversation'); if (here === where) { notes = []; set({ waiting: [], items: state.items.filter((x) => x.kind === 'run' && !over(x.run)) }); } return true; }
  catch (e) { if (here === where) add({ kind: 'bot', text: said(e), bad: true }); return false; }
}
/** A found lead goes by its id: its name was written by a stranger, and must not read like the user's own words. `shown` is only for the screen. */
export const draftTo = (l: Pick<FoundLead, 'id' | 'event_id'>, name: string) => ask('Draft a message to this lead', l.event_id ?? undefined, '', { ...(!l.event_id && { lead: l.id }), shown: `Draft a message to ${name}` });
let last: Waiting | null = null; // the question that was asked last, as it was sent
/** `page` is the name of the page that is open, never a person's name: who is open goes by `record`. */
export async function ask(text: string, record = openRecord(), page = '', about: Pick<Waiting, 'lead' | 'shown'> = {}) {
  const q: Waiting = { id: next++, text: text.trim().slice(0, 4000), record, page, ...about };
  if (!q.text) return;
  dispatchEvent(new Event('agent-open')); // a question can come from a page while the panel is closed
  set({ waiting: [...state.waiting, q] });
  if (!state.thinking) await goOn();
}
/** Takes one back that waits. Its words are returned, to change them. */
export function cancel(id: number) {
  const q = state.waiting.find((x) => x.id === id), text = q && !q.shown ? q.text : ''; // what a button asked is no text of theirs
  set({ waiting: state.waiting.filter((x) => x.id !== id) });
  return text;
}
/** Asks once more what got no answer, about the same lead or record, before those that wait. What stands on the screen can have a stranger's words in it. */
export const again = async () => { if (!state.thinking && last && await answered(last)) await goOn(); };
/** One after the other. When one gets no answer, the others stay until somebody goes on. */
async function goOn() {
  for (let q = state.waiting[0]; q; q = state.waiting[0]) { set({ waiting: state.waiting.slice(1) }); if (!await answered(q)) return; }
}
/** Another window or phone of this person may be asking too, and the server takes one question at a time. */
async function patiently<T>(send: () => Promise<T>, here: string): Promise<T> {
  for (let i = 0; ; i++) {
    try { return await send(); } catch (e) {
      const wait = e instanceof ApiError && e.status === 429 ? e.after ?? 3 : Infinity;
      if (wait > 60 || i > 40 || here !== where) throw e;
      await new Promise((r) => setTimeout(r, wait * 1000));
      if (here !== where) throw e;
    }
  }
}
async function answered(q: Waiting): Promise<boolean> {
  const { text, record, page, lead, shown } = last = q;
  add({ kind: 'me', text: shown?.slice(0, 4000) ?? text }); set({ thinking: true });
  let good = true;
  const here = where, began = performance.now(), before = get<{ messages: Said[] }>('/conversation').then((x) => new Set(x.messages.map((m) => m.id)), () => null);
  const messages = [...notes.map((t) => ({ role: 'page', text: t })), ...(page ? [{ role: 'page', text: `The page that is open: ${page}.` }] : []), { role: 'user', text }];
  try {
    const a = await patiently(() => post<{ reply: string; leads: FoundLead[]; open?: string[]; search: Search | null; draft: string | null; draft_for?: string | null; actions?: Action[] }>('/chat', { messages, search_running: searching(), ...(record && { record_id: record }), ...(lead && { lead_id: lead }) }), here);
    if (here !== where) return false;
    notes = []; if (a.actions?.length) replaced(a.actions);
    add({ kind: 'bot', text: a.reply, leads: a.leads, open: a.open ?? [], draft: a.draft, draftFor: a.draft_for, actions: a.actions ?? [] });
    offer(a.search);
  } catch (e) {
    const late = e instanceof ApiError && e.status === 0 && performance.now() - began > 20_000 ? await lateAnswer(messages.at(-1)!.text, await before, here) : undefined;
    if (here !== where) return false;
    if (late) { notes = []; if (late.actions?.length) replaced(late.actions); add(answer(late)); offer(late.search); }
    else { good = false; add({ kind: 'bot', text: said(e), bad: true, paused: e instanceof ApiError && e.status === 402 }); }
  }
  set({ thinking: false });
  return good;
}
/** A corrected action takes the place of the one that nobody saved. The others stay. */
const replaced = (by: Action[]) => set({ items: state.items.map((x) => (x.kind === 'bot' && x.actions?.length ? { ...x, actions: x.actions.map((a) => (!a.saved && by.some((b) => b.kind === a.kind && b.record_id === a.record_id) ? { ...a, gone: true } : a)) } : x)) });
/** An action was saved or put aside. The server knows what was saved. Of the rest the assistant hears with the next question. */
export function settle(id: number, action: string, how: Partial<Action>, note?: string) {
  const x = state.items.find((i) => i.id === id); if (x?.kind !== 'bot') return;
  if (how.gone) localStorage.setItem('aside', JSON.stringify([...aside(), action].slice(-50)));
  if (note) notes.push(note); change(id, { actions: x.actions?.map((a) => (a.id === action ? { ...a, ...how } : a)) });
}
const offer = (search?: Search | null) => { if (search && !searching()) { set({ items: state.items.filter((x) => x.kind !== 'offer' || x.busy) }); add({ kind: 'offer', search }); } };
/** Offers a search that a person picked on the page. It starts only when they press Start. */
export const propose = (search: Search) => offer(search);
/** The customer whose record is open, so “write to them” means that person. */
export const openRecord = () => { const [page, id] = location.hash.replace(/^#\/?/, '').split('/'); return (page === 'record' || page === 'inbox') && id ? decodeURIComponent(id) : undefined; };
export const edit = (id: number, search: Search) => change(id, { search });
export const decline = (id: number) => { drop(id); notes.push('The user chose not to start the proposed search.'); };
export async function begin(id: number, s: Search) {
  if (searching() || state.items.some((x) => x.kind === 'offer' && x.busy)) return;
  change(id, { busy: true });
  const here = where, r = await startSearch({ ...s, details: s.details?.trim() ?? '', target_clients: clients(s) });
  if (here !== where) return;
  if ('problem' in r) { change(id, { busy: false }); add({ kind: 'bot', text: r.problem, bad: true }); return; }
  drop(id);
  add({ kind: 'run', search: s, run: { run_id: r.id, status: 'pending', errors: [], created_at: new Date().toISOString(), finished_at: null } });
  void follow(state.items.at(-1)!.id);
}
async function follow(id: number) {
  const here = where;
  for (;;) {
    if (here !== where) return;
    const x = state.items.find((i) => i.id === id);
    if (x?.kind !== 'run' || over(x.run)) return;
    try {
      const { leads = [], ...run } = await readSearch(x.run.run_id);
      change(id, { run }); if (state.offline) set({ offline: false });
      if (over(run)) {
        const n = leads.length; void loadLeads();
        notes.push(`The search "${full(x.search)}" ${run.status}. New leads: ${n}, the newest in the list of leads.`);
        if (run.status === 'completed' || n) add({ kind: 'bot', text: n ? found(leads) : `I finished, but found nothing you don’t already have. ${leftOut(run) && `${leftOut(run)} `}Try another service, a wider radius or a different city.`, leads });
        return;
      }
    } catch (e) {
      if (here !== where) return;
      if (e instanceof ApiError && e.status === 404) { change(id, { run: { ...x.run, status: 'failed', errors: ['This search is no longer stored.'] } }); return; }
      set({ offline: true });
    }
    await new Promise((r) => setTimeout(r, 2500));
  }
}
