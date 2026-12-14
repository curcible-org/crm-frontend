// The second stage against a real backend, step by step as it gets them. Like real.test.ts, it runs only when asked:
//   REAL2=http://127.0.0.1:8105 node --test tests/real2.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { get, post, put, setBase, setWorkspace } from '../src/app/api.ts';
import { Sync, type AnyCommand } from '../src/app/sync.ts';
import { TODAY, addDays } from '../src/core/model.ts';
import { lineOf, quoteText, quotesOf, total, type Typed } from '../src/core/stage2.ts';

const REAL = process.env.REAL2 ?? '', only = { skip: REAL ? false : 'set REAL2 to the address of a second stage development backend' };
let jar = ''; const real = fetch;
if (REAL) {
  if (!/^http:\/\/(127\.0\.0\.1|localhost):81\d\d$/.test(REAL)) throw new Error('REAL2 must be a development backend on this computer, ports 8100 to 8199.');
  setBase(REAL);
  globalThis.fetch = (async (url: any, init: any = {}) => { const r = await real(url, { ...init, headers: { ...init.headers, cookie: jar } }), c = r.headers.get('set-cookie'); if (c) jar = c.split(';')[0]; return r; }) as typeof fetch;
}
const stamp = Date.now().toString(36), password = `practice-${stamp}`, key = () => crypto.randomUUID(), line = (text: string, amount: string, less = false): Typed => ({ text, amount, less });
async function studio(tag: string) {
  jar = ''; await post('/auth/sign-up', { name: 'Rae Lin', email: `${tag}-${stamp}@example.com`, password, studio: `${tag} ${stamp}` }); setWorkspace((await get<any>('/me')).workspace.id);
  await put('/workspace', { services: ['wedding', 'family_portraits'], timezone: 'America/Toronto' }); const sync = new Sync(); await sync.refresh();
  const send = (c: Record<string, unknown>) => sync.run({ key: key(), ...c } as AnyCommand), run = async (c: Record<string, unknown>) => { const r = await send(c); assert.ok(r.ok, `${c.type}: ${r.message} ${JSON.stringify(r.errors)}`); return r; };
  const add = async (name: string, address: string) => { const id = (await run({ type: 'addEnquiry', name, via: 'text', address, celebration: 'Wedding', city: 'Toronto', day: addDays(TODAY, 120), referral: '', words: 'Hello.' })).subjectId!; return id; };
  return { sync, send, run, add };
}

test('step 1: the price list, and quotes that never change afterwards', only, async (t) => {
  const { sync, send, run, add } = await studio('prices'), id = await add('Grace Holt', '416 555 0199'), event = () => sync.state!.events.find((e) => e.id === id)!, packs = () => sync.state!.packages ?? [];
  const pack = { type: 'package', name: 'Wedding, 8 hours', service: 'wedding', includes: ['Two photographers', 'One album'], amount: '3,200', currency: 'CAD' };
  await t.test('a package keeps what was typed', async () => { await run(pack); const p = packs()[0]; assert.deepEqual([p.name, p.service, p.includes, p.cents, p.currency, p.active], ['Wedding, 8 hours', 'wedding', ['Two photographers', 'One album'], 320000, 'CAD', true]); });
  const sum = (lines: Typed[]) => String(total(lines).cents / 100), quote = (lines: Typed[], x = {}) => ({ type: 'quote', eventId: id, amount: sum(lines), currency: 'CAD', expires: addDays(TODAY, 20), next: addDays(TODAY, 5), confirmed: true, lines, ...x });
  const lines = () => [lineOf(packs()[0]), line('Second photographer', '400.50'), line('Friends', '100', true)];
  await t.test('17.1: a quote with extras and a discount', async () => { await run(quote(lines(), { packageId: packs()[0].id })); const q = quotesOf(sync.state!, event())[0]; assert.equal(q.cents, 350050); assert.equal(q.package, 'Wedding, 8 hours'); assert.equal(q.lines!.length, 3); assert.ok(quoteText(q).includes('Second photographer')); });
  await t.test('17.4: a new price leaves the sent quote alone', async () => { const before = JSON.stringify(quotesOf(sync.state!, event())); await run({ ...pack, id: packs()[0].id, amount: '3600' }); assert.equal(packs()[0].cents, 360000); assert.equal(JSON.stringify(quotesOf(sync.state!, event())), before); });
  await t.test('a second quote comes first', async () => { await run(quote(lines().slice(0, 2))); assert.deepEqual(quotesOf(sync.state!, event()).map((q) => [q.version, q.cents]), [[2, 400050], [1, 350050]]); });
  await t.test('a quote without lines, with and without a package', async () => { const plain = { ...quote([line('A', '900')]), lines: undefined }; await run(plain); await run({ ...plain, packageId: packs()[0].id }); assert.equal(quotesOf(sync.state!, event()).length, 4); });
  await t.test('what is wrong is said on its field', async () => {
    const errors = async (c: Record<string, unknown>) => { const r = await send(c); assert.equal(r.ok, false, JSON.stringify(c)); return Object.keys(r.errors!); };
    assert.deepEqual((await errors({ ...pack, name: '', amount: 'ten' })).sort(), ['amount', 'name']); assert.deepEqual(await errors({ ...pack, service: 'skydiving' }), ['service']);
    for (const c of [quote([line('A', '100'), line('B', '100', true)]), quote([line('A', '100')], { amount: '90' }), quote([line('', '100')]), quote([lineOf(packs()[0])], { packageId: packs()[0].id, currency: 'USD' })]) { const k = await errors(c); assert.ok(k.every((x) => ['lines', 'amount', 'currency', 'form', 'packageId'].includes(x)), k.join()); t.diagnostic(k.join()); }
  });
  await t.test('17.3: taken off the list, and back', async () => { const p = packs()[0]; await run({ type: 'packageOff', id: p.id, off: true }); assert.equal(packs()[0].active, false); assert.equal((await send(quote([lineOf(p)], { packageId: p.id }))).ok, false); await run({ type: 'packageOff', id: p.id, off: false }); });
  await t.test('another page gets the same', async () => { const again = new Sync(); await again.refresh(); assert.deepEqual(again.state!.packages, sync.state!.packages); assert.deepEqual(again.state!.quotes, sync.state!.quotes); });
});
