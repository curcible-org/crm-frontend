// What Wayland knows about the business: how the talk's result is shown, and how it is typed when somebody changes it by hand.
import type { Place } from './places.ts';
export interface Profile { about: string; wants: string[]; avoids: string[]; different: string; goals: string[] }
export interface Known extends Profile { target_clients: string[] }
export interface Setup extends Known { person: string; business: string; trade: string; services: string[]; places: Place[]; country: 'CA' | 'US' | null; website: string | null }
export interface Said { role: 'user' | 'assistant'; text: string; /** of the website that was read for this answer */ pages?: number | null }
export interface Talk { lines: Said[]; setup: Setup; options: string[]; done: boolean; /** the work is about health, law or money: set up by the form, without the assistant */ form?: boolean }
export const NOTHING: Setup = { person: '', business: '', trade: '', services: [], places: [], country: null, website: null, target_clients: [], about: '', wants: [], avoids: [], different: '', goals: [] };

/** In the order they are read. The server refuses more than these lengths (accounts.Profile). */
export const KNOWS = [
  ['about', 'What you do', 400], ['target_clients', 'Best customers', 80], ['wants', 'You want more of', 80], ['avoids', 'You’d rather not get', 80], ['different', 'Why customers choose you', 300], ['goals', 'What you want from Wayland', 80],
] as const;
export type KnowsKey = (typeof KNOWS)[number][0];
export const isList = (k: KnowsKey) => k !== 'about' && k !== 'different';
/** The same as typed text: a list has one thing on each line. */
export type Typed = Record<KnowsKey, string>;
export const typedOf = (k: Partial<Known>): Typed => Object.fromEntries(KNOWS.map(([key]) => { const v = k[key]; return [key, Array.isArray(v) ? v.join('\n') : v ?? '']; })) as Typed;
export const linesOf = (text: string) => [...new Set(text.split('\n').map((x) => x.trim()).filter(Boolean))];
export const knownOf = (t: Typed): Known => Object.fromEntries(KNOWS.map(([key]) => [key, isList(key) ? linesOf(t[key]) : t[key].trim()])) as unknown as Known;
/** What the server would refuse, said at the field. */
export const tooMuch = (t: Typed): Record<string, string | false> => Object.fromEntries(KNOWS.map(([key, , most]) => [key, isList(key)
  ? (linesOf(t[key]).length > 8 && 'Keep the 8 that matter most.') || (linesOf(t[key]).some((x) => x.length > most) && `Keep each line under ${most} letters.`)
  : t[key].trim().length > most && `Keep it under ${most} letters.`]));

/** The website in what was said, to say what is being read. The server decides what is really read (routes/onboarding.py). */
const SITE = /(?<![@\w.-])(?:https?:\/\/|www\.)?((?:[a-z0-9-]+\.)+(?:com|net|org|co|ca|us|io|biz|info|studio|photo|photography|events|shop|store|bakery|example))\b/i, ONLY = /^(?:https?:\/\/)?(?:www\.)?((?:[a-z0-9-]+\.)+[a-z]{2,24})(?:\/\S*)?$/i;
const DOT = /(?<=[a-z0-9])\s+dot\s+(?=(?:com|net|org|co|ca|us|io)\b)/gi; // as voice typing writes it
export const siteIn = (text: string) => { const t = text.replace(DOT, '.').trim(); return (ONLY.exec(t) ?? SITE.exec(t))?.[1].toLowerCase().replace(/^www\./, '') ?? ''; };
