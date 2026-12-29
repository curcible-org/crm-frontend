// Sends every request the pages make to a real backend, so the practice server can never hide a difference.
// It changes data, so it runs only when asked, against the development backend:
//   REAL=http://127.0.0.1:8100 npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ApiError, del, get, patch, post, put, setBase, setWorkspace } from '../src/app/api.ts';
import { Sync, type AnyCommand } from '../src/app/sync.ts';
import { TODAY, addDays } from '../src/core/model.ts';
import type { FoundLead, Searches } from '../src/app/found.ts';

const REAL = process.env.REAL ?? '', only = { skip: REAL ? false : 'set REAL to the address of a development backend' };
let jar = ''; const real = fetch;
if (REAL) {
  if (!/^http:\/\/(127\.0\.0\.1|localhost):81\d\d$/.test(REAL)) throw new Error('REAL must be a development backend on this computer, ports 8100 to 8199.');
  setBase(REAL);
  globalThis.fetch = (async (url: any, init: any = {}) => { const r = await real(url, { ...init, headers: { ...init.headers, cookie: jar } }), c = r.headers.get('set-cookie'); if (c) jar = c.split(';')[0]; return r; }) as typeof fetch;
}
type Me = { user: { email: string }; workspace: { id: string; name: string }; workspaces: { id: string }[] };
const now = Date.now().toString(36), password = `practice-${now}`, key = () => crypto.randomUUID();
const refused = (status: number) => (e: unknown) => e instanceof ApiError && e.status === status;

