// The second stage: packages, quotes with lines, the activity log, and customers. Group numbers follow PHASE2.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { PASSWORD, makeApi } from '../dev/fake-api.ts';
import { get, post, setBase, setWorkspace } from '../src/app/api.ts';
import { CONFLICT, Sync } from '../src/app/sync.ts';
import { customers, index, mergesOf, perhapsSame, search, talkOf } from '../src/core/customers.ts';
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
test('15.1 and 15.2: every action is in the log once, refused ones are not, and it holds no customer details', async (t) => {
  const { sync } = await start(t), owner = jar; const member = await enter('member@example.com'), add = { type: 'addEnquiry' as const, key: key(), name: 'Grace Holt', via: 'text' as const, address: '416 555 0199', celebration: 'Maternity shoot', city: 'Toronto', day: '', referral: '', words: 'Somewhere warm.' };
  const r = await member.run(add); await member.run(add); await member.run({ type: 'note', key: key(), eventId: r.subjectId!, text: ' ' }); jar = owner; await sync.run(wedding());
  const all = (await get<any>('/activity')).entries, of = (what: string) => all.filter((x: any) => x.what === what); assert.equal(of('added an enquiry').length, 1); assert.equal(of('wrote a note').length, 0); assert.equal(of('added an enquiry')[0].subject.name, 'Grace Holt');
  assert.ok(!/0199|Somewhere|Grace/.test(JSON.stringify(all.map((x: any) => x.what)))); const his = (await get<any>('/activity?member=kiran')).entries; assert.ok(his.length && his.every((x: any) => x.by === 'Kiran Dsouza'));
});
test('15.3: a member cannot read the log', async (t) => { await start(t); await enter('member@example.com'); await assert.rejects(get('/activity'), /owner/); });
test('15.4 and 15.5: lifting one block needs a reason and an owner', async (t) => {
  const { sync } = await start(t), r = sync.state!.restrictions[0], c = { type: 'unrestrict' as const, channel: r.channel, address: r.address, reason: '', confirmed: true }, n = sync.state!.restrictions.length;
  assert.ok((await sync.run({ ...c, key: key() })).errors?.reason); const owner = jar, member = await enter('member@example.com'); assert.match((await member.run({ ...c, key: key(), reason: 'They called' })).errors!.form, /owner/);
  jar = owner; assert.equal((await sync.run({ ...c, key: key(), reason: 'They called' })).ok, true); assert.ok(sync.state!.restrictions.length < n); assert.equal((await get<any>('/activity?kind=contact')).entries[0].reason, 'They called');
});
const person = (sync: Sync, name: string) => [...customers(sync.state!).values()].find((c) => c.name === name)!;
const ask = (x = {}) => ({ type: 'addEnquiry' as const, key: key(), name: 'Grace Holt', via: 'text' as const, address: '416 555 0199', celebration: 'Wedding', city: 'Toronto', day: '', referral: '', words: 'A graceful evening.', ...x });
test('16.1: one person, with open and closed events and every message', async (t) => {
  const { sync } = await start(t), a = await sync.run(ask()), id = person(sync, 'Grace Holt').id; const b = await sync.run(ask({ celebration: 'Family shoot', words: 'Indoors.', contactId: id })); await sync.run({ type: 'lose', key: key(), eventId: b.subjectId!, reason: 'Other' });
  const c = person(sync, 'Grace Holt'); assert.equal([...customers(sync.state!).values()].filter((x) => x.name === 'Grace Holt').length, 1); assert.deepEqual(c.parts.map((p) => [p.event.id, !!p.closed]).sort(), [[a.subjectId, false], [b.subjectId, true]].sort()); assert.deepEqual(talkOf(sync.state!, c).filter((x) => x.m.from === 'customer').map((x) => x.m.text).sort(), ['A graceful evening.', 'Indoors.']);
});
test('16.2: the search ignores capitals and accents, reads digits, and keeps its groups apart', async (t) => {
  const { sync } = await start(t); await sync.run(ask()); const all = index(sync.state!, [{ id: 'f', name: 'Grace Studio', location: 'Toronto, ON', phone: null, email: null, matched_service: null }], (x) => x);
  assert.deepEqual(search(all, 'gráce').map((g) => g.group), ['Customers', 'Found leads', 'Messages']); assert.equal(search(all, '0199')[0].hits[0].title, 'Grace Holt'); assert.equal(search(all, '555-01').some((g) => g.group === 'Customers'), true); assert.equal(search(all, '019').some((g) => g.group === 'Customers'), false); assert.deepEqual(search(all, 'g'), []);
});
test('16.3: a corrected number changes on every event, and the old one stays blocked', async (t) => {
  const { sync } = await start(t), a = await sync.run(ask()), c = person(sync, 'Grace Holt'); await sync.run(ask({ contactId: c.id, celebration: 'Engagement' })); await sync.run({ type: 'restrict', key: key(), eventId: a.subjectId!, reason: 'Asked us to stop' });
  const r = await sync.run({ type: 'customer', key: key(), contactId: c.id, name: c.name, note: '', ways: [{ ...c.ways[0], address: '416 555 0198' }] }); assert.match(r.message, /stays blocked/); assert.deepEqual(person(sync, 'Grace Holt').parts.map((p) => p.event.address), ['416 555 0198', '416 555 0198']); assert.ok(sync.state!.restrictions.some((x) => /0199/.test(x.address)));
  assert.match((await sync.run({ type: 'customer', key: key(), contactId: c.id, name: c.name, note: '', ways: [] })).errors!.ways, /uses this number/);
});
test('16.4 to 16.7: joining, undoing, not the same, and two people at once', async (t) => {
  const { sync } = await start(t); await sync.run(ask()); await sync.run(ask({ name: 'Grace H.', sure: true })); const a = person(sync, 'Grace Holt'), b = person(sync, 'Grace H.'), n = customers(sync.state!).size; assert.deepEqual(perhapsSame(sync.state!, a.id).map((c) => c.id), [b.id]);
  const merge = () => ({ type: 'merge' as const, key: key(), keepId: a.id, otherId: b.id, name: 'Grace Holt', confirmed: true }), other = new Sync(); await other.refresh(); await other.run({ type: 'customer', key: key(), contactId: b.id, name: b.name, note: 'Prefers texts', ways: b.ways });
  assert.equal((await sync.run(merge())).errors?.form, CONFLICT); assert.equal(person(sync, 'Grace H.').note, 'Prefers texts'); assert.equal((await sync.run(merge())).ok, true);
  assert.equal(customers(sync.state!).size, n - 1); assert.equal(person(sync, 'Grace Holt').parts.length, 2); assert.equal(person(sync, 'Grace Holt').ways.length, 1);
  await sync.run(ask({ contactId: a.id, celebration: 'Engagement' })); assert.equal((await sync.run({ type: 'unmerge', key: key(), mergeId: mergesOf(sync.state!, a.id)[0].id })).ok, true); assert.deepEqual([person(sync, 'Grace Holt').parts.length, person(sync, 'Grace H.').parts.length], [2, 1]);
  await sync.run({ type: 'notSame', key: key(), contactIds: [a.id, b.id] }); assert.deepEqual([perhapsSame(sync.state!, a.id), perhapsSame(sync.state!, b.id)], [[], []]);
});
test('5,000 customers and 2,000 events: the list and the search stay quick', () => {
  const contacts = Array.from({ length: 5000 }, (_, i) => ({ id: `c${i}`, name: `Person ${i}`, ways: [{ id: 'w', kind: 'phone' as const, address: `416555${String(i).padStart(4, '0')}` }] })), events = Array.from({ length: 2000 }, (_, i) => ({ id: `e${i}`, title: 'Wedding', place: 'Toronto', contactId: `c${i}`, day: '2027-06-01', owner: 'you', channel: 'text', address: `416555${String(i).padStart(4, '0')}`, stage: 'new', receivedAt: '2026-12-01T10:00', origin: 'Added by hand', missing: [] }));
  const s = { contacts, events, archive: [], threads: {}, bookings: {}, restrictions: [] } as any, from = performance.now(), all = index(s, [], (x) => x), read = performance.now() - from, again = performance.now(); assert.equal(search(all, 'person 4999')[0].hits.length, 1); const found = performance.now() - again;
  assert.ok(read < 600 && found < 100, `${read} ${found}`);
});
