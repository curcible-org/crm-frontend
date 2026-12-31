// Every fault the independent review reproduced in the rules, kept here so it cannot come back.
import { makeBusy, makeStudio } from './sample.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { daysOf, roomOn } from '../src/core/capacity.ts';
import { act, inbox, type CrmCommand } from '../src/core/crm.ts';
import { ASK } from '../src/core/asks.ts';
import { TEAM, leadsFor, milestones, promises, rowFor, sameDay, setTeam, byWhom, speaker, type Studio } from '../src/core/studio.ts';
import { draftFor, openTasks, publicTextProblems } from '../src/core/rules.ts';

const DAY = '2027-06-12';
let k = 0;
/** Like the form: an answer about an extra shoot is given about whoever is booked at that moment. */
const about = (s: Studio, c: Record<string, any>) => (c.extra && !c.extra.beside ? { ...c, extra: { ...c.extra, beside: roomOn(s, c.day, c.eventId).booked.map((e) => e.id) } } : c);
const go = (s: Studio, c: Record<string, unknown>) => act(s, { key: `c${++k}`, ...about(s, c) } as CrmCommand);
const yes = (s: Studio, c: Record<string, unknown>) => { const r = go(s, c); assert.ok(r.ok, r.message); return r.state; };
const book = (eventId: string, o: Record<string, unknown> = {}) => ({ type: 'book', eventId, day: DAY, amount: '4200', currency: 'CAD', evidence: 'Signed agreement', deposit: false, ...o });
const ev = (s: Studio, id: string) => s.events.find((e) => e.id === id)!;
const second = { by: 'kiran', extra: { limit: 2, why: 'Kiran leads a second team' } };
const call = (eventId: string, channel = 'phone') => ({ type: 'logContact', eventId, channel, at: '2026-12-14T09:50', confirmed: true, next: { on: '2026-12-17' } });

