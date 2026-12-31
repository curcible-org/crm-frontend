// The public form, held enquiries and the calendar link. Group numbers follow PHASE2.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { PASSWORD, makeApi } from '../dev/fake-api.ts';
import { ApiError, del, get, post, put, setBase, setWorkspace } from '../src/app/api.ts';
import { Sync } from '../src/app/sync.ts';
import { askOf, placed } from '../src/core/rules.ts';
import { fill } from '../src/core/templates.ts';
import { index, search } from '../src/core/customers.ts';
import { missing, references, type Kept, type Typed } from '../src/public/check.ts';

let jar = '', base = ''; const real = fetch;
globalThis.fetch = (async (url: any, init: any = {}) => { const r = await real(url, { ...init, headers: { ...init.headers, cookie: jar } }), c = r.headers.get('set-cookie'); if (c) jar = c.split(';')[0]; return r; }) as typeof fetch;
const enter = async (email = 'owner@example.com') => { jar = ''; await post('/auth/sign-in', { email, password: PASSWORD }); setWorkspace((await get<any>('/me')).workspace.id); const s = new Sync(); await s.refresh(); return s; };
const settings = { on: true, welcome: 'Hello', thanks: 'Talk soon', ask: ['day', 'place', 'words', 'heard'], privacy_url: null, elsewhere: '416 555 0100', sites: [] };
async function start(t: any) { const { api, server } = makeApi(); await new Promise<void>((f) => server.listen(0, '127.0.0.1', f)); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; setBase(base); t.after(() => { server.closeAllConnections(); server.close(); }); const sync = await enter(), f = await put<any>('/form', settings); return { api, sync, path: `/public/forms/${f.link.split('/').pop()}` }; }
const typed = (x = {}): Typed => ({ name: 'June Park', reply_by: 'text', address: '416 555 0177', kind: 'Wedding', day: '2027-09-04', place: 'Hamilton', words: 'A small garden wedding.', website: '', ...x });
/** A visitor: no cookie and no header of ours. `old` is how long ago the page was opened. */
const visit = async (path: string, t: Typed, x: any = {}) => { const about: any = await (await real(base + path)).json(), [at, id] = about.stamp.split('.'), r = await real(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: crypto.randomUUID(), stamp: `${Number(at) - (x.old ?? 60_000)}.${id}`, ...t, ...x.more }) }); return { status: r.status, body: await r.json() as any, about }; };

