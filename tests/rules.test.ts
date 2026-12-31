import test from 'node:test';
import assert from 'node:assert/strict';
import { makeState, REFERRAL_EXAMPLE } from './sample.ts';
import { actionsFor, apply, askOf, buildToday, consequences, draftFor, openTasks, publicTextProblems, smsLink } from '../src/core/rules.ts';
import { NOW } from '../src/core/model.ts';
import type { State } from '../src/core/model.ts';
import type { Command } from '../src/core/rules.ts';

const ids = (s: State) => buildToday(s).queue.map((r) => r.id);
const go = (s: State, c: Command) => { const r = apply(s, c); assert.ok(r.ok, r.message); return r.state; };
const outbound = (s: State) => s.history.filter((h) => /Reported by staff/.test(h.text)).length;
const log = (eventId: string, channel: any, over = {}): Command => ({ type: 'logContact', key: `k-${eventId}`, eventId, channel, at: '2026-12-14T09:55', confirmed: true, next: { on: '2026-12-15' }, ...over });

test('order follows UX-01, one row per subject, waiting and bookings apart', () => {
  const t = buildToday(makeState());
  assert.deepEqual(t.groups.map((g) => [g.id, g.rows.map((r) => r.id)]), [['answer', ['e1']], ['overdue', ['e2']], ['today', ['e4']], ['verify', ['s1', 's2']]]);
  assert.deepEqual(t.held.map((r) => r.id), ['e5'], 'do not contact: kept apart, outside the count');
  assert.deepEqual(t.waiting.map((r) => r.id), ['e7', 'e3']);
  assert.deepEqual(t.upcoming.map((r) => r.id), ['e6']);
  assert.equal(new Set(t.queue.map((r) => r.id)).size, t.queue.length);
  assert.equal(t.queue[0].owed.big, '42 min');
});

test('replaying the completed form adds no task, alert or row', () => {
  const s = makeState();
  for (const completeness of ['complete', 'partial'] as const) {
    const r = apply(s, { type: 'receiveForm', ref: 'PF-7Q2M', completeness, phone: '416 555 0142', at: NOW });
    assert.ok(r.replayed); assert.equal(r.state, s);
  }
  assert.equal(openTasks(s, 'e1').length, 1); assert.equal(s.jobs.length, 1);
});

test('a partial with the same phone is flagged, never merged or queued', () => {
  const s = makeState(); assert.equal(s.sources.find((x) => x.id === 'p1')!.possibleMatch, 'e1');
  const r = go(s, { type: 'receiveForm', ref: 'PF-NEW1', completeness: 'partial', phone: '1 (416) 555-0142', at: NOW });
  const p = r.sources.find((x) => x.ref === 'PF-NEW1')!;
  assert.equal(p.possibleMatch, 'e1'); assert.equal(p.eventId, null); assert.deepEqual(ids(r), ids(s)); assert.equal(r.tasks.length, s.tasks.length); assert.equal(r.jobs.length, 1);
  const linked = go(s, { type: 'resolvePartial', key: 'k', sourceId: 'p1', decision: 'link' });
  assert.equal(linked.events.length, s.events.length); assert.equal(openTasks(linked, 'e1').length, 1);
});

test('claiming records an owner and no contact', () => {
  const s = go(makeState(), { type: 'claim', key: 'k', eventId: 'e1' });
  assert.equal(s.events.find((e) => e.id === 'e1')!.owner, 'you'); assert.equal(outbound(s), outbound(makeState())); assert.equal(ids(s)[0], 'e1');
});

test('logging contact needs a claim, the right channel, a past time, a next step and a confirmation', () => {
  const s = makeState();
  assert.equal(apply(s, log('e1', 'text')).ok, false);
  const c = go(s, { type: 'claim', key: 'c', eventId: 'e1' });
  assert.match(apply(c, log('e1', 'email')).message, /asked for a text/);
  assert.ok(apply(c, log('e1', 'text', { confirmed: false })).errors!.confirmed);
  assert.ok(apply(c, log('e1', 'text', { at: '2026-12-14T10:01' })).errors!.at);
  assert.ok(apply(c, log('e1', 'text', { next: { on: '2026-12-14' } })).errors!.next);
  assert.ok(apply(c, log('e1', 'text', { next: { none: ' ' } })).errors!.next);
  const d = go(c, log('e1', 'text'));
  assert.deepEqual(openTasks(d, 'e1').map((t) => [t.purpose, t.due.slice(0, 10)]), [['check-back', '2026-12-15']]);
  assert.ok(!ids(d).includes('e1')); assert.ok(buildToday(d).waiting.some((r) => r.id === 'e1'));
  assert.equal(outbound(d), outbound(c) + 1);
  const again = apply(d, log('e1', 'text')); assert.ok(again.replayed); assert.equal(again.state, d);
  assert.equal(apply(d, log('e1', 'text', { at: '2026-12-14T09:50' })).ok, false, 'same key, different details');
});

