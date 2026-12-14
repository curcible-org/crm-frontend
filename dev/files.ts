// Files in and out, and deleting, on the practice server. The real rules are in Python; these follow PHASE2.md, steps 9 and 10.
import { kindOfWay, sameWay, type Way } from '../src/core/customers.ts';
import { TODAY, addDays, type EventRec } from '../src/core/model.ts';

type Any = Record<string, any>;
type Row = { n: number; name: string; ways: Way[]; note: string; blocked: boolean; state: 'new' | 'known' | 'twice' | 'unread'; why: string; matches: { id: string; name: string; adds: string[] }[] };
const refuse = (status: number, detail: string, more: Any = {}): never => { throw { status, detail, more: { detail, ...more } }; };
const everyEvent = (st: Any): EventRec[] => [...st.events, ...st.archive.flatMap((a: Any) => (a.event ? [a.event] : []))];

// ---- files out ----
/** Text that a spreadsheet would run as a formula gets a ' in front. Phone numbers and plain numbers are fine. */
const safe = (x: unknown) => { const t = x == null ? '' : String(x); return typeof x === 'string' && /^[=+\-@\t\r]/.test(t) && !/^\+?[\d\s().-]+$/.test(t) ? `'${t}` : t; };
const csv = (rows: unknown[][]) => `﻿${rows.map((r) => r.map((x) => { const t = safe(x); return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }).join(',')).join('\r\n')}\r\n`;
const money = (cents: number) => (cents / 100).toFixed(2);
function table(s: Any, what: string): string {
  const st = s.state, all = everyEvent(st), who = (id: string | null) => st.contacts.find((c: Any) => c.id === id), blocked = (w: Way) => st.restrictions.some((r: Any) => sameWay({ kind: kindOfWay(r.channel), address: r.address }, w));
  if (what === 'customers') return csv([['id', 'name', 'phone', 'phone 2', 'email', 'email 2', 'other ways', 'do not contact', 'note', 'from', 'added on', 'open enquiries', 'bookings'], ...st.contacts.map((c: Any) => {
    const p = c.ways.filter((w: Way) => w.kind === 'phone'), m = c.ways.filter((w: Way) => w.kind === 'email'), mine = st.events.filter((e: Any) => e.contactId === c.id), booked = mine.filter((e: Any) => e.stage === 'booked').length;
    return [c.id, c.name, p[0]?.address, p[1]?.address, m[0]?.address, m[1]?.address, [...p.slice(2), ...m.slice(2)].map((w: Way) => w.address).join('; '), c.ways.filter(blocked).map((w: Way) => w.address).join('; '), c.note, c.from, (c.created_at ?? '').slice(0, 10), mine.length - booked, booked];
  })]);
  if (what === 'blocked') return csv([['kind', 'address', 'customer', 'reason', 'set by', 'date'], ...st.restrictions.map((r: Any) => [r.channel, r.address, st.contacts.filter((c: Any) => c.ways.some((w: Way) => sameWay({ kind: kindOfWay(r.channel), address: r.address }, w))).map((c: Any) => c.name).join('; '), r.reason, r.by, r.on])]);
  if (what === 'shoots') return csv([['id', 'customer id', 'customer', 'kind', 'days', 'place', 'photographer', 'stage', 'agreed', 'paid', 'owed', 'currency', 'confirmed by', 'done on', 'closed because'], ...all.map((e) => { const b = st.bookings[e.id], gone = st.archive.find((a: Any) => a.event?.id === e.id), got = (st.payments?.[e.id] ?? []).filter((p: Any) => !p.crossed).reduce((n: number, p: Any) => n + (p.kind === 'refund' ? -p.cents : p.cents), 0), [currency, amount] = b ? b.amount.split(' ') : ['', ''], agreed = Number(amount.replace(/,/g, '')) * 100; return [e.id, e.contactId, who(e.contactId)?.name ?? '', e.title, [e.day, ...(st.moreDays[e.id] ?? [])].filter(Boolean).join('; '), e.place, s.team.find((m: Any) => m.id === b?.by)?.name ?? '', gone ? 'closed' : e.stage, b ? money(agreed) : '', money(got), b ? money(Math.max(agreed - got, 0)) : '', currency, b?.evidence ?? '', b?.done?.at?.slice(0, 10) ?? '', gone?.reason ?? '']; })]);
  return csv([['id', 'shoot id', 'customer', 'date', 'payment or refund', 'amount', 'currency', 'how', 'note', 'recorded by', 'crossed out because'], ...Object.entries<Any[]>(st.payments ?? {}).flatMap(([id, list]) => list.map((p) => [p.id, id, who(all.find((e) => e.id === id)?.contactId ?? null)?.name ?? '', p.on, p.kind, Number(money(p.kind === 'refund' ? -p.cents : p.cents)), p.currency, p.how, p.note, p.by, p.crossed?.reason ?? '']))]);
}
function about(s: Any, id: string): string {
  const st = s.state, c = st.contacts.find((x: Any) => x.id === id); if (!c) return refuse(404, 'This customer is no longer here.');
  const mine = everyEvent(st).filter((e) => e.contactId === id);
  return [`Everything ${s.w.name} keeps about ${c.name}`, '', ...c.ways.map((w: Way) => `${w.kind}: ${w.address}`), c.note && `Note: ${c.note}`, ...mine.flatMap((e) => ['', `${e.title}, ${e.day ?? 'no exact date'}, ${e.place}`, ...(st.threads[e.id] ?? []).map((m: Any) => `${m.at} ${m.from}: ${m.text}`), ...(st.payments?.[e.id] ?? []).map((p: Any) => `${p.on} ${p.kind} ${p.currency} ${money(p.cents)}`)])].filter((x) => x !== undefined && x !== false).join('\r\n');
}

