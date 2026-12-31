// The public form, held enquiries and the calendar link on the practice server. The real rules are in Python; these follow PHASE2.md.
import { HEARD, addDays, type Channel, type EventRec } from '../src/core/model.ts';
import { missing } from '../src/public/check.ts';

type Any = Record<string, any>;
const PAGES = process.env.PAGES ?? 'http://127.0.0.1:5192', HOUR = 3600_000;
const refuse = (status: number, x: Any): never => { throw { status, detail: x.detail, more: x }; }, code = () => Math.random().toString(36).slice(2, 8).toUpperCase(), secret = () => crypto.randomUUID().replace(/-/g, '');
const fresh = (): Any => ({ on: false, id: null, welcome: '', thanks: '', ask: ['day', 'place', 'words', 'heard'], privacy_url: null, elsewhere: '', sites: [], calls: null, last_enquiry_at: null, limited_at: null, seen: {}, sent: [], held: [] });
export const formOf = (s: Any): Any => (s.form ??= fresh());
export const shown = (f: Any) => { const { id, seen: _s, sent: _t, limited_at: _l, held, ...x } = f, link = id && `${PAGES}/f/${id}`; return { ...x, link, frame_code: link && `<iframe src="${link}" title="Enquiry form" width="100%" height="900" style="border:0"></iframe>`, held: held.length }; };
const kindName = (k: string) => { const t = k.replace(/_/g, ' '); return t[0].toUpperCase() + t.slice(1); };

