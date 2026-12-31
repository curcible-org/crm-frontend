// A practice server with invented people, for tests and for looking at the pages without the real backend.
// Run: node dev/fake-api.ts (port 5198). It keeps everything in memory and is never part of the built pages.
import { createServer, type IncomingMessage } from 'node:http';
import { act, isRemote, type AnyCommand, type CrmCommand } from '../src/core/crm.ts';
import { addDays, setNow, setStudio, type Channel } from '../src/core/model.ts';
import { setTeam, type Member, type Studio } from '../src/core/studio.ts';
import { files } from './files.ts';
import { mail } from './mail.ts';
import { notices } from './notices.ts';
import { setup } from './setup.ts';
import { formOf, inside, open, shown } from './website.ts';
import { dueSteps, ensureWays, later, listOf, owing, told, worthOf } from './stage2.ts';
import { SAMPLE_NOW, makeStudio } from '../tests/sample.ts';

type Any = Record<string, any>;
interface Space { w: Any; state: Studio; version: number; team: Any[]; invites: Any[]; leads: Any[]; runs: Any[]; talk: Record<string, Any[]>; spent: number; saved: Any[]; touched: Record<string, number>; receipts: Record<string, Any>; log: Any[]; offers?: Record<string, string> }
const CLASH = 'Someone else changed this while you were working. Check it, then save again.';
const MOST = 1200; // what one practice search can cost
const PLAN = { name: 'Standard', credits_a_month: 10000, leads_a_week: 5, leads_a_month: 25 };
export const PASSWORD = 'practice-only-1';
const digits = (x: string) => x.replace(/\D/g, '').slice(-10), same = (a = '', b = '') => !!a && !!b && (a.includes('@') ? a.toLowerCase() === b.toLowerCase() : digits(a) === digits(b));
const blank = (): Studio => { const s = makeStudio(); return { ...s, contacts: [], events: [], tasks: [], sources: [], restrictions: [], jobs: [], history: [], threads: {}, bookings: {}, archive: [], moreDays: {}, known: {}, looksAfter: {}, strays: [], partners: [], signOff: '', capacity: { ...s.capacity, days: {} } }; };
// shortcut: the real backend knows more ways to write one profile.
const pageOf = (l: Any): string | undefined => l.social_url?.toLowerCase().replace(/^https?:\/\/(www\.|m\.)?|\/$/g, '');
const lead = (id: string, name: string, x: Any = {}) => ({ id, name, score: 6, reason: 'They hold events in the area.', matched_service: 'events', asked_in: null, has_post: !!x.asked_in, has_profile: !!x.social_url, has_chat: false, location: 'Toronto, ON, Canada', phone: null, email: null, website: null, social_url: null, intent: 'cold', proof: null, status: 'new', revisit_on: null, blocked: false, event_id: null, posted_at: null, created_at: '2026-12-13T15:00:00Z', their_words: null, facts: null, opportunity: null, wanted_on: null, ...x });
const worth = (score: number, basis: string, low: number | null, high: number | null, ...reasons: string[]) => ({ opportunity: { score, value_low: low && low * 100, value_high: high && high * 100, per: 'job', currency: low == null ? null : 'CAD', basis, reasons } });

