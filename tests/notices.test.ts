// The bell: what is new, when it was, and what each person switched off.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { PASSWORD, makeApi } from '../dev/fake-api.ts';
import { get, post, put, setBase, setWorkspace } from '../src/app/api.ts';
import { ago, askAgain, split } from '../src/app/notices.ts';

test('when something was, in a few letters', () => {
  const now = new Date(2026, 11, 30, 15, 0).getTime(), at = (...x: [number, number, number, number]) => ago(new Date(2026, ...x).toISOString(), now);
  assert.deepEqual([at(11, 30, 15, 0), at(11, 30, 14, 55), at(11, 30, 8, 0), at(11, 29, 23, 50), at(11, 28, 9, 0), at(11, 3, 9, 0)], ['Now', '5 min', '7 h', 'Yesterday', 'Mon', 'Dec 3']);
});
test('new ones stand first, and an empty group is left out', () => {
  const n = (id: string, read: boolean) => ({ id, read, kind: 'leads', title: 'x', detail: '', page: 'finder', at: '' });
  assert.deepEqual(split([n('a', true), n('b', false)]).map(([name, l]) => [name, l.map((x) => x.id)]), [['New', ['b']], ['Earlier', ['a']]]);
  assert.deepEqual(split([]), []);
});
test('reading and choosing are for one person', async (t) => {
  const { server } = makeApi(); await new Promise<void>((f) => server.listen(0, '127.0.0.1', f)); t.after(() => server.close()); setBase(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  const real = fetch; let jar = ''; globalThis.fetch = (async (url: any, init: any = {}) => { const r = await real(url, { ...init, headers: { ...init.headers, cookie: jar } }), c = r.headers.get('set-cookie'); if (c) jar = c.split(';')[0]; return r; }) as typeof fetch; t.after(() => { globalThis.fetch = real; });
  const enter = async (email: string) => { jar = ''; await post('/auth/sign-in', { email, password: PASSWORD }); setWorkspace((await get<any>('/me')).workspace.id); };
  await enter('owner@example.com');
  assert.deepEqual([(await get<any>('/notifications/count')).unread, (await post<any>('/notifications/read', { id: 'n1' })).unread, (await post<any>('/notifications/read', {})).unread], [2, 1, 0]);
  assert.equal((await put<any[]>('/notifications/choices', { way: 'email', kind: 'budget', on: false })).find((x) => x.kind === 'budget').email, false);
  await enter('member@example.com');
  assert.equal((await get<any>('/notifications/count')).unread, 2); assert.equal((await get<any[]>('/notifications/choices')).some((x) => x.kind === 'budget'), false);
});
test('a "Not now" to alerts is good for 30 days', () => {
  const day = 86_400_000, now = 100 * day;
  assert.deepEqual([null, String(now - day), String(now - 31 * day), 'x'].map((x) => askAgain(x, now)), [true, false, true, true]);
});
