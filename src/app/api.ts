// The one way to the backend. The session is a cookie that this code cannot read, so no key is ever kept here.
export const OFFLINE = 'The server is not answering. Check your connection, then try again.';
export class ApiError extends Error {
  status: number; code: string; errors?: Record<string, string>; /** what else the server said with it */ more: Record<string, unknown>; /** in how many seconds to try again, when it was too fast */ after?: number;
  constructor(message: string, status: number, code = '', errors?: Record<string, string>, more: Record<string, unknown> = {}, after?: number) { super(message); this.after = after; this.status = status; this.code = code; this.errors = errors; this.more = more; }
}
let base = '/api', signedOut = () => {}, refused = () => {}, studio = '';
/** The studio this page shows. The server refuses a request that names another one than the open one. */
export const setWorkspace = (id: string) => { studio = id; };
const FREE = /^\/(auth|invites\/(look|accept))\b|^\/me(\/delete)?$|^\/workspaces$|^\/workspace\/switch$/;
export const setBase = (url: string) => { base = url; };
/** Called when the server says nobody is signed in any more. */
export const onSignedOut = (f: () => void) => { signedOut = f; };

/** Called when the server says this person may not do this. They may have been removed from the studio. */
export const onRefused = (f: () => void) => { refused = f; };

/** The server's own names for what a person fills in, in the words on the screen. */
const FIELDS: Record<string, string> = { name: 'the name', email: 'the email address', password: 'the password', studio: 'the business name', places: 'the location', radius_miles: 'the distance', services: 'the kinds of work', service_areas: 'where you work', target_clients: 'who you want to reach', experience_level: 'the experience level', portfolio_url: 'the website', details: 'the details', type: 'who to look for', every: 'how often it runs', timezone: 'the timezone', country: 'the country', currency: 'the currency', lowest: 'the lowest prices', role: 'what they may do', role_title: 'what they do', shoots: 'whether they take jobs', cents: 'the lowest prices', per: 'the lowest prices', text: 'the message' };
/** Says which field the server refused, when it names one that is on the screen. */
export function unfilled(detail: unknown) {
  const names = Array.isArray(detail) ? detail.map((d: { loc?: unknown }) => (Array.isArray(d?.loc) ? d.loc.map((x) => FIELDS[String(x)]).find(Boolean) : undefined)) : [], known = [...new Set(names.filter((x): x is string => !!x))];
  return known.length ? `Check ${known.length > 1 ? `${known.slice(0, -1).join(', ')} and ${known.at(-1)}` : known[0]}, then try again.` : 'Something in this form is not filled in correctly.';
}

/** From the seconds that a 429 names. One from in front of our server may name none. */
const soon = (after: string | null) => { const s = Number(after); return !s ? 'a few minutes' : s < 90 ? `${s} seconds` : `${Math.ceil(s / 60)} minutes`; };

async function ask(path: string, method: string, body?: unknown): Promise<Response> {
  let r: Response;
  try {
    r = await fetch(base + path, { method, headers: { ...(studio && !FREE.test(path) && { 'X-Workspace': studio }), ...(method !== 'GET' && { 'X-CRM': '1' }), ...(body !== undefined && { 'Content-Type': body instanceof Blob ? 'application/octet-stream' : 'application/json' }) }, body: body === undefined || body instanceof Blob ? body : JSON.stringify(body) });
  } catch { throw new ApiError(OFFLINE, 0); }
  if (r.ok) return r;
  const { detail, code, errors, ...more } = await r.json().then((x) => x ?? {}, () => ({})) as { detail?: unknown; code?: string; errors?: Record<string, string> };
  if (errors && Object.keys(errors).length) throw new ApiError(Object.values(errors)[0], r.status, code, errors);
  if (r.status === 401 && !path.startsWith('/auth/') && path !== '/invites/look') signedOut();
  if ((r.status === 403 && !FREE.test(path)) || code === 'other_studio') refused();
  // Something nobody expected. The number finds it in the server's log.
  const number = r.headers.get('x-request-id'); if (r.status === 500 && number) throw new ApiError(`Something went wrong on the server. Try again. If it happens again, pass on this number: ${number.slice(0, 8)}`, 500, code);
  throw new ApiError(typeof detail === 'string' ? detail : r.status === 422 ? unfilled(detail) : r.status === 429 ? `Too many tries. Try again in ${soon(r.headers.get('retry-after'))}.` : r.status >= 500 ? OFFLINE : 'This did not work. Try again.', r.status >= 502 && r.status <= 504 && typeof detail !== 'string' ? 0 : r.status, code, undefined, more, Number(r.headers.get('retry-after')) || undefined);
}
const json = async <T>(path: string, method: string, body?: unknown): Promise<T> => {
  const r = await ask(path, method, body);
  if (r.status === 204) return null as T;
  return r.json().catch(() => { throw new ApiError(OFFLINE, 0); });
};
/** Downloads a file. A plain link could not say which studio it is for. */
export async function save(path: string, name: string, method = 'GET') {
  const url = URL.createObjectURL(await (await ask(path, method, method === 'GET' ? undefined : {})).blob()), a = document.createElement('a');
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
/** The address of a button that the server sends on to somebody's post, profile or chat. The pages never get that address. */
export const openAt = (lead: string, what: 'post' | 'profile' | 'chat') => `${base}/leads/${encodeURIComponent(lead)}/open/${what}`;
export const get = <T>(path: string) => json<T>(path, 'GET');
export const post = <T>(path: string, body: unknown = {}) => json<T>(path, 'POST', body);
/** For the private audit: which customer is on the screen. All of them were read at once, so the server can't tell. */
export const looked = (customer: string) => void post(`/customers/${encodeURIComponent(customer)}/opened`).catch(() => undefined);
export const put = <T>(path: string, body: unknown) => json<T>(path, 'PUT', body);
export const patch = <T>(path: string, body: unknown) => json<T>(path, 'PATCH', body);
export const del = <T>(path: string) => json<T>(path, 'DELETE');
export const said = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.');
