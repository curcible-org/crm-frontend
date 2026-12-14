// What the consolidated product adds: capacity on a day, ownership, quotes, reminders, the inbox, the finder, reports and long lists.
import { makeBusy, makeStudio } from './sample.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { roomOn } from '../src/core/capacity.ts';
import { act, crowded, inbox, narrow, report, type CrmCommand } from '../src/core/crm.ts';
import { leadsFor, ownerOf, pick, rowFor, type BookCommand, type Studio } from '../src/core/studio.ts';
import { buildToday, openTasks, startWith } from '../src/core/rules.ts';

const DAY = '2027-06-12'; // Priya (e8) and Sana (e9) both want this Saturday
let k = 0;
/** Like the form: an answer about an extra shoot is given about whoever is booked at that moment. */
const about = (s: Studio, c: Record<string, any>) => (c.extra && !c.extra.beside ? { ...c, extra: { ...c.extra, beside: roomOn(s, c.day, c.eventId).booked.map((e) => e.id) } } : c);
const go = (s: Studio, c: Record<string, unknown>) => act(s, { key: `k${++k}`, ...about(s, c) } as CrmCommand);
const yes = (s: Studio, c: Record<string, unknown>) => { const r = go(s, c); assert.ok(r.ok, r.message); return r.state; };
const book = (eventId: string, o: Record<string, unknown> = {}) => ({ type: 'book', eventId, day: DAY, amount: '4200', currency: 'CAD', evidence: 'Signed agreement', deposit: false, ...o });
const family = (s: Studio, name = 'Third Family') => yes(s, { type: 'addEnquiry', name, via: 'phone', address: '(416) 555-0100', celebration: 'Wedding', city: 'Toronto', day: DAY, referral: '', words: '' });
const idOf = (s: Studio, name: string) => leadsFor(s).find((l) => l.name === name)!.id;
const second = { by: 'kiran', extra: { limit: 2, why: 'Kiran leads a second team' } };

test('the reported fault: the yes that allowed a second booking does not allow a third', () => {
  let s = family(yes(makeStudio(), book('e9')));
  const id = idOf(s, 'Third Family');
  assert.match(go(s, book('e8')).errors!.room, /full. Sana Sheikh is already booked/);
  s = yes(s, book('e8', second));
  assert.equal(roomOn(s, DAY).booked.length, 2);
  for (const o of [{}, second, { by: 'kiran', extra: { limit: 3, why: 'Again' } }, { by: 'mel', extra: { limit: 3, why: 'Again' } }, { both: true }]) {
    const r = go(s, book(id, o));
    assert.equal(r.ok, false, JSON.stringify(o)); assert.match(r.errors!.room, /2 is the most you allow/); assert.equal(roomOn(r.state, DAY).booked.length, 2);
  }
});
test('raising the ceiling still asks again for the third, by its own number, with a third photographer', () => {
  let s = family(yes(yes(makeStudio(), book('e9')), book('e8', second)));
  const id = idOf(s, 'Third Family');
  s = yes(s, { type: 'capacity', usual: 1, most: 3 });
  assert.match(go(s, book(id)).errors!.room, /full. .* are already booked/);
  assert.match(go(s, book(id, { extra: second.extra })).errors!.room, /It now has 2/, 'a yes for the second is refused for the third');
  assert.ok(go(s, book(id, { by: 'kiran', extra: { limit: 3, why: ' ' } })).errors!.extra);
  assert.match(go(s, book(id, { by: 'kiran', extra: { limit: 3, why: 'Third team' } })).errors!.by, /Kiran Dsouza is already photographing Priya Raval/);
  assert.match(go(s, book(id, { by: 'mel', extra: { limit: 3, why: 'Third team' } })).errors!.by, /takes photographs/);
});
test('whatever is tried, a day never goes past the ceiling or past the photographers', () => {
  for (const most of [1, 2, 3, 5]) {
    let s = yes(makeStudio(), { type: 'capacity', usual: 1, most });
    for (let i = 0; i < 4; i++) s = family(s, `Family ${i}`);
    for (const l of leadsFor(s).filter((x) => x.day === DAY)) for (const by of ['you', 'kiran', 'mel']) for (const limit of [0, 1, 2, 3, 4, 99]) s = go(s, book(l.id, { by, extra: { limit, why: 'x' } })).state;
    assert.equal(roomOn(s, DAY).booked.length, Math.min(most, 2), `ceiling ${most}`);
  }
});
test('closed days, raised days and a lowered limit', () => {
  let s = yes(makeStudio(), { type: 'day', day: DAY, limit: 0, why: 'Family holiday' });
  assert.match(go(s, book('e9')).errors!.room, /closed on this day: Family holiday/);
  assert.equal(go(s, book('e9', { extra: { limit: 1, why: 'x' } })).ok, false);
  s = yes(s, { type: 'day', day: DAY, limit: 2, why: 'Two teams' });
  s = yes(s, book('e9'));
  assert.match(go(s, book('e8')).errors!.by, /You are already photographing Sana Sheikh/);
  s = yes(s, book('e8', { by: 'kiran' }));
  s = yes(s, { type: 'day', day: DAY, limit: null, why: '' });
  assert.equal(roomOn(s, DAY).state, 'over'); assert.deepEqual(crowded(s).map((r) => r.day), [DAY]);
  assert.equal(roomOn(s, DAY).booked.length, 2, 'a setting never removes a booking');
  assert.deepEqual(Object.keys(go(s, { type: 'capacity', usual: 3, most: 2 }).errors!), ['usual']);
  assert.ok(go(s, { type: 'capacity', usual: 0, most: 0 }).errors!.most); assert.ok(go(s, { type: 'capacity', usual: 1.5, most: NaN }).errors!.usual);
  assert.ok(go(s, { type: 'day', day: DAY, limit: 5, why: 'x' }).errors!.limit);
});
test('a quote or an enquiry never uses a place, a retry books once, and a failed save books nothing', () => {
  const s = makeStudio(), c = { key: 'same', ...book('e8') } as BookCommand, a = act(s, c), b = act(a.state, c);
  assert.equal(roomOn(s, DAY).booked.length, 0); assert.ok(b.replayed); assert.equal(roomOn(b.state, DAY).booked.length, 1);
  const f = act({ ...s, failNextSave: true }, c); assert.equal(f.ok, false); assert.equal(roomOn(f.state, DAY).booked.length, 0); assert.ok(act(f.state, c).ok, 'the same form can be saved again');
});

