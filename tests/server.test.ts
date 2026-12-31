// The way between the page and the server: saving, losing the connection, two people at once, and changing studio.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { PASSWORD, makeApi } from '../dev/fake-api.ts';
import { ApiError, get, post, setBase, setWorkspace } from '../src/app/api.ts';
import { changed, foundNow, loadLeads, mark, loadSearches, nextSearch, openFound, suggest, type Run, type Search } from '../src/app/found.ts';
import { counted } from '../src/core/model.ts';
import { buildToday, topRow } from '../src/core/studio.ts';
import { CONFLICT, Sync } from '../src/app/sync.ts';

// The browser keeps the cookie. Here this does.
let jar = ''; const real = fetch;
globalThis.fetch = (async (url: any, init: any = {}) => { const r = await real(url, { ...init, headers: { ...init.headers, cookie: jar } }), c = r.headers.get('set-cookie'); if (c) jar = c.split(';')[0]; return r; }) as typeof fetch;
async function start(t: any, email = 'owner@example.com') {
  const { api, server } = makeApi(); await new Promise<void>((f) => server.listen(0, '127.0.0.1', f)); setBase(`http://127.0.0.1:${(server.address() as AddressInfo).port}`); jar = '';
  t.after(() => { server.closeAllConnections(); server.close(); });
  await post('/auth/sign-in', { email, password: PASSWORD });
  setWorkspace((await get<{ workspace: { id: string } }>('/me')).workspace.id);
  const sync = new Sync(); await sync.refresh(); return { api, sync };
}
const add = (key: string, x = {}) => ({ type: 'addEnquiry' as const, key, name: 'Grace Holt', via: 'text' as const, address: '416 555 0199', celebration: 'Maternity shoot', city: 'Toronto', day: '', referral: '', words: 'Somewhere warm.', ...x });

