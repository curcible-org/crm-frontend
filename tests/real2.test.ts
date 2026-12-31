// The second stage against a real backend, step by step as it gets them. Like real.test.ts, it runs only when asked:
//   REAL2=http://127.0.0.1:8105 node --test tests/real2.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, del, get, post, put, setBase, setWorkspace } from '../src/app/api.ts';
import { Sync, type AnyCommand } from '../src/app/sync.ts';
import { asRead, wanting, type Checked, type FileRead } from '../src/core/imports.ts';
import { customers } from '../src/core/customers.ts';
import { dueNow, isDone, partOf, stepsOf, ticked } from '../src/core/after.ts';
import { nameless, type Gone } from '../src/core/erase.ts';
import { TODAY, addDays } from '../src/core/model.ts';
import { byWhom, rowFor } from '../src/core/studio.ts';
import { WORDS } from '../src/core/templates.ts';
import { lineOf, quoteText, quotesOf, total, type Typed } from '../src/core/stage2.ts';

const REAL = process.env.REAL2 ?? '', only = { skip: REAL ? false : 'set REAL2 to the address of a second stage development backend' };
let jar = ''; const real = fetch;
if (REAL) {
  if (!/^http:\/\/(127\.0\.0\.1|localhost):81\d\d$/.test(REAL)) throw new Error('REAL2 must be a development backend on this computer, ports 8100 to 8199.');
  setBase(REAL);
  globalThis.fetch = (async (url: any, init: any = {}) => { const r = await real(url, { ...init, headers: { ...init.headers, cookie: jar } }), c = r.headers.get('set-cookie'); if (c) jar = c.split(';')[0]; return r; }) as typeof fetch;
}
const stamp = Date.now().toString(36), password = `practice-${stamp}`, key = () => crypto.randomUUID(), line = (text: string, amount: string, less = false): Typed => ({ text, amount, less });
/** The password is chosen with the link, which a server for development gives at once. */
const signUp = async ({ studio, ...body }: { name: string; email: string; studio?: string; invite?: string }) => { const { link } = await post<{ link: string }>('/auth/sign-up', body); await post('/auth/new-password', { access_token: link.split('/').at(-1), join: !!body.invite, studio, password }); };
async function studio(tag: string) {
  jar = ''; await signUp({ name: 'Rae Lin', email: `${tag}-${stamp}@example.com`, studio: `${tag} ${stamp}` }); setWorkspace((await get<any>('/me')).workspace.id);
  await put('/workspace', { services: ['wedding', 'family_portraits'], timezone: 'America/Toronto' }); const sync = new Sync(); await sync.refresh();
  const send = (c: Record<string, unknown>) => sync.run({ key: key(), ...c } as AnyCommand), run = async (c: Record<string, unknown>) => { const r = await send(c); assert.ok(r.ok, `${c.type}: ${r.message} ${JSON.stringify(r.errors)}`); return r; };
  const add = async (name: string, address: string) => { const id = (await run({ type: 'addEnquiry', name, via: 'text', address, celebration: 'Wedding', city: 'Toronto', day: addDays(TODAY, 120), referral: '', words: 'Hello.' })).subjectId!; return id; };
  return { sync, send, run, add };
}

