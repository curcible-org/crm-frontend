import test from 'node:test';
import assert from 'node:assert/strict';
import { inTurn, linesOf } from '../src/core/brief.ts';
import { TODAY, addDays } from '../src/core/model.ts';
import { buildToday } from '../src/core/studio.ts';
import { makeStudio } from './sample.ts';

test('Wayland opens with everything Today counts, in the same order, and leaves out who may not be written to', () => {
  const s = makeStudio(), t = buildToday(s), lines = linesOf(s, []).filter((l) => l.kind !== 'money');
  assert.deepEqual(lines.map((l) => l.id).sort(), t.queue.map((r) => r.id).sort());
  assert.deepEqual([...new Set(lines.map((l) => l.kind))], ['answer', 'late', 'today', 'check']);
  for (const r of t.held) assert.ok(!lines.some((l) => l.id === r.id));
  assert.ok(lines.every((l) => l.who && l.when && l.what)); assert.ok(lines.filter((l) => l.kind === 'late').every((l) => l.late && /late$/.test(l.when)));
});
test('what is skipped on Today waits at the end, in the order it was skipped, and a finished one is gone', () => {
  const s = makeStudio(), lines = linesOf(s, []), keys = lines.map((l) => l.key), [a, b, ...rest] = keys;
  assert.deepEqual(inTurn(lines, []).map((l) => l.key), keys);
  assert.deepEqual(inTurn(lines, [b, a, 'finished-meanwhile']).map((l) => l.key), [...rest, b, a]);
});
test('steps after a job come before what is due today, and one for a record that is gone is left out', () => {
  const s = makeStudio(), id = s.events[0].id, lines = linesOf(s, [{ eventId: id, stepId: 'a', text: 'Send it', on: addDays(TODAY, -1) }, { eventId: id, stepId: 'b', text: 'Ask', on: TODAY }, { eventId: 'gone', stepId: 'c', text: 'x', on: TODAY }]), after = lines.filter((l) => l.kind === 'after');
  assert.deepEqual(after.map((l) => [l.when, l.late, l.why]), [['1 day late', true, 'Send it'], ['Today', false, 'Ask']]);
  assert.ok(lines.indexOf(after[1]) < lines.findIndex((l) => l.kind === 'today')); assert.equal(new Set(lines.map((l) => l.key)).size, lines.length);
});

test('what Wayland did since the last visit is counted by the kind of step, and a first visit counts nothing', async () => {
  const { newSince, inShort, seenKeys } = await import('../src/core/did.ts');
  const did = (id: string, what: string) => ({ id, at: '', kind: 'customer', what, subject: null });
  const list = [did('5', 'wrote a draft answer. Nothing was sent'), did('4', 'read an answer by email'), did('3', 'wrote a draft answer. Nothing was sent'), did('2', 'ran a saved search'), did('1', 'did something new')];
  assert.equal(inShort(newSince(list, '2')), '2 drafts written and 1 email read');
  assert.equal(inShort(newSince(list, '5')), ''); // the newest was seen: nothing is new
  // Signing out forgets this person in each of their businesses, and nobody else.
  assert.deepEqual(seenKeys(['did:w1:u1', 'did:w2:u1', 'did:w1:u11', 'did:w1:u2', 'people.look', 'x:u1'], 'u1'), ['did:w1:u1', 'did:w2:u1']);
  assert.deepEqual(seenKeys(['did:w1:u1', 'today:w1:u1', 'today:w1:u2', 'theme'], 'u1', ['did', 'today']), ['did:w1:u1', 'today:w1:u1'], 'a deleted account takes the layout of Today with it');
  assert.equal(inShort(newSince(list, 'gone')), '2 drafts written, 1 email read, 1 search run and 1 other step'); // the one seen last is no longer on the page
});

test('the steps of a month are read page by page, and reading stops at the first page that ends before it', async () => {
  const { stepsIn } = await import('../src/core/did.ts');
  const did = (id: string, at: string) => ({ id, at, kind: 'customer', what: 'wrote a draft answer', subject: null });
  const pages: Record<string, { entries: ReturnType<typeof did>[]; more: boolean }> = { '': { entries: [did('6', '2027-01-02'), did('5', '2026-12-30')], more: true }, 5: { entries: [did('4', '2026-12-10'), did('3', '2026-11-30')], more: true }, 3: { entries: [did('2', '2026-11-01')], more: false } };
  const asked: string[] = [], got = await stepsIn('2026-12', (at) => at.slice(0, 7), async (before) => { asked.push(before); return pages[before]; });
  assert.deepEqual([got.list.map((x) => x.id), got.more, asked], [['5', '4'], false, ['', '5']]);
});
