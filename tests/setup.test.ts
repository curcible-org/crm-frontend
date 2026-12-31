// The talk that sets a business up: what is typed by hand, and the way from the first words to an approved profile.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { PASSWORD, makeApi } from '../dev/fake-api.ts';
import { ApiError, get, post, put, setBase, setWorkspace } from '../src/app/api.ts';
import { nextSearch } from '../src/app/found.ts';
import type { Workspace } from '../src/app/session.ts';
import { NOTHING, knownOf, siteIn, tooMuch, typedOf, type Talk } from '../src/core/setup.ts';

test('a list is typed with one thing on each line, and comes back the same', () => {
  const known = { about: 'Flowers.', target_clients: ['couples, engaged this year'], wants: ['weddings'], avoids: [], different: '', goals: ['more calls'] };
  assert.deepEqual(knownOf(typedOf(known)), known);
  assert.deepEqual(knownOf({ ...typedOf(NOTHING), wants: ' weddings \n\nweddings\nparties' }).wants, ['weddings', 'parties']);
  assert.deepEqual(Object.values(tooMuch(typedOf(known))).filter(Boolean), []);
  assert.ok(tooMuch({ ...typedOf(known), wants: 'x'.repeat(81) }).wants); assert.ok(tooMuch({ ...typedOf(known), goals: [...'123456789'].join('\n') }).goals);
});
test('the website in an answer is named, and an email address is not one', () => {
  for (const [said, site] of [['It’s www.Rosewood.com, have a look', 'rosewood.com'], ['https://rosewood.co/weddings', 'rosewood.co'], ['rosewood.flowers', 'rosewood.flowers'], ['it’s rosewood dot com', 'rosewood.com'], ['maya@rosewood.com', ''], ['I don’t have one. Sorry', '']]) assert.equal(siteIn(said), site, said);
});
test('a new owner talks, approves, and the next search knows it. Changed later, only the profile changes', async (t) => {
  const { server } = makeApi(); await new Promise<void>((f) => server.listen(0, '127.0.0.1', f)); setBase(`http://127.0.0.1:${(server.address() as AddressInfo).port}`); t.after(() => { server.closeAllConnections(); server.close(); });
  let jar = ''; const real = fetch; globalThis.fetch = (async (url: any, init: any = {}) => { const r = await real(url, { ...init, headers: { ...init.headers, cookie: jar } }), c = r.headers.get('set-cookie'); if (c) jar = c.split(';')[0]; return r; }) as typeof fetch; t.after(() => { globalThis.fetch = real; });
  await post('/auth/sign-in', { email: 'new@example.com', password: PASSWORD }); const me = await get<{ workspace: Workspace }>('/me'); setWorkspace(me.workspace.id); assert.equal(me.workspace.onboarded, false);
  let talk = await get<Talk>('/onboarding'); assert.equal(talk.lines.length, 1);
  await assert.rejects(post('/onboarding', { text: 'fail' }), (e: ApiError) => e.status === 502);
  for (const text of ['I’m Maya, I’m a florist', 'rosewood.example', 'Whole weddings', 'Plano, TX', 'Funerals']) talk = await post<Talk>('/onboarding', { text });
  assert.ok(talk.done); assert.deepEqual(await get('/onboarding'), talk);
  const w = await post<Workspace>('/onboarding/finish', { setup: talk.setup });
  assert.equal(w.onboarded, true); assert.deepEqual(w.profile?.avoids, ['Funerals']); assert.equal(nextSearch(w, [])?.places[0].name, 'Plano, TX');
  const later = await put<Workspace>('/profile', { ...w.profile, target_clients: ['venues'], wants: [] });
  assert.deepEqual([later.profile?.wants, later.target_clients, later.name], [[], ['venues'], 'Rosewood Flowers']);
});