test('step 1: the price list, and quotes that never change afterwards', only, async (t) => {
  const { sync, send, run, add } = await studio('prices'), id = await add('Grace Holt', '416 555 0199'), event = () => sync.state!.events.find((e) => e.id === id)!, packs = () => sync.state!.packages ?? [];
  const pack = { type: 'package', name: 'Wedding, 8 hours', service: 'wedding', includes: ['Two photographers', 'One album'], amount: '3,200', currency: 'CAD' };
  await t.test('a package keeps what was typed', async () => { await run(pack); const p = packs()[0]; assert.deepEqual([p.name, p.service, p.includes, p.cents, p.currency, p.active], ['Wedding, 8 hours', 'wedding', ['Two photographers', 'One album'], 320000, 'CAD', true]); });
  const sum = (lines: Typed[]) => String(total(lines).cents / 100), quote = (lines: Typed[], x = {}) => ({ type: 'quote', eventId: id, amount: sum(lines), currency: 'CAD', expires: addDays(TODAY, 20), next: addDays(TODAY, 5), confirmed: true, lines, ...x });
  const lines = () => [lineOf(packs()[0]), line('Second photographer', '400.50'), line('Friends', '100', true)];
  await t.test('17.1: a quote with extras and a discount', async () => { await run(quote(lines(), { packageId: packs()[0].id })); const q = quotesOf(sync.state!, event())[0]; assert.equal(q.cents, 350050); assert.equal(q.package, 'Wedding, 8 hours'); assert.equal(q.lines!.length, 3); assert.ok(quoteText(q).includes('Second photographer')); });
  await t.test('17.4: a new price leaves the sent quote alone', async () => { const before = JSON.stringify(quotesOf(sync.state!, event())); await run({ ...pack, id: packs()[0].id, amount: '3600' }); assert.equal(packs()[0].cents, 360000); assert.equal(JSON.stringify(quotesOf(sync.state!, event())), before); });
  await t.test('a second quote comes first', async () => { await run(quote(lines().slice(0, 2))); assert.deepEqual(quotesOf(sync.state!, event()).map((q) => [q.version, q.cents]), [[2, 400050], [1, 350050]]); });
  await t.test('a quote without lines, with and without a package', async () => { const plain = { ...quote([line('A', '900')]), lines: undefined }; await run(plain); await run({ ...plain, packageId: packs()[0].id }); assert.equal(quotesOf(sync.state!, event()).length, 4); });
  await t.test('what is wrong is said on its field', async () => {
    const errors = async (c: Record<string, unknown>) => { const r = await send(c); assert.equal(r.ok, false, JSON.stringify(c)); return Object.keys(r.errors!); };
    assert.deepEqual((await errors({ ...pack, name: '', amount: 'ten' })).sort(), ['amount', 'name']); assert.deepEqual(await errors({ ...pack, service: 'skydiving' }), ['service']);
    for (const c of [quote([line('A', '100'), line('B', '100', true)]), quote([line('A', '100')], { amount: '90' }), quote([line('', '100')]), quote([lineOf(packs()[0])], { packageId: packs()[0].id, currency: 'USD' })]) { const k = await errors(c); assert.ok(k.every((x) => ['lines', 'amount', 'currency', 'form', 'packageId'].includes(x)), k.join()); t.diagnostic(k.join()); }
  });
  await t.test('17.3: taken off the list, and back', async () => { const p = packs()[0]; await run({ type: 'packageOff', id: p.id, off: true }); assert.equal(packs()[0].active, false); assert.equal((await send(quote([lineOf(p)], { packageId: p.id }))).ok, false); await run({ type: 'packageOff', id: p.id, off: false }); });
  await t.test('another page gets the same', async () => { const again = new Sync(); await again.refresh(); assert.deepEqual(again.state!.packages, sync.state!.packages); assert.deepEqual(again.state!.quotes, sync.state!.quotes); });
});

const bad = (status: number, words: RegExp) => (e: ApiError) => e.status === status && words.test(e.message);
/** The steps reach the development backends one after the other. */
const has = async (path: string) => get(path).then(() => true, (e: ApiError) => e.status !== 404);
async function join(tag: string) { const owner = jar, { link } = await post<{ link: string }>('/invites', { email: `ben-${tag}-${stamp}@example.com`, role: 'member', name: 'Ben Ode', shoots: true }), here = (await get<any>('/me')).workspace.id; jar = ''; await signUp({ name: 'Ben Ode', email: `ben-${tag}-${stamp}@example.com`, invite: link.split('/').at(-1) }); const ben = jar; return { as: (who: 'owner' | 'ben') => { jar = who === 'owner' ? owner : ben; setWorkspace(here); } }; }

