import test from 'node:test';
import assert from 'node:assert/strict';
import { distance, fits, milesFrom, setCountry, shown } from '../src/app/distance.ts';
import { costText } from '../src/app/found.ts';
import { words } from '../src/app/leadchat.ts';

test('distances: kilometres in Canada, miles in the US, and always miles in what is sent', () => {
  for (const km of ['1', '40', '60', '60.5', '133', '800']) assert.equal(shown(milesFrom(km, null, 'CA'), 'CA'), km);
  assert.equal(distance(25, 'CA'), '40 km'); assert.equal(distance(25, 'US'), '25 miles'); assert.equal(distance(1, 'US'), '1 mile');
  assert.equal(milesFrom('40', 25, 'CA'), 25, 'a number nobody changed stays what it was'); assert.equal(milesFrom('25', null, 'US'), 25);
  assert.ok(milesFrom('800', null, 'CA') <= 500); assert.deepEqual(['', '0', '801', 'x'].map((x) => fits(x, 'CA')), [false, false, false, false]); assert.ok(!fits('501', 'US'));
  const s = { type: 'individual' as const, city: 'Toronto', radius_miles: 25, services: ['wedding'] };
  setCountry('CA'); assert.equal(words(s), 'Weddings in Toronto, within 40 km'); setCountry('US'); assert.equal(words(s), 'Weddings in Toronto, within 25 miles'); setCountry('');
});

test('Settings says what one search can cost, only when the server says it', () => {
  assert.equal(costText(undefined, '1'), ''); assert.equal(costText(null, '0'), '');
  for (const typed of ['5', '1.2', '']) assert.equal(costText(1.2, typed), 'One search can cost up to US$1.20.');
  assert.match(costText(1.2, '1'), /so no search will start/); assert.match(costText(1.201, '5'), /US\$1\.21/);
});
