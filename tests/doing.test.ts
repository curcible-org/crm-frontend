import test from 'node:test';
import assert from 'node:assert/strict';
import { commandOf, momentOf, type Action, type Doing, type Filled } from '../src/core/doing.ts';
import { act, isRemote, type CrmCommand } from '../src/core/crm.ts';
import { NOW, TODAY, addDays } from '../src/core/model.ts';
import { makeStudio } from './sample.ts';

const made = (kind: Doing, more: Partial<Action> = {}): Action => ({ id: `do-${kind}`, kind, record_id: 'x', text: '', happened_on: null, remind_on: null, own: false, amount: '', how: '', ...more });
const typed: Filled = { text: 'Chose somebody else', at: NOW, plan: 'on', on: addDays(TODAY, 2), none: '', amount: '100', how: 'Cash', sure: false, over: false };

test('every action is saved with its own id as the key, so a second time does nothing', () => {
  const s = makeStudio(), e = s.events.find((x) => x.owner && x.stage !== 'booked' && x.channel !== 'public' && x.address)!;
  for (const kind of ['answered', 'replied', 'remind', 'note', 'done', 'step', 'payment', 'close'] as const) { const c = commandOf(made(kind), e, typed); assert.equal(c.key, `do-${kind}`); assert.equal('eventId' in c && c.eventId, e.id); }
  const c = commandOf(made('remind', { own: true }), e, typed) as CrmCommand, one = act(s, c), two = act(one.state, c);
  assert.ok(!isRemote(c) && one.ok && two.ok && two.replayed); assert.equal(two.state.tasks.length, one.state.tasks.length);
});
test('a payment is not confirmed for the person, and an earlier day is at noon', () => {
  const c = commandOf(made('payment'), makeStudio().events[0], typed); assert.ok(c.type === 'pay' && c.confirmed === false && !('over' in c));
  assert.equal(momentOf(addDays(TODAY, -1)), `${addDays(TODAY, -1)}T12:00`); assert.equal(momentOf(null), NOW); assert.equal(momentOf(addDays(TODAY, 3)), NOW);
});