test('signed out gets 401, and a wrong password says so without ending anything', async (t) => {
  await start(t); jar = '';
  await assert.rejects(get('/state'), (e: ApiError) => e.status === 401);
  await assert.rejects(post('/auth/sign-in', { email: 'owner@example.com', password: 'wrong' }), (e: ApiError) => /not right/.test(e.message));
});
test('a saved enquiry is there after loading again', async (t) => {
  const { sync } = await start(t), r = await sync.run(add('k1')); assert.equal(r.ok, true); assert.ok(r.subjectId);
  const again = new Sync(); await again.refresh(); assert.ok(again.state!.events.some((e) => e.id === r.subjectId && e.words === 'Somewhere warm.'));
});
test('a wrong field is refused here, without asking the server', async (t) => {
  const { api, sync } = await start(t), n = api.requests.length, r = await sync.run(add('k1', { name: '' }));
  assert.ok(r.errors?.name); assert.equal(api.requests.length, n);
});
test('lost before saving: nothing is kept, and trying again saves once', async (t) => {
  const { api, sync } = await start(t), n = sync.state!.events.length; api.down = 'before';
  const a = await sync.run(add('k1')); assert.equal(a.ok, false); assert.equal(a.unsure, true); assert.equal(sync.offline, true);
  api.down = ''; assert.equal((await sync.run(add('k1'))).ok, true); assert.equal(sync.state!.events.length, n + 1); assert.equal(sync.offline, false);
});
test('lost after saving: trying again does not save it twice', async (t) => {
  const { api, sync } = await start(t), n = sync.state!.events.length; api.down = 'after';
  assert.equal((await sync.run(add('k1'))).ok, false); api.down = '';
  const r = await sync.run(add('k1')); assert.equal(r.replayed, true); assert.equal(sync.state!.events.length, n + 1);
});
test('pressing twice sends one request', async (t) => {
  const { api, sync } = await start(t), [a, b] = await Promise.all([sync.run(add('k1')), sync.run(add('k2'))]);
  assert.equal(a, b); assert.equal(api.requests.filter((r) => r.path === '/commands').length, 1);
});
test('two people change the same customer: the second is told, and sees the new version', async (t) => {
  const { sync } = await start(t), other = new Sync(); await other.refresh(); const id = sync.state!.events[0].id;
  assert.equal((await other.run({ type: 'note', key: 'n1', eventId: id, text: 'From the other computer' })).ok, true);
  const r = await sync.run({ type: 'note', key: 'n2', eventId: id, text: 'Mine' }); assert.equal(r.errors?.form, CONFLICT); assert.ok(sync.state!.history.some((h) => h.text === 'From the other computer'));
  assert.equal((await sync.run({ type: 'note', key: 'n2', eventId: id, text: 'Mine' })).ok, true);
});
test('a late answer never replaces a newer one', async (t) => {
  const { sync } = await start(t), old = await get<any>('/state'); await sync.run(add('k1')); const n = sync.state!.events.length, v = sync.version;
  (sync as any).take(old); assert.equal(sync.version, v); assert.equal(sync.state!.events.length, n);
});
test('the same number on file is asked about, never merged', async (t) => {
  const { sync } = await start(t), r = await sync.run(add('k1', { address: '(416) 555-0142' })); assert.equal(r.ok, false); assert.equal(r.matches?.[0].name, 'Nadia Rahman');
  assert.equal((await sync.run(add('k1', { address: '(416) 555-0142', sure: true }))).ok, true);
});
test('taking a found lead makes one enquiry, and not twice', async (t) => {
  const { sync } = await start(t), a = await sync.run({ type: 'takeLead', key: 'k1', leadId: 'f2' }); assert.equal(a.ok, true); assert.ok(sync.state!.events.some((e) => e.id === a.subjectId));
  assert.equal((await sync.run({ type: 'takeLead', key: 'k2', leadId: 'f2' })).ok, false);
});
test('a member may not change the numbers, and reads the reason', async (t) => {
  const { sync } = await start(t, 'member@example.com'), r = await sync.run({ type: 'capacity', key: 'k1', usual: 2, most: 3 }); assert.match(r.errors!.form, /owner/);
});
test('another studio has its own records', async (t) => {
  const { sync } = await start(t); assert.ok(sync.state!.events.length); await post('/workspace/switch', { id: 's3' }); setWorkspace('s3');
  const next = new Sync(); await next.refresh(); assert.equal(next.state!.events.length, 0); assert.equal(next.state!.strays.length, 0);
});
test('an answer that arrives after leaving a studio is dropped', async (t) => {
  const { api, sync } = await start(t), n = sync.state!.events.length; api.slow = 40; const p = sync.run(add('k1')); sync.close(); assert.equal((await p).ok, false); assert.equal(sync.state!.events.length, n);
});
test('nothing new means nothing is sent again', async (t) => { const { sync } = await start(t), was = sync.state; await sync.refresh(); assert.equal(sync.state, was); });
test('reading again keeps the page on screen, so a link that is shown once is not lost', async (t) => {
  const { sync } = await start(t), seen: string[] = []; sync.subscribe(() => seen.push(sync.load)); await sync.again(); assert.deepEqual([...new Set(seen)], ['ready']);
});
test('a taken lead can be given back, until something was done on it', async (t) => {
  const { sync } = await start(t), a = await sync.run({ type: 'takeLead', key: 'k1', leadId: 'f2' }); assert.equal((await sync.run({ type: 'untakeLead', key: 'k2', leadId: 'f2' })).ok, true); assert.ok(!sync.state!.events.some((e) => e.id === a.subjectId));
  const b = await sync.run({ type: 'takeLead', key: 'k3', leadId: 'f2' }); await sync.run({ type: 'note', key: 'k4', eventId: b.subjectId!, text: 'Called' }); assert.equal((await sync.run({ type: 'untakeLead', key: 'k5', leadId: 'f2' })).ok, false);
});
test('after midnight an open page gets the new day, also when nothing changed', async (t) => {
  const { api, sync } = await start(t); api.now = '2026-12-15T00:01'; await sync.refresh(); assert.equal((await import('../src/core/model.ts')).TODAY, '2026-12-15');
});
test('removed from the open studio: nothing is read or saved there any more, and the person moves to another studio', async (t) => {
  const { api, sync } = await start(t), session = await import('../src/app/session.ts'); (globalThis as any).location ??= { hash: '' };
  await session.loadMe(); assert.equal(session.space().endsWith(':s1'), true);
  const before = api.spaces.s1.state.events.length;
  api.spaces.s1.team = api.spaces.s1.team.filter((m) => m.user !== 'u1');
  const r = await sync.run(add('k1')); assert.equal(r.ok, false); assert.match(r.message, /no longer open|Another business is open/); assert.equal(api.spaces.s1.state.events.length, before); // which one depends on whether another request was refused first
  for (let i = 0; i < 40 && !session.space().endsWith(':s3'); i++) await new Promise((f) => setTimeout(f, 10));
  assert.equal(session.space().endsWith(':s3'), true); assert.equal(api.spaces.s3.state.events.length, 0);
});
test('a lead that never asked gets a first introduction, not an answer', async (t) => {
  const { sync } = await start(t), { draftFor } = await import('../src/core/rules.ts'), r = await sync.run({ type: 'takeLead', key: 'k1', leadId: 'f2' }), e = sync.state!.events.find((x) => x.id === r.subjectId)!;
  assert.equal(sync.state!.tasks.find((x) => x.eventId === e.id)!.purpose, 'introduce'); assert.match(draftFor(sync.state!, e), /introduce us/); assert.doesNotMatch(draftFor(sync.state!, e), /Thank you|reply/i);
});
test('somebody who is in no studio any more can still sign out', async (t) => {
  const { api } = await start(t, 'member@example.com'); api.spaces.s1.team = api.spaces.s1.team.filter((m) => m.user !== 'u2');
  await assert.rejects(get('/me'), (e: ApiError) => e.status === 403); await post('/auth/sign-out'); await assert.rejects(get('/me'), (e: ApiError) => e.status === 401);
});
test('another tab changed studio: a save from here is refused, and lands in neither studio', async (t) => {
  const { api, sync } = await start(t), session = await import('../src/app/session.ts'); (globalThis as any).location ??= { hash: '' }; await session.loadMe();
  api.users.find((u) => u.id === 'u1')!.at = 's3'; // what another tab does
  const before = api.spaces.s1.state.events.length, r = await sync.run(add('k9')); assert.equal(r.ok, false);
  assert.equal(api.spaces.s1.state.events.length, before); assert.equal(api.spaces.s3.state.events.length, 0);
  for (let i = 0; i < 40 && !session.space().endsWith(':s3'); i++) await new Promise((f) => setTimeout(f, 10));
  assert.equal(session.space().endsWith(':s3'), true);
});
test('a person without a studio can make one, and the only owner cannot delete their account', async (t) => {
  const { api } = await start(t, 'member@example.com'); api.spaces.s1.team = api.spaces.s1.team.filter((m) => m.user !== 'u2');
  await assert.rejects(get('/me'), (e: ApiError) => e.status === 403);
  const me = await post<any>('/workspaces', { name: 'Own Studio', timezone: 'America/Toronto' }); assert.equal(me.workspace.name, 'Own Studio'); assert.equal(me.workspace.role, 'owner');
  await assert.rejects(post('/me/delete', { password: 'wrong' }), (e: ApiError) => /not right/.test(e.message));
  await assert.rejects(post('/me/delete', { password: PASSWORD }), (e: ApiError) => /Hand over/.test(e.message));
});
test('a deleted account is signed out and cannot sign in', async (t) => {
  await start(t, 'member@example.com'); await post('/me/delete', { password: PASSWORD });
  await assert.rejects(get('/me'), (e: ApiError) => e.status === 401); await assert.rejects(post('/auth/sign-in', { email: 'member@example.com', password: PASSWORD }));
});
test('an unexpected error gives a number that finds it in the log', async (t) => {
  const was = globalThis.fetch; t.after(() => { globalThis.fetch = was; });
  globalThis.fetch = (async () => new Response(JSON.stringify({ detail: 'Something went wrong. Try again.' }), { status: 500, headers: { 'X-Request-Id': 'abcdef1234567890' } })) as typeof fetch;
  await assert.rejects(get('/leads'), (e: ApiError) => e.status === 500 && /number: abcdef12$/.test(e.message));
});
test('a new day is noticed also when the page’s own clock passed midnight first', async (t) => {
  const { api, sync } = await start(t), { setNow } = await import('../src/core/model.ts'), was = api.now, version = sync.version; t.after(() => setNow(was));
  setNow('2026-12-15T00:01'); api.now = '2026-12-15T00:01'; const n = api.requests.length; await sync.refresh();
  assert.match(api.requests.slice(n).find((r) => r.path.startsWith('/state'))!.path, /^\/state/); assert.equal(sync.version, version); const heard = sync.snapshot.n; await sync.refresh(); assert.equal(sync.snapshot.n, heard, 'nothing new the second time'); assert.ok(heard > 1, 'the new day was read');
});
test('14.14: a new search starts from Settings when those are newer, and what is being typed stays', () => {
  const run = (at: string, search: Search) => ({ run_id: at, status: 'completed', errors: [], created_at: at, finished_at: at, search }) as Run, old: Search = { type: 'business', places: [{ kind: 'city', name: 'Toronto', radius_miles: 25 }], services: ['wedding'], details: 'June' };
  const w = { services: ['newborn'], service_areas: [{ kind: 'city' as const, name: 'Ottawa', radius_miles: 40 }, { kind: 'state' as const, name: 'Quebec', radius_miles: null }], portfolio_url: null }, runs = [run('2026-12-14T15:00:00Z', old)];
  assert.equal(nextSearch(w, runs), old); assert.equal(nextSearch({ ...w, search_changed_at: '2026-12-14T14:00:00Z' }, runs), old);
  assert.deepEqual(nextSearch({ ...w, search_changed_at: '2026-12-14T16:00:00+00:00' }, runs), { ...old, places: w.service_areas, services: ['newborn'], portfolio_url: null });
  assert.equal(nextSearch(w, [])!.places[0].name, 'Ottawa'); assert.equal(nextSearch({}, []), null); assert.equal(nextSearch({ search_changed_at: '2027-01-01T00:00:00Z' }, runs), old);
  const kept = new Map<string, unknown>(); suggest(kept, { city: 'Toronto', kinds: ['wedding'] }); kept.set('city', 'Hamilton'); suggest(kept, { city: 'Ottawa', kinds: ['newborn'] });
  assert.equal(kept.get('city'), 'Hamilton'); assert.deepEqual(kept.get('kinds'), ['newborn']);
});
test('a record always has its top row, also when one person is waiting', async (t) => {
  const { api, sync } = await start(t), s = (api.spaces.s1 as any).state; Object.assign(s, { contacts: [], events: [], tasks: [], threads: {}, bookings: {}, history: [], strays: [], archive: [], quotes: {}, payments: {}, plans: {}, steps: {} }); await sync.refresh(true);
  const queue = () => buildToday(sync.state!).queue, row = (id: string, done = false) => { const q = queue(); return topRow(q.findIndex((r) => r.id === id), q.length, done); };
  const id = (await sync.run(add('one'))).subjectId!; assert.deepEqual(queue().map((r) => r.id), [id]); assert.equal(row(id), 'back');
  const two = (await sync.run(add('two', { name: 'Ana Cruz', address: '416 555 0198' }))).subjectId!; assert.equal(queue().length, 2); assert.equal(row(id), 'list'); assert.equal(row(two), 'list');
  assert.equal(topRow(-1, 0, true), 'finished'); assert.equal(topRow(-1, 3, false), 'back'); assert.equal(topRow(-1, 0, false), 'back');
});
test('one is not written like many', () => {
  assert.deepEqual([0, 1, 2].map((n) => counted(n, 'open enquiry', 'open enquiries')), ['0 open enquiries', '1 open enquiry', '2 open enquiries']);
});
test('what a colleague searches and takes arrives on a page that stayed open', async (t) => {
  const { api } = await start(t), s = api.spaces.s1 as any, wait = async () => { await loadLeads(); await loadSearches(); }; openFound('test-1'); t.after(() => openFound('')); await wait();
  const before = foundNow(); assert.ok(before.leads!.length); await wait(); assert.equal(foundNow(), before, 'the same answer changes nothing on the page');
  const run: any = { run_id: 'r-asha', status: 'running', errors: [], created_at: '2026-12-14T15:00:00Z', finished_at: null, search: null }; s.runs.unshift(run); s.leads.unshift({ ...s.leads[0], id: 'l-asha', name: 'Found by Asha' }); await wait();
  assert.equal(foundNow().searches!.runs[0].run_id, 'r-asha'); assert.equal(foundNow().leads![0].name, 'Found by Asha');
  run.status = 'completed'; run.finished_at = '2026-12-14T15:01:00Z'; s.leads[0].status = 'dismissed'; await wait(); assert.equal(foundNow().leads!.find((l) => l.id === 'l-asha')!.status, 'dismissed');
});
test('a late answer never replaces a newer one, and an earlier one is still used', async (t) => {
  await start(t); openFound('test-2'); t.after(() => openFound('')); const was = globalThis.fetch, let_ = [] as (() => void)[]; let n = 0; t.after(() => { globalThis.fetch = was; });
  globalThis.fetch = (async () => { const id = `l${++n}`; await new Promise<void>((f) => { let_.push(f); }); return new Response(JSON.stringify([{ id, name: id }]), { headers: { 'content-type': 'application/json' } }); }) as typeof fetch;
  const a = loadLeads(), b = loadLeads(), c = loadLeads(); while (let_.length < 3) await new Promise((f) => setTimeout(f)); let_[0](); await a; assert.equal(foundNow().leads![0].id, 'l1'); let_[2](); await c; let_[1](); await b; assert.equal(foundNow().leads![0].id, 'l3');
});
test('a choice on a lead shows at once, outlives an older answer, and can be taken back', async (t) => {
  await start(t); openFound('test-3'); t.after(() => openFound('')); const was = globalThis.fetch; let let_ = () => {}; t.after(() => { globalThis.fetch = was; });
  globalThis.fetch = (async () => new Response(JSON.stringify([{ id: 'l1', name: 'One', status: 'new' }, { id: 'l2', name: 'Two', status: 'new' }]), { headers: { 'content-type': 'application/json' } })) as typeof fetch;
  await loadLeads(); const of = (id: string) => foundNow().leads!.find((l) => l.id === id)!.status;
  globalThis.fetch = (async () => { await new Promise<void>((f) => { let_ = f; }); return new Response(JSON.stringify([{ id: 'l1', name: 'One', status: 'new' }, { id: 'l2', name: 'Two', status: 'new' }]), { headers: { 'content-type': 'application/json' } }); }) as typeof fetch;
  const old = loadLeads(); await new Promise((f) => setTimeout(f)); const back = mark('l1', { status: 'dismissed' }); assert.equal(of('l1'), 'dismissed'); assert.equal(of('l2'), 'new');
  let_(); await old; assert.equal(of('l1'), 'dismissed', 'an answer asked for before the choice does not bring the lead back');
  back(); assert.equal(of('l1'), 'new'); mark('nobody', { status: 'taken' })(); assert.equal(foundNow().leads!.length, 2);
});
test('a search form that somebody has changed is known', () => {
  const kept = new Map<string, unknown>(), keys = ['city', 'kinds']; assert.equal(changed(kept, keys), false); suggest(kept, { city: 'Toronto', kinds: ['wedding'] }); assert.equal(changed(kept, keys), false);
  kept.set('kinds', ['newborn']); assert.equal(changed(kept, keys), true); kept.set('kinds', ['wedding']); assert.equal(changed(kept, keys), false);
});
test('a paused search and a missing invitation are said in the server’s words', async (t) => {
  const { api } = await start(t); api.paused = 'Searches are paused until January 1.'; assert.equal((await get<any>('/searches')).paused, api.paused);
  await assert.rejects(post('/searches', { type: 'individual', places: [{ kind: 'city', name: 'Toronto', radius_miles: 25 }], services: ['wedding'] }), (e: ApiError) => e.status === 402 && e.message === api.paused);
  api.invited = true; jar = ''; assert.deepEqual(await get('/auth/sign-up'), { invited: true });
  await assert.rejects(post('/auth/sign-up', { name: 'June Park', email: 'june@example.com' }), (e: ApiError) => e.status === 403 && /invitation/.test(e.message));
});
test('the password is chosen with the emailed link, and only then somebody is in', async (t) => {
  await start(t); jar = '';
  const email = 'june@example.com', { link } = await post<{ link: string }>('/auth/sign-up', { name: 'June', email }), access_token = link.split('/').at(-1)!, password = 'long-enough-1';
  await assert.rejects(get('/me'), (e: ApiError) => e.status === 401); await assert.rejects(post('/auth/sign-in', { email, password }), /not right/);
  assert.deepEqual(await post('/auth/link', { access_token }), { email, first: true, joins: null });
  await assert.rejects(post('/auth/new-password', { access_token, password }), /name of your business/);
  await post('/auth/new-password', { access_token, password, name: 'June Park', studio: 'June Studio', timezone: 'America/Chicago' }); const me = await get<any>('/me'); assert.deepEqual([me.user.name, me.workspace.name, me.workspace.timezone], ['June Park', 'June Studio', 'America/Chicago']);
  await assert.rejects(post('/auth/link', { access_token }), /ended/);
});
test('24.7: a deleted studio closes for everybody, an owner can keep it, and its only owner can leave', async (t) => {
  const { api } = await start(t), gone = { name: 'studio north ', password: PASSWORD };
  await assert.rejects(post('/workspace/delete', { ...gone, name: 'Studio South' }), /Type Studio North/); await assert.rejects(post('/workspace/delete', { ...gone, password: 'wrong' }), /not right/);
  await post('/workspace/delete', gone); await assert.rejects(get('/state'), (e: ApiError) => e.status === 403 && e.code === 'closing');
  const me = await get<any>('/me'); assert.equal(me.workspace.id, 's1'); assert.ok(me.workspace.deleted_on > api.now);
  assert.equal((await post<any>('/workspace/keep')).workspace.deleted_on, undefined); await get('/state');
  await post('/workspace/delete', gone); const owner = jar; jar = ''; await post('/auth/sign-in', { email: 'member@example.com', password: PASSWORD }); await assert.rejects(get('/me'), (e: ApiError) => e.status === 403 && e.code === 'studio_deleted' && e.more.name === 'Studio North' && String(e.more.deleted_on) > api.now && (e.more.owners as string[]).length > 0); await assert.rejects(post('/workspace/keep'), (e: ApiError) => e.status === 403); jar = owner;
  await post('/workspace/switch', { id: 's3' }); setWorkspace('s3'); await post('/workspace/delete', { name: 'Studio West', password: PASSWORD }); await post('/me/delete', { password: PASSWORD });
});
test('somebody known only by a profile can be marked do not contact, as a lead and as an enquiry', async (t) => {
  const { sync } = await start(t), { post } = await import('../src/app/api.ts'), { rowFor } = await import('../src/core/studio.ts');
  await post('/leads/f2/contact', { name: '', email: '', phone: '', profile: 'https://www.facebook.com/Nia.Fictional/', words: '' });
  const id = (await sync.run({ type: 'takeLead', key: 'k1', leadId: 'f2' })).subjectId!; assert.equal(rowFor(sync.state!, id)!.blocked, null);
  const r = await sync.run({ type: 'restrict', key: 'k2', eventId: id, reason: 'Asked in Messenger' }); assert.match(r.message, /Messages to their profile are now blocked/);
  assert.equal(rowFor(sync.state!, id)!.blocked!.channel, 'profile'); assert.equal((await sync.run({ type: 'restrict', key: 'k3', eventId: id, reason: 'Again' })).ok, false);
  assert.ok((await sync.run({ type: 'restrictLead', key: 'k4', leadId: 'f3', reason: '' })).errors!.reason);
  assert.equal((await sync.run({ type: 'restrictLead', key: 'k5', leadId: 'f3', reason: 'Asked by phone' })).ok, true);
});
