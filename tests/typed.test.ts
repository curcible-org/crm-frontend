// The small answers: a field that says what cannot be right, a key that means something, and how long a search usually takes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { keyOf, wrong } from '../src/core/typed.ts';
import { usualTime, type Run } from '../src/app/found.ts';
import { TODAY } from '../src/core/model.ts';
import { blockedWay, customers, phoneToCall } from '../src/core/customers.ts';
import { leadsFor } from '../src/core/studio.ts';
import { makeStudio } from './sample.ts';

test('a field says what cannot be right about what was typed, and nothing about an empty box', () => {
  assert.equal(wrong({ value: '', type: 'email', validity: { valid: true } }), '');
  assert.equal(wrong({ value: '', type: 'email', validity: { valid: false, valueMissing: true } }), '', 'what is missing is for the save to say');
  assert.equal(wrong({ value: 'maria@', type: 'email', validity: { valid: false, typeMismatch: true } }), 'This is not a whole email address.');
  assert.match(wrong({ value: 'example', type: 'url', validity: { valid: false, typeMismatch: true } }), /https:\/\//);
  assert.equal(wrong({ value: '', type: 'date', validity: { valid: false, badInput: true } }), 'This is not a whole date.', 'half a date has no value, and is still said');
  assert.equal(wrong({ value: '2999-01-01T10:00', type: 'datetime-local', max: `${TODAY}T12:00`, validity: { valid: false, rangeOverflow: true } }), 'This is in the future.');
  assert.match(wrong({ value: '2020-01-01', type: 'date', min: '2031-03-14', validity: { valid: false, rangeUnderflow: true } }), /or later\.$/);
  assert.equal(wrong({ value: '500', type: 'number', max: '100', validity: { valid: false, rangeOverflow: true } }), 'At most 100.');
  assert.equal(wrong({ value: 'x', type: 'text' }), '', 'a box without rules is never wrong');
});

test('a key means one thing, and G waits for the page', () => {
  assert.equal(keyOf('g'), 'wait');
  assert.deepEqual(keyOf('i', 'g'), { go: 'inbox' });
  assert.deepEqual(keyOf('P', 'g'), { go: 'leads' });
  assert.equal(keyOf('x', 'g'), null, 'G and a key that is no page does nothing');
  assert.equal(keyOf('r'), 'remind', 'without G, R is the reminder and not Reports');
  assert.deepEqual([keyOf('/'), keyOf('?'), keyOf('n'), keyOf('j'), keyOf('k'), keyOf('w')], ['find', 'help', 'new', 'next', 'prev', 'ask']);
  assert.equal(keyOf('Enter'), null);
  assert.equal(keyOf('ArrowDown'), null, 'arrows move the page unless a row has the cursor');
});

test('a search says how long one usually takes only when one has finished', () => {
  const run = (status: string, from: string, to: string | null): Run => ({ run_id: from, status, errors: [], steps: [], created_at: from, finished_at: to });
  assert.equal(usualTime([]), '');
  assert.equal(usualTime([run('running', '2031-01-01T10:00:00Z', null), run('failed', '2031-01-01T09:00:00Z', '2031-01-01T09:00:05Z')]), '', 'a failed one says nothing about a good one');
  assert.equal(usualTime([run('completed', '2031-01-01T10:00:00Z', '2031-01-01T10:00:40Z')]), 'under a minute');
  assert.equal(usualTime([run('completed', '2031-01-01T10:00:00Z', '2031-01-01T10:03:10Z'), run('completed', '2031-01-01T08:00:00Z', '2031-01-01T08:02:50Z'), run('completed', '2031-01-01T07:00:00Z', '2031-01-01T07:09:00Z')]), 'about 3 minutes');
});

test('a number marked do not contact is never offered for a call, also when the enquiry came by email', () => {
  const s = makeStudio(), c = [...customers(s).values()].find((x) => !x.ways.some((w) => blockedWay(s, w)) && x.ways.some((w) => w.kind === 'phone') && x.parts.some((p) => !p.closed))!;
  const phone = c.ways.find((w) => w.kind === 'phone')!.address, e = s.events.find((x) => x.id === c.parts.find((p) => !p.closed)!.event.id)!, rowOf = (st: typeof s) => leadsFor(st).find((l) => l.id === e.id)!.row!;
  // both ways are on file, and this enquiry came by email
  Object.assign(e, { channel: 'email', address: 'someone@example.com' });
  s.contacts.find((x) => x.id === c.id)!.ways = [{ id: 'w1', kind: 'phone', address: phone }, { id: 'w2', kind: 'email', address: 'someone@example.com' }];
  const free = structuredClone(s);
  assert.equal(phoneToCall(free, rowOf(free)), phone, 'a number nobody blocked can be called');
  const stopped = structuredClone(s); stopped.restrictions.push({ ...(stopped.restrictions[0] ?? {}), channel: 'phone', address: phone } as (typeof s.restrictions)[number]);
  assert.equal(rowOf(stopped).blocked, null, 'the enquiry itself, by email, is not blocked');
  assert.equal(phoneToCall(stopped, rowOf(stopped)), '', 'and still the blocked number is not offered');
});
