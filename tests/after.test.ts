// After the job (group 19) and message templates (group 20) of PHASE2.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { PASSWORD, makeApi } from '../dev/fake-api.ts';
import { get, post, setBase, setWorkspace } from '../src/app/api.ts';
import { Sync } from '../src/app/sync.ts';
import { ASK, allDue, canBeDone, dueNow, partOf, stepsOf, ticked } from '../src/core/after.ts';
import { setNow } from '../src/core/model.ts';
import { fill, hasGap, known, templatesFor } from '../src/core/templates.ts';
import { owedText, unsure, usual } from '../src/core/payments.ts';
import { customers } from '../src/core/customers.ts';
import { rowFor } from '../src/core/studio.ts';

let jar = ''; const real = fetch, KEPT = '2026-12-14T10:00';
globalThis.fetch = (async (url: any, init: any = {}) => { const r = await real(url, { ...init, headers: { ...init.headers, cookie: jar } }), c = r.headers.get('set-cookie'); if (c) jar = c.split(';')[0]; return r; }) as typeof fetch;
const enter = async (email: string) => { jar = ''; await post('/auth/sign-in', { email, password: PASSWORD }); setWorkspace((await get<any>('/me')).workspace.id); const sync = new Sync(); await sync.refresh(); return sync; };
let n = 0;
/** Bela's couple shoot, e16, is on December 27 for CAD 650. */
async function at(t: any, day: string) {
  const { api, server } = makeApi(); await new Promise<void>((f) => server.listen(0, '127.0.0.1', f)); setBase(`http://127.0.0.1:${(server.address() as AddressInfo).port}`); t.after(() => { server.closeAllConnections(); server.close(); setNow(KEPT); }); api.now = `${day}T10:00`;
  const sync = await enter('owner@example.com'), run = (c: any) => sync.run({ ...c, key: `f${++n}` }), s = () => sync.state!, e = (id = 'e16') => s().events.find((x) => x.id === id)!, done = (eventId = 'e16', yes = true) => run({ type: 'done', eventId, done: yes });
  return { api, sync, run, s, e, done, step: (text: string, yes = true) => run({ type: 'step', eventId: 'e16', stepId: stepsOf(s(), 'e16').find((x) => x.text === text)!.id, done: yes }) };
}
test('19.1: the day after, Today asks, and a done shoot has its steps with the right days', async (t) => {
  const { s, e, done } = await at(t, '2026-12-28'); assert.ok(dueNow(s()).some((d) => d.eventId === 'e16' && d.stepId === ASK)); assert.equal(partOf(s(), e()), 'after');
  assert.equal((await done()).ok, true); assert.deepEqual(stepsOf(s(), 'e16').map((x) => [x.text, x.due]), [['Edit the pictures', '2027-01-10'], ['Deliver the gallery', '2027-01-17'], ['Collect the balance', '2027-01-17'], ['Ask for a review', '2027-01-26']]);
  assert.equal(partOf(s(), e()), 'after'); assert.equal(e().stage, 'booked'); assert.ok(!dueNow(s()).some((d) => d.eventId === 'e16')); assert.equal(allDue(s()).filter((d) => d.row.id === 'e16' && d.step).length, 4); assert.equal((await done()).ok, false);
});
test('19.2: before the last day it is not offered, and the server refuses it', async (t) => {
  const { s, e, done } = await at(t, '2026-12-26'); assert.equal(canBeDone(s(), e()), false); assert.equal((await done()).ok, false); assert.equal(partOf(s(), e()), 'next');
  s().moreDays.e16 = ['2026-12-28']; setNow('2026-12-27T20:00'); assert.equal(canBeDone(s(), e()), false, 'a second day is still to come'); s().moreDays.e16 = []; assert.equal(canBeDone(s(), e()), true, 'on the day itself it is');
});
test('19.3: changing the business’s list changes no shoot that is already done, and only an owner can', async (t) => {
  const { s, run, done, sync } = await at(t, '2026-12-28'); await done(); const items = s().checklist!.filter((i) => i.text !== 'Ask for a review').concat({ text: 'Send the album proofs', days: 40 } as any);
  assert.ok((await run({ type: 'checklist', items: [{ text: 'A', days: -1 }] })).errors?.['items.0']); assert.equal((await run({ type: 'checklist', items })).ok, true); const other = s().events.find((x) => x.stage === 'booked' && x.day! < '2026-12-28' && x.id !== 'e16')!; await done(other.id);
  assert.ok(stepsOf(s(), 'e16').some((x) => x.text === 'Ask for a review')); assert.deepEqual(stepsOf(s(), other.id).map((x) => x.text).slice(-1), ['Send the album proofs']); assert.ok(sync);
  const member = await enter('member@example.com'); assert.match((await member.run({ type: 'checklist', key: `f${++n}`, items })).errors!.form, /owner/);
});
test('19.4 and 19.5: the balance ticks itself, and a shoot is finished only while every step is done', async (t) => {
  const { s, e, run, done, step } = await at(t, '2026-12-28'), balance = () => ticked(s(), 'e16', stepsOf(s(), 'e16').find((x) => x.money)!); await done(); assert.match((await step('Collect the balance')).errors!.form, /by itself/); assert.equal(balance(), false);
  await run({ type: 'pay', eventId: 'e16', kind: 'payment', on: '2026-12-28', amount: '650', how: 'Card', note: '', confirmed: true }); assert.equal(balance(), true); for (const x of ['Edit the pictures', 'Deliver the gallery', 'Ask for a review']) assert.equal((await step(x)).ok, true); assert.equal(partOf(s(), e()), 'finished');
  await step('Edit the pictures', false); assert.equal(partOf(s(), e()), 'after'); await step('Edit the pictures'); await run({ type: 'crossOut', eventId: 'e16', paymentId: s().payments!.e16[0].id, reason: 'Wrong person' }); assert.equal(balance(), false); assert.equal(partOf(s(), e()), 'after');
});
test('19.6: a shoot that did not happen is cancelled, without steps', async (t) => { const { s, run } = await at(t, '2026-12-28'); assert.equal((await run({ type: 'cancel', eventId: 'e16', reason: 'Other', keep: false })).ok, true); assert.ok(!s().steps?.e16 && !s().due!.some((d) => d.eventId === 'e16')); });
test('a done shoot is not cancelled or moved, its amount can change, and "not done" keeps the ticks', async (t) => {
  const { s, e, run, done, step } = await at(t, '2026-12-28'), book = { type: 'book', eventId: 'e16', day: '2026-12-27', more: [], amount: '700', currency: 'CAD', evidence: 'Signed agreement', deposit: false, by: 'you', change: true }; await done(); await step('Edit the pictures');
  assert.ok((await run({ type: 'cancel', eventId: 'e16', reason: 'Other', keep: false })).errors); assert.ok((await run({ ...book, day: '2027-03-01' })).errors?.day); const r = await run(book); assert.equal(r.ok, true, r.message); assert.ok(s().bookings.e16.done, 'a new amount keeps it done');
  await done('e16', false); assert.equal(partOf(s(), e()), 'after'); await done(); assert.ok(stepsOf(s(), 'e16')[0].done);
});
test('the steps of one shoot can be changed, and a wrong one is named', async (t) => {
  const { s, run, done } = await at(t, '2026-12-28'); await done(); const was = stepsOf(s(), 'e16'); assert.ok((await run({ type: 'steps', eventId: 'e16', steps: [{ text: 'Print', due: '' }] })).errors?.['steps.0']);
  await run({ type: 'steps', eventId: 'e16', steps: [{ id: was[0].id, text: was[0].text, due: '2027-02-01' }, { text: 'Print', due: '2027-01-02' }] }); assert.deepEqual(stepsOf(s(), 'e16').map((x) => [x.text, x.due]), [['Print', '2027-01-02'], ['Edit the pictures', '2027-02-01']]);
});

