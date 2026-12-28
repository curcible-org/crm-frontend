import test from 'node:test';
import assert from 'node:assert/strict';
import { linesOf } from '../src/core/brief.ts';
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
test('steps after a job come before what is due today, and one for a record that is gone is left out', () => {
  const s = makeStudio(), id = s.events[0].id, lines = linesOf(s, [{ eventId: id, stepId: 'a', text: 'Send it', on: addDays(TODAY, -1) }, { eventId: id, stepId: 'b', text: 'Ask', on: TODAY }, { eventId: 'gone', stepId: 'c', text: 'x', on: TODAY }]), after = lines.filter((l) => l.kind === 'after');
  assert.deepEqual(after.map((l) => [l.when, l.late, l.why]), [['1 day late', true, 'Send it'], ['Today', false, 'Ask']]);
  assert.ok(lines.indexOf(after[1]) < lines.findIndex((l) => l.kind === 'today')); assert.equal(new Set(lines.map((l) => l.key)).size, lines.length);
});
