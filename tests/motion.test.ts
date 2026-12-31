import test from 'node:test';
import assert from 'node:assert/strict';
import { turnOf } from '../src/core/motion.ts';

test('a page slides in only when it opens one person or message, and slides away when it is left', () => {
  assert.equal(turnOf('#/leads', '#/record/ev_1'), 'deeper');
  assert.equal(turnOf('#/record/ev_1', '#/leads'), 'back');
  assert.equal(turnOf('#/leads', '#/calendar'), '');
  assert.equal(turnOf('#/record/ev_1', '#/record/ev_2'), '');
  assert.equal(turnOf('', '#/inbox/ev_1'), 'deeper');
});