test('step 2: who did what, and allowing contact again', only, async (t) => {
  const { sync, send, run, add } = await studio('activity'); if (!(await has('/activity'))) return t.skip('this backend has no activity log');
  const log = (q = '') => get<{ entries: any[]; more: boolean }>(`/activity?${q}`), { as } = await join('activity'); as('owner');
  const id = await add('Grace Holt', '416 555 0199'), other = await add('Grace Holt', '416 555 0198'), e = (x: string) => sync.state!.events.find((y) => y.id === x)!;
  await t.test('15.1 and 15.2: every action once, without what was written', async () => {
    const note = { type: 'note', key: key(), eventId: id, text: 'Secret words' }; await send(note); await send(note); assert.equal((await send({ type: 'note', eventId: id, text: '' })).ok, false); await put('/workspace', { currency: 'USD' });
    const { entries } = await log(), said = JSON.stringify(entries.map((x) => ({ ...x, id: '', at: '' }))); // an id can hold any digits
    assert.equal(entries.filter((x) => x.what === 'wrote a note').length, 1); assert.ok(entries.some((x) => x.kind === 'settings' && /currency/.test(x.what)), said); assert.ok(!/Secret|555/.test(said));
    const n = entries.find((x) => x.what === 'wrote a note'); assert.deepEqual(n.subject, { id, name: 'Grace Holt' }); assert.equal(n.by, 'Rae Lin'); assert.ok(!Number.isNaN(Date.parse(n.at)));
  });
  await t.test('15.1 the filters, and 15.3 only the owner', async () => {
    as('ben'); const his = new Sync(); await his.refresh(); await his.run({ type: 'note', key: key(), eventId: id, text: 'Called' } as AnyCommand); await assert.rejects(log(), (x: ApiError) => x.status === 403);
    as('owner'); const { members } = await get<any>('/team'), ben = members.find((m: any) => m.name === 'Ben Ode'); const only = (await log(`member=${ben.id}`)).entries; assert.ok(only.length && only.every((x) => x.by === 'Ben Ode')); assert.ok((await log('kind=settings')).entries.every((x) => x.kind === 'settings')); assert.ok((await log('member=you')).entries.every((x) => x.by === 'Rae Lin'));
  });
  await t.test('15.4 and 15.5: a reason, one way at a time, and not by a member', async () => {
    await sync.refresh(); await run({ type: 'restrict', eventId: id, reason: 'They asked' }); const r = sync.state!.restrictions[0], lift = { type: 'unrestrict', channel: r.channel, address: r.address, reason: '', confirmed: true };
    as('ben'); const his = new Sync(); await his.refresh(); assert.equal((await his.run({ key: key(), ...lift, reason: 'They called' } as AnyCommand)).ok, false); as('owner');
    assert.deepEqual(Object.keys((await send(lift)).errors!), ['reason']); assert.deepEqual(Object.keys((await send({ ...lift, reason: 'They called', confirmed: false })).errors!), ['confirmed']);
    await run({ ...lift, reason: 'They called on Monday' }); assert.deepEqual(sync.state!.restrictions, []); assert.ok(sync.state!.history.some((h) => h.subjectId === id && /They called on Monday/.test(h.text)));
    const x = (await log('kind=contact')).entries[0]; assert.equal(x.reason, 'They called on Monday'); assert.ok(e(id) && e(other));
  });
});

test('who marked a customer do not contact: "you" for yourself, the name for a colleague', only, async () => {
  const { sync, run, add } = await studio('blocked'), id = await add('Grace Holt', '416 555 0199'), { as } = await join('blocked'); as('owner'); await sync.refresh(true); await run({ type: 'restrict', eventId: id, reason: 'Asked by phone' });
  const by = () => byWhom(rowFor(sync.state!, id)!.blocked!.by); assert.equal(by(), 'you'); as('ben'); const ben = new Sync(); await ben.refresh(); assert.equal(byWhom(rowFor(ben.state!, id)!.blocked!.by), 'Rae Lin'); as('owner');
});

test('step 6: templates', only, async (t) => {
  const { sync, send, run } = await studio('templates'), all = () => (sync.state as any).templates as any[]; if (!all()) return t.skip('this backend has no templates');
  const one = { type: 'template', name: 'Balance', for: 'email', use: 'Payment', subject: 'Your {event}', text: 'Hi {first name}, {owed} is due on {due}.' };
  await run(one); assert.deepEqual([all()[0].name, all()[0].for, all()[0].use, all()[0].subject, all()[0].text], ['Balance', 'email', 'Payment', 'Your {event}', one.text]);
  const wrong = async (x: object) => { const r = await send({ ...one, ...x }); assert.equal(r.ok, false); return r.errors!; };
  assert.match((await wrong({ text: 'Hi {frist name}' })).text, /frist name/); assert.deepEqual(Object.keys(await wrong({ name: '' })), ['name']);
  await run({ ...one, id: all()[0].id, for: 'text', name: 'Short' }); assert.deepEqual([all()[0].name, all()[0].subject], ['Short', '']);
  const every = WORDS.map((w) => `{${w}}`).join(' '); await run({ ...one, id: all()[0].id, text: every }); assert.equal(all()[0].text, every, 'the server knows every word the page offers');
  await run({ type: 'templateOff', id: all()[0].id }); assert.equal(all().length, 0);
});

