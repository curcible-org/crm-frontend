// Leads the searches found, and the searches themselves, for the studio that is open.
import { useSyncExternalStore } from 'react';
import { get, post, said } from './api.ts';

/** How good a lead is for this studio. The server works it out, with the reasons and where the amount comes from. */
export interface Opportunity { score: number; value_low: number | null; value_high: number | null; per?: 'job' | 'hour' | 'day'; currency: string | null; /* whole cents */ basis: 'stated' | 'studio' | 'unknown'; reasons: string[] }
export interface Saved { id: string; search: Search; every: 'off' | 'day' | 'week'; next_at?: string | null; spent_usd?: number; /** why it was skipped or stopped */ note?: string | null }
export interface FoundLead {
  id: string; name: string; score: number; reason: string | null; matched_service: string | null; source: string; source_ref: string; location: string | null; phone: string | null; email: string | null; website: string | null; social_url: string | null;
  intent?: 'asked' | 'likely' | 'cold' | null; proof?: string | null; created_at?: string; posted_at?: string | null; link?: string | null;
  status?: 'new' | 'taken' | 'deferred' | 'dismissed'; revisit_on?: string | null; blocked?: boolean; event_id?: string | null; their_words?: string | null; facts?: string | null; opportunity?: Opportunity | null; wanted_on?: string | null; /** asked, fits, and nobody has opened or handled it yet */ good_new?: boolean;
  /** their name, and where a detail is from when it is not from the search */ contact?: { name: string | null; from?: Partial<Record<'name' | 'email' | 'phone' | 'profile', 'post' | 'hand'>> } | null;
  outreach_state?: 'sending' | 'sent' | 'unknown' | null; /** the first message as the assistant wrote it */ draft?: string | null; outreach?: Outreach | null; /** the studio's enquiry form, while it is open */ form_link?: string | null; /** the studio's mailbox. Nothing without one */ mail?: { from: string; footer: string; test: boolean } | null;
}
/** The message to them, as it was approved. */
export interface Outreach { channel: 'email' | 'by_hand'; to: string | null; from: string | null; subject: string | null; text: string; by: string; at: string; test: boolean }
export interface Search { type: 'individual' | 'business'; city: string; radius_miles: number; services: string[]; details?: string; target_clients?: string[]; experience_level?: string | null; portfolio_url?: string | null }
export interface Step { id: string; node: string; source: string | null; status: string; summary: string }
export interface Run { run_id: string; status: string; errors: string[]; steps: Step[]; created_at: string; finished_at: string | null; search?: Search | null; cost_usd?: number | null; new_leads?: number; leads?: FoundLead[] }
export interface Searches { runs: Run[]; spent_usd: number; allowance_usd: number; unknown_cost_runs: number; /** what one search can cost at most. Missing from an older server */ search_most_usd?: number | null; saved?: Saved[]; /** the server's sentence, while no search can start */ paused?: string | null }
interface Found { leads: FoundLead[] | null; searches: Searches | null; offline: boolean }
export const over = (r: Run) => r.status === 'completed' || r.status === 'failed';

let found: Found = { leads: null, searches: null, offline: false }, where = '', timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const set = (f: Partial<Found>) => { found = { ...found, ...f }; listeners.forEach((g) => g()); };
export const useFound = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => found);
export const foundNow = () => found;
/** Another studio starts with nothing from the one before. Answers still on their way are dropped. */
export function openFound(space: string) { if (space === where) return; where = space; clearTimeout(timer); set({ leads: null, searches: null, offline: false }); }
const still = <T,>(p: Promise<T>) => { const here = where; return p.then((x) => { if (here !== where) throw new Error('Another business is open now.'); return x; }); };

