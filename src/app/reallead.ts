// How a real lead reads in the v3 design. Only what is stored is shown: a missing date or amount stays empty.
import { SOURCES, service, type FoundLead } from './leadchat.ts';

const POSTS = ['Reddit', 'Upwork'];
export const nameOf = (l: FoundLead) => l.name.split(' | ')[0];
export const eventOf = (l: FoundLead) => (l.matched_service ? service(l.matched_service) : 'Photography');
export const sourceOf = (l: FoundLead) => SOURCES[l.source] ?? l.source;
export const isPost = (l: FoundLead) => POSTS.includes(sourceOf(l));
export const stageOf = (l: FoundLead) => { const s = l.status || 'new'; return (s.charAt(0).toUpperCase() + s.slice(1)).replace(/_/g, ' '); };
/** "2626 Cole Ave, Dallas, TX 75204, USA" is read as "Dallas, TX". */
export const town = (a: string | null) => a?.split(',').map((x) => x.trim()).filter((x) => x && !/^(USA|United States)$/i.test(x)).slice(-2).join(', ').replace(/\s+\d{5}(-\d{4})?$/, '') ?? '';
export const web = (u: string | null) => (u && /^https?:\/\//i.test(u) ? u : null);
export const needOf = (l: FoundLead) => (l.intent === 'asked' ? 'Asked for a photographer' : l.intent === 'likely' ? 'May need a photographer' : l.intent === 'cold' ? 'Hasn’t asked yet' : 'Not checked yet');
export const stepOf = (l: FoundLead) => (l.phone ? 'Call' : l.email ? 'Email' : isPost(l) && web(l.source_ref) ? 'Read the post' : web(l.website) ? 'Visit their website' : web(l.social_url) ? 'See their profile' : 'Find a contact');
const rank = (l: FoundLead) => (l.intent ? { asked: 3, likely: 2, cold: 1 }[l.intent] ?? 0 : 0);
export const first = (a: FoundLead, b: FoundLead) => rank(b) - rank(a) || b.score - a.score || a.name.localeCompare(b.name);
export const on = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' }) : '');
/** Sample records have short ids like e11. A stored lead has a long one. */
export const isReal = (id?: string) => /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id ?? '');
