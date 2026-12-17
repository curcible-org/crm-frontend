// C3.3: who is on the day's list, what a reminder is, what a first reply says, and that a preview is the copy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, inbox, type CrmCommand } from '../src/core/crm.ts';
import { draftFor, inWords, openTasks, ownOf, placed, startWith } from '../src/core/rules.ts';
import { GAP, buildToday, leadsFor, openingFor, promises, rowFor, type Studio } from '../src/core/studio.ts';
import { makeStudio } from './sample.ts';

let n = 0;
type Loose = { type: CrmCommand['type'] } & Record<string, unknown>;
const go = (s: Studio, c: Loose) => act(s, { key: `o${++n}`, ...c } as unknown as CrmCommand);
const yes = (s: Studio, c: Loose) => { const r = go(s, c); assert.ok(r.ok, r.message); return r.state; };
const kinds = (s: Studio, id: string) => openTasks(s, id).map((t) => t.purpose).sort();

test('somebody who may not be written to is out of the list, the count and the inbox badge, and can still be read', () => {
  const s = makeStudio(), was = buildToday(s).queue, first = was.find((r) => r.event && r.task?.purpose === 'respond')!, t = yes(s, { type: 'restrict', eventId: first.id, reason: 'Asked by phone' }), day = buildToday(t);
  assert.ok(day.queue.every((r) => !r.blocked)); assert.equal(day.queue.length, was.length - 1);
  assert.ok(day.held.some((r) => r.id === first.id && r.blocked)); assert.equal(startWith(day.queue)!.id, day.queue[0].id);
  assert.ok(rowFor(t, first.id) && leadsFor(t).some((l) => l.id === first.id) && promises(t).some((p) => p.row.id === first.id), 'the record, Leads and Follow-ups still find it');
  assert.equal(inbox(t).find((x) => x.id === first.id)?.needs ?? false, false);
});
test('an own reminder never counts as an answer, and a second one takes its place', () => {
  const s = makeStudio(), talk = s.threads.e8?.length, r = go(s, { type: 'remind', eventId: 'e8', on: '2026-12-20', why: 'Check the calendar', internal: true });
  assert.match(r.message, /Priya still needs an answer\. Nothing was sent/); assert.deepEqual(kinds(r.state, 'e8'), ['internal', 'review-reply']);
  assert.ok(buildToday(r.state).groups[0].rows.some((x) => x.id === 'e8')); assert.equal(r.state.threads.e8?.length, talk); assert.equal(r.state.events.find((e) => e.id === 'e8')!.stage, s.events.find((e) => e.id === 'e8')!.stage);
  const again = go(r.state, { type: 'remind', eventId: 'e8', on: '2026-12-21', why: 'Ask Mel', internal: true }); assert.match(again.message, /old reminder is replaced/); assert.equal(openTasks(again.state, 'e8').filter((t) => t.purpose === 'internal').length, 1);
  const own = ownOf(again.state, 'e8')!, done = go(again.state, { type: 'closeFollowUp', eventId: 'e8', reason: '', taskId: own.id }); assert.match(done.message, /Nothing was sent/); assert.deepEqual(kinds(done.state, 'e8'), ['review-reply']);
  assert.equal(go(done.state, { type: 'closeFollowUp', eventId: 'e8', reason: '', taskId: own.id }).ok, false);
});
test('an own reminder stays through contact and stands apart from the follow-up', () => {
  let s = yes(makeStudio(), { type: 'remind', eventId: 'e12', on: '2026-12-18', why: 'Pack lights', internal: true }); s = yes(s, { type: 'remind', eventId: 'e12', on: '2026-12-20', why: 'Ask about the ferry' });
  assert.deepEqual(openTasks(s, 'e12').map((t) => [t.purpose, t.due.slice(0, 10)]), [['internal', '2026-12-18'], ['check-back', '2026-12-20']]);
  assert.deepEqual(promises(s).filter((p) => p.row.id === 'e12').map((p) => p.kind), ['own', 'follow']);
  assert.deepEqual(kinds(yes(s, { type: 'recordReply', eventId: 'e12', at: '2026-12-14T09:50', note: 'Yes' }), 'e12'), ['internal', 'review-reply']);
});
test('a first reply speaks to what was asked and promises nothing', () => {
  const s = makeStudio(), e = { ...s.events.find((x) => x.id === 'e1')!, day: '2027-04-17', place: 'Toronto', channel: 'text' as const, quote: undefined, headline: undefined, missing: [{ label: 'Budget', ask: 'Do you have a budget in mind?' }, { label: 'Venue or place', ask: 'Do you have a place in mind?' }] };
  const say = (words: string, more = {}) => draftFor(s, { ...e, words, ...more });
  const day = say('Are you available on April 17?'); assert.match(day, /check whether we are free that day, and text you back here/); assert.doesNotMatch(day, /budget|Is it still|price|we are available|\$|CAD/i);
  assert.match(say('How much do you charge?'), /work out a price, and text you back here\. Do you have a budget in mind\?/);
  assert.match(say('Are you free, and what does it cost?', { channel: 'email' }), /free that day and work out a price, and email you back here/);
  assert.ok(GAP.test(say('Do you shoot on film?')), 'a question the app cannot answer is a gap that stops Copy'); assert.ok(!GAP.test(say('We are getting married')));
  assert.ok(!GAP.test(openingFor(makeStudio(), rowFor(makeStudio(), 'e1')!)));
});
test('whose turn it is, in words', () => { assert.equal(inWords('Added by hand, no reply yet'), 'Added by hand, you have not answered yet'); assert.equal(inWords('Call back'), 'Call back'); });
test('a post without a place never reads "in Place not known"', () => {
  assert.equal(placed('Wedding', 'Place not known', ' in '), 'Wedding, place not known'); assert.equal(placed('Wedding', 'Dallas', ' in '), 'Wedding in Dallas');
});
