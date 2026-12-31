// The bell on the practice server. The real rules are in Python, app/notify.
type Any = Record<string, any>;
const KINDS: [string, string, boolean, boolean, boolean?][] = [['enquiry', 'New enquiry', true, true], ['reply', 'Customer replied', true, false], ['leads', 'New leads found', true, true], ['search', 'Search did not work', true, false], ['due', 'Follow-ups due', true, false], ['tomorrow', 'Booking tomorrow', true, false], ['late', 'Payment late', true, false], ['given', 'Customer given to you', true, false], ['mail', 'Email not sent', true, false], ['mailbox', 'Mailbox stopped', true, true, true], ['budget', 'Search budget', true, true, true], ['morning', 'Morning summary', false, true], ['joined', 'New team member', false, true, true]];
const first = (s: Any): Any[] => { const e = s.state.events[0], at = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString(); return e ? [
  { id: 'n1', kind: 'enquiry', title: 'New enquiry', detail: 'Reference A1', page: `record/${e.id}`, at: at(0.1), read: false }, { id: 'n2', kind: 'late', title: 'Payment is late', detail: 'CAD 400', page: `record/${e.id}`, at: at(2), read: false }, { id: 'n3', kind: 'leads', title: '6 new leads', detail: 'Wedding in Toronto', page: 'finder', at: at(50), read: true }] : []; };

/** Undefined: not one of these. */
export function notices(s: Any, me: Any, method: string, path: string, body: Any): any {
  if (!path.startsWith('/notifications')) return undefined;
  const all: Any[] = ((s.told ??= {})[me.id] ??= first(s)), off: string[] = ((s.off ??= {})[me.id] ??= []), unread = () => all.filter((x) => !x.read).length;
  if (path === '/notifications') return { items: all, unread: unread() };
  if (path === '/notifications/count') return { unread: unread() };
  if (path === '/notifications/read') { for (const x of all) if (!body.id || x.id === body.id) x.read = true; return { unread: unread() }; }
  if (path !== '/notifications/choices') return undefined;
  if (method === 'PUT') { const key = `${body.way} ${body.kind}`; s.off[me.id] = off.filter((x) => x !== key).concat(body.on ? [] : [key]); }
  return KINDS.filter((k) => me.role === 'owner' || !k[4]).map(([kind, label, app, email]) => ({ kind, label, app: app ? !s.off[me.id].includes(`app ${kind}`) : null, email: email ? !s.off[me.id].includes(`email ${kind}`) : null }));
}
