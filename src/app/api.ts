// The one way to the backend. The session is a cookie that this code cannot read, so no key is ever kept here.
export const OFFLINE = 'The server is not answering. Check your connection, then try again.';
export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}
let base = '/api', signedOut = () => {}, refused = () => {};
export const setBase = (url: string) => { base = url; };
/** Called when the server says nobody is signed in any more. */
export const onSignedOut = (f: () => void) => { signedOut = f; };

/** Called when the server says this person may not do this. They may have been removed from the studio. */
export const onRefused = (f: () => void) => { refused = f; };

async function ask(path: string, method: string, body?: unknown): Promise<Response> {
  let r: Response;
  try {
    r = await fetch(base + path, { method, headers: { ...(method !== 'GET' && { 'X-CRM': '1' }), ...(body !== undefined && { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch { throw new ApiError(OFFLINE, 0); }
  if (r.ok) return r;
  const detail = await r.json().then((x) => x.detail, () => null);
  if (r.status === 401 && !path.startsWith('/auth/') && path !== '/invites/look') signedOut();
  if (r.status === 403 && path !== '/me' && !path.startsWith('/auth/') && !path.startsWith('/invites/')) refused();
  throw new ApiError(typeof detail === 'string' ? detail : r.status === 422 ? 'Something in this form is not filled in correctly.' : r.status === 429 ? 'Too many tries. Wait a few minutes, then try again.' : r.status >= 500 ? OFFLINE : 'This did not work. Try again.', r.status >= 502 && r.status <= 504 && typeof detail !== 'string' ? 0 : r.status);
}
const json = async <T>(path: string, method: string, body?: unknown): Promise<T> => {
  const r = await ask(path, method, body);
  if (r.status === 204) return null as T;
  return r.json().catch(() => { throw new ApiError(OFFLINE, 0); });
};
export const get = <T>(path: string) => json<T>(path, 'GET');
export const post = <T>(path: string, body: unknown = {}) => json<T>(path, 'POST', body);
export const put = <T>(path: string, body: unknown) => json<T>(path, 'PUT', body);
export const patch = <T>(path: string, body: unknown) => json<T>(path, 'PATCH', body);
export const del = <T>(path: string) => json<T>(path, 'DELETE');
export const said = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.');
