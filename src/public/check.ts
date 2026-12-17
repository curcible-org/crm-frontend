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
