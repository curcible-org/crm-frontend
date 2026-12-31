// The business's mailbox, phone alerts and problems on the practice server. The real rules are in Python, app/mailbox.py. Nothing is ever sent.
import { addDays, type Channel } from '../src/core/model.ts';

type Any = Record<string, any>;
const refuse = (status: number, detail: string, more: Any = {}): never => { throw { status, detail, code: more.code, more }; };
const STEPS = [{ days: 3, text: 'Hello {first name},\n\nDo you have any questions about your {event}?\n\n{my name}, {studio}' }, { days: 7, text: 'Hello {first name},\n\nThis is my last email about your {event}.\n\n{my name}, {studio}' }];
const FILL = ['first name', 'event', 'studio', 'my name'];
const FILL_CONFIRM = ['first name', 'studio', 'reference'], CONFIRM = 'Hello {first name},\n\nThank you for writing to {studio}. Your message has arrived, and we will answer you ourselves soon. Your reference is {reference}.\n\nIf you did not write to us, you can ignore this email.\n\n{studio}';
const boxOf = (s: Any): Any => (s.box ??= { connected: false, address: null, postal: null, last_read_at: null, error: null, paused: false, paused_by: null, paused_at: null, follow_on: false, steps: STEPS, confirm_on: false, confirm: CONFIRM, confirm_fill: FILL_CONFIRM, draft_on: false });
const shown = (b: Any) => ({ can_connect: true, fill: FILL, servers: [], ...b });