test('nothing that is heard or written can undo a booking or free its day', () => {
  for (const act1 of [{ type: 'settle', strayId: 'n2', eventId: 'e9' }, { type: 'recordReply', eventId: 'e9', at: '2026-12-14T09:55', note: 'Thank you' }, call('e9'), { type: 'closeFollowUp', eventId: 'e9', reason: 'Done' }, { type: 'remind', eventId: 'e9', on: '2026-12-20', why: 'Ask for the hall address' }]) {
    const s = yes(yes(makeStudio(), book('e9')), act1);
    assert.equal(ev(s, 'e9').stage, 'booked', act1.type); assert.equal(roomOn(s, DAY).booked.length, 1, act1.type);
    assert.match(go(s, book('e8')).errors!.room, /This day is full/, `${act1.type}: the day cannot be sold again`);
  }
});
test('every booking at 500 leads survives a reply and a message', () => {
  let s = makeBusy(500); const booked = s.events.filter((e) => e.stage === 'booked').map((e) => e.id);
  for (const id of booked.slice(0, 12)) { s = yes(s, { type: 'recordReply', eventId: id, at: '2026-12-14T09:55', note: 'Hello' }); s = go(s, call(id, ev(s, id).channel)).state; }
  assert.deepEqual(s.events.filter((e) => e.stage === 'booked').map((e) => e.id), booked);
});
test('a booked customer who writes is on the list, and what was promised to them shows in Follow-ups', () => {
  let s = yes(makeStudio(), { type: 'recordReply', eventId: 'e15', at: '2026-12-14T09:55', note: 'Can you start at nine?' });
  assert.ok(inbox(s).find((t) => t.id === 'e15')!.needs);
  s = yes(s, call('e15')); assert.equal(inbox(s).find((t) => t.id === 'e15')!.needs, false); assert.ok(promises(s).some((p) => p.row.id === 'e15'));
});
test('an event over two days takes a place on both', () => {
  const s = makeStudio(); // Amara: ceremony on Friday July 9, church on Saturday July 10
  assert.deepEqual(['2027-07-09', '2027-07-10'].map((d) => roomOn(s, d).booked.length), [1, 1]);
  assert.ok(go(s, book('e8', { day: '2027-07-09' })).errors!.room);
  assert.match(go(s, book('e8', { day: '2027-07-08', more: ['2027-07-09'] })).errors!.more, /Fri, Jul 9, 2027 is full. Amara Nwosu is booked/);
  assert.equal(sameDay(s, '2027-07-09', 'e8').length, 1);
  const t = yes(s, book('e8', { more: ['2027-06-11', DAY, ''] })); assert.deepEqual(['2027-06-11', DAY].map((d) => roomOn(t, d).booked.length), [1, 1]);
  const open = yes(s, { type: 'day', day: '2027-07-09', limit: 2, why: 'Two teams' });
  assert.match(go(open, book('e8', { more: ['2027-07-09'] })).errors!.more, /You are already booked for Amara Nwosu/); assert.ok(go(open, book('e8', { by: 'kiran', more: ['2027-07-09'] })).ok);
  assert.match(go(yes(s, { type: 'day', day: '2027-06-11', limit: 0, why: 'Holiday' }), book('e8', { more: ['2027-06-11'] })).errors!.more, /closed on Fri, Jun 11, 2027: Holiday/);
});
test('moving or cancelling one of two shoots closes the extra place, so the next booking is asked again', () => {
  const two = yes(yes(makeStudio(), book('e9')), book('e8', second));
  for (const c of [{ type: 'cancel', eventId: 'e8', reason: 'The customer cancelled', keep: true }, { type: 'cancel', eventId: 'e8', reason: 'The customer cancelled', keep: false }, book('e8', { day: '2027-06-19', by: 'kiran', change: true })]) {
    const s = yes(two, c); assert.equal(roomOn(s, DAY).booked.length, 1); assert.equal(roomOn(s, DAY).left, 0);
    assert.match(go(s, book('e2', { by: 'kiran' })).errors!.room, /This day is full/);
  }
  const set = yes(yes(yes(makeStudio(), { type: 'day', day: DAY, limit: 2, why: 'Two teams' }), book('e9')), { type: 'cancel', eventId: 'e9', reason: 'Other', keep: true });
  assert.equal(roomOn(set, DAY).limit, 2, 'places somebody set in Settings stay');
});
test('a booking is changed under the same rules as a new one', () => {
  const two = yes(yes(makeStudio(), book('e9')), book('e8', second));
  assert.match(go(two, book('e8', { change: true, by: 'you' })).errors!.by, /You are already booked for Sana/);
  assert.match(go(two, book('e2', { change: true })).message, /not booked any more/); assert.match(go(two, book('e8', { change: true, by: 'kiran' })).message, /Nothing is different/);
  const s = yes(two, book('e8', { change: true, by: 'kiran', amount: '4500', deposit: true })); assert.equal(s.bookings.e8.amount, 'CAD 4,500'); assert.match(s.history.at(-1)!.text, /Amount: CAD 4,200 to CAD 4,500/);
  assert.match(go(s, book('e8', { change: true, by: 'kiran', day: '2027-08-21' })).errors!.room, /Jaspreet Gill is already booked/);
});
test('a cancelled booking and a closed enquiry can be found and opened again, never as a booking', () => {
  let s = yes(makeStudio(), { type: 'cancel', eventId: 'e15', reason: 'The customer cancelled', keep: false });
  assert.equal(leadsFor(s).find((l) => l.id === 'e15')!.stage, 'Archived'); assert.equal(s.bookings.e15, undefined);
  s = yes(s, { type: 'reopen', archivedId: 'e15' }); assert.equal(ev(s, 'e15').stage, 'contacted'); assert.equal(roomOn(s, '2027-08-21').booked.length, 0); assert.ok(rowFor(s, 'e15')!.task);
  const t = yes(yes(s, { type: 'lose', eventId: 'e14', reason: 'Other' }), { type: 'reopen', archivedId: 'e14' }); assert.equal(ev(t, 'e14').stage, 'quoted'); assert.equal(go(t, { type: 'reopen', archivedId: 'x3' }).ok, false);
});
test('a closed day says it is closed, even when it holds a booking', () => {
  const s = yes(yes(makeStudio(), book('e9')), { type: 'day', day: DAY, limit: 0, why: 'Holiday' });
  assert.match(go(s, book('e8')).errors!.room, /closed on this day: Holiday/);
});
test('a blocked number is blocked for calls and texts, for everybody who uses it', () => {
  let s = yes(makeStudio(), { type: 'addEnquiry', name: 'Tara Example', via: 'text', address: '647 555 0122', celebration: 'Wedding', city: 'Toronto', day: '', referral: '', words: '' });
  s = yes(s, { type: 'restrict', eventId: leadsFor(s).find((l) => l.name === 'Tara Example')!.id, reason: 'Tara asked by text' });
  assert.ok(rowFor(s, 'e11')!.blocked, 'Lakshmi has the same number, by phone'); assert.match(go(s, call('e11')).message, /Do not contact/);
});
test('a matched message keeps its sender and its channel', () => {
  const s = yes(makeStudio(), { type: 'settle', strayId: 'n1', eventId: 'e5' }), m = s.threads.e5.at(-1)!;
  assert.deepEqual([m.channel, m.via], ['text', '(416) 555-0187']); assert.equal(ev(s, 'e5').address, 'harold@example.com');
});
test('what a customer answers is saved with the call, and is not asked again', () => {
  const s = yes(makeStudio(), { ...call('e11'), learned: { 'Guest count': '60', Budget: ' ' } });
  assert.deepEqual(ev(s, 'e11').missing.map((m) => m.label), ['Budget']); assert.equal(s.known.e11[0].value, '60');
  const t = yes(s, { type: 'learn', eventId: 'e11', answers: { 'Guest count': '', Budget: 'CAD 2,000' }, day: '2027-02-13', more: ['2027-02-14'], place: 'Scarborough' });
  assert.deepEqual(ev(t, 'e11').missing.map((m) => m.label), ['Guest count']); assert.deepEqual(t.moreDays.e11, ['2027-02-14']); assert.equal(openTasks(t, 'e11').length, 1);
  assert.ok(go(t, { type: 'learn', eventId: 'e11', answers: {}, day: '2026-01-01', more: [], place: '' }).errors!.day);
  const f = act({ ...makeStudio(), failNextSave: true }, { key: 'f', ...call('e11'), learned: { Budget: '1' } } as CrmCommand); assert.equal(f.ok, false); assert.equal(f.state.known.e11, undefined);
});
test('an answer that arrives late cannot move a booked day', () => {
  const s = yes(yes(makeStudio(), book('e7')), { type: 'recordReply', eventId: 'e7', at: '2026-12-14T09:55', note: 'July is better', learned: { 'Exact date': '2027-07-10' } });
  assert.equal(ev(s, 'e7').day, DAY); assert.equal(roomOn(s, '2027-07-10').booked.length, 1); assert.ok(!ev(s, 'e7').missing.some((m) => m.label === 'Exact date'));
});
test('10,000 random actions: a booking only ends or moves by Cancel or Change, no day goes over its places, nobody is in two places', () => {
  let x = 7; const n = (m: number) => (x = (x * 48271) % 2147483647) % m, of = <T,>(a: T[]) => a[n(a.length)];
  const days = ['2027-07-09', '2027-07-10', '2027-06-11', DAY, '2027-06-13', '2027-08-21', ''], tries: Record<string, number> = {};
  const look = (s: Studio) => new Map(s.events.filter((e) => e.stage === 'booked').map((e) => [e.id, daysOf(s, e).join()]));
  for (let round = 0; round < 25; round++) {
    let s = makeStudio();
    for (let i = 0; i < 400; i++) {
      const eventId = of(s.events)?.id ?? 'none', day = of(days), more = of([[], [], [of(days)], [of(days), of(days)]]), limit = n(4), booking = { amount: '1000', currency: 'CAD', evidence: 'Signed', deposit: !n(2), by: of(['you', 'kiran', 'kiran']), day, more };
      const c = of<Record<string, unknown>>([
        { type: 'book', eventId, ...booking }, { type: 'book', eventId, ...booking, extra: { limit: 1 + n(3), why: 'Two teams' } }, { type: 'book', eventId, ...booking, change: true, extra: of([undefined, { limit: 2, why: 'Two teams' }]) },
        { type: 'cancel', eventId, reason: 'Other', keep: !n(2) }, { type: 'reopen', archivedId: of(s.archive)?.id ?? 'none' }, { type: 'recordReply', eventId, at: '2026-12-14T09:55', note: 'Hello', learned: { 'Exact date': of(days), Budget: '5' } },
        { ...call(eventId, s.events.find((e) => e.id === eventId)?.channel), learned: { 'Exact date': of(days) } }, { type: 'settle', strayId: of(['n1', 'n2', 'n3']), eventId }, { type: 'learn', eventId, answers: { Budget: '1' }, day, more, place: 'Ajax' },
        { type: 'lose', eventId, reason: 'Other' }, { type: 'quote', eventId, amount: '900', currency: 'CAD', expires: '2027-01-10', next: '2026-12-20', confirmed: true }, { type: 'restrict', eventId, reason: 'Asked' }, { type: 'remind', eventId, on: '2026-12-20', why: 'Ask' },
        { type: 'claim', eventId }, { type: 'assign', eventIds: [eventId], to: of(['you', 'kiran']) }, { type: 'closeFollowUp', eventId, reason: 'Done' }, { type: 'deposit', eventId, confirmed: true }, ...(round % 3 ? [] : [{ type: 'day', day: day || DAY, limit, why: 'Test' }, { type: 'capacity', usual: 1 + n(2), most: 2 + n(2) }]),
      ]), was = look(s), r = go(s, c);
      if (r.ok) tries[c.type as string] = (tries[c.type as string] ?? 0) + 1;
      const now = look(r.state);
      for (const [id, d] of was) if (now.get(id) !== d) assert.ok(r.ok && c.eventId === id && (c.type === 'cancel' || (c.type === 'book' && c.change)), `${c.type} changed the booking of ${id}`);
      for (const [id, d] of now) if (was.get(id) !== d) {
        assert.equal(c.type, 'book'); const by = r.state.bookings[id].by;
        for (const one of d.split(',')) { const room = roomOn(r.state, one); assert.ok(room.booked.length <= room.limit && room.limit <= r.state.capacity.most, `${one} went over`); assert.equal(room.booked.filter((e) => (r.state.bookings[e.id]?.by ?? 'you') === by).length, 1, `${by} twice on ${one}`); }
      }
      for (const id of now.keys()) assert.ok(r.state.bookings[id] || id === 'e6' || !r.ok || was.has(id), id);
      s = r.state;
    }
  }
  for (const t of ['book', 'cancel', 'reopen', 'recordReply', 'logContact', 'learn', 'quote', 'lose', 'day']) assert.ok((tries[t] ?? 0) > 20, `${t} was really tried: ${tries[t]}`);
});
test('an answer about an extra shoot counts only beside the people it was given about', () => {
  let s = yes(makeStudio(), book('e9')); const old = { ...second, extra: { ...second.extra, beside: ['e9'] } };
  s = yes(yes(s, { type: 'cancel', eventId: 'e9', reason: 'Other', keep: true }), book('e2'));
  assert.match(go(s, book('e8', old)).errors!.room, /The bookings on this day have changed/); assert.ok(go(s, book('e8', second)).ok);
});
test('the number somebody set for a day comes back when an extra shoot leaves it', () => {
  let s = yes(yes(yes(makeStudio(), { type: 'capacity', usual: 2, most: 3 }), { type: 'day', day: DAY, limit: 1, why: 'Only mornings free' }), book('e9'));
  s = yes(yes(s, book('e8', second)), book('e2', { by: 'kiran', day: '2027-06-19' })); assert.equal(roomOn(s, DAY).limit, 2);
  s = yes(s, { type: 'cancel', eventId: 'e8', reason: 'Other', keep: true });
  assert.deepEqual([roomOn(s, DAY).limit, roomOn(s, DAY).why], [1, 'Only mornings free']); assert.match(go(s, book('e8', { by: 'kiran' })).errors!.room, /This day is full/);
});
test('a booking can be corrected on a day that was closed or lowered later, but nothing new gets in', () => {
  const shut = yes(yes(makeStudio(), book('e9')), { type: 'day', day: DAY, limit: 0, why: 'Holiday' }), s = yes(shut, book('e9', { change: true, amount: '4400', by: 'kiran' }));
  assert.equal(s.bookings.e9.amount, 'CAD 4,400'); assert.equal(roomOn(s, DAY).booked.length, 1); assert.ok(go(s, book('e8')).errors!.room);
  assert.match(go(yes(shut, book('e8', { day: '2027-06-19' })), book('e8', { change: true })).errors!.room, /closed/, 'moving another booking onto it is refused');
});
test('a question stays on the list when its customer is booked, and when a booking is cancelled', () => {
  const s = yes(makeStudio(), book('e8')); assert.ok(rowFor(s, 'e8')!.task); assert.ok(inbox(s).find((t) => t.id === 'e8')!.needs, 'Priya asked something this morning');
  const t = yes(s, { type: 'cancel', eventId: 'e8', reason: 'Other', keep: true }); assert.equal(ev(t, 'e8').stage, 'replied'); assert.ok(inbox(t).find((x) => x.id === 'e8')!.needs);
  const quiet = yes(yes(makeStudio(), book('e9')), { type: 'cancel', eventId: 'e9', reason: 'Other', keep: true }); assert.match(openTasks(quiet, 'e9')[0].why, /Booking cancelled/); assert.equal(openTasks(quiet, 'e9').length, 1);
});
test('a reminder on a booking shows in Leads, and one left after the event is pointed out', () => {
  const s = yes(yes(makeStudio(), book('e9')), { type: 'remind', eventId: 'e9', on: '2027-06-01', why: 'Ask for the hall address' }); assert.equal(leadsFor(s).find((l) => l.id === 'e9')!.due, '2027-06-01');
  assert.match(go(s, book('e9', { change: true, day: '2027-05-01' })).message, /reminder is set for Tue, Jun 1, 2027, after the event/);
});
test('closing a booking says when a question was never answered', () => {
  const s = yes(yes(makeStudio(), book('e2')), { type: 'recordReply', eventId: 'e2', at: '2026-12-14T09:55', note: 'Is the deposit due now?' });
  assert.match(go(s, { type: 'cancel', eventId: 'e2', reason: 'Other', keep: false }).message, /last message was not answered/);
});