test('a reply cancels only its own follow-up and surfaces review work', () => {
  const s = makeState(), r = go(s, { type: 'recordReply', key: 'r', eventId: 'e2', at: '2026-12-14T09:40', note: 'Looks good' });
  assert.equal(r.tasks.find((t) => t.id === 't2')!.state, 'cancelled');
  assert.deepEqual(openTasks(r, 'e2').map((t) => t.purpose), ['review-reply']);
  assert.deepEqual(r.tasks.find((t) => t.id === 't3'), s.tasks.find((t) => t.id === 't3'), 'the other event of the same contact is untouched');
  assert.deepEqual(ids(r).slice(0, 2), ['e1', 'e2'], 'both sit in the first group, earliest due first');
  for (const id of ['e1', 'e3', 'e4', 'e5', 'e6', 'e7']) assert.deepEqual(r.events.find((e) => e.id === id), s.events.find((e) => e.id === id));
  assert.match(draftFor(s, s.events[1]), /checking in on the quote/); assert.match(draftFor(r, r.events[1]), /Thank you for your reply/);
  const twice = go(r, { type: 'recordReply', key: 'r2', eventId: 'e2', at: '2026-12-14T09:50', note: 'One more thing' });
  assert.equal(openTasks(twice, 'e2').length, 1);
  const other = go(s, { type: 'recordReply', key: 'r', eventId: 'e3', at: '2026-12-14T09:40', note: '' });
  assert.equal(other.tasks.find((t) => t.id === 't2')!.state, 'open'); assert.equal(other.tasks.find((t) => t.id === 't3')!.state, 'cancelled');
});

test('Do not contact blocks outbound work and offers no other channel', () => {
  const s = makeState(), row = buildToday(s).held.find((r) => r.id === 'e5')!;
  assert.deepEqual(actionsFor(s, row).map((a) => a.id), ['restriction', 'reply', 'close']);
  for (const ch of ['email', 'phone', 'text']) assert.match(apply(s, log('e5', ch)).message, /Do not contact/);
  const after = go(s, { type: 'recordReply', key: 'r', eventId: 'e5', at: '2026-12-14T09:40', note: 'Call me' });
  assert.equal(apply(after, log('e5', 'email')).ok, false, 'an inbound reply is kept but does not lift the restriction');
  const closed = go(s, { type: 'closeFollowUp', key: 'x', eventId: 'e5', reason: 'Asked not to be emailed' });
  assert.ok(![...ids(closed), ...buildToday(closed).held.map((r) => r.id)].includes('e5')); assert.equal(outbound(closed), outbound(s));
  const typed = go(s, { type: 'addEnquiry', key: 'a', name: 'H Osei', via: 'email', address: ' Harold@Example.com ', celebration: 'Portrait', city: 'Brampton', day: '', referral: '', words: '' });
  assert.ok(buildToday(typed).held.find((r) => r.who === 'H Osei')!.blocked, 'the restriction follows the address');
});

test('an unverified post has no task and no contact; checking it creates one event with one task', () => {
  const s = makeState(), r = go(s, { type: 'verify', key: 'v', sourceId: 's1', confirmed: true });
  assert.equal(apply(s, { type: 'verify', key: 'v', sourceId: 's1', confirmed: false }).ok, false);
  assert.equal(r.tasks.length, s.tasks.length + 1); assert.equal(r.events.length, s.events.length + 1);
  const row = buildToday(r).queue.find((x) => x.title === 'Quinceañera')!;
  assert.equal(row.kind, 'event'); assert.equal(row.who, 'Name not known'); assert.equal(row.day, null); assert.equal(row.place, 'Plano, Texas');
  assert.ok(!ids(r).includes('s1')); assert.equal(outbound(r), outbound(s));
  assert.deepEqual(publicTextProblems(r, draftFor(r, row.event!)), []);
  assert.deepEqual(publicTextProblems(r, 'Text 416 555 0142 or me@example.com, CAD 900, ask Nadia Rahman'), ['an email address', 'a phone number', 'a price', 'a customer’s name (Nadia Rahman)']);
  assert.equal(apply(r, { type: 'verify', key: 'v2', sourceId: 's1', confirmed: true }).ok, false);
});

