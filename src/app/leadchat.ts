// Talks to our backend and keeps the conversation. It lives outside React, so leaving the page never loses an answer or a search.
import { useSyncExternalStore } from 'react';

export interface FoundLead { id: string; name: string; score: number; reason: string | null; matched_service: string | null; source: string; source_ref: string; location: string | null; phone: string | null; email: string | null; website: string | null; social_url: string | null; intent?: 'asked' | 'likely' | 'cold' | null; proof?: string | null; created_at?: string; status?: string }
export interface Search { type: 'individual' | 'business'; city: string; radius_miles: number; min_budget_usd: number; services: string[]; details?: string; target_clients?: string[]; experience_level?: string | null; portfolio_url?: string | null }
export interface Step { id: string; node: string; source: string | null; status: string; summary: string }
export interface Run { run_id: string; status: string; errors: string[]; steps: Step[]; created_at: string; finished_at: string | null }
export type Item = { id: number } & (
  | { kind: 'me'; text: string }
  | { kind: 'bot'; text: string; leads?: FoundLead[]; draft?: string | null; bad?: boolean }
  | { kind: 'page'; text: string } // told to the assistant, not shown
  | { kind: 'offer'; search: Search; busy?: boolean }
  | { kind: 'run'; search: Search; run: Run });
interface State { items: Item[]; thinking: boolean; saved: number | null; leads: FoundLead[] | null; reading: boolean; offline: boolean }

// There is no login yet: every request is for this one demo user.
const USER = 'da11a500-0000-4000-8000-000000000001', KEY = 'leadchat.items', LAST = 'leadchat.search';
export const SERVICES: Record<string, string> = { wedding: 'Weddings', real_estate: 'Real estate', product: 'Products', events: 'Events' };
export const SOURCES: Record<string, string> = { apify_maps: 'Google Maps', google_places: 'Google Places', instagram: 'Instagram', reddit: 'Reddit', upwork: 'Upwork', apify_google_maps: 'Google Maps', apify_instagram: 'Instagram', reddit_requests: 'Reddit', upwork_jobs: 'Upwork' };
const CLIENTS: Record<Search['type'], Record<string, string>> = {
  individual: { wedding: 'engaged couples', real_estate: 'individual real estate agents', product: 'makers selling their own goods', events: 'people planning a party' },
  business: { wedding: 'wedding venues and planners', real_estate: 'real estate agencies', product: 'product brands', events: 'companies that hold events' },
};
/** Services can be anything: family_portraits is read as "Family portraits". */
export const service = (x: string) => SERVICES[x] ?? (x.charAt(0).toUpperCase() + x.slice(1)).replace(/_/g, ' ');
export const words = (s: Search) => `${s.services.map(service).join(' and ')} in ${s.city}, within ${s.radius_miles} miles, jobs from $${s.min_budget_usd}`;
/** Who the search is for, and the user's level in a service. What the user said wins over the usual. */
export const clients = (s: Search) => (s.target_clients?.length ? s.target_clients : s.services.map((x) => CLIENTS[s.type][x]).filter(Boolean));
const level = (s: Search, name: string) => s.experience_level || (name === 'wedding' ? 'expert' : 'intermediate');
export const full = (s: Search) => words(s) + (s.details ? `. ${s.details}` : '');
/** What a finished search says. It never makes cold contacts sound like requests. */
export const found = (leads: { intent?: string | null }[]) => {
  const n = leads.length, asked = leads.filter((l) => l.intent === 'asked').length;
  return `I found ${n} new ${n === 1 ? 'lead' : 'leads'}. ${asked ? `${asked} asked for a photographer.` : 'None of them has asked for a photographer, so treat them as first contacts.'}`;
};
export const over = (r: Run) => r.status === 'completed' || r.status === 'failed';

const read = <T,>(key: string, other: T): T => { try { return JSON.parse(localStorage.getItem(key)!) ?? other; } catch { return other; } };
const write = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private window: the chat still works, it is just not kept */ } };
// An offer that was being started when the page closed can be pressed again.
let state: State = { items: read<Item[]>(KEY, []).map((x) => (x.kind === 'offer' ? { ...x, busy: false } : x)), thinking: false, saved: null, leads: null, reading: false, offline: false };
let next = Math.max(0, ...state.items.map((x) => x.id)) + 1;
const listeners = new Set<() => void>();
const set = (s: Partial<State>) => { state = { ...state, ...s }; if (s.items) write(KEY, state.items.slice(-60)); listeners.forEach((f) => f()); };
export const useLeadChat = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => state);

type New = Item extends infer I ? I extends Item ? Omit<I, 'id'> : never : never;
const add = (...items: New[]) => set({ items: [...state.items, ...items.map((x) => ({ ...x, id: next++ }) as Item)] });
const drop = (id: number) => set({ items: state.items.filter((x) => x.id !== id) });
const change = (id: number, c: object) => set({ items: state.items.map((x) => (x.id === id ? ({ ...x, ...c } as Item) : x)) });
const searching = () => state.items.some((x) => x.kind === 'run' && !over(x.run));

