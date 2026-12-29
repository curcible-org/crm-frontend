// What strangers write must not act for the person who reads it, and nobody ends up in another account unseen.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { PASSWORD, makeApi } from '../dev/fake-api.ts';
import { ApiError, get, patch, post, setBase, setWorkspace } from '../src/app/api.ts';
import { cell } from '../src/app/cell.ts';
import { clients, service } from '../src/app/leadchat.ts';
import { STUDIO } from '../src/core/model.ts';
import { publicTextProblems } from '../src/core/rules.ts';
import { makeStudio } from './sample.ts';

let jar = ''; const real = fetch;
globalThis.fetch = (async (url: any, init: any = {}) => { const r = await real(url, { ...init, headers: { ...init.headers, cookie: jar } }), c = r.headers.get('set-cookie'); if (c) jar = c.split(';')[0]; return r; }) as typeof fetch;
async function start(t: any) {
  const { api, server } = makeApi(); await new Promise<void>((f) => server.listen(0, '127.0.0.1', f)); setBase(`http://127.0.0.1:${(server.address() as AddressInfo).port}`); jar = '';
  t.after(() => { server.closeAllConnections(); server.close(); }); return api;
}
const enter = async (email: string) => { jar = ''; await post('/auth/sign-in', { email, password: PASSWORD }); const me = await get<any>('/me'); setWorkspace(me.workspace.id); return me; };

test('a formula stays text when contacts are copied', () => {
  for (const x of ['=1+1', ' =1', '\u200b=1', '＝1', '@x', '-cmd', "'=1", '"=1', '"Rose', '\n=1']) assert.ok(cell(x).startsWith("'"), JSON.stringify(x));
  assert.equal(cell('Hi;=1+1'), "Hi;'=1+1"); assert.equal(cell('a\tb\nc'), 'a b c');
  for (const x of ['+1 416 555 0100', 'Rose Hall', 'a; b', '', "'t Hooft", '-5']) assert.equal(cell(x), x);
  assert.equal(cell(null), '');
});
test('a name that a stranger chose cannot stop every public reply', () => {
  const s = makeStudio(), reply = 'Hello, we are happy to help. We do work like this. Could you send us a private message?';
  for (const name of ['re', 'Hello', 'we', 'message', 'a', 'We will', 'Could Smith', 'Hello Smith']) { s.contacts[0].name = name; assert.deepEqual(publicTextProblems(s, reply), [], name); }
  s.contacts[0].name = 'Zoë Quux'; assert.deepEqual(publicTextProblems(s, 'Hello zoë quux!'), ['a customer’s name (Zoë Quux)']);
  s.contacts[0].name = 'Ann (x'; assert.equal(publicTextProblems(s, 'For Ann (x, hi').length, 1);
});
test('the password is chosen with the link, which says whose it is', async (t) => {
  await start(t);
  const { link, status } = await post<any>('/auth/sign-up', { name: 'June', email: 'June@example.com', studio: 'June Studio' }), token = link.split('/').at(-1);
  assert.equal(status, 'confirm_email'); await assert.rejects(get('/me'), (e: ApiError) => e.status === 401);
  assert.deepEqual(await post('/auth/link', { access_token: token }), { email: 'june@example.com', joins: null });
  await post('/auth/new-password', { access_token: token, password: 'long-enough-1' }); assert.equal((await get<any>('/me')).workspace.name, 'June Studio');
  await assert.rejects(post('/auth/link', { access_token: token }), (e: ApiError) => e.status === 400); // it works once
  assert.deepEqual(await post('/auth/sign-up', { name: 'X', email: 'owner@example.com', studio: 'X' }), { status: 'confirm_email' }); // says nothing about accounts
});
test('nobody becomes an owner without saying yes', async (t) => {
  const api = await start(t); await enter('owner@example.com'); const them = api.spaces.s1.team.find((m: any) => m.user === 'u2')!;
  const ask = async () => { await enter('owner@example.com'); await patch(`/team/${them.id}`, { role: 'owner' }); return enter('member@example.com'); };
  let me = await ask(); assert.equal(me.workspace.role, 'member'); assert.ok(me.offer);
  me = await post(`/offers/${me.offer}/decline`); assert.equal(me.workspace.role, 'member'); assert.equal(me.offer, null);
  me = await ask(); me = await post(`/offers/${me.offer}/accept`); assert.equal(me.workspace.role, 'owner'); assert.equal(me.offer, null);
});

test('a name that is ours, or only plain words with marks, stops no public reply', () => {
  const s = makeStudio(), text = `Hello, ${STUDIO} here. We do work like this. Could you send us a private message?`;
  for (const name of [STUDIO, 'here. We', 'Hello,']) { s.contacts[0].name = name; assert.deepEqual(publicTextProblems(s, text), [], name); }
});
test('a service with the name of something inside JavaScript is only words', () => {
  assert.equal(service('constructor'), 'Constructor');
  assert.deepEqual(clients({ type: 'business', services: ['constructor'], city: 'x', radius_miles: 1 } as never), []);
});
