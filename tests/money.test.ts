// Phase 4B.5: an amount is read exactly as it was meant, or it is refused. Every example from the review is here.
import { makeBusy, makeStudio } from './sample.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { roomOn } from '../src/core/capacity.ts';
import { act, report, type CrmCommand } from '../src/core/crm.ts';
import { LARGEST, formatCents, readAmount, stored } from '../src/core/money.ts';
import { leadsFor, type Studio } from '../src/core/studio.ts';
import { openTasks } from '../src/core/rules.ts';

const DAY = '2027-06-12', ALL = { owner: '', origin: '' };
let k = 0;
const go = (s: Studio, c: Record<string, unknown>) => act(s, { key: `m${++k}`, ...c } as CrmCommand);
const quote = (amount: unknown, o = {}) => ({ type: 'quote', eventId: 'e9', amount, currency: 'CAD', expires: '2026-12-30', next: '2026-12-17', confirmed: true, ...o });
const book = (amount: unknown, o = {}) => ({ type: 'book', eventId: 'e9', day: DAY, amount, currency: 'CAD', evidence: 'Signed agreement', deposit: false, ...o });
const ev = (s: Studio) => s.events.find((e) => e.id === 'e9')!;

const REPORTED = ['1850,50', '1.850,50', '0.001', 'Infinity'];
const REFUSED = [...REPORTED, '-Infinity', 'NaN', '', ' ', '0', '0.00', '-1', '-1850.50', '+1850', '1e3', '1E3', '1.5e2', '0x10', '1850.505', '1.850', '1850.', '.50', '1.', ',50', '1,85', '18,50', '1,8505', '1850,500', '18,50.00', '1,85,050', '1,,850', ',850', '1,850,', '1 850', '1 850,50', '1\u00a0850', "1'850", '0,185', '01850', '1850.50.50', '$1850', 'CAD 1850', '1850 CAD', '1850-2000', '٢٠٠', '10000000', '9,999,999,999,999,999', '9007199254740993', '9'.repeat(400), Infinity, NaN, 1850.5, null, undefined, '1850.50\n2'];

test('1850.50 and 1,850.50 are the same exact cents', () => {
  for (const [text, cents] of [['1850.50', 185050], ['1,850.50', 185050], [' 1850.50 ', 185050], ['1850.5', 185050], ['1850', 185000], ['1,850', 185000], ['0.01', 1], ['0.29', 29], ['1.15', 115], ['1,234,567.89', 123456789], ['9,999,999.99', LARGEST]] as const) assert.equal(readAmount(text).cents, cents, text);
  assert.deepEqual([185050, 185000, 1, 123456789].map(formatCents), ['1,850.50', '1,850', '0.01', '1,234,567.89']);
  for (let c = 1; c < 300000; c += 7) assert.equal(readAmount(formatCents(c)).cents, c);  // what is shown can always be typed back
});
test('every other way of writing it is refused, with words that help', () => {
  for (const t of REFUSED) { const r = readAmount(t); assert.equal(r.cents, undefined, String(t)); assert.ok(r.error, String(t)); }
  assert.match(readAmount('1850,50').error!, /point for cents, not a comma/); assert.match(readAmount('1850.505').error!, /two digits/); assert.match(readAmount('0').error!, /more than 0/); assert.match(readAmount('10000000').error!, /too large/);
});
test('a refused amount changes nothing: not the quote, the booking, the day, the reminders or the report', () => {
  const s = makeStudio(), booked = go(s, book('4200')).state;
  for (const t of REFUSED) for (const [from, c, way] of [[s, quote(t), 'quote'], [s, book(t), 'book'], [booked, book(t, { change: true }), 'change']] as const) {
    const copy = structuredClone(from), r = go(from, c);
    assert.equal(r.ok, false, `${way}: ${t}`); assert.ok(r.errors!.amount, `${way}: ${t}`); assert.deepEqual(Object.keys(r.errors!), ['amount']);
    assert.deepEqual(r.state, copy, `${way}: ${t} changed something`);
  }
  assert.equal(roomOn(s, DAY).booked.length, 0); assert.equal(roomOn(booked, DAY).booked.length, 1); assert.equal(booked.bookings.e9.amount, 'CAD 4,200');
});
test('quotes, bookings and changes read an amount the same way and keep the cents', () => {
  for (const t of ['1850.50', '1,850.50']) for (const currency of ['CAD', 'USD']) {
    const q = go(makeStudio(), quote(t, { currency })).state; assert.equal(ev(q).quote!.amount, `${currency} 1,850.50`); assert.equal(openTasks(q, 'e9').length, 1); assert.match(q.threads.e9.at(-1)!.text, /1,850\.50/);
    const b = go(q, book(t, { currency })).state; assert.equal(b.bookings.e9.amount, `${currency} 1,850.50`);
    assert.match(go(b, book('1850.5', { currency, change: true })).message, /Nothing is different/); assert.equal(go(b, book('1850.51', { currency, change: true })).state.bookings.e9.amount, `${currency} 1,850.51`);
  }
  for (const currency of ['EUR', 'cad', '']) for (const c of [quote('10', { currency }), book('10', { currency })]) assert.ok(go(makeStudio(), c).errors!.currency, currency);
});
test('report totals are exact in cents, and each currency is added on its own', () => {
  let s = makeStudio(); const base = new Map(report(s, ALL).money.map((m) => [m.currency, m]));
  s = go(s, book('0.10')).state; s = go(s, book('0.20', { eventId: 'e8', day: '2027-06-19' })).state; s = go(s, book('1,850.55', { eventId: 'e7', day: '2027-05-01', currency: 'USD' })).state; s = go(s, quote('99.99', { eventId: 'e14', currency: 'USD' })).state;
  const by = new Map(report(s, ALL).money.map((m) => [m.currency, m]));
  assert.equal(by.get('CAD')!.booked - base.get('CAD')!.booked, 30); assert.equal(by.get('USD')!.booked - (base.get('USD')?.booked ?? 0), 185055); assert.equal(by.get('USD')!.quoted - (base.get('USD')?.quoted ?? 0), 9999);
  assert.equal(by.size, 2); assert.ok(Number.isSafeInteger(LARGEST * 9_000_000), 'nine million of the largest amount still add up exactly');
  for (const n of [0, 100, 500]) { const big = n ? makeBusy(n) : s; for (const m of report(big, ALL).money) {
    const open = leadsFor(big).filter((l) => l.row?.event && stored(l.value)?.currency === m.currency), add = (b: boolean) => open.filter((l) => (l.stage === 'Booked') === b).reduce((a, l) => a + stored(l.value)!.cents, 0);
    assert.deepEqual([m.booked, m.quoted], [add(true), add(false)], `${n} ${m.currency}`); assert.ok(Number.isSafeInteger(m.booked + m.quoted));
  } }
});
