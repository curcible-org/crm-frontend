// The business's mailbox on the pages: what is sent and when it is not, the pause, calls, and what an alert says.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { readFileSync } from 'node:fs';
import { PASSWORD, makeApi } from '../dev/fake-api.ts';
import { ApiError, get, post, put, setBase, setWorkspace } from '../src/app/api.ts';
import { Sync } from '../src/app/sync.ts';
import { dayWords, missing, timeWords, zoneWords } from '../src/public/check.ts';

let jar = '', base = ''; const real = fetch;
globalThis.fetch = (async (url: any, init: any = {}) => { const r = await real(url, { ...init, headers: { ...init.headers, cookie: jar } }), c = r.headers.get('set-cookie'); if (c) jar = c.split(';')[0]; return r; }) as typeof fetch;
const enter = async (email = 'owner@example.com') => { jar = ''; await post('/auth/sign-in', { email, password: PASSWORD }); setWorkspace((await get<any>('/me')).workspace.id); const s = new Sync(); await s.refresh(); return s; };
async function start(t: any) { const { api, server } = makeApi(); await new Promise<void>((f) => server.listen(0, '127.0.0.1', f)); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; setBase(base); t.after(() => { server.closeAllConnections(); server.close(); }); return { api, sync: await enter() }; }
const box = { address: 'hello@studio.example', user: '', password: 'only-a-test', postal: '9 Real Street', imap_host: 'imap.studio.example', smtp_host: 'smtp.studio.example' };
const refusal = (f: Promise<unknown>, code: string) => assert.rejects(f, (e: ApiError) => e.code === code);

test('an email that was approved is in the conversation, once', async (t) => {
  const { sync } = await start(t); await put('/mailbox', box); const e = sync.state!.events.find((x) => x.channel === 'email' && x.owner && x.stage !== 'booked')!, path = `/records/${e.id}/email`, about = await get<any>(path);
  const body = { to: e.address, subject: 'Your day', text: `Hello${about.ending}`, confirmed: true, next: { none: 'Test' }, follow: false, key: 'one-key-1' };
  assert.equal((await post<any>(path, body)).state, 'sent'); assert.equal((await post<any>(path, body)).state, 'sent'); await sync.refresh();
  assert.equal(sync.state!.threads[e.id].filter((m) => m.from === 'studio' && m.text === body.text).length, 1);
  assert.equal((await post<any>(path, { ...body, subject: 'lost', key: 'one-key-2' })).state, 'unknown'); assert.equal((await get<any>(path)).mails.at(-1).state, 'unknown');
});
test('anybody can pause, and only an owner starts it again', async (t) => {
  const { sync } = await start(t); await put('/mailbox', box); const e = sync.state!.events.find((x) => x.channel === 'email' && x.owner)!, about = await get<any>(`/records/${e.id}/email`);
  await enter('member@example.com'); assert.equal((await post<any>('/mailbox/pause', { on: true })).paused, true); await assert.rejects(post('/mailbox/pause', { on: false }), (x: ApiError) => x.status === 403);
  await enter(); await refusal(post(`/records/${e.id}/email`, { to: e.address, subject: 'x', text: `Hello${about.ending}`, confirmed: true, next: { none: 'x' }, key: 'one-key-3' }), 'paused');
});
test('a visitor books a free time, and nobody else gets it', async (t) => {
  const { sync } = await start(t), calls = { days: [0, 1, 2, 3, 4], from: '09:00', to: '10:00', minutes: 30 }, f = await put<any>('/form', { on: true, welcome: '', thanks: '', ask: [], privacy_url: null, elsewhere: '', sites: [], calls }), path = `${base}/public/forms/${f.link.split('/').pop()}`;
  const look = async () => await (await real(path)).json() as any, about = await look(), [day, [time]] = Object.entries<string[]>(about.calls.times)[0], [at, id] = about.stamp.split('.');
  const send = async () => real(path, { method: 'POST', body: JSON.stringify({ ref: crypto.randomUUID(), stamp: `${Number(at) - 60_000}.${id}`, name: 'June Park', reply_by: 'phone', address: '416 555 0177', kind: 'Wedding', day: '', place: '', words: '', website: '', call: `${day}T${time}` }) });
  assert.equal((await send()).status, 200); await sync.refresh(); const e = sync.state!.events.find((x) => x.call)!; assert.deepEqual(e.call, { at: `${day}T${time}`, minutes: 30 });
  assert.ok(!(await look()).calls.times[day].includes(time)); const again = await send(); assert.equal(again.status, 422); assert.ok((await again.json() as any).errors.call);
  assert.equal((await sync.run({ type: 'call', key: 'c1', eventId: e.id, at: '' })).ok, true); assert.ok(!sync.state!.events.find((x) => x.id === e.id)!.call);
});
test('days and times in words do not move with the visitor’s time zone', () => {
  assert.equal(dayWords('2026-12-16'), 'Wednesday, December 16'); assert.deepEqual(['00:15', '09:30', '12:00', '16:45'].map(timeWords), ['12:15 am', '9:30 am', '12:00 pm', '4:45 pm']); assert.equal(zoneWords('America/New_York'), 'New York time');
  assert.deepEqual(missing({ name: 'June', reply_by: 'phone', address: '416 555 0177', kind: 'x', day: '', place: '', words: '', website: '', call: '2026-12-16T09:30' }, []), {});
});
test('an alert says nothing about anybody, and the worker keeps nothing', () => { const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'); assert.doesNotMatch(sw, /\.data\b|caches|'fetch'/); });