test('giving enquiries to someone: one or many, a booking changes hands without losing its photographer, the customer is not told', () => {
  const r = go(makeStudio(), { type: 'assign', eventIds: ['e1', 'e8', 'e6'], to: 'kiran' }), s = r.state, own = (id: string) => ownerOf(s, s.events.find((e) => e.id === id)!);
  assert.match(r.message, /3 enquiries now. Nobody was told/);
  assert.deepEqual([own('e1'), own('e8'), own('e6')], ['Kiran Dsouza', 'Kiran Dsouza', 'Kiran Dsouza']);
  assert.equal(openTasks(s, 'e1').length, 1, 'still waiting for a reply');
  assert.equal(go(s, { type: 'assign', eventIds: [], to: 'kiran' }).ok, false); assert.equal(go(s, { type: 'assign', eventIds: ['e1'], to: 'zz' }).ok, false);
  assert.equal(narrow(leadsFor(s), { owner: 'Kiran Dsouza', origin: '', stage: '' }).length, 3); assert.equal(s.events.find((e) => e.id === 'e6')!.stage, 'booked');
});
test('do not contact blocks quotes, reminders and logging, on every event with that address', () => {
  const s = makeStudio(), q = { type: 'quote', amount: '900', currency: 'CAD', expires: '2026-12-30', next: '2026-12-17', confirmed: true };
  assert.match(go(s, { ...q, eventId: 'e5' }).message, /Do not contact/);
  assert.match(go(s, { type: 'remind', eventId: 'e5', on: '2026-12-20', why: 'Write' }).message, /Do not contact/);
  const t = yes(s, { type: 'restrict', eventId: 'e2', reason: 'Meera asked by phone' });
  assert.ok(rowFor(t, 'e2')!.blocked && rowFor(t, 'e3')!.blocked, 'both of Meera’s events use that address');
  assert.equal(go(t, { type: 'logContact', eventId: 'e2', channel: 'email', at: '2026-12-14T09:50', confirmed: true, next: { on: '2026-12-16' } }).ok, false);
  assert.ok(go(s, { type: 'restrict', eventId: 'e2', reason: ' ' }).errors!.reason);
});
test('a quote needs every fact, moves the stage and leaves one reminder', () => {
  const s = makeStudio(), q = { type: 'quote', eventId: 'e8', amount: '', currency: '', expires: '', next: '2027-07-01', confirmed: false };
  assert.deepEqual(Object.keys(go(s, q).errors!), ['amount', 'currency', 'expires', 'next', 'confirmed']);
  const t = yes(s, { ...q, amount: '5,200', currency: 'CAD', expires: '2026-12-28', next: '2026-12-18', confirmed: true });
  assert.equal(t.events.find((e) => e.id === 'e8')!.quote!.amount, 'CAD 5,200'); assert.equal(openTasks(t, 'e8').length, 1); assert.equal(t.threads.e8.at(-1)!.from, 'studio');
});
test('a reminder cannot hide someone who is waiting', () => {
  const s = makeStudio();
  assert.match(go(s, { type: 'remind', eventId: 'e8', on: '2026-12-20', why: 'Later' }).message, /Priya is waiting/);
  const t = yes(s, { type: 'remind', eventId: 'e12', on: '2026-12-20', why: 'Ask about the ferry' });
  assert.deepEqual(openTasks(t, 'e12').map((x) => x.due.slice(0, 10)), ['2026-12-20']);
});
test('a message nobody could match is placed by a person and brings the event back to the list', () => {
  const s = makeStudio();
  assert.ok(go(s, { type: 'settle', strayId: 'n2', eventId: '' }).errors!.eventId);
  const t = yes(s, { type: 'settle', strayId: 'n2', eventId: 'e9' });
  assert.equal(t.strays.length, 2); assert.equal(inbox(t).find((x) => x.id === 'e9')!.needs, true); assert.ok(buildToday(t).queue.some((r) => r.id === 'e9'));
  assert.equal(t.events.find((e) => e.id === 'e9')!.address, '(905) 555-0151', 'the new address is not added'); assert.equal(go(t, { type: 'discard', strayId: 'n2' }).ok, false);
});
test('closing an enquiry keeps it findable and says why; a booking cannot be closed this way', () => {
  const t = yes(makeStudio(), { type: 'lose', eventId: 'e14', reason: 'Price was too high' });
  assert.equal(pick(leadsFor(t), { view: 'archived', q: 'sofia', stage: '', sort: 'due' }).length, 1); assert.equal(openTasks(t, 'e14').length, 0);
  assert.equal(go(t, { type: 'lose', eventId: 'e6', reason: 'x' }).ok, false);
});
test('a deposit is only recorded once and only when somebody saw it', () => {
  const s = makeStudio();
  assert.ok(go(s, { type: 'deposit', eventId: 'e16', confirmed: false }).errors!.confirmed); assert.equal(go(s, { type: 'deposit', eventId: 'e8', confirmed: true }).ok, false);
  const t = yes(s, { type: 'deposit', eventId: 'e16', confirmed: true }); assert.equal(t.bookings.e16.deposit, 'received'); assert.equal(go(t, { type: 'deposit', eventId: 'e16', confirmed: true }).ok, false);
});
test('reports add up, keep currencies apart and keep the unknown visible', () => {
  for (const s of [makeStudio(), makeBusy(100), makeBusy(500)]) {
    const r = report(s, { owner: '', origin: '' }), booked = s.events.filter((e) => e.stage === 'booked').length;
    assert.equal(r.rows.reduce((a, x) => a + x.asked, 0), s.events.length + s.archive.length); assert.equal(r.stages.reduce((a, [, n]) => a + n, 0), s.events.length);
    assert.equal(r.reply.known + r.reply.none, s.events.length); assert.equal(r.money.reduce((a, m) => a + m.bookings, 0) + r.noAmount, booked); assert.ok(r.money.every((m) => ['CAD', 'USD'].includes(m.currency)));
  }
  assert.equal(report(makeStudio(), { owner: '', origin: '' }).rows.at(-1)!.origin, 'Not recorded');
});
test('100 and 500 leads: the same every time, safe addresses, no day over its limit, quick to work out', () => {
  for (const n of [100, 500]) {
    const s = makeBusy(n);
    assert.equal(s.events.length, n); assert.deepEqual(makeBusy(n).events, s.events); assert.deepEqual(crowded(s), []); assert.equal(new Set(s.events.map((e) => e.id)).size, n);
    assert.ok(s.events.every((e) => !e.address || /@example\.com$|555-01\d\d$/.test(e.address)));
    const t0 = performance.now(), l = leadsFor(s); pick(l, { view: 'all', q: 'wedding', stage: '', sort: 'day' });
    const ms = performance.now() - t0; assert.ok(ms < 400, `${ms} ms`); assert.equal(leadsFor(s), l, 'worked out once for each save');
    assert.ok(go(s, { type: 'assign', eventIds: l.filter((x) => x.stage === 'Contacted').map((x) => x.id), to: 'mel' }).ok);
  }
});
test('the day starts with somebody who may be contacted, and the others stay in the list', () => {
  const s = makeStudio(), first = buildToday(s).queue[0], t = buildToday(yes(s, { type: 'restrict', eventId: first.id, reason: 'Asked by phone' }));
  assert.equal(startWith(buildToday(s).queue)!.id, first.id); assert.ok(t.queue.find((r) => r.id === first.id)!.blocked);
  assert.equal(startWith(t.queue)!.id, t.queue.find((r) => !r.blocked)!.id); assert.equal(startWith(t.queue.filter((r) => r.blocked)), undefined);
  const at = t.queue.findIndex((r) => r.blocked); assert.equal(startWith(t.queue, at)!.id, t.queue[at + 1].id); assert.equal(startWith(t.queue, t.queue.length), undefined);
});
