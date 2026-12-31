// The second stage: packages, quotes with lines, the activity log, and customers. Group numbers follow PHASE2.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { PASSWORD, makeApi } from '../dev/fake-api.ts';
import { get, post, setBase, setWorkspace } from '../src/app/api.ts';
import { CONFLICT, Sync } from '../src/app/sync.ts';
import { customers, index, mergesOf, perhapsSame, search, talkOf } from '../src/core/customers.ts';
import { setNow } from '../src/core/model.ts';
import { filled, lateMoney, planOf, received } from '../src/core/payments.ts';
import { lineOf, quoteText, quotesOf, total, type Typed } from '../src/core/stage2.ts';

let jar = ''; const real = fetch;
globalThis.fetch = (async (url: any, init: any = {}) => { const r = await real(url, { ...init, headers: { ...init.headers, cookie: jar } }), c = r.headers.get('set-cookie'); if (c) jar = c.split(';')[0]; return r; }) as typeof fetch;
const enter = async (email: string) => { jar = ''; await post('/auth/sign-in', { email, password: PASSWORD }); setWorkspace((await get<any>('/me')).workspace.id); const sync = new Sync(); await sync.refresh(); return sync; };
async function start(t: any) { const { api, server } = makeApi(); api.operators = ['u1']; await new Promise<void>((f) => server.listen(0, '127.0.0.1', f)); setBase(`http://127.0.0.1:${(server.address() as AddressInfo).port}`); t.after(() => { server.closeAllConnections(); server.close(); }); return { api, sync: await enter('owner@example.com') }; }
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
test('an owner who does not run the service gets no score, no source and none of the operator’s pages', async (t) => {
  const { api } = await start(t); api.operators = [];
  for (const path of ['/activity', '/connections', '/platform', '/lead-key', '/form/alerts']) await assert.rejects(get(path), /Not found/, path);
  const sent = JSON.stringify([await get('/me'), await get('/state'), await get('/leads'), await get('/leads/f2'), await get('/searches'), await get('/system'), await get('/activity/app')]);
  assert.doesNotMatch(sent, /"(score|category|left_out|sources|jobs|conditions|mails|operator|plan|kind":"settings)"/);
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
// ---- payments ----
const DAY0 = '2026-12-14';
async function booked(t: any) {
  const all = await start(t), run = async (c: any) => all.sync.run({ key: key(), ...c }), b = { type: 'book', eventId: 'e3', day: '2027-09-18', more: [], amount: '3500', currency: 'CAD', evidence: 'Signed agreement', deposit: false, by: 'you' };
  const first = await run(b); assert.equal(first.ok, true, JSON.stringify(first.errors)); const pay = (amount: string, x = {}) => run({ type: 'pay', eventId: 'e3', kind: 'payment', on: DAY0, amount, how: 'Cash', note: '', confirmed: true, ...x });
  return { ...all, run, pay, b, m: () => all.sync.state!.money!.e3, split: () => run({ type: 'plan', eventId: 'e3', parts: [{ what: 'Deposit', amount: '1000', due: '2026-12-13' }, { what: 'Balance', amount: '2500', due: '2027-09-18' }] }) };
}
test('18.1 and 18.2: a late deposit is listed until the rest of it is paid', async (t) => {
  const { sync, pay, m, split } = await booked(t); await split(); await pay('400'); assert.deepEqual([m().paid, m().owed, m().late, m().late_since], [40000, 310000, 60000, '2026-12-13']); assert.deepEqual(lateMoney(sync.state!).map((x) => x.event.id), ['e3']); assert.equal(sync.state!.bookings.e3.deposit, 'received');
  assert.deepEqual(filled(planOf(sync.state!, 'e3'), m().paid).map((p) => p.missing), [60000, 250000]);
  await pay('600'); assert.deepEqual([m().late, m().owed, lateMoney(sync.state!).length], [0, 250000, 0]);
});
test('a reminder for a later day holds the late row back', async (t) => {
  const { sync, run, split } = await booked(t); await split(); assert.equal(lateMoney(sync.state!).length, 1); const r = await run({ type: 'remind', eventId: 'e3', on: '2026-12-20', why: 'Asked about the deposit' }); assert.equal(r.ok, true, r.message); assert.equal(lateMoney(sync.state!).length, 0);
});
test('18.3 and 18.4: too much needs a tick, and a mistake is crossed out with a reason', async (t) => {
  const { sync, run, pay, m } = await booked(t); await pay('1000'); assert.match((await pay('2600')).errors!.amount, /2,500 is owed/); assert.equal((await pay('2600', { over: true })).ok, true); assert.deepEqual([m().over, m().owed], [10000, 0]);
  const last = sync.state!.payments!.e3.at(-1)!, cross = (reason: string) => run({ type: 'crossOut', eventId: 'e3', paymentId: last.id, reason }); assert.ok((await cross('')).errors?.reason); assert.equal((await cross('Typed twice')).ok, true); assert.deepEqual([m().owed, sync.state!.payments!.e3.at(-1)!.crossed!.reason], [250000, 'Typed twice']);
});
test('18.5: a new amount asks for the parts again, and the currency stays while payments are on record', async (t) => {
  const { run, pay, split, b, sync } = await booked(t); await split(); await pay('1000'); const change = { ...b, change: true, amount: '4000' };
  assert.ok((await run(change)).errors?.parts); const parts = [{ what: 'Deposit', amount: '1000', due: '2026-12-13' }, { what: 'Balance', amount: '3000', due: '2027-09-18' }]; assert.ok((await run({ ...change, parts: [parts[0]] })).errors?.parts); assert.equal((await run({ ...change, parts })).ok, true); assert.equal(sync.state!.money!.e3.owed, 300000);
  assert.ok((await run({ ...change, currency: 'USD' })).errors?.currency);
});
test('18.6: after cancelling nothing is owed, and a closed record takes a refund up to what was paid', async (t) => {
  const { run, pay, split, m, sync } = await booked(t); await split(); await pay('1000'); await run({ type: 'cancel', eventId: 'e3', reason: 'Other', keep: false }); assert.ok(sync.state!.archive.some((a) => a.id === 'e3')); assert.deepEqual([m().agreed, m().paid, m().owed, m().late], [null, 100000, 0, 0]);
  assert.equal((await pay('1000', { kind: 'refund' })).ok, true); assert.equal((await pay('1', { kind: 'refund' })).ok, false); assert.equal((await pay('1')).ok, false);
});
test('18.7: reports keep currencies apart, and count what came in by its day', async (t) => {
  const { sync, pay } = await booked(t); await pay('400', { on: '2026-11-30' }); await pay('600'); const ids = [...sync.state!.events, ...sync.state!.archive].map((e) => e.id), cad = (p: 'month' | 'year' | 'all') => received(sync.state!, ids, p).find((x) => x.currency === 'CAD')!;
  assert.deepEqual([cad('month').received, cad('year').received], [60000, 100000]); assert.equal(cad('all').owed, Object.values(sync.state!.money!).filter((x) => x.currency === 'CAD').reduce((n, x) => n + x.owed, 0));
  const two = { money: { a: { agreed: 100, paid: 40, owed: 60, late: 0, late_since: null, over: 0, currency: 'CAD' }, b: { agreed: 200, paid: 50, owed: 150, late: 10, late_since: DAY0, over: 0, currency: 'USD' } }, payments: {}, bookings: {} } as any; assert.deepEqual(received(two, ['a', 'b'], 'all').map((x) => [x.currency, x.owed, x.late]), [['CAD', 60, 0], ['USD', 150, 10]]);
});
test('18.8: at midnight a part becomes late by itself', async (t) => {
  const { api, sync, run, m } = await booked(t); await run({ type: 'plan', eventId: 'e3', parts: [{ what: 'All', amount: '3500', due: DAY0 }] }); assert.equal(m().late, 0); api.now = '2026-12-15T00:01'; setNow(api.now); await sync.refresh(); assert.equal(m().late, 350000); setNow('2026-12-14T10:00');
});
test('18.9: a payment that was sent twice, or whose answer was lost, is there once', async (t) => {
  const { api, sync } = await booked(t), c = { type: 'pay' as const, key: key(), eventId: 'e3', kind: 'payment' as const, on: DAY0, amount: '500', how: 'Card', note: '', confirmed: true }; await Promise.all([sync.run(c), sync.run(c)]); assert.equal(sync.state!.payments!.e3.length, 1);
  const lost = { ...c, key: key(), amount: '200' }; api.down = 'after'; assert.equal((await sync.run(lost)).ok, false); api.down = ''; assert.equal((await sync.run(lost)).ok, true); assert.equal(sync.state!.payments!.e3.length, 2);
});
test('a deposit is recorded together with the booking, and the log says the amount but nobody’s name', async (t) => {
  const { sync } = await start(t), b = { type: 'book' as const, eventId: 'e3', day: '2027-09-18', more: [], amount: '3500', currency: 'CAD' as const, evidence: 'Signed agreement', deposit: true, by: 'you' };
  assert.ok((await sync.run({ ...b, key: key(), paid: { amount: '', on: DAY0, how: 'Cash' } })).errors?.['paid.amount']); assert.equal((await sync.run({ ...b, key: key(), paid: { amount: '500', on: DAY0, how: 'Cash' } })).ok, true); assert.equal(sync.state!.money!.e3.paid, 50000);
  await sync.run({ type: 'pay', key: key(), eventId: 'e3', kind: 'payment', on: DAY0, amount: '250', how: 'Cash', note: 'From her mother', confirmed: true }); assert.equal((await get<any>('/activity?kind=money')).entries[0].what, 'recorded a payment of 250 CAD');
});