let asked = 0, shown = 0, readAt = 0;
/** The same answer again changes nothing, so the page stays as it is. */
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export async function loadLeads() {
  const here = where, turn = ++asked;
  try {
    const leads = await still(get<FoundLead[]>('/leads')); if (turn < shown) return; // a late answer never replaces a newer one
    shown = turn; if (found.offline || !same(leads, found.leads)) set({ leads, offline: false });
  } catch { if (here === where && turn > shown) set({ offline: true }); }
}
/** A choice shows at once, before the server has it. An answer already on its way is older than the choice and is dropped. Returns the way back, for when the server says no. */
export function mark(id: string, as: Partial<FoundLead>) {
  const was = found.leads?.find((l) => l.id === id);
  if (!was) return () => {};
  shown = ++asked; set({ leads: found.leads!.map((l) => (l.id === id ? { ...l, ...as } : l)) });
  return () => { if (found.leads) set({ leads: found.leads.map((l) => (l.id === id ? was : l)) }); };
}
/** The leads as the server has them now, or null when that cannot be known. */
export const freshLeads = async () => { await loadLeads(); return found.offline ? null : found.leads; };
let askedRuns = 0, shownRuns = 0, ended: (text: string, bad: boolean) => void = () => {};
/** Who wants to hear that a search is over. Returns how to stop hearing it. */
export const whenSearchEnds = (f: typeof ended) => { ended = f; return () => { ended = () => {}; }; };
/** How long a search usually takes here, from the ones that finished. Nothing when none has. */
export function usualTime(runs: Run[]) {
  const s = runs.filter((r) => r.status === 'completed' && r.finished_at).map((r) => (Date.parse(r.finished_at!) - Date.parse(r.created_at)) / 1000).filter((x) => x > 0 && x < 3600).sort((a, b) => a - b);
  if (!s.length) return '';
  const mid = s[Math.floor(s.length / 2)];
  return mid < 50 ? 'under a minute' : `about ${Math.round(mid / 60)} ${Math.round(mid / 60) === 1 ? 'minute' : 'minutes'}`;
}
export async function loadSearches() {
  const here = where, turn = ++askedRuns, was = found.searches?.runs.filter((r) => !over(r)).map((r) => r.run_id) ?? [];
  clearTimeout(timer);
  try {
    const searches = await still(get<Searches>('/searches')), on = searches.runs.some((r) => !over(r));
    if (turn < shownRuns) return;
    shownRuns = turn; clearTimeout(timer);
    if (found.offline || !same(searches, found.searches)) set({ searches, offline: false });
    const done = searches.runs.filter((r) => was.includes(r.run_id) && over(r));
    if (done.length) { void loadLeads(); const r = done[0]; ended(r.status === 'failed' ? 'The search could not finish.' : r.new_leads ? `The search is finished: ${r.new_leads} new ${r.new_leads === 1 ? 'lead' : 'leads'}.` : 'The search is finished: nothing new this time.', r.status === 'failed'); }
    if (on) void loadLeads(); // they are saved as each source finishes
    if (on) timer = setTimeout(() => void loadSearches(), 4000);
  } catch { if (here === where && turn > shownRuns) { clearTimeout(timer); set({ offline: true }); if (was.length) timer = setTimeout(() => void loadSearches(), 8000); } }
}
export const recentRuns = async () => { await loadSearches(); return found.searches?.runs ?? []; };
export const loadFound = () => { readAt = Date.now(); void loadLeads(); void loadSearches(); };
/** Pages that show found leads. While one is open, what colleagues and saved searches do arrives by itself. */
export const SHOWS_FOUND = ['wayland', 'today', 'leads', 'finder'], EVERY = 30_000;
/** Asks again in the background. Opening two pages quickly, or coming back to the window, asks once. */
export const refreshFound = () => { if (Date.now() - readAt > 2000) loadFound(); };
export const readLead = (id: string) => still(get<FoundLead>(`/leads/${encodeURIComponent(id)}`));
export const readSearch = (id: string) => still(get<Run>(`/searches/${encodeURIComponent(id)}`));
let starting: ReturnType<typeof begin> | null = null;
/** A search costs money: a second press while the first is being sent gets the first one's answer. */
export const startSearch = (s: Search) => (starting ??= begin(s).finally(() => { starting = null; }));
async function begin(s: Search): Promise<{ id: string } | { problem: string }> {
  const here = where;
  try { const { run_id } = await still(post<{ run_id: string }>('/searches', { details: '', target_clients: [], experience_level: null, portfolio_url: null, ...s })); await loadSearches(); return { id: run_id }; }
  catch (e) { if (here === where) void loadSearches(); return { problem: said(e) }; }
}
/** What a new search starts from: the last one, with the place and work from Settings when those changed after it. */
export function nextSearch(w: { services?: string[]; service_areas?: { city: string; radius_miles: number }[]; portfolio_url?: string | null; search_changed_at?: string | null; target_clients?: string[] }, runs: Run[]): Search | null {
  const run = runs.find((r) => r.search), last = run?.search ?? null, area = w.service_areas?.[0];
  if (last && !(w.search_changed_at && Date.parse(w.search_changed_at) > Date.parse(run!.created_at))) return last;
  if (!w.services?.length && !area) return last;
  return { ...(last ?? { type: 'individual' }), city: area?.city ?? last?.city ?? '', radius_miles: area?.radius_miles ?? last?.radius_miles ?? 25, services: w.services?.length ? w.services : last?.services ?? [], portfolio_url: w.portfolio_url ?? null, ...(w.target_clients?.length && { target_clients: w.target_clients }) };
}
/** Puts newer suggestions into a form that stays open. What somebody typed stays: it differs from the suggestion before. */
export function suggest(kept: Map<string, unknown>, values: Record<string, unknown>) {
  for (const [k, v] of Object.entries(values)) {
    const was = `${k}:suggested`;
    if (!kept.has(k) || JSON.stringify(kept.get(k)) === JSON.stringify(kept.get(was))) kept.set(k, v);
    kept.set(was, v);
  }
}
/** Whether somebody has changed something in the form since it was filled in. */
export const changed = (kept: Map<string, unknown>, keys: string[]) => keys.some((k) => kept.has(k) && JSON.stringify(kept.get(k)) !== JSON.stringify(kept.get(`${k}:suggested`)));
/** Under the monthly amount in Settings: what one search can cost, and whether the typed amount allows one. */
export function costText(most: number | null | undefined, typed: string) {
  if (!most) return '';
  return `One search can cost up to US$${(Math.ceil(most * 100 - 1e-6) / 100).toFixed(2)}.${typed.trim() && Number(typed) < most ? ' Your amount is less than that, so no search will start.' : ''}`;
}
/** Why finds were left out, added up over all steps: "Left out 5: 3 from another country, 2 too old." */
export function leftOut(r: Run): string {
  const why = new Map<string, number>();
  for (const s of r.steps ?? []) for (const x of s.summary?.match(/Left out \d+: (.+)$/)?.[1].split(', ') ?? []) { const m = x.match(/^(\d+) (.+?)\.?$/); if (m) why.set(m[2], (why.get(m[2]) ?? 0) + Number(m[1])); }
  const all = [...why].sort((a, b) => b[1] - a[1]); return all.length ? `Left out ${all.reduce((n, [, k]) => n + k, 0)}: ${all.map(([w, n]) => `${n} ${w}`).join(', ')}.` : '';
}
/** What to read and do next while there are no leads: it depends on how the last search went. */
export function emptyText(runs: Run[]): [title: string, text: string] {
  const r = runs[0];
  if (!r) return ['No leads found yet', 'Say what you do and where, then press Find leads. The best opportunities come first.'];
  if (!over(r)) return ['Looking for leads', 'They appear here as each source answers. You can leave this page.'];
  if (r.status === 'failed') return ['The last search did not work', 'Wait a few minutes, then search again. Your choices are kept.'];
  const out = leftOut(r), why = out && `${out} `;
  if (r.steps?.some((s) => s.status === 'failed' && s.source)) return ['Nothing found this time', `${why}A source did not answer. Search again later, or ${WIDER}.`];
  return ['Nothing found this time', `${why}${WIDER[0].toUpperCase()}${WIDER.slice(1)}.`];
}
const WIDER = 'try a longer distance, a bigger city nearby or more kinds of work';
/** What a finished search is missing: the sources that did not answer, then anything else that went wrong. */
export function missing(r: Run, name: (source: string) => string): string[] {
  if (r.status !== 'completed') return [];
  const out = [...new Set((r.steps ?? []).flatMap((s) => (s.status === 'failed' && s.source ? [name(s.source)] : [])))];
  const rest = r.errors.filter((e) => !out.some((n) => e.includes(n))).map((e) => (e.startsWith('Radius not checked') ? 'We could not check distances, so some leads may be far away.' : `${e.replace(/\.$/, '')}.`));
  const all = out.length > 1 ? `${out.slice(0, -1).join(', ')} and ${out.at(-1)}` : out[0];
  return [...(all ? [`${all} didn’t answer, so leads from there are missing.`] : []), ...rest];
}