test('step 9: reading a list of customers', only, async (t) => {
  const { add } = await studio('import'); if (!(await has('/imports'))) return t.skip('this backend has no import');
  await add('Grace Holt', '416 555 0199'); const { as } = await join('import'); as('ben'); await assert.rejects(get('/imports'), (x: ApiError) => x.status === 403); as('owner');
  assert.deepEqual(await get('/imports'), { open: null, last: null }); const file = (x: string) => new Blob([x]), check = (id: string, x: object) => post<Checked>(`/imports/${id}/check`, x);
  await assert.rejects(post('/imports', file('PK\x03\x04')), bad(422, /Excel/)); await assert.rejects(post('/imports', file('')), bad(422, /empty/));
  const f = await post<FileRead>('/imports', file('First name,Last name,Mobile,Email,Opt out\nGrace,H,+1 416 555 0199,grace@example.com,\nAna,Cruz,,ana@example.com,yes\nAnna,C,,ANA@example.com,\nNobody,,,,\n'));
  assert.deepEqual(f.guess, ['name', 'name', 'phone', 'email', 'blocked']); assert.equal(f.rows, 4); assert.equal(wanting(f.guess), ''); assert.equal(asRead(f.sample[1], f.guess).name, 'Ana Cruz'); assert.deepEqual((await get<any>('/imports')).open, f);
  await assert.rejects(post('/imports', file('Name,Email\nA,b@example.com')), bad(409, /Another file/)); await assert.rejects(check(f.id, { columns: ['', '', '', '', ''] }), bad(422, /name/));
  const c = await check(f.id, { columns: f.guess }); assert.deepEqual(c.counts, { new: 1, known: 1, twice: 1, unread: 1 }); assert.deepEqual(c.rows[0].matches[0].adds, ['grace@example.com']); assert.equal(c.rows[1].blocked, true); assert.equal((await check(f.id, { columns: f.guess, state: 'twice', page: 0 })).rows[0].n, 4);
  await del(`/imports/${f.id}`); await assert.rejects(check(f.id, { columns: f.guess }), bad(404, /no longer here/)); assert.equal((await get<any>('/imports')).open, null);
});

test('step 9: saving a list, taking it back, and files out', only, async (t) => {
  const { sync, add } = await studio('saved'); if (!(await has('/imports'))) return t.skip('this backend has no import');
  await add('Grace Holt', '416 555 0199'); await sync.refresh(); const today = JSON.stringify(sync.state!.tasks), people = async () => { await sync.refresh(); return sync.state!.contacts; };
  const f = await post<FileRead>('/imports', new Blob(['Name,Mobile,Email,Opt out\nGrace H,416 555 0199,grace@example.com,\nAna Cruz,,ana@example.com,yes\nTom Reed,,tom@example.com,\n']));
  const look = () => post<Checked>(`/imports/${f.id}/check`, { columns: f.guess }), send = (x: object) => post<any>(`/imports/${f.id}/run`, { columns: f.guess, known: 'fill', choices: {}, key: key(), ...x }), old = (await look()).checked;
  await post('/commands', { command: { type: 'customer', key: key(), contactId: null, name: 'Thomas', ways: [{ kind: 'email', address: 'tom@example.com' }], note: '', sure: true }, seen: null });
  await assert.rejects(send({ checked: old }), (e: ApiError) => e.status === 409 && e.code === 'changed'); assert.ok(!(await people()).some((c) => c.name === 'Ana Cruz'));
  const same = { checked: (await look()).checked, key: key() }, answer = await send(same); assert.deepEqual(answer, { added: 1, filled: 1, skipped: 1 }); assert.deepEqual(await send(same), answer);
  const ana = (await people()).find((c) => c.name === 'Ana Cruz')!; assert.equal(ana.from, 'Imported'); assert.ok(sync.state!.restrictions.some((r) => r.address === 'ana@example.com')); assert.equal(JSON.stringify(sync.state!.tasks.slice(0, JSON.parse(today).length)), today);
  const last = (await get<any>('/imports')).last; assert.deepEqual([last.id, last.added, last.filled], [f.id, 1, 1]);
  const file = async (path: string) => (await fetch(`${REAL}${path}`, { method: 'POST', headers: { 'X-CRM': '1', 'X-Workspace': (await get<any>('/me')).workspace.id } })).text();
  assert.match(await file('/export/customers'), /Ana Cruz,,,ana@example\.com,,,ana@example\.com/); assert.match(await file(`/customers/${ana.id}/export`), /From an import/); for (const x of ['shoots', 'payments']) assert.match(await file(`/export/${x}`), /^\uFEFF?id,/); const undone = /email,ana@example\.com,,From an import,Rae Lin,\d{4}/; assert.match(await file('/export/blocked'), /email,ana@example\.com,Ana Cruz,From an import,Rae Lin,\d{4}/);
  assert.deepEqual(await post(`/imports/${f.id}/undo`, { key: key() }), { removed: 1, kept: [] }); assert.match(await file('/export/blocked'), undone); assert.deepEqual((await people()).find((c) => c.name === 'Grace Holt')!.ways!.map((w) => w.address), ['416 555 0199']); assert.equal((await get<any>('/imports')).last, null);
});

