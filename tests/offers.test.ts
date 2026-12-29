// The order of opportunities, what is said about money, and a list that stays still while somebody reads it.
import test from 'node:test';
import assert from 'node:assert/strict';
import './sample.ts';
import type { FoundLead, Opportunity } from '../src/app/found.ts';
import { emptyText, leftOut, missing, type Run } from '../src/app/found.ts';
import { savedAnswer, sourceName, type Said } from '../src/app/leadchat.ts';
import { age, askedIn, first, goodNew, listOf, paidBy, pays, seen, settle, stepOf, titleOf, town, whyOf } from '../src/app/reallead.ts';

const worth = (x: Partial<Opportunity>): Opportunity => ({ score: 50, value_low: null, value_high: null, currency: null, basis: 'unknown', reasons: [], ...x });
const lead = (id: string, x: Partial<FoundLead> = {}): FoundLead => ({ id, name: id, score: 5, reason: null, matched_service: null, source: 'x', source_ref: '', location: null, phone: null, email: null, website: null, social_url: null, created_at: '2026-12-14T10:00:00Z', ...x });
const ids = (l: FoundLead[]) => l.map((x) => x.id).join('');

test('every found lead is in exactly one list on Find customers', () => {
  const now = Date.parse('2026-12-20T10:00:00Z'), of = (x: Partial<FoundLead>) => listOf(lead('a', x), now);
  assert.equal(of({}), 'New');
  assert.equal(of({ status: 'deferred', revisit_on: '2999-01-01' }), 'Set aside');
  assert.equal(of({ status: 'deferred', revisit_on: '2000-01-01' }), 'New', 'its day has come, so it is to check again');
  assert.equal(of({ outreach_state: 'sent' }), 'Contacted');
  assert.equal(of({ status: 'taken', outreach_state: 'sent' }), 'Taken');
  assert.equal(of({ status: 'dismissed' }), 'Not a fit');
  assert.equal(of({ created_at: '2026-11-01T10:00:00Z' }), 'Too old', 'found more than 30 days ago and never looked at');
  assert.equal(of({ created_at: '2026-11-01T10:00:00Z', outreach_state: 'sent' }), 'Contacted', 'written to, so it is not forgotten');
  assert.equal(of({ blocked: true }), 'Do not contact');
  assert.equal(of({ blocked: true, created_at: '2026-11-01T10:00:00Z' }), 'Do not contact');
});

