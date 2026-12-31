import test from 'node:test';
import assert from 'node:assert/strict';
import { find, kindOf, named, overlap, sure, unsure, where, type Kind, type Place } from '../src/core/places.ts';

const at = (kind: Kind, name: string): Place => ({ kind, name, radius_miles: kind === 'city' ? 25 : null });
const [dallas, texas, usa, canada] = [at('city', 'Dallas, TX'), at('state', 'Texas'), at('country', 'United States'), at('country', 'Canada')];
test('a place inside another one is found, at every size, and others are left alone', () => {
  assert.deepEqual(overlap([dallas, texas]), { wide: texas, inner: dallas }); assert.deepEqual(overlap([usa, texas]), { wide: usa, inner: texas }); assert.deepEqual(overlap([dallas, usa]), { wide: usa, inner: dallas });
  for (const fine of [[dallas, canada], [texas, canada], [dallas, at('state', 'Ohio')], [at('city', 'Paris, France'), usa], [dallas, at('city', 'Plano, TX')]]) assert.equal(overlap(fine), undefined);
  assert.ok(overlap([at('city', 'Toronto, Ontario'), canada])); assert.ok(overlap([at('city', 'Paris, France'), at('country', 'France')]));
});
test('a city without its state is asked about only beside a state or country', () => {
  assert.equal(unsure([at('city', 'Plano')]), undefined); assert.equal(unsure([at('city', 'Plano'), texas])?.name, 'Plano'); assert.equal(unsure([dallas, texas]), undefined);
});
test('states and countries get their usual name, and what is none is refused', () => {
  assert.deepEqual([named('state', 'tx'), named('state', 'québec'), named('country', 'USA'), named('country', 'uk')], ['Texas', 'Quebec', 'United States', 'United Kingdom']);
  assert.deepEqual([named('state', 'Dallas'), named('country', 'Worldwide'), named('city', ' ')], [undefined, undefined, undefined]);
  assert.deepEqual([texas, at('state', 'Ontario'), canada].map(kindOf), ['state', 'province', 'country']);
  assert.equal(where([dallas, texas, usa]), 'Dallas, TX and 2 more');
});
test('typing finds states, cities and countries at once, and any other town can be used as it is', () => {
  const said = (x: string) => find(x).map((p) => `${p.kind} ${p.name}`);
  assert.deepEqual(said('Te'), ['state Tennessee', 'state Texas', 'city Tempe, AZ']); assert.equal(said('tx')[0], 'state Texas'); assert.equal(said('usa')[0], 'country United States'); assert.equal(said('dallas')[0], 'city Dallas, TX');
  assert.ok(said('new york').includes('state New York') && said('new york').includes('city New York City, NY')); assert.ok(said('georgia').includes('state Georgia') && said('georgia').includes('country Georgia'));
  assert.deepEqual(said('Smallville, KS'), ['city Smallville, KS']); assert.deepEqual(said('x'), []); assert.ok(!find('texas', [texas]).some((p) => p.name === 'Texas'));
});
test('what was typed but not picked counts only when it can be one place', () => {
  assert.deepEqual([sure('texas'), sure('dallas, tx'), sure('Smallville, KS'), sure('Lyon, France')], [{ kind: 'state', name: 'Texas' }, { kind: 'city', name: 'Dallas, TX' }, { kind: 'city', name: 'Smallville, KS' }, { kind: 'city', name: 'Lyon, France' }]);
  assert.deepEqual([sure('Te'), sure('Georgia'), sure('Springfield'), sure('Here, there')], [undefined, undefined, undefined, undefined]);
});