test('steps 4 and 5: payments, and what follows a shoot', only, async (t) => {
  const { sync, send, run, add } = await studio('after'), id = await add('Grace Holt', '416 555 0199'), s = () => sync.state!, event = () => s().events.find((e) => e.id === id)!, names = () => stepsOf(s(), id).map((x) => x.text);
  if (!s().checklist) return t.skip('this backend has no steps after a job');
  await run({ type: 'checklist', items: [{ text: 'Edit the pictures', days: 0 }, { text: 'Collect the balance', days: 3, money: true }] });
  const day = TODAY; await run({ type: 'book', eventId: id, day, amount: '1,200', currency: 'CAD', evidence: 'Signed', deposit: false, paid: { amount: '200', on: TODAY, how: 'Cash' } });
  assert.deepEqual([s().money![id].paid, s().money![id].owed], [20000, 100000]); assert.equal(isDone(s(), id), false);
  await run({ type: 'done', eventId: id, done: true }); assert.ok(isDone(s(), id)); assert.deepEqual(names(), ['Edit the pictures', 'Collect the balance']); assert.equal(partOf(s(), event()), 'after'); assert.ok(dueNow(s()).some((d) => d.eventId === id && d.text === 'Edit the pictures'));
  const [edit, pay] = stepsOf(s(), id); assert.equal((await send({ type: 'step', eventId: id, stepId: pay.id, done: true })).ok, false); await run({ type: 'step', eventId: id, stepId: edit.id, done: true });
  await run({ type: 'checklist', items: [{ text: 'Something else', days: 1 }] }); assert.deepEqual(names(), ['Edit the pictures', 'Collect the balance']);
  await run({ type: 'pay', eventId: id, kind: 'payment', amount: '1000', on: TODAY, how: 'Card', note: '', confirmed: true }); assert.ok(ticked(s(), id, stepsOf(s(), id)[1])); assert.equal(partOf(s(), event()), 'finished');
  await run({ type: 'steps', eventId: id, steps: [...stepsOf(s(), id).map((x) => ({ id: x.id, text: x.text, due: x.due })), { text: 'Send the album', due: addDays(TODAY, 9) }] }); assert.equal(partOf(s(), event()), 'after'); assert.ok(stepsOf(s(), id)[1].money); assert.ok(ticked(s(), id, stepsOf(s(), id)[0]));
  await run({ type: 'done', eventId: id, done: false }); assert.equal(isDone(s(), id), false); await run({ type: 'done', eventId: id, done: true }); assert.equal(names().length, 3);
});