test('the server’s order counts, and a lead without one comes after, people who asked first', () => {
  const list = [lead('a', { intent: 'cold', score: 10 }), lead('b', { intent: 'asked', score: 1 }), lead('c', { opportunity: worth({ score: 20 }) }), lead('d', { opportunity: worth({ score: 90 }) })];
  assert.equal(ids(list.sort(first)), 'dcba');
});
test('an amount is shown only with where it comes from', () => {
  assert.equal(pays(lead('a')), ''); assert.equal(pays(lead('a', { opportunity: worth({ value_low: 900, currency: 'USD' }) })), '');
  const l = lead('a', { opportunity: worth({ value_low: 120000, value_high: 200000, currency: 'CAD', basis: 'studio' }) }); assert.equal(pays(l), 'CAD 1,200 to 2,000'); assert.match(paidBy(l), /your own/);
  assert.equal(pays(lead('a', { opportunity: worth({ value_low: 4500, value_high: 4500, per: 'hour', currency: 'USD', basis: 'stated' }) })), 'USD 45 an hour');
});
test('new leads wait, the rest stays in place, and one that is gone leaves no hole', () => {
  const a = lead('a', { opportunity: worth({ score: 40 }) }), b = lead('b', { opportunity: worth({ score: 30 }) }), n = lead('n', { opportunity: worth({ score: 99 }) });
  assert.deepEqual([ids(settle([b, a, n], ['a', 'b'], 'best').list), settle([b, a, n], ['a', 'b'], 'best').waiting], ['ab', 1]);
  assert.equal(ids(settle([b, n], ['a', 'b'], 'best').list), 'b'); assert.equal(ids(settle([b, a, n], [], 'best').list), 'nab');
});
test('sorting by pay keeps currencies apart and unknown amounts last', () => {
  const m = (id: string, high: number | null, currency: string | null) => lead(id, { opportunity: worth({ value_low: high, value_high: high, currency, basis: high ? 'stated' : 'unknown' }) });
  assert.equal(ids(settle([m('x', null, null), m('u', 900, 'USD'), m('c', 100, 'CAD'), m('d', 500, 'CAD')], [], 'pays').list), 'dcux');
});
test('an hourly rate never ranks as if it were the whole job', () => {
  const m = (id: string, value: number, per: 'job' | 'hour') => lead(id, { opportunity: worth({ value_low: value, value_high: value, currency: 'CAD', basis: 'stated', per }) });
  assert.equal(ids(settle([m('h', 90000, 'hour'), m('j', 50000, 'job')], [], 'pays').list), 'jh');
});
test('age, place and reason read plainly', () => {
  const now = Date.parse('2026-12-14T12:00:00Z'); assert.equal(age(lead('a'), now), '2 hours ago'); assert.equal(age(lead('a', { posted_at: '2026-12-13T11:00:00Z' }), now), '1 day ago'); assert.equal(age(lead('a', { created_at: undefined }), now), 'Not known');
  assert.equal(town('Toronto, ON, Canada'), 'Toronto, ON'); assert.equal(town('12 King St, Austin, TX 78701, USA'), 'Austin, TX'); assert.equal(town('Lisbon, Portugal'), 'Lisbon, Portugal'); assert.equal(town(null), '');
  assert.equal(whyOf(lead('a', { opportunity: worth({ reasons: ['Near you'] }) })), 'Near you');
  const why = (...reasons: string[]) => whyOf(lead('a', { opportunity: worth({ reasons: ['They asked for this', ...reasons] }) }));
  assert.equal(why("It's in Vancouver, BC, outside your area", 'They pay 2,500 CAD'), "It's in Vancouver, BC, outside your area");
  assert.equal(why("They want product photography, which you don't offer", 'There is no way to reach them'), "They want product photography, which you don't offer");
  assert.equal(why('Fits your wedding work', 'They pay 150 CAD, less than your lowest price of 900 CAD'), 'They pay 150 CAD, less than your lowest price of 900 CAD');
  assert.equal(why('Fits your wedding work, in Toronto, ON', 'You can reach them by email'), 'Fits your wedding work, in Toronto, ON');
});
test('a finished search says which source is missing', () => {
  const run = (errors: string[], steps: [string, string][] = [], status = 'completed') => missing({ run_id: 'r', status, errors, steps: steps.map(([source, s], i) => ({ id: String(i), node: 'collect', source, status: s, summary: '' })), created_at: '', finished_at: '' }, (x) => ({ u: 'Upwork', r: 'Reddit' })[x] ?? x);
  assert.deepEqual(run([], [['u', 'done']]), []);
  assert.deepEqual(run(["The Upwork search for “photographer” didn't work"], [['u', 'failed'], ['r', 'done']]), ['Upwork didn’t answer, so leads from there are missing.']);
  assert.deepEqual(run(['Part of the Reddit search was left out'], [['u', 'failed'], ['r', 'done']]), ['Upwork didn’t answer, so leads from there are missing.', 'Part of the Reddit search was left out.']);
  assert.deepEqual(run([], [['u', 'failed'], ['r', 'failed']]), ['Upwork and Reddit didn’t answer, so leads from there are missing.']);
  assert.deepEqual(run(['All failed'], [['u', 'failed']], 'failed'), []);
});
test('without leads the page says what to do next, after every kind of search', () => {
  const after = (status: string, step = 'done') => emptyText([{ run_id: 'r', status, errors: [], steps: [{ id: '1', node: 'collect', source: 'u', status: step, summary: '' }], created_at: '', finished_at: '' }]).join('. ');
  assert.match(emptyText([]).join('. '), /press Find leads/); assert.match(after('running'), /Looking for leads\. They appear here/); assert.match(after('failed'), /did not work\. Wait a few minutes, then search again/);
  assert.match(after('completed'), /Nothing found this time\. Try a longer distance/); assert.match(after('completed', 'failed'), /A source did not answer\. Search again later, or try a longer/);
  for (const x of [after('running'), after('failed'), after('completed')]) assert.doesNotMatch(x, /Say what you photograph/);
});
test('a thousand leads are put in order quickly', () => { const many = Array.from({ length: 1000 }, (_, i) => lead(String(i), { opportunity: worth({ score: (i * 37) % 100 }) })), t = (settle(many, [], 'best'), performance.now()); settle(many, [], 'best'); assert.ok(performance.now() - t < 100); });
test('Today counts what the server calls new and good, and never a business that did not ask', () => {
  const good = { opportunity: worth({ score: 80 }) };
  assert.deepEqual([lead('a', { good_new: false, intent: 'asked', ...good }), lead('b', { good_new: true }), lead('c', { intent: 'cold', ...good }), lead('d', { intent: 'asked', ...good })].map(goodNew), [false, true, false, true]);
});
test('a title says the kind of shoot once, and a business is found, not fresh', () => {
  assert.equal(titleOf(lead('a', { name: 'Looking for a wedding photographer', matched_service: 'wedding' })), 'Looking for a wedding photographer');
  assert.equal(titleOf(lead('a', { name: 'Maple Hall', matched_service: 'wedding' })), 'Weddings: Maple Hall');
  const now = Date.parse('2026-12-14T12:00:00Z'); assert.equal(seen(lead('a', { intent: 'cold' }), now), 'Found today'); assert.equal(seen(lead('a', { intent: 'asked' }), now), 'Found today'); assert.equal(seen(lead('a', { intent: 'asked', posted_at: '2026-12-14T10:00:00Z' }), now), '2 hours ago');
});
test('why finds were left out is added up, and said when nothing was found', () => {
  const run = (...summaries: string[]): Run => ({ run_id: 'r', status: 'completed', errors: [], steps: summaries.map((summary, i) => ({ id: String(i), node: 'collect', source: 'u', status: 'done', summary })), created_at: '', finished_at: '' });
  const r = run('Found 0 leads. Left out 4: 3 from another country, 1 asking for other work', 'Found 0 leads, with 1 problem. Left out 5: 4 asking for other work, 1 too old', 'Found 0 leads');
  assert.equal(leftOut(r), 'Left out 9: 5 asking for other work, 3 from another country, 1 too old.'); assert.equal(leftOut(run('Found 2 leads', '')), '');
  assert.match(emptyText([r])[1], /^Left out 9: .*1 too old\. Try a longer distance/); assert.match(emptyText([run('Found 0 leads')])[1], /^Try a longer/);
});
test('every source has the name people know, and a new one shows no code', () => {
  const said = { upwork: 'Upwork', upwork_jobs: 'Upwork', instagram: 'Instagram', apify_instagram: 'Instagram', apify_maps: 'Google Maps', apify_google_maps: 'Google Maps', google_places: 'Google Maps', sam_gov: 'SAM.gov', canada_buys: 'CanadaBuys', reddit: 'Reddit', reddit_requests: 'Reddit' };
  for (const [id, name] of Object.entries(said)) assert.equal(sourceName(id), name);
  assert.equal(sourceName('some_new_site'), 'Some new site');
});
test('a public tender leads to its notice, a post to the post, and a business to its own page', () => {
  const at = (source: string, x: Partial<FoundLead> = {}) => lead('a', { source, link: 'https://example.com/1', ...x });
  for (const s of ['sam_gov', 'canada_buys']) { assert.equal(stepOf(at(s)), 'Read the notice'); assert.equal(askedIn(at(s)), 'notice'); }
  for (const s of ['reddit', 'facebook', 'threads', 'upwork']) { assert.equal(stepOf(at(s)), 'Read the post'); assert.equal(askedIn(at(s)), 'post'); }
  assert.equal(askedIn(at('apify_maps')), null); assert.equal(stepOf(at('apify_maps', { website: 'https://example.com' })), 'Visit their website');
  assert.equal(stepOf(at('sam_gov', { email: 'a@example.com' })), 'Email'); assert.equal(stepOf(at('sam_gov', { link: null })), 'Find a contact');
});
test('an answer that came late is found, and an older one to the same question is not', () => {
  const say = (id: string, role: Said['role'], text: string): Said => ({ id, role, text, at: '' }), old = [say('1', 'user', 'Who first?'), say('2', 'assistant', 'Ana')], before = new Set(['1', '2']);
  assert.equal(savedAnswer(old, 'Who first?', before), undefined); assert.equal(savedAnswer([], 'Who first?', before), undefined);
  assert.equal(savedAnswer([...old, say('3', 'user', 'Who first?'), say('4', 'assistant', 'Ben')], 'Who first?', before)?.text, 'Ben');
  assert.equal(savedAnswer([...old, say('3', 'user', 'Another'), say('4', 'assistant', 'Ben')], 'Who first?', before), undefined);
});
