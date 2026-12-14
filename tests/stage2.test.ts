// The second stage: packages, quotes with lines, the activity log, and customers. Group numbers follow PHASE2.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { PASSWORD, makeApi } from '../dev/fake-api.ts';
import { get, post, setBase, setWorkspace } from '../src/app/api.ts';
import { Sync } from '../src/app/sync.ts';
import { lineOf, quoteText, quotesOf, total, type Typed } from '../src/core/stage2.ts';

let jar = ''; const real = fetch;
globalThis.fetch = (async (url: any, init: any = {}) => { const r = await real(url, { ...init, headers: { ...init.headers, cookie: jar } }), c = r.headers.get('set-cookie'); if (c) jar = c.split(';')[0]; return r; }) as typeof fetch;
const enter = async (email: string) => { jar = ''; await post('/auth/sign-in', { email, password: PASSWORD }); setWorkspace((await get<any>('/me')).workspace.id); const sync = new Sync(); await sync.refresh(); return sync; };
async function start(t: any) { const { api, server } = makeApi(); await new Promise<void>((f) => server.listen(0, '127.0.0.1', f)); setBase(`http://127.0.0.1:${(server.address() as AddressInfo).port}`); t.after(() => { server.closeAllConnections(); server.close(); }); return { api, sync: await enter('owner@example.com') }; }
let n = 0; const key = () => `s${++n}`;
const wedding = (x = {}) => ({ type: 'package' as const, key: key(), name: 'Wedding, 8 hours', service: 'wedding', includes: ['Two photographers', 'One album'], amount: '3,200', currency: 'CAD' as const, ...x });
const line = (text: string, amount: string, less = false): Typed => ({ text, amount, less });
const quote = (lines: Typed[], x = {}) => ({ type: 'quote' as const, key: key(), eventId: 'e3', amount: String(total(lines).cents / 100), currency: 'CAD' as const, expires: '2027-01-10', next: '2026-12-20', confirmed: true, lines, ...x });

test('17.1 to 17.4: a quote copies the price list and never changes afterwards', async (t) => {
  const { sync } = await start(t); assert.equal((await sync.run(wedding())).ok, true); const p = sync.state!.packages![0], all = [lineOf(p), line('Second photographer', '400'), line('Friends', '100', true)];
  assert.equal(total(all).cents, 350000); assert.equal((await sync.run(quote(all, { packageId: p.id }))).ok, true);
  await sync.run(wedding({ id: p.id, amount: '3,600' })); const e = () => sync.state!.events.find((x) => x.id === 'e3')!;
  assert.deepEqual(quotesOf(sync.state!, e()).map((q) => q.cents), [350000]); assert.equal(sync.state!.packages![0].cents, 360000);
  assert.equal((await sync.run(quote(all.slice(0, 2)))).ok, true); assert.deepEqual(quotesOf(sync.state!, e()).map((q) => [q.version, q.cents]), [[2, 360000], [1, 350000]]); assert.equal(e().quote!.amount, 'CAD 3,600');
  await sync.run({ type: 'packageOff', key: key(), id: p.id, off: true }); assert.equal((await sync.run(quote(all, { packageId: p.id }))).ok, false);
});
test('17.5: another currency and a total of zero are refused', async (t) => {
  const { sync } = await start(t); await sync.run(wedding({ currency: 'USD' })); const p = sync.state!.packages![0];
  assert.ok((await sync.run(quote([lineOf(p)], { packageId: p.id }))).errors); assert.ok((await sync.run(quote([line('A', '100'), line('B', '100', true)]))).errors);
});
test('17.6: a lead that names no amount is valued from packages of the same kind', async (t) => {
  const { sync } = await start(t), low = async () => (await get<any>('/leads/f2')).opportunity.value_low; assert.equal(await low(), 280000);
  await sync.run(wedding()); assert.equal(await low(), 320000); await sync.run({ type: 'packageOff', key: key(), id: sync.state!.packages![0].id, off: true }); assert.equal(await low(), 280000);
});
test('17.7: a member quotes from a package and cannot change the list', async (t) => {
  const { sync } = await start(t); await sync.run(wedding()); const p = sync.state!.packages![0], member = await enter('member@example.com');
  assert.match((await member.run(wedding())).errors!.form, /owner/); assert.equal((await member.run(quote([lineOf(p)], { packageId: p.id }))).ok, true);
});
test('a copied quote has every line, the total and the end', () => {
  const text = quoteText({ title: 'Wedding', studio: 'North', currency: 'CAD', cents: 310050, expires: '2027-01-10', lines: [{ text: 'Day', cents: 320050 }, { text: 'Friends', cents: -10000 }] });
  for (const part of ['Day: CAD 3,200.50', 'Friends: -CAD 100', 'Total: CAD 3,100.50', 'January 10, 2027']) assert.ok(text.includes(part), part);
});
test('a quote from before lines were kept shows its amount', () => { assert.deepEqual(quotesOf({} as any, { id: 'x', quote: { version: 1, amount: 'USD 950', issued: '2026-01-01', expires: '2026-01-10' } }).map((q) => [q.cents, q.currency, q.lines.length]), [[95000, 'USD', 0]]); });