test('step 10: deleting a customer, and a studio that is kept after all', only, async (t) => {
  const { sync, run, add } = await studio('gone'), coming = await add('Grace Holt', '416 555 0199'), past = await add('Tom Reed', '416 555 0150'), s = () => sync.state!, of = (id: string) => s().events.find((e) => e.id === id)!.contactId!;
  const tom = of(past), grace = of(coming), erase = (id: string, x: object) => post<any>(`/customers/${id}/delete`, { key: key(), seen: sync.version, ...x });
  if (!s().deletedPayments) return t.skip('this backend deletes no customers');
  await run({ type: 'book', eventId: coming, day: addDays(TODAY, 30), amount: '900', currency: 'CAD', evidence: 'Signed', deposit: false }); await assert.rejects(erase(grace, { name: 'Grace Holt' }), bad(409, /shoot to come/));
  await run({ type: 'book', eventId: past, day: TODAY, amount: '500', currency: 'CAD', evidence: 'Signed', deposit: false, paid: { amount: '500', on: TODAY, how: 'Cash' } }); await run({ type: 'done', eventId: past, done: true }); await run({ type: 'restrict', eventId: past, reason: 'Asked by phone' });
  const f = await post<FileRead>('/imports', new Blob(['Name,Mobile\nTom R,416 555 0150\nAna Cruz,416 555 0160\n']));
  await assert.rejects(erase(tom, { name: 'Tom' }), (e: ApiError) => e.status === 422 && !!e.errors?.name); await assert.rejects(erase(tom, { name: 'Tom Reed', seen: 0 }), (e: ApiError) => e.status === 409 && e.code === 'changed');
  const sent = { name: 'Tom Reed', seen: sync.version, key: key() }, answer = await erase(tom, sent); assert.equal(answer.removed.events, 1); assert.equal(answer.kept.payments, 1); assert.deepEqual(await erase(tom, sent), answer); await sync.refresh();
  assert.ok(!customers(s()).has(tom)); assert.equal(s().deletedPayments!.length, 1); assert.ok(s().restrictions.some((r) => /0150/.test(r.address))); assert.ok(!JSON.stringify(s()).includes('Tom'));
  assert.deepEqual((await post<Checked>(`/imports/${f.id}/check`, { columns: f.guess })).rows.map((r) => r.name), ['Ana Cruz']);
  const { as } = await join('gone'); as('ben'); await sync.refresh(); await assert.rejects(erase(grace, { name: 'Grace Holt' }), (e: ApiError) => e.status === 403); as('owner');
  const name = (await get<any>('/me')).workspace.name; await assert.rejects(post('/workspace/delete', { name, password: 'not-the-one' }), (e: ApiError) => e.status === 422);
  assert.ok((await post<any>('/workspace/delete', { name, password })).deleted_on); as('ben'); await assert.rejects(get('/state'), (e: ApiError) => e.status === 403 && e.code === 'studio_deleted'); as('owner'); await assert.rejects(get('/state'), (e: ApiError) => e.code === 'closing');
  await post('/workspace/keep'); await sync.refresh(); assert.ok(customers(s()).has(grace));
});

test('24.1 and 24.9: the numbers before deleting, and a record from a public post', only, async (t) => {
  const { sync, run, add } = await studio('posts'), s = () => sync.state!, holt = await add('Grace Holt', '416 555 0199'), id = s().events.find((e) => e.id === holt)!.contactId!, look = (x: string) => get<Gone>(`/customers/${x}/delete`);
  await add('Grace Kim', '416 555 0188');
  const first = await look(id).catch((e: ApiError) => e); if (first instanceof ApiError && [404, 405].includes(first.status)) return t.skip('this backend has no preview');
  for (const text of ['Grace Holt likes mornings', 'Grace likes evenings']) await post('/chat', { messages: [{ role: 'user', text }], search_running: false });
  const told = await look(id); assert.ok(told.removed.lines! >= 2, JSON.stringify(told)); assert.ok(told.kept.lines! >= 1, JSON.stringify(told)); assert.equal(typeof told.kept.facts, 'number', JSON.stringify(told)); assert.ok(!/morning|evening/.test(JSON.stringify(told)));
  await sync.refresh(); assert.deepEqual(await post(`/customers/${id}/delete`, { name: 'Grace Holt', seen: sync.version, key: key() }), told);
  const { run_id } = await post<{ run_id: string }>('/searches', { type: 'individual', places: [{ kind: 'city', name: 'Toronto', radius_miles: 25 }], services: ['wedding'], details: '', target_clients: [], experience_level: null, portfolio_url: null });
  for (let i = 0; i < 80 && !(await get<{ finished_at: string | null }>(`/searches/${run_id}`)).finished_at; i++) await new Promise((f) => setTimeout(f, 250));
  let found = ''; for (const l of await get<{ id: string; phone?: string | null; email?: string | null; status: string }[]>('/leads')) { if (l.phone || l.email) continue; const e = (await run({ type: 'takeLead', leadId: l.id })).subjectId!; if (nameless(s(), e)) { found = e; break; } }
  assert.ok(found, 'no public post was found'); const path = `/customers/${found}/delete`, sure = { sure: true, seen: sync.version, key: key() }, before = await look(found); assert.equal(before.removed.events, 1);
  const { as } = await join('posts'); as('ben'); await assert.rejects(look(found), bad(403, /./)); await assert.rejects(post(path, sure), bad(403, /./)); as('owner'); await sync.refresh(); sure.seen = sync.version;
  await assert.rejects(post(path, { ...sure, sure: false, key: key() }), (e: ApiError) => e.status === 422 && !!e.errors?.sure); assert.deepEqual(await post(path, sure), before); await sync.refresh(); assert.ok(!s().events.some((e) => e.id === found));
});