const tpl = (x = {}) => ({ type: 'template', name: 'Payment', for: 'any', use: 'Payment', subject: '', text: 'Hi {first name}, {owed} was due on {due} for {date}.', ...x });
test('20.1: a template is filled from the record, and using it records nothing', async (t) => {
  const { s, run } = await at(t, '2026-12-14'); await run({ type: 'plan', eventId: 'e16', parts: [{ what: 'Deposit', amount: '250', due: '2026-12-10' }, { what: 'Rest', amount: '400', due: '2026-12-27' }] }); await run(tpl()); const row = rowFor(s(), 'e16')!, log = s().history.length, text = fill(s().templates![0].text, known(s(), row, 'Studio North', 'Asha'));
  assert.match(text, /^Hi Bela, CAD 650 was due on .*Dec\w* 10 for .*Dec\w* 27\.$/); assert.ok(!hasGap(text)); assert.equal(s().history.length, log); assert.equal(templatesFor(s(), row)[0].use, 'Payment');
});
test('20.2: what is not known is a gap, and nothing owed is never asked for', async (t) => {
  const { s } = await at(t, '2026-12-14'), free = s().events.find((e) => !e.day && e.contactId && e.channel !== 'public')!, has = known(s(), rowFor(s(), free.id)!, 'Studio North', 'Asha'); assert.equal(fill('On {date}, {owed}', has), 'On [date], [owed]'); assert.ok(hasGap(fill('{date}', has)));
});
test('the amount next to a day is the one for that day, and owed stays the total', async (t) => {
  const { s, run } = await at(t, '2026-12-14'), say = () => fill('{due amount} by {due}, {owed} in all', known(s(), rowFor(s(), 'e16')!, 'Studio North', 'Asha')), plan = (...parts: [string, string][]) => run({ type: 'plan', eventId: 'e16', parts: parts.map(([amount, due]) => ({ what: 'Part', amount, due })) });
  await plan(['250', '2026-12-14'], ['400', '2027-02-12']); assert.match(say(), /^CAD 250 by .*Dec\w* 14, CAD 650 in all$/);
  await plan(['100', '2026-12-14'], ['150', '2026-12-14'], ['400', '2027-02-12']); assert.match(say(), /^CAD 250 by .*Dec\w* 14, CAD 650 in all$/, 'two parts of one day belong together');
  await run({ type: 'pay', eventId: 'e16', kind: 'payment', amount: '50', on: '2026-12-14', how: 'Cash', note: '', confirmed: true }); assert.match(say(), /^CAD 200 by .*Dec\w* 14, CAD 600 in all$/, 'only the unpaid rest');
  await plan(); assert.equal(say(), '[due amount] by [due], CAD 600 in all');
});
test('20.3: a wrong word in braces is refused and named', async (t) => { const { s, run } = await at(t, '2026-12-14'); assert.match((await run(tpl({ text: 'Hi {frist name}' }))).errors!.text, /\{frist name\}/); assert.equal(s().templates?.length ?? 0, 0); });
test('20.5: a public reply never gets a name or a price', async (t) => {
  const { s } = await at(t, '2026-12-14'), row = rowFor(s(), 'e16')!, open = { ...row, event: { ...row.event!, channel: 'public' as const } }; assert.equal(fill('{first name} {quote} {owed} {package}', known(s(), open, 'Studio North', 'Asha')), '[first name] [quote] [owed] [package]'); assert.equal(known(s(), open, 'Studio North', 'Asha')['due amount'], undefined);
});
test('filling happens once: braces in a name stay as they are', () => { assert.equal(fill('Hi {first name}, {nothing}', { 'first name': '{owed}', owed: 'CAD 5' }), 'Hi {owed}, [nothing]'); });
test('anybody can change and remove a template, and one for texts is not offered for emails', async (t) => {
  const { s, run } = await at(t, '2026-12-14'); await run(tpl({ for: 'text' })); await run(tpl({ name: 'Mail', for: 'email', subject: 'About {event}' })); const row = rowFor(s(), 'e16')!; assert.deepEqual(templatesFor(s(), row).map((x) => x.name), [row.event!.channel === 'email' ? 'Mail' : 'Payment']);
  const member = await enter('member@example.com'), id = member.state!.templates![0].id; assert.equal((await member.run({ type: 'templateOff', key: `f${++n}`, id })).ok, true); assert.equal(member.state!.templates!.length, 1);
});
test('a deposit without its amount makes the sum uncertain, until the amount is added', async (t) => {
  const { s, run } = await at(t, '2026-12-14'), id = s().events.find((x) => s().bookings[x.id]?.deposit === 'received')!.id, m = () => s().money![id]; assert.equal(unsure(s(), id), true); assert.match(owedText(s(), id, m(), true), /^Up to CAD/); assert.equal(known(s(), rowFor(s(), id)!, 'N', 'A').owed, '', 'a message never asks for a sum that may be wrong'); assert.equal(usual(s(), id), '');
  await run({ type: 'pay', eventId: id, kind: 'payment', on: '2026-12-14', amount: '500', how: 'Card', note: '', confirmed: true }); assert.equal(unsure(s(), id), false); assert.match(owedText(s(), id, m(), true), /^CAD/); assert.equal(usual(s(), id), 'Card');
});
test('a customer’s events: the soonest to come first, then no day, then the past; "open" says only what the next event does not', () => {
  const e = (id: string, day: string | null) => ({ id, title: `T${id}`, contactId: 'c', day, stage: 'new', receivedAt: '2026-12-01T10:00', channel: 'text', address: null, missing: [], origin: 'x', place: 'x' }), s: any = { contacts: [{ id: 'c', name: 'A' }], events: [e('1', '2026-03-01'), e('2', '2027-03-01'), e('3', null), e('4', '2027-02-01'), e('5', '2026-11-01')], archive: [], threads: {}, bookings: {}, moreDays: {}, money: {} }, c = customers(s).get('c')!;
  assert.deepEqual(c.parts.map((p) => p.event.id), ['4', '2', '3', '5', '1']); assert.equal(c.next!.event.id, '4'); assert.ok(!c.open.includes('T4') && c.open.includes('T2')); assert.equal(customers({ ...s, events: [e('4', '2027-02-01')] }).get('c')!.open, '');
});
