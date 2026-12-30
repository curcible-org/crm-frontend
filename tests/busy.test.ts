import test from 'node:test';
import assert from 'node:assert/strict';
import { busyOn, type Busy } from '../src/core/busy.ts';

test('a day says in words when the person is busy by their own calendar', () => {
  const busy: Busy[] = [['2026-12-15T09:00', '2026-12-15T10:30'], ['2026-12-15T14:00', '2026-12-15T15:00'], ['2026-12-17T16:30', '2026-12-18T08:00'], ['2026-12-19T00:00', '2026-12-21T00:00']];
  assert.equal(busyOn(busy, '2026-12-14'), '');
  assert.equal(busyOn(busy, '2026-12-15'), '9:00 AM to 10:30 AM and 2:00 PM to 3:00 PM');
  assert.equal(busyOn(busy, '2026-12-17'), 'from 4:30 PM'); // it goes on past midnight
  assert.equal(busyOn(busy, '2026-12-18'), 'until 8:00 AM');
  assert.equal(busyOn(busy, '2026-12-19'), 'all day');
  assert.equal(busyOn(busy, '2026-12-20'), 'all day');
  assert.equal(busyOn(busy, '2026-12-21'), ''); // it ended at midnight
});