test('a restricted post can only be put off or dismissed', () => {
  const s = makeState();
  assert.equal(apply(s, { type: 'verify', key: 'v', sourceId: 's2', confirmed: true }).ok, false);
  const d = go(s, { type: 'defer', key: 'd', sourceId: 's2', on: '2026-12-16', reason: 'Waiting for group access' });
  assert.ok(!ids(d).includes('s2')); assert.equal(d.tasks.length, s.tasks.length); assert.equal(d.sources.find((x) => x.id === 's2')!.revisitOn, '2026-12-16');
  assert.ok(buildToday(d).waiting.some((r) => r.id === 's2'));
  assert.deepEqual(Object.keys(apply(s, { type: 'defer', key: 'd', sourceId: 's2', on: '2026-12-14', reason: '' }).errors!), ['on', 'reason']);
  assert.ok(!buildToday(go(s, { type: 'dismiss', key: 'x', sourceId: 's2', reason: 'Job is filled' })).waiting.some((r) => r.id === 's2'));
});

test('a referral by hand makes one source, one event and one task, once', () => {
  const s = makeState(), c: Command = { type: 'addEnquiry', key: 'a1', ...REFERRAL_EXAMPLE }, r = go(s, c), twice = apply(r, c);
  assert.equal(r.events.length, s.events.length + 1); assert.equal(r.sources.length, s.sources.length + 1); assert.equal(r.tasks.length, s.tasks.length + 1); assert.equal(r.jobs.length, s.jobs.length);
  assert.ok(twice.replayed); assert.equal(twice.state, r);
  assert.equal(buildToday(r).queue[1].event!.referral, 'Juniper Lane Events');
  assert.ok(!r.events.some((e) => e.title.includes('Juniper')), 'the planner is not an event'); assert.equal(outbound(r), outbound(s));
});

test('a failed save changes nothing and the retry works', () => {
  const s = { ...makeState(), failNextSave: true }, c: Command = { type: 'claim', key: 'k', eventId: 'e1' }, r = apply(s, c);
  assert.equal(r.ok, false); assert.deepEqual({ ...r.state, failNextSave: true }, s); assert.ok(apply(r.state, c).ok);
});


test('reset is deterministic and the stated consequences match what happens', () => {
  assert.deepEqual(makeState(), makeState());
  const s = go(makeState(), { type: 'claim', key: 'c', eventId: 'e1' });
  assert.deepEqual(consequences(s, log('e1', 'text')), ['Finishes the first reply', 'Reminds you Tue, Dec 15', 'Adds one line to the history', 'Sends nothing']);
  assert.deepEqual(consequences(s, log('e1', 'text', { confirmed: false })), []);
});
test('the texting link carries the number and the words, and is empty for a number that cannot be dialled', () => {
  assert.equal(smsLink('(416) 555-0142', 'Hi Ana & co?'), 'sms:+14165550142?&body=Hi%20Ana%20%26%20co%3F'); assert.equal(smsLink('1 416 555 0142', 'x'), 'sms:+14165550142?&body=x');
  assert.equal(smsLink('+44 20 7946 0958', 'x'), 'sms:+442079460958?&body=x'); assert.equal(smsLink('555-0142', 'x'), ''); assert.equal(smsLink('ana@example.com', 'x'), '');
});
test('a place that is on the record is asked about by its name', () => {
  const m = { label: 'Venue or place', ask: 'Do you have a place in mind?' }; assert.equal(askOf({ place: 'Niagara-on-the-Lake' }, m), 'Is it still Niagara-on-the-Lake?'); assert.equal(askOf({ place: 'Toronto, ON, Canada' }, m), 'Is it still Toronto?'); assert.equal(askOf({ place: '' }, m), m.ask); assert.equal(askOf({ place: 'Toronto' }, { label: 'Budget', ask: 'B?' }), 'B?');
});
