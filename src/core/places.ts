// Where to look: a city with the distance around it, or a whole state or country. The same rules as leadgen/places.py, which the server uses.
import { CITIES } from './cities.ts';

export type Kind = 'city' | 'state' | 'country';
export interface Place { kind: Kind; name: string; /** only of a city */ radius_miles: number | null }
/** In one search. Its leads are shared out over them. */
export const MOST = 5;
const US: Record<string, string> = { Alabama: 'AL', Alaska: 'AK', Arizona: 'AZ', Arkansas: 'AR', California: 'CA', Colorado: 'CO', Connecticut: 'CT', Delaware: 'DE', 'District of Columbia': 'DC', Florida: 'FL', Georgia: 'GA', Hawaii: 'HI', Idaho: 'ID', Illinois: 'IL', Indiana: 'IN', Iowa: 'IA', Kansas: 'KS', Kentucky: 'KY', Louisiana: 'LA', Maine: 'ME', Maryland: 'MD', Massachusetts: 'MA', Michigan: 'MI', Minnesota: 'MN', Mississippi: 'MS', Missouri: 'MO', Montana: 'MT', Nebraska: 'NE', Nevada: 'NV', 'New Hampshire': 'NH', 'New Jersey': 'NJ', 'New Mexico': 'NM', 'New York': 'NY', 'North Carolina': 'NC', 'North Dakota': 'ND', Ohio: 'OH', Oklahoma: 'OK', Oregon: 'OR', Pennsylvania: 'PA', 'Puerto Rico': 'PR', 'Rhode Island': 'RI', 'South Carolina': 'SC', 'South Dakota': 'SD', Tennessee: 'TN', Texas: 'TX', Utah: 'UT', Vermont: 'VT', Virginia: 'VA', Washington: 'WA', 'West Virginia': 'WV', Wisconsin: 'WI', Wyoming: 'WY' };
const CA: Record<string, string> = { Alberta: 'AB', 'British Columbia': 'BC', Manitoba: 'MB', 'New Brunswick': 'NB', 'Newfoundland and Labrador': 'NL', 'Northwest Territories': 'NT', 'Nova Scotia': 'NS', Nunavut: 'NU', Ontario: 'ON', 'Prince Edward Island': 'PE', Quebec: 'QC', Saskatchewan: 'SK', Yukon: 'YT' };
const STATES = { ...US, ...CA }, low = (x: string) => x.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const SAME: Record<string, string> = { us: 'united states', usa: 'united states', 'united states of america': 'united states', america: 'united states', uk: 'united kingdom', england: 'united kingdom' };
const land = (x: string) => { const t = low(x).replace(/\./g, ''); return SAME[t] ?? t; };
/** Every country by its English name, the two where most businesses here work first. */
let lands: string[] | undefined;
const countries = () => (lands ??= (() => {
  const names = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' }), az = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'], all = new Set<string>();
  for (const a of az) for (const b of az) { const n = /^(EU|EZ|UN|QO|ZZ|XA|XB|AC|CP|CQ|DG|EA|IC|TA)$/.test(a + b) ? undefined : names.of(a + b); if (n) all.add(n); }
  const first = ['United States', 'Canada']; return [...first, ...[...all].filter((x) => !first.includes(x)).sort((x, y) => x.localeCompare(y))];
})());
const all = (k: Kind) => (k === 'state' ? Object.keys(STATES) : k === 'country' ? countries() : []);
/** The usual name of what was typed: TX is Texas and USA is United States. Nothing when there is no such state or country. */
export function named(kind: Kind, typed: string): string | undefined {
  const t = typed.trim().replace(/\s+/g, ' ');
  if (kind === 'city') return t.length < 2 ? undefined : t;
  return all(kind).find((x) => low(x) === (kind === 'country' ? land(t) : low(t)) || (kind === 'state' && STATES[x] === t.toUpperCase()));
}
/** What it is called there: Ontario is a province. */
export const kindOf = (p: { kind: Kind; name: string }) => (p.kind === 'state' && p.name in CA ? 'province' : p.kind);
/** Texas as TX, as it stands behind a city. */
export const short = (state: string) => STATES[state as keyof typeof STATES] ?? state;
export interface Spotted { kind: Kind; name: string }
/** What somebody may mean while they type, the best first. The last one is the town as they wrote it, when the list has none like it. */
export function find(typed: string, not: Spotted[] = []): Spotted[] {
  const t = low(typed).replace(/\s+/g, ' '); if (t.length < 2) return [];
  const taken = (x: Spotted) => not.some((y) => y.kind === x.kind && low(y.name) === low(x.name)), home = ['United States', 'Canada'];
  const rank = (kind: Kind, x: string) => { const n = low(x); return named(kind, typed) === x && kind !== 'city' ? 0 : n === t || n.startsWith(`${t},`) ? 1 : n.startsWith(t) ? 2 : kind !== 'city' && n.includes(` ${t}`) ? 3 : 9; };
  const some = (kind: Kind, from: string[], most: number) => from.map((name) => ({ kind, name, r: rank(kind, name) })).filter((x) => x.r < 9 && !taken(x)).sort((x, y) => x.r - y.r).slice(0, most);
  const found = [...some('country', home, 2), ...some('state', all('state'), 3), ...some('city', CITIES, 4), ...some('country', countries().filter((x) => !home.includes(x)), 2)].sort((x, y) => x.r - y.r).filter((x, _, [best]) => x.r < 3 || best.r === 3).slice(0, 6).map(({ kind, name }) => ({ kind, name }));
  const own = { kind: 'city' as const, name: typed.trim().replace(/\s+/g, ' ') };
  return [...found, ...(taken(own) || (found.length > 0 && t.length < 4) || (['state', 'country'] as const).some((k) => named(k, typed)) || CITIES.some((x) => low(x) === t) ? [] : [own])];
}
/** What was typed and not picked, when it can only be one place: a full name, or a town with its state or country. */
export function sure(typed: string): Spotted | undefined {
  const name = typed.trim().replace(/\s+/g, ' '), city = CITIES.find((x) => low(x) === low(name)); if (city) return { kind: 'city', name: city };
  if (name.includes(',')) return stateOf(name) || named('country', name.split(',').at(-1)!) ? { kind: 'city', name } : undefined;
  const wide = (['state', 'country'] as const).flatMap((kind) => { const n = named(kind, name); return n ? [{ kind, name: n }] : []; });
  return wide.length === 1 && !CITIES.some((x) => low(x).startsWith(`${low(name)},`)) ? wide[0] : undefined;
}
/** States to tap while somebody types one. */
export const states = (typed: string): string[] => { const t = low(typed), exact = named('state', typed), is = all('state').filter((x) => low(x).startsWith(t) && x !== exact); return [...(exact ? [exact] : []), ...is].slice(0, 6); };
/** The state that “Austin, TX” or “Texas, USA” ends with. */
function stateOf(text: string): string | undefined {
  const parts = text.split(',').map((x) => x.trim()).filter(Boolean);
  while (parts.length && ['united states', 'canada'].includes(land(parts.at(-1)!))) parts.pop();
  const last = parts.at(-1) ?? '', full = Object.keys(STATES).find((x) => low(x) === low(last));
  return full ? STATES[full as keyof typeof STATES] : parts.length > 1 && Object.values(STATES).includes(last) ? last : undefined;
}
/** Whether `inner` lies in `wide`. Undefined when its name does not show it. */
function inside(inner: Place, wide: Place): boolean | undefined {
  const size = { city: 0, state: 1, country: 2 }; if (size[wide.kind] <= size[inner.kind]) return false;
  const state = stateOf(inner.name), last = land(inner.name.split(',').at(-1)!);
  if (wide.kind === 'state') { const want = stateOf(wide.name); return state && want ? state === want : undefined; }
  if (last === land(wide.name)) return true;
  const here = state ? (Object.values(US).includes(state) ? 'united states' : 'canada') : countries().some((x) => low(x) === last) ? last : undefined;
  return here ? here === land(wide.name) : undefined;
}
/** The first two of which one is already in the other. The person says which of them goes. */
export function overlap(places: Place[]): { wide: Place; inner: Place } | undefined {
  for (const wide of places) for (const inner of places) if (inside(inner, wide)) return { wide, inner };
}
/** A city without its state, beside a state or country that may have it inside. */
export const unsure = (places: Place[]) => places.find((p) => p.kind === 'city' && !p.name.includes(',') && places.some((w) => inside(p, w) === undefined));
export const listed = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0] ?? '');
/** For a label: the first, and how many more. */
export const where = (places: Place[]) => (places.length > 1 ? `${places[0].name} and ${places.length - 1} more` : places[0]?.name ?? '');
