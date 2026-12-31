import test from 'node:test';
import assert from 'node:assert/strict';
import { column, lookFrom, moved } from '../src/core/blocks.ts';

test('Today keeps each person’s blocks, and shows the usual page when what was kept cannot be read', () => {
  const usual = lookFrom(null);
  assert.deepEqual([usual.off, column(usual, 'main'), column(usual, 'side')], [[], ['new', 'held'], ['jobs', 'clash']]);
  for (const bad of ['{', '7', '[]', '{"order":3,"off":"held"}', '{"order":["gone",null]}']) assert.deepEqual(lookFrom(bad), usual);
  const down = moved(usual, 'new'), up = moved(usual, 'held');
  assert.deepEqual(column(down, 'main'), ['held', 'new']); assert.deepEqual(up, down);
  assert.deepEqual(column(down, 'side'), ['jobs', 'clash'], 'the other column stays');
  assert.deepEqual(lookFrom(JSON.stringify({ ...down, off: ['clash'] })), { ...down, off: ['clash'] });
  assert.deepEqual(lookFrom('{"order":["held","held"]}').order, ['held', 'new', 'jobs', 'clash']);
});
