// What a visitor fills in on the public form, and what is missing. No browser needed, so tests can run it.
export type By = 'text' | 'email' | 'phone';
export interface About { studio: string; welcome: string; kinds: string[]; ask: string[]; /** where people can have found the studio */ heard?: string[]; privacy_url: string | null; stamp: string; /** free times by day, in the studio's own time */ calls?: { minutes: number; timezone: string; times: Record<string, string[]> } }
export interface Typed { name: string; reply_by: By; address: string; kind: string; day: string; place: string; words: string; website: string; call?: string; /** the other way to reach them: a number for somebody who wants an email, else an email address */ other?: string; heard?: string }
export const OTHER = 'Something else';
/** The last part of a link that says where it stands, such as ?from=google-maps. */
export const tagOf = (heard: string) => heard.toLowerCase().replace(/ /g, '-');
/** In the order of the page, so the first one with an error gets the cursor. */
export const ORDER = ['name', 'reply_by', 'address', 'other', 'kind', 'call', 'day', 'place', 'words', 'heard'] as const;
/** A day and a time in words, without the visitor's own time zone getting in between. */
export const dayWords = (d: string) => new Date(`${d}T12:00Z`).toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
export const timeWords = (t: string) => { const h = Number(t.slice(0, 2)); return `${h % 12 || 12}:${t.slice(3)} ${h < 12 ? 'am' : 'pm'}`; };
export const zoneWords = (z: string) => `${z.split('/').pop()!.replace(/_/g, ' ')} time`;
export const BY: Record<By, { label: string; address: string; says: string; type: string; auto: string }> = {
  text: { label: 'Text message', address: 'Mobile number', says: 'by text', type: 'tel', auto: 'tel' },
  email: { label: 'Email', address: 'Email address', says: 'by email', type: 'email', auto: 'email' },
  phone: { label: 'Phone call', address: 'Phone number', says: 'by phone', type: 'tel', auto: 'tel' },
};
/** The server checks again. It also knows which day it is at the studio, so a past day is left to it. */
export function missing(t: Typed, ask: string[]): Record<string, string> {
  const e: Record<string, string> = {}, mail = t.reply_by === 'email', right = (email: boolean, x: string) => { const n = x.replace(/\D/g, ''); return email ? /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(x.trim()) : n.length === 10 || (n.length === 11 && n[0] === '1'); }, say = (email: boolean) => (email ? 'Enter an address like name@example.com.' : 'Enter a 10-digit number.');
  if (t.name.trim().length < 2) e.name = 'Enter your name.';
  if (!right(mail, t.address)) e.address = say(mail);
  if (t.other?.trim() && !right(!mail, t.other)) e.other = say(!mail);
  if (!t.kind) e.kind = 'Choose what it is about.';
  if (ask.includes('words') && !t.words.trim()) e.words = 'Write a few words.';
  return e;
}
export type Kept = { ref: string; unsure: boolean } | null;
/** The reference of one submission. It stays until an answer says the enquiry arrived, also when the words are changed or the page is
 * loaded again, so that the server can tell a retry from a second enquiry. After an answer, changed words are a new enquiry.
 * `unsure` says that something was sent and may have arrived without us hearing. Only an arrival ends that: a refusal of a later try says
 * nothing about an earlier one. `keep` holds only the random reference and that one bit, never what was typed. */
export function references(make: () => string, keep: { get: () => Kept; set: (x: Kept) => void } = { get: () => null, set: () => undefined }) {
  let ref = '', last = '', arrived = false, unsure = keep.get()?.unsure ?? false, was = false;
  const next = (t: Typed) => {
    const now = JSON.stringify(t);
    if (!ref) ref = keep.get()?.ref ?? make(); else if (arrived && now !== last) ref = make();
    // Unsure from the moment it leaves, so that a page loaded again in the middle knows.
    last = now; arrived = false; was = unsure; unsure = true; keep.set({ ref, unsure }); return ref;
  };
  return Object.assign(next, {
    done: () => { arrived = true; unsure = false; keep.set(null); },
    /** The server said no to this try and saved nothing of it. */
    refused: () => { unsure = was; keep.set({ ref, unsure }); },
    unsure: () => unsure,
  });
}