/** The password is chosen with the link, which a development backend gives in its answer. */
const signUp = async ({ password: chosen, ...who }: { name: string; email: string; password: string; studio?: string; invite?: string }) => { const { link } = await post<{ link: string }>('/auth/sign-up', who); await post('/auth/new-password', { access_token: link.split('/').at(-1), password: chosen }); };
test('every request of the pages is understood by the real backend', only, async (t) => {
  const email = `new-${now}@example.com`;
  await signUp({ name: 'Rae Lin', email, password, studio: `Studio ${now}` });
  await post('/auth/sign-out'); await post('/auth/sign-in', { email, password });
  await post('/auth/reset', { email });
  const me = await get<Me>('/me'); setWorkspace(me.workspace.id);
  const sync = new Sync(); await sync.refresh();
  const run = async (command: Record<string, unknown>, sent = '') => { const r = await sync.run({ key: key(), ...command } as AnyCommand, sent); assert.ok(r.ok, `${command.type}: ${r.message} ${JSON.stringify(r.errors)}`); return r; };

  await t.test('an empty studio has nobody in it', () => { assert.equal(sync.state!.events.length, 0); assert.deepEqual(sync.state!.partners, []); });
  await t.test('settings, team and connections', async () => {
    await put('/workspace', { services: ['wedding', 'family_portraits'], service_areas: [{ city: 'Toronto', radius_miles: 25 }], lowest: [{ currency: 'CAD', per: 'job', cents: 50000 }], portfolio_url: 'https://example.com/north', timezone: 'America/Toronto', country: 'CA', currency: 'CAD', allowance_usd: 5 });
    const m = await post<{ id: string }>('/team', { name: 'Nico Vale', role_title: 'Assistant', shoots: true });
    await patch(`/team/${m.id}`, { name: 'Nico Vale', role_title: 'Second photographer', shoots: true });
    await patch('/team/you', { name: 'Rae Lin', role_title: '', shoots: true });
    await get('/team'); await del(`/team/${m.id}`);
    assert.ok((await get<unknown[]>('/connections')).length);
    await run({ type: 'capacity', usual: 1, most: 2 });
    await run({ type: 'day', day: addDays(TODAY, 90), limit: 0, why: 'Family holiday' }); await run({ type: 'day', day: addDays(TODAY, 90), limit: null, why: '' });
    await run({ type: 'signOff', text: 'Warmly, Rae' });
    await run({ type: 'addPartner', name: 'Lotus Planning' }); await run({ type: 'removePartner', name: 'Lotus Planning' });
  });
  await t.test('a field the server refuses is named', async () => {
    await assert.rejects(put('/workspace', { portfolio_url: 'not a link' }), (e: ApiError) => e.status === 422 && /the website/.test(e.message));
  });

  const enquiry = { type: 'addEnquiry', via: 'text', celebration: 'Maternity shoot', city: 'Toronto', day: '', referral: '', words: 'Somewhere warm.' };
  await t.test('an enquiry, from the first message to a booking and back', async () => {
    const id = (await run({ ...enquiry, name: 'Grace Holt', address: '416 555 0199' })).subjectId!;
    const twin = await sync.run({ key: key(), ...enquiry, name: 'Grace H', address: '(416) 555-0199' } as AnyCommand);
    assert.equal(twin.ok, false); assert.equal(twin.matches?.[0].name, 'Grace Holt');
    await run({ ...enquiry, name: 'Grace Holt', address: '416 555 0199', contactId: twin.matches![0].contactId });
    await run({ type: 'assign', eventIds: [id], to: 'you' });
    await run({ type: 'logContact', eventId: id, channel: 'text', at: sync.time(), confirmed: true, next: { on: addDays(TODAY, 3) }, learned: {} }, 'Hi Grace, thank you for writing.');
    await run({ type: 'logContact', eventId: id, channel: 'text', at: sync.time(), confirmed: true, next: { none: 'Waiting for her venue' }, learned: {} });
    await run({ type: 'remind', eventId: id, on: addDays(TODAY, 2), why: 'Call her' });
    await run({ type: 'closeFollowUp', eventId: id, reason: 'She rang us' });
    await run({ type: 'recordReply', eventId: id, at: sync.time(), note: 'She liked it.', learned: { Budget: 'About 900' } });
    await run({ type: 'note', eventId: id, text: 'Prefers mornings.' });
    await run({ type: 'contact', eventId: id, name: 'Grace Holt', channel: 'email', address: `grace-${now}@example.com` });
    await run({ type: 'learn', eventId: id, answers: { Budget: '900' }, day: addDays(TODAY, 60), more: [addDays(TODAY, 61)], place: 'Toronto' });
    await run({ type: 'quote', eventId: id, amount: '1850.50', currency: 'CAD', expires: addDays(TODAY, 20), next: addDays(TODAY, 5), confirmed: true });
    const lines = () => (sync.state!.threads as Record<string, { from: string; by?: string }[]>)[id].filter((m) => m.from === 'studio'); assert.ok(lines().length > 1); assert.ok(lines().every((m) => m.by === 'Rae Lin'), JSON.stringify(lines()));
    const book = { type: 'book', eventId: id, day: addDays(TODAY, 60), more: [], amount: '1850.50', currency: 'CAD', evidence: 'Signed contract', deposit: false, by: 'you' };
    await run(book); await run({ ...book, amount: '1900', change: true }); await run({ type: 'deposit', eventId: id, confirmed: true });
    await run({ type: 'cancel', eventId: id, reason: 'The customer cancelled', keep: true });
    await run({ type: 'restrict', eventId: id, reason: 'She asked by phone' });
    await run({ type: 'lose', eventId: id, reason: 'Chose somebody else' });
    const closed = (sync.state!.archive as { id: string }[]).at(-1)!; await run({ type: 'reopen', archivedId: closed.id });
  });
  await t.test('messages nobody could be found for', async () => {
    const stray = async (n: number) => { await run({ type: 'addMessage', channel: 'text', from: `416 555 03${n}`, at: sync.time(), text: 'Are you free?' }); return (sync.state!.strays as { id: string; from: string }[]).find((m) => m.from.replace(/\D/g, '').endsWith(`03${n}`))!.id; };
    await run({ type: 'discard', strayId: await stray(10) });
    const id = (await run({ ...enquiry, name: 'Omar Bell', address: '416 555 0311', strayId: await stray(11) })).subjectId!;
    await run({ type: 'settle', strayId: await stray(12), eventId: id });
    await run({ type: 'addMessage', eventId: id, channel: 'text', from: '416 555 0311', at: sync.time(), text: 'See you.' });
  });
  await t.test('a search, its leads and a saved search', async () => {
    const ask = { type: 'individual', city: 'Toronto', radius_miles: 25, services: ['wedding'], details: '', target_clients: [], experience_level: null, portfolio_url: null };
    const { run_id } = await post<{ run_id: string }>('/searches', ask); await assert.rejects(post('/searches', ask), refused(409));
    for (let i = 0; i < 80 && !(await get<{ finished_at: string | null }>(`/searches/${run_id}`)).finished_at; i++) await new Promise((f) => setTimeout(f, 250));
    const s = await get<Searches>('/searches'), leads = await get<FoundLead[]>('/leads'), l = leads[0]; assert.equal(s.runs.length, 1); assert.ok(l, 'no leads were found: start the backend with --search normal');
    await get(`/leads/${l.id}`); await post(`/leads/${l.id}/opened`, {});
    await sync.refresh();
    await run({ type: 'deferLead', leadId: l.id, on: addDays(TODAY, 7), reason: 'After the holidays' }); await run({ type: 'restoreLead', leadId: l.id });
    await run({ type: 'dismissLead', leadId: l.id, reason: '' }); await run({ type: 'restoreLead', leadId: l.id });
    await run({ type: 'takeLead', leadId: l.id }); await run({ type: 'untakeLead', leadId: l.id });
    // Somebody known only by a post: its title stands where the name would be, and stays after the name is known.
    const post1 = leads.find((x) => x.source.startsWith('reddit') && x.status !== 'taken'); assert.ok(post1, 'no post was found');
    const id = (await run({ type: 'takeLead', leadId: post1.id })).subjectId!, taken = () => sync.state!.events.find((e) => e.id === id)!; assert.equal(taken().contactId, null); assert.ok(taken().headline);
    const title = taken().headline; await run({ type: 'contact', eventId: id, name: 'Grace Moon', channel: 'email', address: 'grace.moon@example.com' }); assert.ok(taken().contactId); assert.equal(taken().headline, title);
    const saved = await post<{ id: string }>('/saved-searches', { search: s.runs[0].search, every: 'off' });
    await patch(`/saved-searches/${saved.id}`, { every: 'week' }); await del(`/saved-searches/${saved.id}`);
    for (const level of ['', null]) await post('/saved-searches', { search: { ...ask, experience_level: level || null }, every: 'off' });
  });
  await t.test('a page that names another studio saves nothing', async () => {
    setWorkspace(crypto.randomUUID()); await assert.rejects(get('/leads'), (e: ApiError) => e.status === 409 && e.code === 'other_studio'); setWorkspace(me.workspace.id);
  });
  await t.test('an invitation, and somebody in two studios', async () => {
    const guest = `guest-${now}@example.com`, made = await post<{ link: string }>('/invites', { email: guest, role: 'member', name: 'Ira Moss', shoots: true }), token = made.link.split('/').at(-1)!, owner = jar;
    jar = ''; assert.equal((await post<{ email: string }>('/invites/look', { token })).email, guest);
    await signUp({ name: 'Ira Moss', email: guest, password, studio: `Guest ${now}` });
    // An open invitation comes before a business of their own: somebody else could have signed them up for that one.
    assert.equal((await post<Me>('/invites/accept', { token })).workspaces.length, 1); await post('/workspaces', { name: `Guest ${now}`, timezone: 'America/Toronto' });
    const at = await get<Me>('/me'); assert.equal(at.workspaces.length, 2);
    const other = at.workspaces.find((w) => w.id !== me.workspace.id)!; assert.equal((await post<Me>('/workspace/switch', { id: other.id })).workspace.id, other.id);
    await assert.rejects(post('/auth/new-password', { access_token: 'not-a-link', password }), (e: ApiError) => e.status < 500 && e.status !== 422);
    jar = owner;
  });
  await t.test('the business is deleted, kept, and deleted together with the account of its only owner', async () => {
    type Closed = Me & { workspace: { deleted_on?: string | null } };
    await assert.rejects(post('/workspace/delete', { name: me.workspace.name, password: 'wrong-password' }), (e: ApiError) => e.status !== 401 && /password/i.test(e.message));
    await assert.rejects(post('/workspace/delete', { name: 'Another', password }), (e: ApiError) => e.status === 422 && /name/.test(e.message));
    await assert.rejects(post('/me/delete', { password }), (e: ApiError) => /only owner/.test(e.message));
    await post('/workspace/delete', { name: me.workspace.name, password });
    await assert.rejects(get('/state'), (e: ApiError) => e.status === 403 && e.code === 'closing');
    const at = await get<Closed>('/me'); assert.equal(at.workspace.id, me.workspace.id); const left = (Date.parse(at.workspace.deleted_on!) - Date.now()) / 864e5; assert.ok(left > 6.9 && left < 7.1);
    const guest = `guest-${now}@example.com`, owner = jar; jar = ''; await post('/auth/sign-in', { email: guest, password }); const theirs = await get<Me>('/me'); assert.ok(theirs.workspaces.every((w) => w.id !== me.workspace.id)); jar = owner;
    assert.ok(!(await post<Closed>('/workspace/keep')).workspace.deleted_on); await get('/state');
    await post('/workspace/delete', { name: me.workspace.name, password }); await post('/me/delete', { password }); jar = '';
    await assert.rejects(post('/auth/sign-in', { email, password }), refused(401));
  });
});
