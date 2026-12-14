// What a visitor fills in on the public form, and what is missing. No browser needed, so tests can run it.
export type By = 'text' | 'email' | 'phone';
export interface About { studio: string; welcome: string; kinds: string[]; ask: string[]; privacy_url: string | null; stamp: string }
export interface Typed { name: string; reply_by: By; address: string; kind: string; day: string; place: string; words: string; website: string }
export const OTHER = 'Something else';
/** In the order of the page, so the first one with an error gets the cursor. */
export const ORDER = ['name', 'reply_by', 'address', 'kind', 'day', 'place', 'words'] as const;
export const BY: Record<By, { label: string; address: string; says: string; type: string; auto: string }> = {
  text: { label: 'Text message', address: 'Mobile number', says: 'by text', type: 'tel', auto: 'tel' },
  email: { label: 'Email', address: 'Email address', says: 'by email', type: 'email', auto: 'email' },
  phone: { label: 'Phone call', address: 'Phone number', says: 'by phone', type: 'tel', auto: 'tel' },
};
/** The server checks again. It also knows which day it is at the studio, so a past day is left to it. */
export function missing(t: Typed, ask: string[]): Record<string, string> {
  const e: Record<string, string> = {}, n = t.address.replace(/\D/g, '');
  if (t.name.trim().length < 2) e.name = 'Enter your name.';
  if (t.reply_by === 'email' ? !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t.address.trim()) : !(n.length === 10 || (n.length === 11 && n[0] === '1'))) e.address = t.reply_by === 'email' ? 'Enter an address like name@example.com.' : 'Enter a 10-digit number.';
  if (!t.kind) e.kind = 'Choose what it is about.';
  if (ask.includes('words') && !t.words.trim()) e.words = 'Write a few words.';
  return e;
}
/** One reference for one set of answers. The same page sent twice is one enquiry. Changed answers are a new one, so no words get lost. */
export function references(make: () => string) {
  let last = '', ref = '';
  return (t: Typed) => { const now = JSON.stringify(t); if (now !== last) { last = now; ref = make(); } return ref; };
}
