// Export, import and deleting, against the practice server.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { PASSWORD, makeApi } from '../dev/fake-api.ts';
import { parse } from '../dev/files.ts';
import { ApiError, get, post, setBase, setWorkspace } from '../src/app/api.ts';
import { asRead, plan, unfit, wanting, type Checked, type FileRead, type Meaning } from '../src/core/imports.ts';
import { laterText, nameless, staysText, talkText, type Gone } from '../src/core/erase.ts';
import { withDeleted } from '../src/core/payments.ts';

let jar = '', at = ''; const real = globalThis.fetch;
globalThis.fetch = (async (url: any, o: any = {}) => { const r = await real(url, { ...o, headers: { ...o.headers, cookie: jar } }); const c = r.headers.get('set-cookie'); if (c) jar = c.split(';')[0]; return r; }) as typeof fetch;
async function start(t: any, email = 'owner@example.com') {
  const { api, server } = makeApi(); await new Promise<void>((f) => server.listen(0, '127.0.0.1', f)); t.after(() => { server.closeAllConnections(); server.close(); });
  at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; setBase(at); jar = ''; await post('/auth/sign-in', { email, password: PASSWORD }); setWorkspace('s1'); return api.spaces.s1 as any;
}
const give = (text: string) => post<FileRead>('/imports', new Blob([text])), check = (f: FileRead, columns: Meaning[] = f.guess) => post<Checked>(`/imports/${f.id}/check`, { columns });
const LIST = 'First name,Last name,Email,Mobile,Do not contact\r\nTest,One,one@example.com,647 555 0101,\r\nTest,Two,two@example.com,,yes\r\nTest,Again,ONE@example.com,,\r\nNo,Way,,,\r\n';