test('21.1: an enquiry arrives with its words, its code and how to answer', async (t) => {
  const { sync, path } = await start(t), v = await visit(path, typed()); assert.equal(v.status, 200); assert.equal(v.body.thanks, 'Talk soon'); await sync.refresh();
  const e = sync.state!.events.find((x) => x.ref === v.body.code)!; assert.deepEqual([e.owner, e.channel, e.origin, e.words], [null, 'text', 'Website form', 'A small garden wedding.']);
  assert.equal(sync.state!.tasks.filter((x) => x.eventId === e.id).length, 1); assert.equal(search(index(sync.state!, [], String), v.body.code)[0].hits[0].id, e.id);
});
test('21.2: the same page twice is one enquiry, and changed words are a new one', async (t) => {
  const { sync, path } = await start(t), before = sync.state!.events.length, more = { ref: 'one' }, a = await visit(path, typed(), { more }), b = await visit(path, typed(), { more }); assert.equal(a.body.code, b.body.code); await sync.refresh(); assert.equal(sync.state!.events.length, before + 1);
  let n = 0, stored: Kept = null; const keep = { get: () => stored, set: (x: Kept) => { stored = x; } }, make = () => `r${++n}`, ref = references(make, keep);
  // No answer yet: changed words and a reloaded page keep the reference. After an answer, only changed words make a new one.
  assert.deepEqual([ref(typed()), ref(typed({ words: 'Other' })), references(make, keep)(typed())], ['r1', 'r1', 'r1']);
  ref.done(); assert.equal(stored, null); assert.equal(ref(typed({ words: 'Other' })), 'r1'); ref.done(); assert.deepEqual([ref(typed({ words: 'A second enquiry' })), stored], ['r2', { ref: 'r2', unsure: true }]);
  // A first try that the server refuses leaves no doubt. After a lost answer, a later refusal leaves it, also on a page loaded again.
  ref.refused(); assert.equal(ref.unsure(), false); ref(typed()); ref(typed()); ref.refused(); assert.deepEqual([ref.unsure(), references(make, keep).unsure()], [true, true]); ref.done(); assert.equal(ref.unsure(), false);
});
test('21.3 and 21.6: a held one gets the same kind of answer, and a person decides', async (t) => {
  const { sync, path } = await start(t), good = await visit(path, typed()), before = sync.state!.events.length;
  for (const [x, o] of [[{ website: 'x' }, {}], [{}, { old: 1000 }], [{ words: 'http://a http://b http://c' }, {}]] as any[]) { const v = await visit(path, typed(x), o); assert.equal(v.status, 200); assert.deepEqual(Object.keys(v.body), Object.keys(good.body)); }
  const held = await get<any[]>('/form/held'); assert.ok(held.length === 3 && held.every((h) => h.changed === false && !('why' in h))); await sync.refresh(); assert.equal(sync.state!.events.length, before + 1);
  const r = await post<any>(`/form/held/${held[0].id}`, { real: true }); await sync.refresh(); assert.ok(sync.state!.events.some((e) => e.id === r.event_id)); await post(`/form/held/${held[1].id}`, { real: false }); assert.equal((await get<any[]>('/form/held')).length, 1);
  await assert.rejects(post(`/form/held/${held[0].id}`, { real: true }), (e: ApiError) => e.status === 404);
});
test('21.4: the page learns the business’s name, texts and kinds, and nothing else', async (t) => { const { path } = await start(t), { about } = await visit(path, typed()); assert.deepEqual(Object.keys(about).sort(), ['ask', 'heard', 'kinds', 'privacy_url', 'stamp', 'studio', 'welcome']); });
test('21.8: a new link ends the old one, and a closed form looks like one that never was', async (t) => {
  const { path } = await start(t), gone = async (p: string) => { const r = await real(base + p); return [r.status, await r.text()]; }, never = await gone('/public/forms/nothing'), f = await post<any>('/form/renew'); assert.deepEqual(await gone(path), never);
  await put('/form', { ...settings, on: false }); assert.deepEqual(await gone(`/public/forms/${f.link.split('/').pop()}`), never); assert.equal(never[0], 404);
});
test('21.10: a field the form does not know is refused, and a member cannot change the form', async (t) => {
  const { path } = await start(t); assert.equal((await visit(path, typed(), { more: { workspace: 's2' } })).status, 422);
  await assert.rejects(put('/form', { ...settings, privacy_url: 'http://x.example', sites: ['nope'] }), (e: ApiError) => !!e.errors!.privacy_url && !!e.errors!['sites.0']);
  await enter('member@example.com'); await assert.rejects(get('/form'), (e: ApiError) => e.status === 403); assert.deepEqual(await get('/form/held'), []);
});
test('the form says what is missing before it is sent', () => {
  assert.deepEqual(Object.keys(missing(typed({ name: '', address: '12', kind: '', words: ' ' }), ['words'])), ['name', 'address', 'kind', 'words']); assert.deepEqual(missing(typed({ words: '' }), ['day']), {});
  assert.deepEqual(missing(typed({ address: '+1 (416) 555-0177' }), []), {}); assert.ok(missing(typed({ reply_by: 'email' }), []).address);
});
test('the public page has no CRM code, keeps nothing and calls nobody else', () => {
  const dist = new URL('../dist/', import.meta.url); assert.ok(existsSync(new URL('form.html', dist)), 'Run npm run build first.');
  const html = readFileSync(new URL('form.html', dist), 'utf8'), files = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+)"/g)].map((m) => m[1]), js = files.filter((f) => f.endsWith('.js')).map((f) => readFileSync(new URL(f, dist), 'utf8')).join('\n');
  assert.doesNotMatch(html, /<script(?![^>]*src=)|style=|https?:/); assert.ok(js.length > 2000 && js.length < 12_000, String(js.length)); assert.doesNotMatch(js, /localStorage|sessionStorage|indexedDB|document\.cookie|innerHTML|react|\/state|\/commands|from"\.\/index/i);
  assert.ok(readdirSync(dist).includes('index.html'));
});
test('22.1 to 22.5: the calendar link shows little, and stops when it should', async (t) => {
  const { api, sync } = await start(t), read = async (link: string) => { const r = await real(base + new URL(link).pathname.replace('/api', '')); return { status: r.status, text: await r.text() }; };
  const booked = sync.state!.events.filter((e) => e.stage === 'booked' && e.day), who = sync.state!.contacts.find((c) => c.id === booked[0].contactId)!; api.spaces.s1.state.events.find((e) => e.id === booked[0].id)!.place = 'Hall; \\ , \nBEGIN:VEVENT';
  const all = await post<any>('/calendar-link', { what: 'all' }), { text } = await read(all.link), days = booked.reduce((n, e) => n + 1 + (sync.state!.moreDays[e.id]?.length ?? 0), 0);
  assert.equal(text.split('\r\n').filter((l) => l === 'BEGIN:VEVENT').length, days); assert.ok(text.includes(who.name.split(' ')[0])); assert.ok(!text.includes(who.name.split(' ')[1])); assert.ok(!text.includes('CAD'));
  assert.ok(!('link' in await get<any>('/calendar-link'))); const mine = await post<any>('/calendar-link', { what: 'mine' }); assert.equal((await read(all.link)).status, 404); assert.equal((await read(mine.link)).status, 200);
  await del('/calendar-link'); assert.deepEqual(await read(mine.link), await read(all.link)); assert.equal((await get<any>('/calendar-link')).on, false);
});
test('a place that a visitor left open is said plainly, and never guessed', async (t) => {
  const { sync, path } = await start(t), v = await visit(path, typed({ place: '' })); await sync.refresh(); const e = sync.state!.events.find((x) => x.ref === v.body.code)!;
  assert.equal(placed(e.title, e.place, ' in '), 'Wedding, place not known'); assert.equal(placed('Wedding', 'Hamilton', ' in '), 'Wedding in Hamilton');
  assert.equal(askOf(e, { label: 'Venue or place', ask: 'Do you have a place in mind?' }), 'Do you have a place in mind?'); assert.match(fill('At {place}.', { place: e.place }), /\[place\]/);
});
test('a moment from the server is shown on the business’s own clock, also around midnight', async () => {
  const { studioTime } = await import('../src/app/session.ts'), zone = 'America/Toronto';
  assert.equal(studioTime('2026-12-14T08:32:10.5+00:00', zone), '2026-12-14T03:32'); assert.equal(studioTime('2026-07-01T04:05:00Z', zone), '2026-07-01T00:05'); assert.equal(studioTime('2026-12-14T04:59:00Z', zone), '2026-12-13T23:59'); assert.equal(studioTime('2026-12-14T10:30', zone), '2026-12-14T10:30');
});
