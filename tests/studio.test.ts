import test from 'node:test';
import assert from 'node:assert/strict';
import { act, dayUse, leadsFor, milestones, GAP, openingFor, pick, promises, rowFor, t12, weekendOf, willSay, type BookCommand } from '../src/core/studio.ts';
import { makeStudio } from './sample.ts';
import { buildToday, consequences, labelOf, openTasks } from '../src/core/rules.ts';
import { addDays, month, weekday } from '../src/core/model.ts';

test('the fuller day keeps the same order and adds no new rule', () => {
  const t = buildToday(makeStudio());
  assert.deepEqual(t.groups.map((g) => [g.id, g.rows.map((r) => r.id)]), [['answer', ['e11', 'e8', 'e1']], ['overdue', ['e10', 'e2']], ['today', ['e4', 'e17']], ['verify', ['s1', 's2']]]); assert.deepEqual(t.held.map((r) => r.id), ['e5']);
});

test('a booking needs date, amount, currency and evidence; the deposit stays a separate fact', () => {
  const s = makeStudio(), c: BookCommand = { type: 'book', key: 'k', eventId: 'e2', day: '', amount: '', currency: '', evidence: ' ', deposit: false };
  assert.deepEqual(Object.keys(act(s, c).errors!), ['day', 'amount', 'currency', 'evidence']);
  const ok = { ...c, day: '2027-02-20', amount: '1,850', currency: 'CAD' as const, evidence: 'Signed agreement' }, r = act(s, ok);
  assert.ok(r.ok); assert.deepEqual(r.state.bookings.e2, { amount: 'CAD 1,850', evidence: 'Signed agreement', deposit: 'not recorded', by: 'you' });
  assert.equal(openTasks(r.state, 'e2').length, 0); assert.equal(openTasks(r.state, 'e3').length, 1, 'the same customer’s other event is untouched');
  assert.ok(act(r.state, ok).replayed); assert.match(act(s, { ...ok, eventId: 'e1' }).message, /Claim/);
  assert.equal(act({ ...s, failNextSave: true }, ok).ok, false); assert.equal(s.events.find((e) => e.id === 'e2')!.stage, 'quoted');
});

test('the conversation follows what was logged, once', () => {
  const s = makeStudio(), log = { type: 'logContact', key: 'l', eventId: 'e2', channel: 'email', at: '2026-12-14T09:50', confirmed: true, next: { on: '2026-12-16' } } as const;
  const a = act(s, log, 'Hello Meera'), b = act(a.state, log, 'Hello Meera');
  assert.equal(a.state.threads.e2.length, s.threads.e2.length + 1); assert.equal(a.state.threads.e2.at(-1)!.text, 'Hello Meera'); assert.equal(b.state.threads.e2.length, a.state.threads.e2.length);
  assert.equal(act(s, { ...log, confirmed: false }).state.threads.e2.length, s.threads.e2.length);
});

test('views, search and sort', () => {
  const s = makeStudio(), l = leadsFor(s), n = (view: any, o = {}) => pick(l, { view, q: '', stage: '', sort: 'due', ...o }).map((x) => x.id);
  assert.deepEqual(n('unassigned'), ['e1']); assert.deepEqual(n('requests'), ['s1', 's2']); assert.deepEqual(n('review').sort(), ['p1', 's1', 's2']);
  assert.equal(n('partners').length, 2); assert.equal(n('archived').length, 3);
  assert.ok(l.filter((x) => x.views.includes('partners')).every((x) => x.value === ''), 'a partner has no value of its own');
  assert.deepEqual(n('all', { q: 'meera' }).sort(), ['e2', 'e3']); assert.deepEqual(n('all', { q: '555-0142' }), ['e1']); assert.deepEqual(n('all', { q: 'zzz' }), []);
  for (const desc of [false, true]) assert.equal(pick(l, { view: 'all', q: '', stage: '', sort: 'day', desc }).at(-1)!.id, 'e7', 'no date sorts last both ways');
  const gone = act(s, { type: 'dismiss', key: 'd', sourceId: 's1', reason: 'Filled' }).state;
  assert.ok(pick(leadsFor(gone), { view: 'archived', q: '', stage: '', sort: 'due' }).some((x) => x.id === 's1'));
});

