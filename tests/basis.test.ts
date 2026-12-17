// Words are copied only while the record they were written for still stands, and quotes only for somebody who may be written to.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeApi, PASSWORD } from '../dev/fake-api.ts';
import type { AddressInfo } from 'node:net';
import { get, post, setBase, setWorkspace } from '../src/app/api.ts';
import { Sync } from '../src/app/sync.ts';
import { contactBasis, quoteBarred } from '../src/app/basis.ts';
import { rowFor } from '../src/core/studio.ts';

let jar = ''; const real = fetch;
globalThis.fetch = (async (url: any, init: any = {}) => { const r = await real(url, { ...init, headers: { ...init.headers, cookie: jar } }), c = r.headers.get('set-cookie'); if (c) jar = c.split(';')[0]; return r; }) as typeof fetch;

test('words stand only until the address, the person or the restriction changes', async (t) => {
  const { server } = makeApi(); await new Promise<void>((f) => server.listen(0, '127.0.0.1', f)); setBase(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  t.after(() => { server.closeAllConnections(); server.close(); });
  await post('/auth/sign-in', { email: 'owner@example.com', password: PASSWORD });
  setWorkspace((await get<{ workspace: { id: string } }>('/me')).workspace.id);
  const sync = new Sync(); assert.equal(await sync.refresh(), true);
  const row = sync.state!.events.map((e) => rowFor(sync.state!, e.id)).find((r) => r?.event?.address && !r.blocked && r.event.channel === 'text')!, id = row.id, was = contactBasis(sync.state!, id);
  assert.ok(was); assert.equal(quoteBarred(sync.state!, id), false);
  await sync.run({ type: 'contact', key: 'a', eventId: id, name: row.who, channel: 'text', address: '6475550123' });
  const moved = contactBasis(sync.state!, id); assert.ok(moved && moved !== was);
  await sync.run({ type: 'restrict', key: 'b', eventId: id, reason: 'They asked' });
  assert.equal(contactBasis(sync.state!, id), null); assert.equal(quoteBarred(sync.state!, id), true);
  assert.equal(quoteBarred(sync.state!, 'nobody'), true);
  server.closeAllConnections(); server.close(); assert.equal(await sync.refresh(), false);
});
