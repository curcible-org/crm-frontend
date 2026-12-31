import test from 'node:test';
import assert from 'node:assert/strict';
import { distance, fits, milesFrom, reach, setCountry, shown } from '../src/app/distance.ts';
import { words } from '../src/app/leadchat.ts';

test('distances: kilometres in Canada, miles in the US, and always miles in what is sent', () => {
  for (const km of ['1', '40', '60', '60.5', '133', '800']) assert.equal(shown(milesFrom(km, null, 'CA'), 'CA'), km);
  assert.equal(distance(25, 'CA'), '40 km'); assert.equal(distance(25, 'US'), '25 miles'); assert.equal(distance(1, 'US'), '1 mile');
  assert.equal(milesFrom('40', 25, 'CA'), 25, 'a number nobody changed stays what it was'); assert.equal(milesFrom('25', null, 'US'), 25);
  assert.ok(milesFrom('800', null, 'CA') <= 500); assert.deepEqual(['', '0', '801', 'x'].map((x) => fits(x, 'CA')), [false, false, false, false]); assert.ok(!fits('501', 'US'));
  const s = { type: 'individual' as const, places: [{ kind: 'city' as const, name: 'Toronto', radius_miles: 25 }], services: ['wedding'] };
  setCountry('CA'); assert.equal(words(s), 'Weddings in Toronto, within 40 km'); setCountry('US'); assert.equal(words(s), 'Weddings in Toronto, within 25 miles'); setCountry('');
  assert.equal(reach([...s.places, { kind: 'state', name: 'Ohio', radius_miles: null }], 'US'), 'Toronto (25 miles) and Ohio');
});
