// What a new business needs before its first customer: both ways to reach a visitor, where customers come from, and its own trade in messages.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cameFrom, report } from '../src/core/crm.ts';
import { HEARD, STUDIO, TRADE, aTrade, setTrade, trades, type EventRec } from '../src/core/model.ts';
import { draftTo, subjectTo } from '../src/app/reallead.ts';
import type { FoundLead } from '../src/app/found.ts';
import { ORDER, missing, tagOf, type Typed } from '../src/public/check.ts';
import { makeStudio } from './sample.ts';

const typed: Typed = { name: 'Grace Holt', reply_by: 'text', address: '416 555 0199', kind: 'Wedding', day: '', place: '', words: 'Hello', website: '' };
test('the second way is optional, and of the other kind', () => {
  assert.deepEqual(missing(typed, ['words']), {});
  assert.deepEqual(missing({ ...typed, other: 'grace@example.com' }, ['words']), {});
  assert.deepEqual(Object.keys(missing({ ...typed, other: '416 555 0111' }, ['words'])), ['other']);
  assert.deepEqual(missing({ ...typed, reply_by: 'email', address: 'grace@example.com', other: '416 555 0111' }, ['words']), {});
  assert.deepEqual(Object.keys(missing({ ...typed, reply_by: 'email', address: 'grace@example.com', other: 'no' }, ['words'])), ['other']);
  assert.ok(ORDER.includes('other') && ORDER.includes('heard'));
});
test('every place has its own link', () => { assert.equal(tagOf('Google Maps'), 'google-maps'); assert.equal(new Set(HEARD.map(tagOf)).size, HEARD.length); });
test('reports count where customers came from, not how they wrote', () => {
  const s = makeStudio(), [a, b] = s.events; a.heard = 'Google Maps'; delete b.heard; b.referral = 'Hall Fictional';
  assert.equal(cameFrom(a), 'Google Maps'); assert.equal(cameFrom(b), 'Referral'); assert.equal(cameFrom({ ...b, referral: undefined } as EventRec), b.origin);
  const r = report(s, { owner: '', origin: '' }); assert.equal(r.rows.find((x) => x.origin === 'Google Maps')?.asked, 1);
  assert.equal(r.rows.reduce((n, x) => n + x.asked, 0), s.events.length + s.archive.length);
});
test('messages to leads name the trade of this business', () => {
  const lead = { id: 'x', name: 'Hall', intent: 'cold', matched_service: 'wedding' } as FoundLead, was = TRADE;
  setTrade('event planner'); assert.equal(aTrade(), 'an event planner'); assert.match(draftTo(lead, 'Bright Days', ''), /we are event planners\./); assert.equal(subjectTo({ ...lead, intent: 'asked' }), 'Event planner for your wedding'); assert.equal(subjectTo(lead), `An introduction from ${STUDIO}`);
  setTrade('bakery'); assert.equal(trades(), 'bakeries'); setTrade('photographer'); assert.match(draftTo(lead, 'Bright Days', ''), /we are photographers\./); setTrade(was);
});