test('a list is read, added once, and undone', async (t) => {
  const s = await start(t), n = s.state.contacts.length, blocks = s.state.restrictions.length, f = await give(LIST); assert.deepEqual(f.guess, ['name', 'name', 'email', 'phone', 'blocked']);
  const r = await check(f); assert.deepEqual(r.counts, { new: 2, known: 0, twice: 1, unread: 1 }); assert.equal(r.rows[0].name, 'Test One'); assert.equal(s.state.contacts.length, n);
  const run = { columns: f.guess, known: 'skip', choices: {}, key: 'k1', checked: r.checked }; assert.deepEqual(await post(`/imports/${f.id}/run`, run), { added: 2, filled: 0, skipped: 2 }); await post(`/imports/${f.id}/run`, run);
  assert.equal(s.state.contacts.length, n + 2); assert.ok(s.state.restrictions.length > blocks);
  assert.equal((await post<any>(`/imports/${f.id}/undo`, { key: f.id })).removed, 2); assert.equal(s.state.contacts.length, n); assert.ok(s.state.restrictions.length > blocks, 'blocks stay');
});
test('somebody added meanwhile: nothing is saved, and the result is shown again', async (t) => {
  const s = await start(t), f = await give(LIST), r = await check(f), n = s.state.contacts.length + 1; s.state.contacts.push({ id: 'cx', name: 'Now Here', ways: [{ id: 'w', kind: 'email', address: 'two@example.com' }], note: '', from: 'x' });
  await assert.rejects(post(`/imports/${f.id}/run`, { columns: f.guess, known: 'skip', choices: {}, key: 'k', checked: r.checked }), (e: ApiError) => e.code === 'changed'); assert.equal(s.state.contacts.length, n); assert.equal((await check(f)).counts.known, 1);
});
test('our own export can be read again, and everybody in it is on file', async (t) => {
  const s = await start(t), text = await (await fetch(`${at}/export/customers`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-workspace': 's1', 'x-crm': '1' }, body: '{}' })).text(), f = (assert.match(text, /name/, text), await give(text)), c = await check(f); assert.equal(parse(text).length, s.state.contacts.length + 1); assert.equal(c.counts.new, 0);
});
test('a person who is not an owner gets no files and cannot delete', async (t) => {
  await start(t, 'member@example.com'); const id = (await get<any>('/state')).state?.contacts?.[0]?.id ?? 'c1';
  for (const go of [() => post('/export/customers'), () => give(LIST), () => post(`/customers/${id}/delete`, { name: 'x', seen: 99, key: 'k' }), () => post('/workspace/delete', { name: 'Studio North', password: PASSWORD })]) await assert.rejects(go(), (e: ApiError) => e.status === 403);
});
test('deleting a customer: the name is asked, a coming shoot stops it, and payments stay without a name', async (t) => {
  const s = await start(t), st = s.state, e = st.events.find((x: any) => x.stage === 'booked' && x.contactId), c = st.contacts.find((x: any) => x.id === e.contactId), del = (name: string, key = 'k') => post<any>(`/customers/${c.id}/delete`, { name, seen: 9999, key });
  await assert.rejects(del('Somebody'), (x: ApiError) => !!x.errors?.name); await assert.rejects(del(c.name), /still to come/);
  for (const x of st.events) if (x.contactId === c.id) x.day = '2020-01-01'; st.payments = { [e.id]: [{ id: 'p', kind: 'payment', on: '2020-01-02', cents: 50000, currency: 'CAD', how: 'cash', note: `From ${c.name}`, by: 'x', at: '' }] };
  assert.equal((await del(` ${c.name.toUpperCase()}`)).kept.payments, 1); await del(c.name); assert.deepEqual(st.deletedPayments, [{ kind: 'payment', on: '2020-01-02', cents: 50000, currency: 'CAD', how: 'cash' }]);
  assert.ok(!JSON.stringify(st).includes(c.name));
});
test('what the page says before and while choosing', () => {
  assert.match(unfit({ name: 'a.XLSX', size: 5 }), /CSV/); assert.match(unfit({ name: 'a.csv', size: 3e6 }), /2 MB/); assert.equal(unfit({ name: 'a.csv', size: 5 }), '');
  assert.match(wanting(['phone', '']), /name/); assert.match(wanting(['name', '']), /number/); assert.equal(wanting(['name', 'email']), ''); assert.equal(asRead(['A', 'B', 'x@y.ca'], ['name', 'name', 'email']).name, 'A B');
  const c = { new: 2, known: 3, twice: 1, unread: 1 }; assert.deepEqual(plan(c, 'skip', {}), { add: 2, fill: 0, every: false, skip: 5 }); assert.deepEqual(plan(c, 'skip', { 5: 'fill', 6: 'add' }), { add: 3, fill: 1, every: false, skip: 3 }); assert.deepEqual(plan(c, 'fill', { 5: 'add', 6: 'skip' }), { add: 3, fill: 0, every: true, skip: 3 });
  assert.deepEqual(withDeleted([{ currency: 'CAD', received: 100, owed: 5, late: 0 }], [{ currency: 'CAD', cents: 50 }, { currency: 'USD', cents: 7 }]), [{ currency: 'CAD', received: 150, owed: 5, late: 0 }, { currency: 'USD', received: 7, owed: 0, late: 0 }]);
});
test('a record from a public post: only a tick, and the preview changes nothing', async (t) => {
  const s = await start(t), st = s.state, e = Object.assign(st.events.find((x: any) => x.stage !== 'booked'), { contactId: null, address: null, headline: 'Need somebody for my party' }), before = JSON.stringify(st), path = `/customers/${e.id}/delete`;
  assert.ok(nameless(st, e.id)); assert.equal(nameless(st, st.events.find((x: any) => x.contactId).id), undefined);
  const told = await get<Gone>(path); assert.equal(told.removed.events, 1); assert.equal(JSON.stringify(st), before);
  await assert.rejects(post(path, { seen: 9999, key: 'r' }), (x: ApiError) => x.status === 422 && !!x.errors?.sure); assert.deepEqual(await post(path, { sure: true, seen: 9999, key: 'r' }), told); assert.equal(nameless(st, e.id), undefined);
});
test('what Wayland was told, in words', () => {
  const g = (lines: number, facts: number): Gone => ({ removed: { events: 1, messages: 0, quotes: 0, lines, facts }, kept: { payments: 0, blocks: 0 } });
  assert.equal(talkText(undefined), ''); assert.equal(talkText(null), ''); assert.equal(talkText(g(0, 0)), ': nothing from you yet. What colleagues told it goes too'); assert.equal(talkText(g(3, 1)), ': 3 lines in your conversation and 1 thing it remembers. What colleagues told it goes too');
  assert.equal(staysText(), ''); assert.equal(staysText({ lines: 0, facts: 0 }), ''); assert.equal(staysText({ facts: 1 }), '1 thing Wayland remembers has only a name like theirs, and stays.'); assert.equal(staysText({ lines: 2, facts: 1 }), '2 lines in your conversation and 1 thing Wayland remembers have only a name like theirs, and stay.');
});
test('a later search: the advice comes only while something can still be marked', () => {
  for (const [ways, blocked, advice] of [[0, 0, false], [1, 0, true], [2, 1, true], [2, 2, false]] as const) { const s = laterText(ways, blocked); assert.match(s, /^A later search can find a new public post/); assert.equal(/do not contact/.test(s), advice); }
});