/** Free times by day. shortcut: closed and full days are left out by the real backend only. */
function free(s: Any, c: Any, now: string) {
  const out: Record<string, string[]> = {}, min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)), taken = new Set(s.state.events.map((e: Any) => e.call?.at));
  for (let n = 1; n <= 30; n++) { const d = addDays(now.slice(0, 10), n); if (!c.days.includes((new Date(`${d}T00:00Z`).getUTCDay() + 6) % 7)) continue; for (let t = min(c.from); t + c.minutes <= min(c.to); t += c.minutes) { const at = `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; if ((n > 1 || at >= now.slice(11, 16)) && !taken.has(`${d}T${at}`)) (out[d] ??= []).push(at); } }
  return out;
}
function receive(s: Any, x: Any, now: string) {
  const st = s.state, n = secret().slice(0, 8), c = { id: `c${n}`, name: x.name }, asked = formOf(s).ask;
  if (x.other) (c as Any).ways = [x.address, x.other].map((address: string, i) => ({ id: `w${i}${n}`, kind: address.includes('@') ? 'email' : 'phone', address })); const e: EventRec = { id: `e${n}`, title: x.kind, place: x.place, contactId: c.id, day: x.day || null, dayNote: x.day ? undefined : 'Date not confirmed', owner: null, channel: x.reply_by as Channel, address: x.address, stage: 'new', receivedAt: now, origin: 'Website form', ref: x.code, words: x.words || undefined, ...(x.heard && { heard: x.heard }), missing: [...(x.day ? [] : [{ label: 'Date', ask: 'Do you have a date in mind?' }]), ...(x.place || !asked.includes('place') ? [] : [{ label: 'Venue or place', ask: 'Do you have a place in mind?' }])] };
  st.contacts.push(c); st.events.push(e); st.sources.push({ id: `p${n}`, kind: 'web', ref: x.code, receivedAt: now, eventId: e.id, status: 'linked' });
  st.tasks.push({ id: `t${n}`, eventId: e.id, purpose: 'respond', state: 'open', due: now, timed: true, why: 'Sent the website form, no reply yet' }); st.history.push({ id: `h${n}`, subjectId: e.id, at: now, by: 'Website form', text: `Enquiry received, ${x.code}` });
  if (x.words) (st.threads[e.id] ??= []).push({ at: now, from: 'customer', channel: e.channel, text: x.words });
  // shortcut: a lead that is already an enquiry always gets a second one here. The real backend adds an answer from the same number or email to the first.
  const l = s.leads.find((l: Any) => l.id === x.lead); if (l && l.status !== 'taken') { Object.assign(e, { leadId: l.id, link: l.link, headline: l.name }); Object.assign(l, { status: 'taken', event_id: e.id }); }
  if (x.call) { e.call = { at: x.call, minutes: formOf(s).calls?.minutes ?? 30 }; st.tasks.at(-1)!.due = x.call; st.tasks.at(-1)!.why = 'Call them. They booked this time'; }
  s.version++; return e.id;
}
/** The requests that need no session. Undefined: this is not one of them. */
export function open(spaces: Any[], method: string, path: string, body: Any, now: string): any {
  const cal = /^\/calendar\/(\w+)\.ics$/.exec(path); if (cal) { for (const s of spaces) for (const [member, l] of Object.entries<Any>(s.cal ?? {})) if (l.token === cal[1]) { l.last_read_at = now; return { file: calendar(s, member, l.what, now) }; } return refuse(404, { detail: 'Not found.' }); }
  const m = /^\/public\/forms\/([\w-]+)(\/frame)?$/.exec(path); if (!m) return undefined;
  const s = spaces.find((x) => x.form?.on && x.form.id === m[1]); if (!s) return refuse(404, { detail: 'This form is closed.' });
  const f = formOf(s); if (m[2]) return { sites: f.sites };
  if (method === 'GET') return { studio: s.w.name, welcome: f.welcome, kinds: s.w.services.map(kindName), ask: f.ask, heard: HEARD, privacy_url: f.privacy_url, stamp: `${Date.now()}.${f.id}`, ...(f.calls && { calls: { minutes: f.calls.minutes, timezone: s.w.timezone, times: free(s, f.calls, now) } }) };
  f.sent = f.sent.filter((t: number) => t > Date.now() - HOUR); if (f.sent.length >= 30) { f.limited_at = now; refuse(429, { detail: 'Please try later.', elsewhere: f.elsewhere }); } f.sent.push(Date.now());
  const known = ['ref', 'stamp', 'name', 'reply_by', 'address', 'kind', 'day', 'place', 'words', 'website', 'lead', 'call', 'other', 'heard'], extra = Object.keys(body).filter((k) => !known.includes(k)); if (extra.length) refuse(422, { errors: { form: 'Something was sent that this form does not know.' } });
  const errors = missing(body as any, f.ask); if (body.day && body.day < now.slice(0, 10)) errors.day = 'This date has passed.'; if (body.call && !(f.calls && free(s, f.calls, now)[body.call.slice(0, 10)]?.includes(body.call.slice(11))) && !f.seen[body.ref]) errors.call = 'This time is no longer free. Choose another one.'; if (Object.keys(errors).length) refuse(422, { errors });
  const reply = (c: string) => ({ ok: true, code: c, thanks: f.thanks }); if (f.seen[body.ref]) return reply(f.seen[body.ref]);
  const [at, of] = String(body.stamp).split('.'), age = Date.now() - Number(at), why = [body.website && 'hidden', of !== f.id || !(age < 24 * HOUR) ? 'stamp' : age < 3000 && 'fast', (body.words.match(/https?:|www\./gi) ?? []).length > 2 && 'links'].filter(Boolean), x = { ...body, code: code() };
  f.seen[body.ref] = x.code; if (why.length) f.held.unshift({ id: `w${secret().slice(0, 8)}`, at: `${now}:00-05:00`, why, x }); else { receive(s, x, now); f.last_enquiry_at = now; }
  return reply(x.code);
}
/** Settings, held enquiries and the calendar link, for somebody who is signed in. Undefined: not one of them. */
export function inside(s: Any, me: Any, method: string, path: string, body: Any, now: string): any {
  const f = formOf(s), owner = () => { if (me.role !== 'owner') refuse(403, { detail: 'Only an owner can do this.' }); };
  if (path === '/form/held') return f.held.map(({ id, at, why, x }: Any) => ({ id, at, changed: why.includes('changed'), name: x.name, words: x.words, kind: x.kind, day: x.day, place: x.place, reply_by: x.reply_by, address: x.address, other: x.other, heard: x.heard }));
  if (path.startsWith('/form/held/')) { const h = f.held.find((x: Any) => x.id === path.slice(11)) ?? refuse(404, { detail: 'Somebody already decided about this one.' }); f.held = f.held.filter((x: Any) => x !== h); if (!body.real) return {}; f.last_enquiry_at = now; return { event_id: receive(s, h.x, now) }; }
  if (path === '/form/renew') { owner(); f.id = secret(); return shown(f); }
  if (path === '/form') {
    owner(); if (method === 'GET') return shown(f);
    const errors: Record<string, string> = {}; if (body.privacy_url && !/^https:\/\/\S+\.\S+/.test(body.privacy_url)) errors.privacy_url = 'Start with https://'; body.sites.forEach((x: string, i: number) => { if (!/^https:\/\/[\w.-]+\.\w+$/.test(x)) errors[`sites.${i}`] = 'Enter an address like https://www.example.com.'; });
    if (Object.keys(errors).length) refuse(422, { errors }); for (const k of ['on', 'welcome', 'thanks', 'ask', 'privacy_url', 'elsewhere', 'sites', 'calls']) if (k in body) f[k] = body[k]; if (f.on) f.id ??= secret(); return shown(f);
  }
  if (path === '/calendar-link') {
    const all = (s.cal ??= {}); if (method === 'DELETE') { delete all[me.id]; return {}; }
    if (method === 'POST') all[me.id] = { token: secret() + secret(), what: body.what, created_at: now, last_read_at: null };
    const l = all[me.id]; return l ? { on: true, what: l.what, created_at: l.created_at, last_read_at: l.last_read_at, ...(method === 'POST' && { link: `${PAGES}/api/calendar/${l.token}.ics` }) } : { on: false, what: null, created_at: null, last_read_at: null };
  }
  return undefined;
}
const safe = (x: string) => x.replace(/\\/g, '\\\\').replace(/[;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');
function calendar(s: Any, member: string, what: string, now: string) {
  const st = s.state, out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Studio CRM//EN', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H'], bare = (d: string) => d.replace(/-/g, '');
  for (const e of st.events) if (e.stage === 'booked' && e.day && e.day >= addDays(now.slice(0, 10), -90) && (what === 'all' || st.bookings[e.id]?.by === member)) for (const d of [e.day, ...(st.moreDays[e.id] ?? [])]) out.push('BEGIN:VEVENT', `UID:${e.id}-${bare(d)}`, `DTSTAMP:${bare(now.slice(0, 10))}T000000Z`, `DTSTART;VALUE=DATE:${bare(d)}`, `DTEND;VALUE=DATE:${bare(addDays(d, 1))}`, `SUMMARY:${safe(`${e.title}, ${(st.contacts.find((c: Any) => c.id === e.contactId)?.name ?? '').split(' ')[0]}`)}`, `LOCATION:${safe(e.place)}`, `URL:${PAGES}/#/record/${e.id}`, 'END:VEVENT');
  return [...out, 'END:VCALENDAR', ''].join('\r\n');
}