/** Undefined: not one of these. */
export function mail(s: Any, me: Any, method: string, path: string, body: Any, now: string): any {
  const b = boxOf(s), owner = () => { if (me.role !== 'owner') refuse(403, 'Only an owner can do this.'); };
  if (path === '/mailbox') {
    if (method === 'GET') return shown(b); owner();
    if (method === 'DELETE') return shown(Object.assign(b, { connected: false, follow_on: false, confirm_on: false, error: null }));
    if (body.password === 'wrong') refuse(422, 'The mailbox refused the user name or password.', { errors: { form: 'The mailbox refused the user name or password.' } });
    return shown(Object.assign(b, { connected: true, address: body.address, postal: body.postal, error: null, servers: [...new Set([body.imap_host, body.smtp_host])] }));
  }
  if (path === '/mailbox/pause') { if (!body.on) owner(); return shown(Object.assign(b, { paused: body.on, paused_by: body.on ? me.name : null, paused_at: body.on ? new Date().toISOString() : null })); }
  if (path === '/mailbox/follow-ups') {
    owner(); const errors: Any = {}; if (body.steps[0].days >= body.steps[1].days) errors.days = 'The second one has to come after the first one.'; if (body.on && !b.connected) errors.form = 'Connect a mailbox first.';
    body.steps.forEach((x: Any, i: number) => { const bad = [...x.text.matchAll(/\{([^{}]*)\}/g)].find((m) => !FILL.includes(m[1].trim().toLowerCase())); if (!x.text.trim()) errors[`text${i}`] = 'Write the message.'; else if (bad) errors[`text${i}`] = `${bad[0]} is not something we can fill in.`; });
    if (Object.keys(errors).length) refuse(422, '', { errors }); return shown(Object.assign(b, { follow_on: body.on, steps: body.steps }));
  }
  if (path === '/mailbox/drafts') { owner(); return shown(Object.assign(b, { draft_on: !!body.on })); }
  if (path === '/mailbox/confirmation') {
    owner(); const bad = [...body.text.matchAll(/\{([^{}]*)\}/g)].find((m) => !FILL_CONFIRM.includes(m[1].trim().toLowerCase()));
    if (bad) refuse(422, '', { errors: { text: `${bad[0]} is not something we can fill in.` } }); if (body.on && !b.connected) refuse(422, '', { errors: { form: 'Connect a mailbox first.' } }); return shown(Object.assign(b, { confirm_on: body.on, confirm: body.text }));
  }
  if (path === '/setup') { owner(); const f = s.form, step = (id: string, where: string, done: any, needed = true) => ({ id, where, done: !!done, needed }); return [step('details', 'studio', s.w.services?.length && s.w.service_areas?.length), step('mailbox', 'email', b.connected), step('form', 'website', f?.on), step('confirm', 'email', b.confirm_on, false), step('alerts', 'alerts', false, false), step('test', 'website', f?.last_enquiry_at)]; }
  if (path === '/lead-key') { owner(); const at = new Date().toISOString(), k = (s.key ??= { made_at: null, last_at: null }); if (method !== 'GET') k.made_at = method === 'POST' ? at : null; return { ...k, address: 'https://crm.example/api/leads/in', ...(method === 'POST' && { key: `practice-${Math.random().toString(36).slice(2)}` }) }; }
  if (path === '/push' || path === '/push/off') return { key: null, devices: 0 };
  if (path === '/system') { owner(); return { problems: b.paused ? [{ what: 'Sending is paused', detail: `By ${b.paused_by}. Nothing goes out`, where: 'mailbox', at: b.paused_at }] : [], costs: { searches_usd: s.spent, assistant_usd: 0.04 }, allowance_usd: s.w.allowance_usd, operator: false }; }
  const m = /^\/records\/([^/]+)\/(email|draft|follow-ups\/stop)(?:\/([^/]+)\/settle)?$/.exec(path); if (!m) return undefined;
  const st = s.state, id = decodeURIComponent(m[1]), e = st.events.find((x: Any) => x.id === id) ?? refuse(404, 'This record is no longer here.'), all: Any[] = ((st.mails ??= {})[id] ??= []), talk = (st.threads[id] ??= []);
  const end = talk.some((x: Any) => x.from === 'customer' && x.channel !== 'public') ? '' : `\n\n--\n${s.w.name}\n${b.postal}\nReply “stop” and we will not write to you again.`;
  if (m[2] === 'draft' && method === 'DELETE') { delete st.drafts?.[id]; s.version++; return {}; }
  if (m[2] === 'draft') return { text: `Hello ${st.contacts.find((c: Any) => c.id === e.contactId)?.name.split(' ')[0] ?? 'there'},\n\nThank you for your message. We will check it and write to you again.` };
  if (m[2] === 'follow-ups/stop') { for (const x of all) x.follow = false; return {}; }
  const finish = (x: Any) => {
    x.state = 'sent'; for (const t of st.tasks) if (t.eventId === id && t.state === 'open' && t.purpose !== 'internal') t.state = 'done';
    if (!['quoted', 'booked'].includes(e.stage)) e.stage = 'contacted'; if (x.next.on) st.tasks.push({ id: `t${x.id}`, eventId: id, purpose: 'check-back', state: 'open', due: `${x.next.on}T23:59`, timed: false, why: 'Check whether they replied' });
    e.waitingOn = x.next.on ? 'Waiting for the customer to reply' : `No reminder: ${x.next.none}`; talk.push({ at: now, from: 'studio', channel: 'email' as Channel, text: x.text, by: me.name }); st.history.push({ id: `h${x.id}`, subjectId: id, at: now, by: me.name, text: 'Email sent. Sent from the app' }); delete x.text; s.version++; s.touched[id] = s.version;
  };
  if (m[3]) { const x = all.find((y) => y.id === m[3])!; if (body.sent) finish(x); else all.splice(all.indexOf(x), 1); return {}; }
  if (method === 'GET') return { from: b.connected ? b.address : null, test: true, paused: b.paused, ending: b.connected ? end : '', subject: all.at(-1)?.subject ? `Re: ${all.at(-1)!.subject.replace(/^Re: /, '')}` : '', follow: b.follow_on && b.steps.map((x: Any) => x.days), following: !!all.at(-1)?.follow && all.at(-1)!.state === 'sent', mails: all };
  const was = all.find((x) => x.key === body.key); if (was) return { state: was.state };
  if (b.paused) refuse(409, 'Sending is paused. An owner can start it again in Settings. Nothing was sent.', { code: 'paused' });
  if (st.restrictions.some((r: Any) => r.address === e.address)) refuse(409, 'Do not contact: they are on your list. Nothing was sent.'); if (body.to !== e.address || !body.text.endsWith(end.trim())) refuse(409, 'The message changed. Look at it again before you approve.');
  if (body.next.on !== undefined && !(body.next.on > now.slice(0, 10) && body.next.on < addDays(now.slice(0, 10), 730))) refuse(422, '', { errors: { next: 'Choose a day after today.' } });
  const x: Any = { id: Math.random().toString(36).slice(2), key: body.key, at: now, by: me.name, to: body.to, subject: body.subject, text: body.text, follow: body.follow, next: body.next, state: 'unknown' }; all.push(x);
  if (body.subject !== 'lost') finish(x); return { state: x.state }; // the subject “lost” shows what happens when the mail server does not answer clearly
}
