// A question that is sent before the last answer came waits for its turn.
import test from 'node:test';
import assert from 'node:assert/strict';

const asked: string[] = [], open: ((r: Response) => void)[] = [];
Object.assign(globalThis, { location: { hash: '' }, dispatchEvent: () => true, localStorage: { getItem: () => null, setItem: () => {} } });
globalThis.fetch = (async (url: string, init: RequestInit) => {
  if (!String(url).endsWith('/chat')) return Response.json({ messages: [] });
  asked.push(JSON.parse(String(init.body)).messages.at(-1).text);
  return new Promise<Response>((r) => open.push(r));
}) as typeof fetch;
const { ask, again, cancel, chat } = await import('../src/app/leadchat.ts');
const soon = () => new Promise((r) => setTimeout(r, 20)), waits = () => chat().waiting.map((x) => x.text);
const answer = async (body: object, status = 200, headers = {}) => { open.shift()!(Response.json(body, { status, headers })); await soon(); };
const reply = (text: string) => answer({ reply: text, leads: [], search: null, draft: null });

test('questions go one after the other, and one that waits can be taken back', async () => {
  void ask('one'); void ask('two'); void ask('three'); void ask('four'); await soon();
  assert.deepEqual([asked, waits()], [['one'], ['two', 'three', 'four']]);
  assert.equal(cancel(chat().waiting[1].id), 'three');
  await reply('1'); assert.deepEqual([asked, waits()], [['one', 'two'], ['four']]);
  await reply('2'); await reply('4');
  assert.deepEqual([asked, waits(), chat().thinking], [['one', 'two', 'four'], [], false]);
  assert.deepEqual(chat().items.map((x) => 'text' in x && x.text), ['one', '1', 'two', '2', 'four', '4']);
});

test('without an answer the others stay, and go on after it was asked again', async () => {
  asked.length = 0; void ask('one'); void ask('two'); await soon();
  await answer({ detail: 'No.' }, 500); assert.deepEqual([asked, waits(), chat().thinking], [['one'], ['two'], false]);
  void again('one'); await soon(); await reply('1'); await reply('2');
  assert.deepEqual([asked, waits()], [['one', 'one', 'two'], []]);
});

test('while another window of theirs is asking, it tries again by itself', async () => {
  asked.length = 0; const before = chat().items.length; void ask('one'); await soon();
  await answer({ detail: 'That was too fast.' }, 429, { 'Retry-After': '1' }); assert.ok(chat().thinking);
  await new Promise((r) => setTimeout(r, 1050)); await reply('1');
  assert.deepEqual([asked, chat().items.length - before], [['one', 'one'], 2]);
  void ask('two'); await soon(); await answer({ detail: 'Too many tries.' }, 429, { 'Retry-After': '900' });
  const last = chat().items.at(-1)!; assert.ok(last.kind === 'bot' && last.bad && !chat().thinking);
});