class ApiError extends Error { status: number; constructor(message: string, status: number) { super(message); this.status = status; } }
async function api<T>(path: string, body?: unknown): Promise<T> {
  let r: Response;
  try { r = await fetch(`/api${path}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined); } catch { throw new ApiError('The backend is not answering. Check that it is running, then try again.', 0); }
  if (r.ok) return r.json();
  const detail = await r.json().then((x) => x.detail, () => null);
  throw new ApiError(typeof detail === 'string' ? detail : 'The backend is not answering. Check that it is running, then try again.', r.status);
}
const said = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

export async function load() {
  set({ reading: true });
  try { const leads = await api<FoundLead[]>(`/leads?user_id=${USER}`); set({ leads, saved: leads.length, offline: false }); } catch { set({ offline: true }); }
  set({ reading: false });
}
export async function ask(text: string) {
  if (state.thinking || !text.trim()) return;
  dispatchEvent(new Event('agent-open')); // a question can come from a page while the panel is closed
  add({ kind: 'me', text: text.trim().slice(0, 4000) }); set({ thinking: true });
  const messages = state.items.flatMap((x) => x.kind === 'me' ? [{ role: 'user', text: x.text }] : x.kind === 'bot' && !x.bad ? [{ role: 'assistant', text: `${x.text}${x.draft ? `\n\n${x.draft}` : ''}${x.leads?.length ? `\n\n(Shown as cards: ${x.leads.map((l) => l.name).join('; ')})` : ''}`.slice(0, 8000) }] : x.kind === 'page' ? [{ role: 'page', text: x.text }] : []).slice(-24);
  try {
    const last = read<Search>(LAST, { type: 'individual', city: 'Dallas, TX', radius_miles: 50, min_budget_usd: 300, services: ['wedding'] });
    const a = await api<{ reply: string; leads: FoundLead[]; search: Search | null; draft: string | null }>('/chat', { user_id: USER, messages, last_search: last, search_running: searching() });
    add({ kind: 'bot', text: a.reply, leads: a.leads, draft: a.draft });
    if (a.search && !searching()) { set({ items: state.items.filter((x) => x.kind !== 'offer' || x.busy) }); add({ kind: 'offer', search: a.search }); }
  } catch (e) { add({ kind: 'bot', text: said(e), bad: true }); }
  set({ thinking: false });
}
export const edit = (id: number, search: Search) => change(id, { search });
export const decline = (id: number) => { drop(id); add({ kind: 'page', text: 'The user chose not to start the proposed search.' }); };
export async function begin(id: number, s: Search) {
  if (searching() || state.items.some((x) => x.kind === 'offer' && x.busy)) return;
  change(id, { busy: true });
  try {
    await api('/profiles', { user_id: USER, type: s.type, profession: 'photographer', services: s.services.map((name) => ({ name, experience_level: level(s, name) })), target_clients: clients(s), portfolio_url: s.portfolio_url || null, notes: s.details?.trim() ?? '', location: { city: s.city, radius_miles: s.radius_miles }, min_budget_usd: s.min_budget_usd });
  } catch (e) { change(id, { busy: false }); add({ kind: 'bot', text: said(e), bad: true }); return; }
  try {
    const { run_id } = await api<{ run_id: string }>('/runs', { user_id: USER });
    write(LAST, s); drop(id);
    add({ kind: 'run', search: s, run: { run_id, status: 'pending', errors: [], steps: [], created_at: new Date().toISOString(), finished_at: null } });
    void follow(state.items.at(-1)!.id);
  } catch { drop(id); add({ kind: 'bot', text: 'No answer came back, so the search may have started. Wait a few minutes and ask for your leads before trying again.', bad: true }); }
}
async function follow(id: number) {
  for (;;) {
    const x = state.items.find((i) => i.id === id);
    if (x?.kind !== 'run' || over(x.run)) return;
    try {
      const { leads, ...run } = await api<Run & { leads: FoundLead[] }>(`/runs/${x.run.run_id}`);
      change(id, { run }); if (state.offline) set({ offline: false });
      if (over(run)) {
        const n = leads.length; void load();
        add({ kind: 'page', text: `The search "${full(x.search)}" ${run.status}. New leads: ${n}. ${leads.slice(0, 8).map((l) => `${l.name} (${l.score})`).join('; ')}` });
        if (run.status === 'completed' || n) add({ kind: 'bot', text: n ? found(leads) : 'I finished, but found nothing you don’t already have. Try another service, a wider radius or a different city.', leads });
        return;
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) { change(id, { run: { ...x.run, status: 'failed', errors: ['This search is no longer stored.'] } }); return; }
      set({ offline: true });
    }
    await new Promise((r) => setTimeout(r, 2500));
  }
}
export const clear = () => set({ items: state.items.filter((x) => x.kind === 'run' && !over(x.run)) });
for (const x of state.items) if (x.kind === 'run' && !over(x.run)) void follow(x.id);
