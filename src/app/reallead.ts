// How a found lead reads on the pages. Only what is stored is shown: a missing date or amount stays empty.
import { whenAt } from './session.ts';
import { TODAY } from '../core/model.ts';
import { type FoundLead } from './found.ts';
import { SOURCES, service } from './leadchat.ts';

const POSTS = ['Reddit', 'Upwork'];
export const nameOf = (l: FoundLead) => l.name.split(' | ')[0];
export const eventOf = (l: FoundLead) => (l.matched_service ? service(l.matched_service) : 'Photography');
export const sourceOf = (l: FoundLead) => SOURCES[l.source] ?? l.source;
export const isPost = (l: FoundLead) => POSTS.includes(sourceOf(l));
export const stageOf = (l: FoundLead) => ({ new: 'Found', taken: 'Taken', deferred: 'Put off', dismissed: 'Dismissed' })[l.status ?? 'new'] ?? 'Found';
const STATES = /^(AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|AB|BC|MB|NB|NL|NS|NT|NU|ON|PE|QC|SK|YT)$/;
/** An address is read as its city and state. One without them is shown as it was written. */
export const town = (a: string | null) => {
  const parts = (a ?? '').split(',').map((x) => x.trim().replace(/\s+(\d{5}(-\d{4})?|[A-Z]\d[A-Z] ?\d[A-Z]\d)$/, '')).filter(Boolean), i = parts.findLastIndex((x) => STATES.test(x));
  return i > 0 ? `${parts[i - 1]}, ${parts[i]}` : parts.filter((x) => !/^(USA|United States|Canada)$/i.test(x)).slice(-2).join(', ');
};
export const web = (u: string | null) => (u && /^https?:\/\//i.test(u) ? u : null);
export const needOf = (l: FoundLead) => (l.intent === 'asked' ? 'Asked for a photographer' : l.intent === 'likely' ? 'May need a photographer' : l.intent === 'cold' ? 'Hasn’t asked yet' : 'Not checked yet');
export const stepOf = (l: FoundLead) => (l.phone ? 'Call' : l.email ? 'Email' : isPost(l) && postOf(l) ? 'Read the post' : web(l.website) ? 'Visit their website' : web(l.social_url) ? 'See their profile' : 'Find a contact');
const rank = (l: FoundLead) => (l.intent ? { asked: 3, likely: 2, cold: 1 }[l.intent] ?? 0 : 0);
export const first = (a: FoundLead, b: FoundLead) => rank(b) - rank(a) || b.score - a.score || a.name.localeCompare(b.name);
export const on = (iso?: string | null) => (iso ? whenAt(iso).split(',').slice(0, 2).join(',') : '');
/** Found leads somebody still has to decide about. One that was put off comes back on its day. */
export const toCheck = (l: FoundLead) => (l.status ?? 'new') === 'new' || (l.status === 'deferred' && (l.revisit_on ?? '') <= TODAY);
export const kept = (l: FoundLead) => l.status !== 'taken' && l.status !== 'dismissed';
export const postOf = (l: FoundLead) => web(l.link ?? null) ?? web(l.source_ref);