// ---- files in ----
const MB2 = 2 * 1024 * 1024;
function decode(b: Buffer): { text: string; note: string | null } {
  if (b[0] === 0xff && b[1] === 0xfe) return { text: new TextDecoder('utf-16le').decode(b), note: null };
  try { return { text: new TextDecoder('utf-8', { fatal: true }).decode(b), note: null }; } catch { return { text: new TextDecoder('windows-1252').decode(b), note: 'This file does not say how its letters are stored. We read it as a Windows file. Check names with accents below.' }; }
}
export function parse(text: string): string[][] {
  const head = text.split(/\r?\n/, 1)[0], by = [',', ';', '\t'].map((d) => [head.split(d).length, d] as const).sort((a, b) => b[0] - a[0])[0][1], rows: string[][] = []; let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) { const c = text[i]; if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; } else if (c === '"' && !cell) quoted = true; else if (c === by) { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; } else cell += c; }
  if (cell || row.length) rows.push([...row, cell]); return rows.map((r) => r.map((x) => x.trim().replace(/^'(?=[=+\-@])/, ''))).filter((r) => r.some(Boolean));
}
const guess = (h: string) => (/^(full |customer |client |first |last )?name$|^surname$/i.test(h) ? 'name' : /e-?mail/i.test(h) ? 'email' : /phone|mobile|cell|^tel/i.test(h) ? 'phone' : /do not|don.t contact|opt.?out|unsubscribed/i.test(h) ? 'blocked' : /^notes?$|comment/i.test(h) ? 'note' : '');
const good = (w: Pick<Way, 'kind' | 'address'>) => (w.kind === 'email' ? /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(w.address) : /^\+?[\d\s().-]+$/.test(w.address) && w.address.replace(/\D/g, '').length >= 10);
function check(s: Any, x: Any, columns: string[]): Row[] {
  const errors: Any = {}; if (columns.length !== x.columns.length) errors.columns = 'The columns do not fit this file.'; if (!columns.includes('name')) errors.columns = 'Choose the column with the name.'; else if (!columns.some((c) => c === 'phone' || c === 'email')) errors.columns = 'Choose at least one column with a phone number or an email.'; if (errors.columns) refuse(422, errors.columns, { errors });
  const before: Row[] = [];
  return x.rows.map((r: string[], i: number) => {
    const of = (c: string) => r.filter((v, k) => columns[k] === c && v), n = i + 2, name = of('name').join(' '), ways = (['phone', 'email'] as const).flatMap((kind) => of(kind).map((address) => ({ id: '', kind, address }))), mark = of('blocked').join(' ').toLowerCase(), row: Row = { n, name, ways: ways.map(({ kind, address }) => ({ kind, address }) as Way), note: of('note').join('\n'), blocked: false, state: 'new', why: '', matches: [] }, bad = ways.find((w) => !good(w));
    const own = !!mark && ways.some((w) => mark.includes(w.address.toLowerCase())); // our own export names the blocked ways
    if (name.length < 2) { row.state = 'unread'; row.why = 'There is no name.'; } else if (!ways.length) { row.state = 'unread'; row.why = 'There is no number or email.'; } else if (bad) { row.state = 'unread'; row.why = `${bad.address} is not a full ${bad.kind === 'email' ? 'email address' : 'number'}.`; } else if (mark && !own && !/^(yes|true|1|x|no|false|0)$/.test(mark)) { row.state = 'unread'; row.why = `“${mark}” under “Do not contact” is not clear. Write yes or no.`; }
    else {
      row.blocked = own || /^(yes|true|1|x)$/.test(mark); const twin = before.find((b) => b.ways.some((w) => ways.some((y) => sameWay(w, y)))), known = s.state.contacts.filter((c: Any) => c.ways.some((w: Way) => ways.some((y) => sameWay(w, y))));
      if (twin) { row.state = 'twice'; row.why = `The same number or email is in row ${twin.n}, ${twin.name}.`; } else if (known.length) { row.state = 'known'; row.why = 'The same number or email is on file.'; row.matches = known.map((c: Any) => ({ id: c.id, name: c.name, adds: ways.filter((w) => !c.ways.some((y: Way) => sameWay(w, y))).map((w) => w.address) })); }
      if (!twin) before.push(row);
    }
    return row;
  });
}
const same = (rows: Row[]) => JSON.stringify(rows.map((r) => [r.n, r.state, r.matches]));
const openOf = (x: Any) => x && { id: x.id, columns: x.columns, guess: x.guess, encoding_note: x.note, sample: x.rows.slice(0, 20), rows: x.rows.length };
function block(st: Any, ways: Way[], by: string, on: string) { for (const w of ways) for (const channel of w.kind === 'email' ? ['email'] : ['phone', 'text']) if (!st.restrictions.some((r: Any) => r.channel === channel && sameWay({ kind: kindOfWay(r.channel), address: r.address }, w))) st.restrictions.push({ channel, address: w.address, by, on, reason: 'From an import' }); }

/** Undefined: not one of these requests. `write` adds to Activity. */
export function files(s: Any, me: Any, user: Any, method: string, path: string, body: Any, now: string, write: (kind: string, what: string) => void): any {
  const st = s.state, owner = () => { if (me.role !== 'owner') refuse(403, 'Only an owner can do this.'); }, secret = () => crypto.randomUUID().replace(/-/g, '').slice(0, 10), [, a, b, c] = path.split('/');
  if (a === 'export' && method === 'POST') { owner(); if (!['customers', 'shoots', 'payments', 'blocked'].includes(b)) refuse(404, 'Not found.'); write('export', `downloaded the ${b === 'blocked' ? 'do not contact list' : b}`); return { file: table(s, b), type: 'text/csv; charset=utf-8' }; }
  if (a === 'customers' && c === 'export') { owner(); const file = about(s, b); write('customer', 'downloaded everything about a customer'); return { file, type: 'text/plain; charset=utf-8' }; }
  if (a === 'customers' && c === 'delete') { owner(); return remove(s, b, body, now, write, method === 'GET'); }
  if (path === '/workspace/delete') { owner(); if (String(body.name).trim().toLowerCase() !== s.w.name.toLowerCase()) refuse(400, `Type ${s.w.name}.`); if (body.password !== user.password) refuse(400, 'The password is not right.'); s.w.deleted_on = new Date(Date.parse(now) + 7 * 864e5).toISOString(); if (s.form) s.form.was = [s.form.on, (s.form.on = false)][0]; s.calWas = s.cal; s.cal = {}; return { deleted_on: s.w.deleted_on }; }
  if (a !== 'imports') return undefined;
  owner(); const last = s.imported, until = (x: Any) => addDays(x.at.slice(0, 10), 7), lastOf = () => (last && !last.undone && until(last) >= now.slice(0, 10) ? { id: last.id, at: last.at, by: last.by, added: last.added.length, filled: last.filled.length, until: until(last) } : null);
  if (path === '/imports' && method === 'GET') return { open: openOf(s.importing) ?? null, last: lastOf() };
  if (path === '/imports') {
    const raw: Buffer = body.raw ?? Buffer.alloc(0); if (s.importing) refuse(409, 'Another file is being imported. Finish it or leave it first.'); if (!raw.length) refuse(422, 'This file is empty.'); if (raw.length > MB2) refuse(413, 'This file is larger than 2 MB. Split it into smaller ones.');
    if (raw.subarray(0, 2).toString() === 'PK' || raw.subarray(0, 4).toString('hex') === 'd0cf11e0') refuse(422, 'This is an Excel file. Save it as CSV first, then choose that file.');
    const { text, note } = decode(raw); if (/[\x00-\x08\x0e-\x1f]/.test(text)) refuse(422, 'This is not a list that can be read. Save your list as CSV.'); const [columns = [], ...rows] = parse(text.replace(/^﻿/, ''));
    if (!rows.length) refuse(422, 'This file has no rows under its headings.'); if (rows.length > 2000) refuse(422, `This file has ${rows.length.toLocaleString('en-CA')} rows. Split it into files of at most 2,000 and import them one after another.`); if (columns.length > 50) refuse(422, 'This file has more than 50 columns.');
    s.importing = { id: `i${secret()}`, columns, guess: columns.map(guess), note, rows: rows.map((r) => columns.map((_, i) => r[i] ?? '')) }; return openOf(s.importing);
  }
  if (c === 'undo') {
    if (!last || last.id !== b) return refuse(404, 'This import is no longer here.'); if (last.undone) return last.undone; if (until(last) < now.slice(0, 10)) refuse(409, 'This import is older than 7 days.');
    const used = (id: string) => everyEvent(st).find((e) => e.contactId === id), kept = last.added.flatMap((id: string) => { const p = st.contacts.find((x: Any) => x.id === id), e = used(id); return p && (e || p.touched) ? [{ id, name: p.name, why: e ? `Has an event: ${e.title}` : 'Was changed since' }] : []; }), go = last.added.filter((id: string) => !kept.some((k: Any) => k.id === id));
    st.contacts = st.contacts.filter((x: Any) => !go.includes(x.id)); for (const f of last.filled) { const p = st.contacts.find((x: Any) => x.id === f.id); if (p) p.ways = p.ways.filter((w: Way) => !f.ways.includes(w.id) || everyEvent(st).some((e) => e.contactId === p.id && e.address && sameWay({ kind: kindOfWay(e.channel), address: e.address }, w))); }
    s.version++; write('customer', 'undid an import'); return (last.undone = { removed: go.length, kept });
  }
  if (c === 'run' && last?.id === b && last.key === body.key) return last.answer;
  const x = s.importing; if (!x || x.id !== b) return refuse(404, 'This file is no longer here. Choose it again.');
  if (method === 'DELETE') { delete s.importing; return {}; }
  const rows = check(s, x, body.columns), counts = Object.fromEntries(['new', 'known', 'twice', 'unread'].map((k) => [k, rows.filter((r) => r.state === k).length]));
  if (c === 'check') { const of = rows.filter((r) => !body.state || r.state === body.state), page = body.page ?? 0; return { counts, checked: same(rows), rows: of.slice(page * 50, (page + 1) * 50), pages: Math.max(1, Math.ceil(of.length / 50)) }; }
  if (c === 'run') {
    if (body.checked !== same(rows)) refuse(409, 'Your customers changed while you were looking. Here is the new result. Nothing was saved.', { code: 'changed' });
    const added: string[] = [], filled: Any[] = []; let skipped = 0;
    for (const r of rows) {
      const want = r.state === 'new' ? 'add' : r.state === 'known' ? body.choices[r.n] ?? body.known ?? 'skip' : 'skip', put = (w: Way) => ({ ...w, id: `w${secret()}` });
      if (want === 'add') { const id = `c${secret()}`; st.contacts.push({ id, name: r.name, ways: r.ways.map(put), note: r.note, from: 'Import', created_at: now }); added.push(id); }
      else if (want === 'fill' && r.matches.length === 1) { const p = st.contacts.find((y: Any) => y.id === r.matches[0].id), more = r.ways.filter((w) => !p.ways.some((y: Way) => sameWay(w, y))).map(put); p.ways.push(...more); if (more.length) filled.push({ id: p.id, ways: more.map((w) => w.id) }); else skipped++; } else { skipped++; continue; }
      if (r.blocked) block(st, r.ways, me.name, TODAY);
    }
    const answer = { added: added.length, filled: filled.length, skipped }; s.imported = { id: x.id, key: body.key, at: now, by: me.name, added, filled, answer }; delete s.importing; s.version++; write('customer', `imported ${added.length} customers`); return answer;
  }
  return refuse(404, 'Not found.');
}

// ---- deleting a customer ----
function remove(s: Any, id: string, body: Any, now: string, write: (kind: string, what: string) => void, look = false) {
  s.gone ??= {}; if (!look && s.gone[body.key]) return s.gone[body.key];
  const st = s.state, post = everyEvent(st).find((e) => e.id === id && !e.contactId), c = st.contacts.find((x: Any) => x.id === id) ?? (post ? { name: '', ways: [] } : refuse(404, 'This record is no longer here.'));
  if (!look && post && !body.sure) refuse(422, 'x', { errors: { sure: 'Tick the box to delete this record.' } });
  if (!look && !post && String(body.name).trim().toLowerCase() !== c.name.trim().toLowerCase()) refuse(422, 'x', { errors: { name: `Type the name as it is here: ${c.name}` } });
  const mine = post ? [post] : everyEvent(st).filter((e) => e.contactId === id), ids = mine.map((e) => e.id);
  if (!look && st.events.some((e: Any) => ids.includes(e.id) && e.stage === 'booked' && (!e.day || e.day >= now.slice(0, 10)))) refuse(409, 'A shoot is still to come. Cancel the booking first.');
  if (!look && [id, ...ids].some((x) => (s.touched[x] ?? 0) > body.seen)) refuse(409, 'Someone else changed this while you were working. Look at it again, then delete.', { code: 'changed' });
  const count = (o: Any = {}) => ids.reduce((n, x) => n + (o[x]?.length ?? 0), 0), paid = ids.flatMap((x) => (st.payments?.[x] ?? []).filter((p: Any) => !p.crossed)), theirs = (a: string) => c.ways.some((w: Way) => sameWay({ kind: a.includes('@') ? 'email' : 'phone', address: a }, w));
  const named = (m: Any) => !!c.name && !!m.text?.includes(c.name);
  const answer = { removed: { events: ids.length, messages: count(st.threads), quotes: count(st.quotes), lines: Object.values(s.talk as Record<string, Any[]>).flat().filter(named).length, facts: 0 }, kept: { lines: 0, facts: 0, payments: paid.length, blocks: st.restrictions.filter((r: Any) => theirs(r.address)).length } };
  if (look) return answer;
  st.deletedPayments = [...(st.deletedPayments ?? []), ...paid.map(({ kind, on, cents, currency, how }: Any) => ({ kind, on, cents, currency, how }))];
  st.contacts = st.contacts.filter((x: Any) => x.id !== id); st.events = st.events.filter((e: Any) => !ids.includes(e.id)); st.archive = st.archive.filter((a: Any) => !ids.includes(a.event?.id ?? a.id)); st.tasks = st.tasks.filter((t: Any) => !ids.includes(t.eventId)); st.sources = st.sources.filter((x: Any) => !ids.includes(x.eventId)); st.history = st.history.filter((h: Any) => ![id, ...ids].includes(h.subjectId)); st.strays = st.strays.filter((m: Any) => !theirs(m.from));
  for (const k of ['threads', 'quotes', 'payments', 'plans', 'bookings', 'moreDays', 'known', 'looksAfter', 'steps']) if (st[k]) for (const x of ids) delete st[k][x];
  st.merges = (st.merges ?? []).filter((m: Any) => m.keep_id !== id && m.other_id !== id); st.notSame = (st.notSame ?? []).filter((p: string[]) => !p.includes(id)); for (const r of st.restrictions) if (theirs(r.address)) r.reason = 'From a deleted customer';
  if (s.form) s.form.held = s.form.held.filter((h: Any) => !theirs(h.x.address)); for (const l of s.leads) if (ids.includes(l.event_id)) l.status = 'removed'; s.leads = s.leads.filter((l: Any) => l.status !== 'removed');
  for (const k of Object.keys(s.talk)) s.talk[k] = s.talk[k].filter((m: Any) => !named(m)); for (const l of s.log) if ([id, ...ids].includes(l.subject_id)) delete l.reason;
  s.version++; write('customer', 'deleted a customer'); return (s.gone[body.key] = answer);
}