export function makeApi({ now = SAMPLE_NOW }: { now?: string } = {}) {
  const space = (id: string, w: Any, state: Studio, team: Any[]): Space => ({ w: { id, timezone: 'America/Toronto', country: 'CA', currency: 'CAD', plan: PLAN, services: [], service_areas: [], portfolio_url: null, lowest: [], ...w }, state: ensureWays({ ...state, receipts: {} }), version: 1, team, invites: [], leads: [], runs: [], talk: {}, spent: 0, saved: [], touched: {}, receipts: {}, log: [] });
  const write = (s: Space, me: Any, kind: string, what: string, subject_id?: string, reason?: string) => { s.log.unshift({ id: `a${s.log.length + 1}`, at: api.now, member_id: me.id, by: me.name, kind, what, subject_id, reason }); };
  const member = (id: string, user: string | null, name: string, role: string, role_title: string) => ({ id, user, name, role, role_title, shoots: true, signs_in: !!user });
  const users: Any[] = [{ id: 'u1', name: 'Asha Raman', email: 'owner@example.com', password: PASSWORD, at: 's1' }, { id: 'u2', name: 'Kiran Dsouza', email: 'member@example.com', password: PASSWORD, at: 's1' }, { id: 'u3', name: 'Omar Haddad', email: 'empty@example.com', password: PASSWORD, at: 's2' }, { id: 'u4', name: 'new', email: 'new@example.com', password: PASSWORD, at: 's4' }];
  // In the store nobody is "you": the owner is m1.
  const full = swap(makeStudio(), 'you', 'm1') as Studio;
  for (const e of full.events) if (e.owner && !full.looksAfter[e.id]) full.looksAfter[e.id] = 'm1';
  const diaries: Record<string, Any> = {};
  const spaces: Record<string, Space> = {
    s1: space('s1', { name: 'Studio North' }, full, [member('m1', 'u1', 'Asha Raman', 'owner', 'Photographer'), member('kiran', 'u2', 'Kiran Dsouza', 'member', 'Photographer'), member('mel', null, 'Mel Tran', 'member', 'Second photographer')]),
    s2: space('s2', { name: 'Studio South' }, blank(), [member('m9', 'u3', 'Omar Haddad', 'owner', '')]),
    s3: space('s3', { name: 'Studio West' }, blank(), [member('m8', 'u1', 'Asha Raman', 'owner', '')]),
    s4: space('s4', { name: 'My business', onboarded: false }, blank(), [member('m7', 'u4', 'new', 'owner', '')]),
  };
  spaces.s1.w.services = ['wedding', 'events', 'family_portraits'];
  // What the app did by itself, for the panel and the line on Today.
  spaces.s1.log = [['customer', 'wrote a draft answer. Nothing was sent', full.events[0]?.id], ['customer', 'read an answer by email', full.events[1]?.id], ['settings', 'ran a saved search', undefined]].map(([kind, what, subject_id], i) => ({ id: `w${3 - i}`, at: `2026-12-14T0${8 - i}:10`, member_id: null, by: 'The app', kind, what, subject_id }));
  spaces.s1.state.sources = []; spaces.s1.state.jobs = [];
  spaces.s1.leads = [
    lead('f1', 'Looking for a wedding photographer', { score: 9, asked_in: 'post', intent: 'asked', proof: 'We marry in August and still need a photographer.', matched_service: 'wedding', posted_at: '2026-12-13T14:00:00Z', good_new: true, wanted_on: 'August', ...worth(88, 'stated', 3000, 3500, 'They asked today, name a price, and only two people answered.'), reason: 'They asked for a photographer.', their_words: 'We marry in August and still need a photographer. About 80 guests, small garden. Any advice?' }),
    lead('f2', 'Maple Hall | Hannah Cole', { score: 8, email: 'hannah@example.com', phone: '(416) 555-0110', website: 'https://example.com/maple', intent: 'likely', matched_service: 'wedding', ...worth(61, 'studio', 2800, 4200, 'A wedding hall in your area without a photographer on its page.'), facts: 'A hall for 200 people. Open every day.' }),
    lead('f3', 'Birch Events', { phone: '(416) 555-0142', score: 7, ...worth(34, 'unknown', null, null, 'Holds events near you. Nobody asked for a photographer.') }), lead('f4', 'Cedar Realty', { email: 'old@example.com', matched_service: 'real_estate', status: 'deferred', revisit_on: '2027-01-11' }),
    lead('f5', 'Lakeside Club', { phone: '(647) 555-0111', blocked: true }), lead('f6', 'Pine Studio Rentals', { status: 'dismissed' }),
  ];
  const ask = { type: 'individual', places: [{ kind: 'city', name: 'Toronto, ON', radius_miles: 25 }], services: ['wedding', 'events'], details: '', target_clients: [], experience_level: null, portfolio_url: null };
  spaces.s1.runs = [{ run_id: 'r1', status: 'completed', errors: [], partial: true, progress: { stage: 'done', percent: 100 }, created_at: '2026-12-13T14:56:00Z', finished_at: '2026-12-13T15:00:00Z', search: ask, credits: 620, new_leads: 6 }]; spaces.s1.spent = 620;
  const sessions: Record<string, string> = {}; let n = 1; const id = (p: string) => `${p}${++n}x`;
  const api = { spaces, users, sessions, now, down: '' as '' | 'before' | 'after', slow: 0, paused: '', invited: false, /** who runs the service */ operators: ['u3'], requests: [] as { method: string; path: string; body: any }[], lastInvite: '' };
  const refuse = (status: number, detail: string, code?: string, more?: Any): never => { throw { status, detail, code, more }; };

  const view = (s: Space, me: Any) => { const { receipts: _, failNextSave: _f, sources: _s, jobs: _j, conditions: _c, seq: _q, mails: _m, ...state } = swap(s.state, me.id, 'you') as Any; state.money = owing(s.state, api.now.slice(0, 10)); state.due = dueSteps(s.state, api.now.slice(0, 10)); state.checklist = listOf(s.state); state.merges = (state.merges ?? []).map(({ other: _o, ...m }: Any) => m); return { state, version: s.version, now: api.now, team: s.team.map(({ user: _u, ...m }) => ({ ...m, id: m.id === me.id ? 'you' : m.id })) }; };
  function command(s: Space, me: Any, c: AnyCommand & Any, seen: number) {
    const answer = (r: Any) => { const { team: _, ...v } = view(s, me); return { ...r, ...v }; }, no = (errors: Record<string, string>, more: Any = {}) => answer({ ok: false, message: Object.values(errors)[0], errors, ...more });
    const was = s.receipts[c.key]; if (was) return was.what === JSON.stringify(c) ? answer({ ok: true, message: 'Already saved. Nothing was repeated.', replayed: true, subject_id: was.subject }) : no({ form: 'This action was already used with different details.' });
    if (['capacity', 'day', 'cancel'].includes(c.type) && me.role !== 'owner') /* shortcut: second jobs and moves are judged by the real backend only */ return no({ form: 'Only an owner can change this.' });
    const on: string[] = [...(c.eventIds ?? [c.eventId ?? c.leadId]), ...(/^(customer|merge)$/.test(c.type) ? [c.contactId, c.keepId, c.otherId] : [])].filter(Boolean);
    if (on.some((x) => (s.touched[x] ?? 0) > seen)) return no({ form: CLASH });
    setNow(api.now); setStudio(s.w.name); setTeam(s.team.map((m) => ({ ...m, id: m.id === me.id ? 'you' : m.id })) as Member[]);
    let next = swap(s.state, me.id, 'you') as Studio, message = 'Saved.', subject: string | undefined, did: string | undefined;
    const found = c.leadId ? s.leads.find((l) => l.id === c.leadId) : null, note = (about: string, text: string) => next.history.push({ id: id('h'), subjectId: about, at: api.now, by: me.name, text });
    const run = (x: Any, sent = '') => { const r = act(next, x as CrmCommand, sent); if (r.ok) { next = r.state; message = r.message; subject = r.subjectId; } return r; };
    const onFile = (address: string) => (c.sure || c.contactId ? [] : [...new Set(next.events.filter((e) => e.contactId && (same(e.address ?? '', address) || same(e.onFile?.address, address))).map((e) => e.contactId!))].map((contactId) => ({ contactId, name: next.contacts.find((x) => x.id === contactId)!.name, eventIds: next.events.filter((e) => e.contactId === contactId).map((e) => e.id) })));
    const MATCH = { match: 'This number or email is already on file. Is it the same person?' };
    if (!isRemote(c)) {
      if (c.type === 'addEnquiry') { const m = onFile(c.address); if (m.length && c.name.trim().length > 1) return no(MATCH, { matches: m }); }
      const bad = later.before(next, c, me, api.now); if (bad) return no(bad); const done = next.bookings[c.eventId]?.done, r = run(c, c.sent); if (!r.ok) return no(r.errors!); later.after(next, c, me, api.now, id, done); if (c.type === 'addEnquiry' && c.contactId) { const e = next.events.find((x) => x.id === subject)!, made = e.contactId; e.contactId = c.contactId; next.contacts = next.contacts.filter((x) => x.id !== made); }
    } else if (later.has(c.type)) { const r = later.run(next, c, me, id, api.now, s.w); if (r.errors) return no(r.errors, r.more); next = r.state!; message = r.message!; subject = r.subject; did = r.what;
    } else if (c.type === 'takeLead') {
      if (!found) return no({ form: 'This lead is no longer here.' }); if (found.status === 'taken') return no({ form: 'This lead is already an enquiry.' });
      const m = onFile(found.email ?? '').concat(onFile(found.phone ?? '')); if (m.length) return no(MATCH, { matches: m });
      const ev = id('e'), who = c.contactId ?? id('c'), name = found.name.split(' | ').pop(), post = found.asked_in === 'post' && !c.contactId; if (!c.contactId && !post) next.contacts.push({ id: who, name });
      next.events.push({ id: ev, title: found.matched_service === 'wedding' ? 'Wedding' : 'Event', place: found.location, contactId: post ? null : who, headline: post ? name : null, day: null, owner: 'you', channel: found.email ? 'email' : found.phone ? 'phone' : 'public', address: found.email ?? found.phone ?? null, stage: 'new', receivedAt: api.now, origin: 'Lead search', words: found.their_words ?? undefined, leadId: found.id, hasPost: found.has_post, profile: pageOf(found), missing: [] });
      next.tasks.push({ id: id('t'), eventId: ev, purpose: found.intent !== 'asked' ? 'introduce' : found.email || found.phone ? 'respond' : 'public-reply', state: 'open', due: api.now, timed: false, why: found.intent === 'asked' ? 'They asked for a photographer' : 'Make a first introduction' }); next.looksAfter[ev] = 'you'; note(ev, 'Taken from a search'); Object.assign(found, { status: 'taken', event_id: ev }); subject = ev; message = `${name} is now an enquiry.`;
    } else if (c.type === 'dismissLead') { Object.assign(found!, { status: 'dismissed' }); message = 'Dismissed. You can bring it back.'; }
    else if (c.type === 'restrictLead') { if (!c.reason?.trim()) return no({ reason: 'Say who asked, and how.' }); for (const [channel, address] of [['profile', pageOf(found!)], ['email', found!.email], ['text', found!.phone], ['phone', found!.phone]]) if (address) next.restrictions.push({ channel, address, by: me.name, on: api.now.slice(0, 10), reason: c.reason.trim() }); found!.blocked = true; message = 'Marked do not contact.'; }
    else if (c.type === 'deferLead') { if (!c.on) return no({ on: 'Choose a day.' }); if (!c.reason?.trim()) return no({ reason: 'Say why it is put off.' }); Object.assign(found!, { status: 'deferred', revisit_on: c.on }); message = 'Put off.'; }
    else if (c.type === 'untakeLead') { const ev = found!.event_id; if (next.history.some((h) => h.subjectId === ev && h.text !== 'Taken from a search')) return no({ form: 'Something was already done on this enquiry, so it stays.' }); next.events = next.events.filter((e) => e.id !== ev); next.tasks = next.tasks.filter((t) => t.eventId !== ev); next.history = next.history.filter((h) => h.subjectId !== ev); delete next.looksAfter[ev]; Object.assign(found!, { status: 'new', event_id: null }); message = 'It is back in your leads.'; }
    else if (c.type === 'restoreLead') { Object.assign(found!, { status: 'new', revisit_on: null }); message = 'It is back in your leads.'; }
    else if (c.type === 'call') { const e = next.events.find((x) => x.id === c.eventId)!; if (!c.at) { if (!e.call) return no({ form: 'There is no call to take away.' }); delete e.call; } else { if (c.at <= api.now) return no({ at: 'Choose a time that is still to come.' }); if (next.events.some((x) => x.id !== e.id && x.call?.at === c.at)) return no({ at: 'There is a call at that time.' }); e.call = { at: c.at, minutes: e.call?.minutes ?? 30 }; } note(e.id, c.at ? 'Call set' : 'Call taken away'); message = c.at ? 'The time of the call is saved. They were not told.' : 'The call is taken away. They were not told.'; }
    else if (c.type === 'note') { if (!c.text.trim()) return no({ text: 'Write something first.' }); note(c.eventId, c.text); message = 'Note saved.'; }
    else if (c.type === 'contact') { const e = next.events.find((x) => x.id === c.eventId)!; Object.assign(e, { channel: c.channel as Channel, address: c.address }); if (e.contactId) next.contacts.find((x) => x.id === e.contactId)!.name = c.name; else { e.contactId = id('c'); next.contacts.push({ id: e.contactId, name: c.name }); } note(e.id, 'Contact details changed'); message = 'Contact details saved.'; }
    else if (c.type === 'addMessage') { if (!c.text.trim()) return no({ text: 'Copy in what they wrote.' }); if (c.eventId) { const r = run({ type: 'recordReply', key: `${c.key}r`, eventId: c.eventId, at: c.at, note: c.text }); if (!r.ok) return no(r.errors!); const t = (next.threads[c.eventId] ??= []), last = t.at(-1); if (last?.text !== c.text) t.push({ at: c.at, from: 'customer', channel: c.channel, text: c.text }); } else next.strays.push({ id: id('n'), channel: c.channel, from: c.from, at: c.at, text: c.text, maybe: [] }); message = 'Message added.'; }
    else if (c.type === 'addPartner') { if (next.partners.includes(c.name)) return no({ name: 'This partner is already here.' }); next.partners.push(c.name); message = `${c.name} was added.`; }
    else if (c.type === 'removePartner') { next.partners = next.partners.filter((p) => p !== c.name); message = `${c.name} was removed.`; }
    s.state = ensureWays(swap({ ...next, receipts: {} }, 'you', me.id, me.name) as Studio); s.version++; for (const x of [...on, subject]) if (x) s.touched[x] = s.version; s.receipts[c.key] = { what: JSON.stringify(c), subject }; { const [kind, what] = told(c); write(s, me, kind, did ?? what, subject ?? c.eventId, c.type === 'unrestrict' ? c.reason : undefined); }
    return answer({ ok: true, message, subject_id: subject });
  }

  async function route(method: string, path: string, query: URLSearchParams, body: Any, user: Any | null, cookie: (v: string) => void, q?: IncomingMessage): Promise<any> {
    const start = (u: Any) => { const t = `t${Math.random()}`; sessions[t] = u.id; cookie(t); }, strong = () => { if ((body.password ?? '').length < 10) refuse(400, 'Use at least 10 characters.'); };
    { const x = open(Object.values(spaces), method, path, body, api.now); if (x !== undefined) return x; }
    if (path === '/auth/sign-in') { const u = users.find((x) => x.email === body.email?.toLowerCase() && x.password === body.password); if (!u) return refuse(400, 'The email or the password is not right.'); start(u); { const x = spaces[u.at], m = x?.team.find((y) => y.user === u.id); if (m) write(x, m, 'sign_in', 'signed in'); } return { status: 'signed_in' }; }
    if (path === '/auth/sign-up' && method === 'GET') return { invited: api.invited };
    if (path === '/auth/sign-up') { if (api.invited && !body.invite) refuse(403, 'You need an invitation to make an account here.');
      const inv = body.invite && Object.values(spaces).flatMap((s) => s.invites.map((i) => ({ s, i }))).find((x) => x.i.token === body.invite);
      if (body.invite && !inv) refuse(404, 'This invitation does not work any more.'); if (users.some((u) => u.email === body.email.toLowerCase())) return { status: 'confirm_email' }; // somebody with an account gets no link, and nobody is told
      const u: Any = { id: id('u'), name: body.name, email: body.email.toLowerCase(), password: null, first: true, link: id('link'), invite: inv?.i.token }; users.push(u);
      return { status: 'confirm_email', link: `http://x/#/${inv ? 'join' : 'new-password'}/${u.link}` };
    }
    if (path === '/auth/reset') return {};
    if (path === '/auth/link' || path === '/auth/new-password') {
      const u = body.access_token === 'good' ? users[0] : users.find((x) => x.link && x.link === body.access_token) ?? refuse(400, 'This link has ended. Ask for a new one.');
      const s = body.join && u.invite && Object.values(spaces).find((x) => x.invites.some((i) => i.token === u.invite));
      if (path === '/auth/link') return { email: u.email, first: !!u.first, joins: s ? s.w.name : null };
      strong(); const inv = s && s.invites.find((i: Any) => i.token === u.invite);
      if (inv) { u.at = s.w.id; s.team.push({ ...member(id('m'), u.id, u.name, inv.role, ''), shoots: inv.shoots }); s.invites = s.invites.filter((x: Any) => x !== inv); s.version++; }
      else if (u.first && !body.join) { if (!body.studio) refuse(422, 'Enter the name of your business.'); u.name = body.name || u.name; u.at = id('s'); spaces[u.at] = space(u.at, { name: body.studio, ...(body.timezone && { timezone: body.timezone }) }, blank(), [member(id('m'), u.id, u.name, 'owner', '')]); }
      Object.assign(u, { password: body.password, first: false, link: '', invite: '' }); start(u); return { status: 'signed_in' };
    }
    const given = () => Object.values(spaces).find((x) => x.invites.some((i) => i.token === body.token)) ?? refuse(404, 'This invitation does not work any more.');
    if (path === '/invites/look') { const s = given(); return { studio: s.w.name, email: s.invites.find((i) => i.token === body.token)!.email }; }
    if (!user) return refuse(401, 'Sign in first.');
    // A studio that is being deleted is there only for its owners.
    const mine = () => Object.values(spaces).filter((s) => s.team.some((m) => m.user === user.id && (!s.w.deleted_on || m.role === 'owner')));
    if (path === '/invites/accept') { const s = given(), i = s.invites.find((x) => x.token === body.token)!; if (i.email !== user.email) refuse(403, 'This invitation is for another email address.'); s.team.push({ ...member(id('m'), user.id, user.name, i.role, ''), shoots: i.shoots }); s.invites = s.invites.filter((x) => x !== i); user.at = s.w.id; s.version++; }
    if (path === '/workspace/keep' && q?.headers['x-workspace'] !== user.at) return refuse(409, 'Another business is open now.', 'other_studio');
    if (path === '/workspace/keep') { const s = mine().find((x) => x.w.id === user.at), m = s?.team.find((y) => y.user === user.id); if (m?.role !== 'owner') return refuse(403, 'Only an owner can do this.'); delete s!.w.deleted_on; const w = s as Any; if (w.form?.was) { w.form.on = true; delete w.form.was; } if (w.calWas) { w.cal = w.calWas; delete w.calWas; } return route('GET', '/me', query, {}, user, cookie); }
    if (path === '/auth/sign-out') { for (const t of Object.keys(sessions)) if (sessions[t] === user.id) delete sessions[t]; cookie(''); return {}; }
    if (path === '/workspaces') { if (api.invited && !Object.values(spaces).some((x) => x.team.some((m) => m.user === user.id && m.role === 'owner'))) refuse(403, 'You need an invitation to start a business here.'); if (Object.values(spaces).filter((x) => x.team.some((m) => m.user === user.id && m.role === 'owner')).length >= 5) refuse(409, 'You already own 5 studios.'); user.at = id('s'); spaces[user.at] = space(user.at, { name: body.name, timezone: body.timezone }, blank(), [member(id('m'), user.id, user.name, 'owner', '')]); return route('GET', '/me', query, {}, user, cookie); }
    if (path === '/me/delete') {
      if (body.password !== user.password) refuse(400, 'The password is not right.');
      if (mine().some((x) => !x.w.deleted_on && x.team.filter((m) => m.role === 'owner' && m.user).every((m) => m.user === user.id))) refuse(409, 'Hand over or delete the business first. You are its only owner.');
      for (const x of mine()) { x.team = x.team.filter((m) => m.user !== user.id); x.version++; } users.splice(users.indexOf(user), 1); for (const t of Object.keys(sessions)) if (sessions[t] === user.id) delete sessions[t]; cookie(''); return {};
    }
    // Removed from the open studio: everything is refused until the page asks again who it is.
    if (user.at && path !== '/me' && !mine().some((x) => x.w.id === user.at)) return refuse(403, 'You can no longer open this studio.');
    if (path === '/me' && !mine().some((x) => x.w.id === user.at)) user.at = mine()[0]?.w.id ?? user.at;
    const s = mine().find((x) => x.w.id === user.at) ?? mine()[0]; if (!s) { const x = Object.values(spaces).find((y) => y.w.deleted_on && y.team.some((m) => m.user === user.id)); return x ? refuse(403, `${x.w.name} was deleted.`, 'studio_deleted', { name: x.w.name, deleted_on: x.w.deleted_on, owners: x.team.filter((m) => m.role === 'owner' && m.user).map((m) => m.name) }) : refuse(403, 'You are not in a business.', 'no_studio'); }
    const named = q?.headers['x-workspace'];
    if (path !== '/me' && path !== '/workspace/switch' && path !== '/invites/accept' && q && (named ? named !== s.w.id : method !== 'GET')) return refuse(409, 'Another business is open now.', 'other_studio');
    if (s.w.deleted_on && path !== '/me' && path !== '/workspace/switch') return refuse(403, 'This business is being deleted.', 'closing');
    const me = s.team.find((m) => m.user === user.id)!, owner = () => { if (me.role !== 'owner') refuse(403, 'Only an owner can do this.'); }, runs = api.operators.includes(user.id), operator = () => { owner(); if (!runs) refuse(404, 'Not found.'); }, who = () => ({ offer: s.offers?.[me.id] ?? null, ...(runs && { operator: true }), user: { id: user.id, name: user.name, email: user.email }, workspace: { ...s.w, plan: undefined, role: me.role }, workspaces: mine().map((x) => ({ id: x.w.id, name: x.w.name, deleted_on: x.w.deleted_on ?? null, role: x.team.find((m) => m.user === user.id)!.role })) });
    const real = (x: string) => (x === 'you' ? me.id : x), searches = () => ({ runs: s.runs, credits: { left: PLAN.credits_a_month - s.spent - (s.runs.some((r) => !r.finished_at) ? MOST : 0), most: PLAN.credits_a_month, held: s.runs.some((r) => !r.finished_at) ? MOST : 0 }, leads: { week: 2, week_most: PLAN.leads_a_week, month: 6, month_most: PLAN.leads_a_month }, saved: s.saved, paused: api.paused || null }), weighed = ({ score: _s, run: _r, opened: _o, category: _c, ...l }: Any) => { const o = worthOf(l, s.state), { score = 0, ...rest } = (o ?? {}) as Any; return { ...l, opportunity: o && rest, match: score >= 70 ? 'strong' : score >= 50 ? 'fair' : 'weak' }; }, best = (all: Any[]) => all.map((l) => [l, worthOf(l, s.state)?.score ?? l.score / 100] as const).sort((x, y) => y[1] - x[1]).map(([l]) => l), shown = (l: Any) => { const { their_words: _t, facts: _f, ...x } = weighed(l); return x; };
    if (path === '/lead-key' || path === '/form/alerts') operator(); if (path === '/form/alerts') return [];
    { const x = inside(s, me, method, path, body, api.now) ?? mail(s, me, method, path, body, api.now) ?? notices(s, me, method, path, body) ?? setup(s, me, method, path, body) ?? files(s, me, user, method, path, body, api.now, (kind, what) => write(s, me, kind, what)); if (x !== undefined) return x; }
    const [, a, b] = path.split('/');
    switch (`${method} /${a}${b ? '/:id' : ''}`) {
      case 'GET /me': case 'POST /invites/:id': return who();
      case 'POST /workspace/:id': if (!mine().some((x) => x.w.id === body.id)) refuse(404, 'This studio is not yours.'); user.at = body.id; return route('GET', '/me', query, {}, user, cookie);
      // A person's own calendar. Nothing is fetched here: any https link gives the same busy times.
      case 'GET /own-calendar': return diaries[user.id] ?? { can_connect: true, on: false, read_at: null, problem: null, partly: false, busy: [] };
      case 'PUT /own-calendar': { const no = 'This link could not be read. Check that it is the private link to your calendar, in iCal format.'; if (!/^(https|webcal):\/\/\S+\.\S+/i.test(String(body.link ?? '').trim())) refuse(422, no, undefined, { errors: { link: no } }); return (diaries[user.id] = { can_connect: true, on: true, read_at: new Date().toISOString(), problem: null, partly: false, busy: [['2026-12-15T09:00', '2026-12-15T10:30'], ['2026-12-17T13:00', '2026-12-17T14:00'], ['2026-12-17T16:30', '2026-12-18T00:00'], ['2026-12-19T00:00', '2026-12-20T00:00'], ['2026-12-27T10:00', '2026-12-27T12:00']] }); }
      case 'DELETE /own-calendar': delete diaries[user.id]; return {};
      case 'GET /activity/:id': case 'GET /activity': { const app = b === 'app'; if (!app) operator(); const m = query.get('member'), k = query.get('kind'), all = s.log.filter((x) => (app ? x.member_id === null : (!m || x.member_id === real(m)) && (!k || x.kind === k))), from = query.get('before') ? all.findIndex((x) => x.id === query.get('before')) + 1 : 0, page = all.slice(from, from + 50), named = (i: string) => { const p = s.state.contacts.find((x) => x.id === i), e = s.state.events.find((x) => x.id === i), a = s.state.archive.find((x) => x.id === i); return p ? p.name : e ? s.state.contacts.find((x) => x.id === e.contactId)?.name ?? e.headline ?? 'Name not known' : a?.name ?? 'a deleted customer'; }; return { entries: page.map(({ member_id: _m, subject_id, id, at, what, ...x }) => ({ id, at, what, ...(!app && { ...x, reason: x.reason ?? null }), subject: subject_id ? { id: subject_id, name: named(subject_id) } : null })), more: all.length > from + 50 }; }
      case 'PUT /workspace': owner(); write(s, me, 'settings', `changed ${Object.keys(body).map((x) => x.replaceAll('_', ' ')).join(', ')}`); if (['services', 'service_areas', 'portfolio_url'].some((k) => k in body && JSON.stringify(body[k] ?? null) !== JSON.stringify(s.w[k] ?? null))) s.w.search_changed_at = new Date().toISOString(); Object.assign(s.w, body); s.version++; return who().workspace;
      case 'GET /team': return { members: view(s, me).team, invites: s.invites.map(({ token: _, shoots: _s, name: _n, ...i }) => i) };
      case 'POST /team': owner(); s.team.push(member(id('m'), null, body.name, 'member', body.role_title)); s.version++; return {};
      case 'PATCH /team/:id': { owner(); const m = s.team.find((x) => x.id === real(b))!, { role, ...rest } = body; if (role === 'owner' && m.role !== 'owner') (s.offers ??= {})[m.id] = id('o'); else if (role) { m.role = role; delete s.offers?.[m.id]; } Object.assign(m, rest); s.version++; return {}; }
      case 'POST /offers/:id': { if (!b || s.offers?.[me.id] !== b) refuse(404, 'This is no longer offered.'); delete s.offers![me.id]; if (path.endsWith('/accept')) me.role = 'owner'; s.version++; return who(); }
      case 'DELETE /team/:id': { owner(); const m = real(b); s.team = s.team.filter((x) => x.id !== m); const shoots = s.state.events.filter((e) => e.stage === 'booked' && s.state.bookings[e.id]?.by === m).map((e) => ({ event_id: e.id, name: s.state.contacts.find((c) => c.id === e.contactId)!.name, day: e.day })); for (const e of s.state.events) if (s.state.looksAfter[e.id] === m && e.stage !== 'booked') { e.owner = null; delete s.state.looksAfter[e.id]; } s.version++; return { shoots }; }
      case 'POST /invites': { owner(); write(s, me, 'team', 'invited a person'); const token = id('token'); api.lastInvite = token; s.invites = s.invites.filter((x) => x.email !== body.email.toLowerCase()); const i = { id: id('i'), token, email: body.email.toLowerCase(), role: body.role, name: body.name, shoots: body.shoots, expires_at: '2026-12-21T15:00:00Z' }; s.invites.push(i); return { link: `http://127.0.0.1:5190/#/invite/${token}`, expires_at: i.expires_at }; }
      case 'DELETE /invites/:id': owner(); s.invites = s.invites.filter((i) => i.id !== b); return {};
      case 'GET /platform': operator(); return { studios: Object.values(spaces).map((x) => ({ name: x.w.name, problems: [], costs: { searches_usd: x.spent / 1000, assistant_usd: 0.08 } })), used: { searches_usd: 0.62, assistant_usd: 0.24 }, limits: { searches_usd: 30, assistant_usd: 30 } };
      case 'GET /connections': operator(); return [{ name: 'Claude', connected: true }, { name: 'Lead search', connected: true }];
      case 'GET /state': return Number(query.get('since')) === s.version && (query.get('on') ?? api.now.slice(0, 10)) === api.now.slice(0, 10) ? null : view(s, me);
      case 'POST /commands': return command(s, me, body.command, body.seen);
      case 'GET /leads': return best(s.leads).map(shown);
      case 'GET /leads/:id': { const l = s.leads.find((x) => x.id === b); return l ? { ...weighed(l), form_link: formOf(s).on ? `${shown(formOf(s)).link}?l=${l.id}` : null, mail: { from: 'studio@example.com', test: true, footer: `\n\n--\n${s.w.name}\n1 Test Street, Test City\nReply “stop” and we will not write to you again.` } } : refuse(404, 'Not found.'); }
      case 'GET /searches': return searches();
      case 'GET /searches/:id': { const r = s.runs.find((x) => x.run_id === b); return r ? { ...r, leads: best(s.leads.filter((l) => l.run === b)).map(shown) } : refuse(404, 'Not found.'); }
      case 'POST /searches': { if (api.paused) refuse(402, api.paused);
        if (s.runs.some((r) => !r.finished_at)) refuse(409, 'A search is already running. Wait until it is done.'); if (s.spent + MOST > PLAN.credits_a_month) refuse(402, 'The credits of this month are used up.');
        const r: Any = { run_id: id('r'), status: 'running', errors: [], partial: false, progress: { stage: 'searching', percent: 30 }, created_at: new Date().toISOString(), finished_at: null, search: body, credits: null, new_leads: 0 }; s.runs.unshift(r);
        const add = (name: string, x: Any) => { s.leads.push(lead(id('f'), name, { run: r.run_id, created_at: new Date().toISOString(), ...x })); };
        setTimeout(() => add('Garden party in June', { score: 9, good_new: true, intent: 'asked', asked_in: 'post', ...worth(93, 'stated', 1800, 1800, 'They asked an hour ago and name a price.') }), 1500).unref();
        setTimeout(() => { add('Willow House', { score: 8, email: 'willow@example.com' }); Object.assign(r, { status: 'completed', finished_at: new Date().toISOString(), credits: 440, new_leads: 2 }); r.progress = { stage: 'done', percent: 100 }; s.spent += 440; }, 9000).unref(); return { run_id: r.run_id };
      }
      case 'POST /customers/:id': if (path.endsWith('/opened')) return {};
        return refuse(404, 'Not found.');
      case 'POST /leads/:id': if (path.endsWith('/opened')) { const l = s.leads.find((x) => x.id === b); if (l) l.good_new = false; return {}; }
        { const l = s.leads.find((x) => x.id === b); if (!l) return refuse(404, 'This lead is no longer here.');
          if (path.endsWith('/delete')) { owner(); if (l.status === 'taken') refuse(409, 'This lead is an enquiry now. Delete the customer instead.'); s.leads = s.leads.filter((x) => x !== l); return { removed: 1 }; }
          if (path.endsWith('/contact')) { const f = (k: string) => (body[k] ? (body.words.includes(body[k]) ? 'post' : 'hand') : undefined); Object.assign(l, { email: body.email || null, phone: body.phone || null, ...(body.profile !== null && { social_url: body.profile || null, has_profile: !!body.profile }), contact: { name: body.name || null, from: { name: f('name'), email: f('email'), phone: f('phone'), profile: f('profile') } }, ...(body.words && { their_words: body.words }) }); return {}; }
          if (path.endsWith('/draft')) { if (l.blocked) refuse(409, 'Do not contact: this person is on your list.'); if (body.text) return { text: `${body.text.trim()} (put better)` }; if (!l.draft || body.again) l.draft = `Hi ${l.contact?.name?.split(' ')[0] ?? 'there'}, I saw what you wrote about ${l.matched_service ?? 'your plans'}. My rate is [your rate]. (practice draft ${(l.drafts = (l.drafts ?? 0) + 1)})`; return { text: l.draft }; }
          if (path.endsWith('/message/settle')) { Object.assign(l, body.sent ? { outreach_state: 'sent' } : { outreach_state: null, outreach: null }); return {}; }
          if (path.endsWith('/message')) { if (l.blocked) refuse(409, 'Do not contact: this person is on your list. Nothing was sent.'); if (l.outreach_state) refuse(409, 'A message to this person is already on record. Nothing was sent.', 'written'); const mail = body.channel === 'email'; Object.assign(l, { outreach_state: 'sent', outreach: { channel: body.channel, to: mail ? body.to : null, from: mail ? 'studio@example.com' : null, subject: mail ? body.subject : null, text: body.text, by: me.name, at: api.now, test: mail } }); return { state: 'sent' }; } } break;
      case 'POST /saved-searches': owner(); s.saved.push({ id: id('w'), search: body.search, every: body.every, next_at: null, credits: 0 }); return {};
      case 'PATCH /saved-searches/:id': owner(); Object.assign(s.saved.find((x) => x.id === b)!, { every: body.every, next_at: body.every === 'off' ? null : '2026-12-15T12:00:00Z' }); return {};
      case 'DELETE /saved-searches/:id': owner(); s.saved = s.saved.filter((x) => x.id !== b); return {};
      case 'GET /conversation': return { messages: s.talk[user.id] ?? [] };
      case 'DELETE /conversation': s.talk[user.id] = []; return {};
      case 'POST /chat': {
        const t = (s.talk[user.id] ??= []), text: string = body.messages.at(-1).text, at = new Date().toISOString(), search = /find|search/i.test(text) ? { ...ask, places: [{ kind: 'city', name: 'Oakville, ON', radius_miles: 25 }] } : null, open = body.record_id ? [body.record_id] : s.state.events.slice(0, 1).map((e) => e.id), draft = /draft|write/i.test(text) ? 'Hello, I photograph events near you. Could I send you some pictures?' : null, draft_for = draft && s.leads.some((l: Any) => l.id === body.record_id) ? body.record_id : null, leads = /lead/i.test(text) ? s.leads.slice(0, 2).map(shown) : [];
        // Practice words for each action: "answered e2", "payment e6 1200".
        const [, kind, on, rest = ''] = /^(answered|replied|remind|note|done|step|payment|close) (e\d+) ?(.*)$/.exec(text) ?? [], actions = kind ? [{ id: id('do'), kind, record_id: on, text: kind === 'payment' ? '' : rest, happened_on: null, remind_on: null, own: false, amount: kind === 'payment' ? rest : '', how: '', ...(kind === 'step' && { step_id: rest }) }] : [];
        t.push(...body.messages.map((m: Any) => ({ id: id('q'), at, ...m })), { id: id('q'), at, role: 'assistant', text: 'This is a practice answer.', show: leads.map((l) => l.id), open, search, draft, draft_for, actions }); return { reply: 'This is a practice answer.', leads, open, search, draft, draft_for, actions };
      }
    }
    return refuse(404, 'Not found.');
  }
  const read = (q: IncomingMessage) => new Promise<Buffer>((ok) => { const x: Buffer[] = []; q.on('data', (d) => x.push(d)); q.on('end', () => ok(Buffer.concat(x))); });
  const server = createServer(async (q, r) => {
    const url = new URL(q.url!, 'http://x'), bytes = await read(q), list = q.headers['content-type'] === 'application/octet-stream', raw = list ? '' : bytes.toString(), path = url.pathname, method = q.method!, token = /crm=([^;]+)/.exec(q.headers.cookie ?? '')?.[1] ?? '', user = users.find((u) => u.id === sessions[token]) ?? null;
    if (path.startsWith('/leads/export')) { r.writeHead(200, { 'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename="leads.csv"' }).end('Name\n'); return; }
    // Only here, for testing: make the server slow or lose answers, and see what was sent.
    if (path === '/practice') { const p = raw ? JSON.parse(raw) : {}, { note, clear, ...how } = p; Object.assign(api, how); if (note) Object.assign(api.spaces.s1.saved[0], { note }); if (clear) api.requests.length = 0; r.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(api.requests.filter((x) => x.method !== 'GET').map((x) => x.body.command?.type ?? `${x.method} ${x.path}`))); return; }
    const body = list ? { raw: bytes } : raw ? JSON.parse(raw) : {}; api.requests.push({ method, path, body });
    const send = (status: number, x?: unknown) => { r.writeHead(status, { 'Content-Type': 'application/json' }); r.end(x === undefined ? '' : JSON.stringify(x)); };
    if (api.slow) await new Promise((f) => setTimeout(f, api.slow));
    if (api.down === 'before') { q.socket.destroy(); return; }
    if (method !== 'GET' && !path.startsWith('/public/') && q.headers['x-crm'] !== '1') return send(403, { detail: 'This request did not come from the app.' });
    try { const x = await route(method, path, url.searchParams, body, user, (v) => r.setHeader('Set-Cookie', `crm=${v}; Path=/; HttpOnly; SameSite=Lax${v ? '' : '; Max-Age=0'}`), q); if (api.down === 'after') { q.socket.destroy(); return; } if (x === null) { r.writeHead(204).end(); return; } if (x?.file) { r.writeHead(200, { 'Content-Type': x.type ?? 'text/calendar; charset=utf-8', 'Cache-Control': 'private, no-store' }).end(x.file); return; } send(200, x); }
    catch (e: any) { if (e.status) send(e.status, { detail: e.detail, code: e.code, ...e.more }); else { console.error(e); send(500, { detail: 'Internal Server Error' }); } }
  });
  return { ...api, api, server, add: addDays };
}
/** Ids of people are kept in two places: who looks after an enquiry, and who photographs a booking. */
function swap(s: Studio, from: string, to: string, name = ''): Studio {
  const x = structuredClone(s), f = (v: string) => (v === from ? to : v);
  for (const k of Object.keys(x.looksAfter)) x.looksAfter[k] = f(x.looksAfter[k]);
  for (const b of Object.values(x.bookings)) if (b.by || from === 'you') b.by = f(b.by ?? 'you');
  if (name) for (const t of Object.values(x.threads)) for (const m of t) if (m.by === 'you') m.by = name; // a line keeps the name
  return x;
}
if (process.argv[1]?.endsWith('fake-api.ts')) { const { server, api } = makeApi(process.env.NOW ? { now: process.env.NOW } : {}), many = Number(process.env.LEADS ?? 0);
  // LEADS=1000 fills the first studio, to see how long lists behave.
  for (let i = 0; i < many; i++) api.spaces.s1.leads.push(lead(`many${i}`, `Business ${i + 1}`, worth((i * 37) % 60, 'unknown', null, null, 'Holds events near you.')));
  const port = Number(process.env.PORT ?? 5198); server.listen(port, '127.0.0.1', () => console.log(`Practice server on http://127.0.0.1:${port}`)); }