test('dates: shared days, promises and milestones', () => {
  const s = makeStudio(), u = dayUse(leadsFor(s));
  assert.deepEqual(u.filter((d) => d.shared).map((d) => d.day), ['2027-01-09', '2027-06-12']);
  assert.ok(leadsFor(s).every((l) => !l.day || ['Sat', 'Sun'].includes(weekday(l.day))), 'the main day of every fixture is on a weekend');
  assert.equal(promises(s)[0].day, '2026-12-12'); assert.ok(promises(s).every((p) => p.row.event));
  assert.deepEqual(milestones(s, s.events.find((e) => e.id === 'e2')!).map((m) => m.label), ['Enquiry', 'Quote sent', 'Follow-up was due', 'Today', 'Quote ends', 'Engagement shoot']);
});

test('every date lands on the Saturday of its own weekend, across month ends', () => {
  assert.deepEqual(['2027-06-12', '2027-01-24', '2027-01-20', '2027-01-31', '2027-03-29'].map(weekendOf), ['2027-06-12', '2027-01-23', '2027-01-23', '2027-01-30', '2027-04-03']);
});

test('times and system messages are put in plain words', () => {
  assert.equal(t12('00:05, 09:18, 12:00 and 16:30'), '12:05 AM, 9:18 AM, 12:00 PM and 4:30 PM');
  const s = makeStudio(), will = willSay(consequences(s, { type: 'recordReply', key: 'r', eventId: 'e9', at: '2026-12-14T09:50', note: '' }));
  assert.equal(will, 'The old reminder is cancelled. Their reply goes on your list for today. Nothing is sent.');
});

test('a promised follow-up starts from the promise, a first reply still thanks them', () => {
  const s = makeStudio(), text = (id: string) => openingFor(s, rowFor(s, id)!);
  assert.match(text('e10'), /getting back to you about your maternity shoot/); assert.doesNotMatch(text('e10'), /Thank you for writing/); assert.match(text('e1'), /Thank you for writing/);
  assert.ok(GAP.test(text('e8')) && GAP.test(text('e10')), 'an owed answer leaves a marked gap'); assert.ok(!GAP.test(text('e1')) && !/budget/.test(text('e8')));
});

test('an enquiry without a name shows the post’s title, and no message ever uses it as a name', () => {
  const title = 'Looking for a wedding photographer in October';
  for (const id of ['e2', 'e8', 'e10', 'e15', 'e11']) {
    const s = makeStudio(), e = s.events.find((x) => x.id === id)!; Object.assign(e, { contactId: null, headline: title });
    assert.equal(rowFor(s, id)!.who, title); assert.equal(leadsFor(s).find((l) => l.id === id)!.name, title);
    const text = openingFor(s, rowFor(s, id)!); assert.match(text, /^Hello, this is /); assert.ok(!/Looking|October|Name not known/.test(text));
  }
  const s = makeStudio(), e = s.events.find((x) => x.id === 'e8')!, name = rowFor(s, 'e8')!.who; e.headline = title; assert.equal(labelOf(s, e), name);
  const n = s.events.find((x) => x.id === 'e11')!; n.headline = title; n.missing = []; const text = openingFor(s, rowFor(s, 'e11')!); assert.match(text, /^Hi \w+, .*I saw your post about/); assert.ok(!/Thank you for writing|  /.test(text));
  e.contactId = null; e.headline = null; assert.equal(labelOf(s, e), 'Name not known');
});
test('dates read the same as before formatters were kept', () => {
  const old = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-CA', { timeZone: 'UTC', ...o }).replace('.', '');
  for (let i = 0, d = '2026-01-01'; i < 800; i++, d = addDays(d, 1)) assert.deepEqual([weekday(d), weekday(d, true), month(d), month(d, true)], [old(d, { weekday: 'short' }), old(d, { weekday: 'long' }), old(d, { month: 'short' }), old(d, { month: 'long' })]);
});
