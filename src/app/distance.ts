// Distances are stored and sent in miles. A studio sees and types what its country uses.
import { listed, type Place } from '../core/places.ts';
const MILE = 1.609344, MILES_IN = ['US', 'GB'];
let country = '';
/** The country of the studio that is open, for sentences outside the pages. */
export const setCountry = (c: string) => { country = c; };
export const unitOf = (c = country) => (MILES_IN.includes(c) ? 'miles' : 'km');
export const mostOf = (c = country) => (unitOf(c) === 'km' ? 800 : 500);
/** A number as it was typed, or else a whole one: 25 miles reads as 40 km, and 60.5 km stays 60.5. */
export const shown = (miles: number, c = country) => { const x = unitOf(c) === 'km' ? miles * MILE : miles, near = Math.round(x * 10) / 10; return String(Math.abs(x - near) < 0.001 ? near : Math.max(1, Math.round(x))); };
/** What was typed, in miles. A number nobody changed gives exactly the miles it came from. */
export const milesFrom = (typed: string, was?: number | null, c = country) => (was != null && typed.trim() === shown(was, c) ? was : unitOf(c) === 'km' ? Math.round((Number(typed) / MILE) * 1e4) / 1e4 : Number(typed));
export const fits = (typed: string, c = country) => Number(typed) >= 1 && Number(typed) <= mostOf(c);
export const distance = (miles: number, c = country) => { const n = shown(miles, c), u = unitOf(c); return `${n} ${u === 'miles' && n === '1' ? 'mile' : u}`; };
/** The places of a search in one line: “Austin, TX, within 25 miles”, or “Austin, TX (25 miles) and Ohio”. */
export const reach = (places: Place[], c = country) => (places.length === 1 && places[0].kind === 'city' ? `${places[0].name}, within ${distance(places[0].radius_miles ?? 25, c)}` : listed(places.map((p) => (p.kind === 'city' ? `${p.name} (${distance(p.radius_miles ?? 25, c)})` : p.name))));