// ---- acceptance check, round 2 ----
test('2.8: a price is seen however it is written, and ordinary numbers are not prices', () => {
  const s = makeStudio(), price = (x: string) => publicTextProblems(s, x).includes('a price');
  for (const x of ['2500 CAD', '2000 dollars', 'From 1,800 for a full day', '$2,000', 'CAD 900', 'about 1.8k', 'packages at 1500', '900$', 'prices from 950', '1,200-1,500']) assert.ok(price(x), x);
  for (const x of ['We photograph for 200 guests', 'We have 15 years behind us, since 2010', 'in 2027', 'June 12, 2027', 'for 8 hours', 'from 2 pm', 'over 1,200 photos', 'We shot 300 weddings', 'about 150 people']) assert.ok(!price(x), x);
});
test('a public reply does not ask again for what is known', () => {
  const s = makeStudio(), e = { ...s.events[0], channel: 'public' as const, contactId: null }, place = { label: ASK.place.label, ask: '' };
  assert.match(draftFor(s, { ...e, day: null, missing: [place] }), /message with the date and the place\?/); assert.match(draftFor(s, { ...e, day: '2027-06-12', missing: [place] }), /message with the place\?/); assert.match(draftFor(s, { ...e, day: '2027-06-12', missing: [] }), /private message\?/);
});
test('7.6: a line in a conversation names who in the business said it', () => {
  makeStudio(); const was = TEAM; setTeam([{ id: 'you', name: 'You', full: 'Rae Lin', role: 'owner', role_title: '', shoots: true, signs_in: true }, { id: 'm2', name: 'Asha Raman', role: 'owner', role_title: '', shoots: true, signs_in: true }]);
  assert.deepEqual(['you', 'Rae Lin', 'Asha Raman', 'Left Since', undefined].map((by) => speaker({ by })), ['You', 'You', 'Asha Raman', 'Left Since', 'The business']); assert.deepEqual(['Rae Lin', 'Asha Raman', 'Left Since', undefined].map(byWhom), ['you', 'Asha Raman', 'Left Since', 'the business']); setTeam([...TEAM, { ...TEAM[1], id: 'm3', name: 'Rae Lin' }]); assert.equal(speaker({ by: 'Rae Lin' }), 'Rae Lin'); setTeam([{ id: 'you', name: 'You', role: 'owner', role_title: '', shoots: true, signs_in: true }]); assert.equal(speaker({}), 'You'); setTeam(was);
});
test('a booked customer shows the booking, and no end of a quote', () => {
  const s = makeStudio(), e = s.events.find((x) => x.stage === 'booked')!, quote = { version: 1, amount: 'CAD 900', issued: '2026-12-01', expires: '2026-12-28' }, marks = milestones(s, { ...e, quote }).map((m) => m.label);
  assert.ok(marks.includes('Quote sent') && marks.includes('Booked') && !marks.includes('Quote ends'), marks.join());
});
test('2.8: no address and no part of a name gets into a public reply', () => {
  const s = makeStudio(), has = (x: string) => publicTextProblems(s, x), name = s.contacts[0].name.split(' ');
  for (const x of ['Meet us at 12 Maple Street', 'We are at 240 Queen St W', 'M5V 2T6', 'Dallas, TX 75201']) assert.ok(has(x).includes('an address'), x);
  for (const x of ['We have 2 photographers on the way to you', 'A garden in Toronto, ON', '3 hours on the road', 'We can be there in 20 minutes']) assert.ok(!has(x).includes('an address'), x);
  for (const x of name) assert.ok(has(`Hello ${x}, thank you`).some((y) => y.startsWith('a customer’s name')), x); assert.deepEqual(has('Hello, we would love to help in May.'), []);
});
