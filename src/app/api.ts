// The one way to the backend. The session is a cookie that this code cannot read, so no key is ever kept here.
export const OFFLINE = 'The server is not answering. Check your connection, then try again.';
export class ApiError extends Error {
  status: number; code: string;
  constructor(message: string, status: number, code = '') { super(message); this.status = status; this.code = code; }
}
let base = '/api', signedOut = () => {}, refused = () => {}, studio = '';
/** The studio this page shows. The server refuses a request that names another one than the open one. */
export const setWorkspace = (id: string) => { studio = id; };
const FREE = /^\/(auth|invites\/(look|accept))\b|^\/me$|^\/workspace\/switch$/;
export const setBase = (url: string) => { base = url; };
/** Called when the server says nobody is signed in any more. */
export const onSignedOut = (f: () => void) => { signedOut = f; };

/** Called when the server says this person may not do this. They may have been removed from the studio. */
export const onRefused = (f: () => void) => { refused = f; };

async function ask(path: string, method: string, body?: unknown): Promise<Response> {
  let r: Response;
  try {
    r = await fetch(base + path, { method, headers: { ...(studio && !FREE.test(path) && { 'X-Workspace': studio }), ...(method !== 'GET' && { 'X-CRM': '1' }), ...(body !== undefined && { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch { throw new ApiError(OFFLINE, 0); }
  if (r.ok) return r;
  const { detail, code } = await r.json().then((x) => x ?? {}, () => ({})) as { detail?: unknown; code?: string };
  if (r.status === 401 && !path.startsWith('/auth/') && path !== '/invites/look') signedOut();
  if ((r.status === 403 && !FREE.test(path)) || code === 'other_studio') refused();
  throw new ApiError(typeof detail === 'string' ? detail : r.status === 422 ? 'Something in this form is not filled in correctly.' : r.status === 429 ? 'Too many tries. Wait a few minutes, then try again.' : r.status >= 500 ? OFFLINE : 'This did not work. Try again.', r.status >= 502 && r.status <= 504 && typeof detail !== 'string' ? 0 : r.status, code);
}
const json = async <T>(path: string, method: string, body?: unknown): Promise<T> => {
  const r = await ask(path, method, body);
  if (r.status === 204) return null as T;
  return r.json().catch(() => { throw new ApiError(OFFLINE, 0); });
};
/** Downloads a file. A plain link could not say which studio it is for. */
export async function save(path: string, name: string) {
  const url = URL.createObjectURL(await (await ask(path, 'GET')).blob()), a = document.createElement('a');
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
export const get = <T>(path: string) => json<T>(path, 'GET');
export const post = <T>(path: string, body: unknown = {}) => json<T>(path, 'POST', body);
export const put = <T>(path: string, body: unknown) => json<T>(path, 'PUT', body);
export const patch = <T>(path: string, body: unknown) => json<T>(path, 'PATCH', body);
export const del = <T>(path: string) => json<T>(path, 'DELETE');
export const said = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.');
