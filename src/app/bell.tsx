// The bell: what happened that this person should know of. The server decides who hears what (app/notify in the backend).
import { useEffect, useRef, useState } from 'react';
import { Bell as BellIcon, CalendarCheck, ChartNoAxesColumn, Clock, Mail, MailWarning, ReceiptText, Search, SlidersHorizontal, TriangleAlert, UserCheck, UserPlus, X, type LucideIcon } from 'lucide-react';
import { get, post, put, said } from './api.ts';
import { useStore } from './store.tsx';
import { ago, split, type Notice } from './notices.ts';

const EVERY = 30_000;
const LOOK: Record<string, [LucideIcon, string?]> = { enquiry: [UserPlus], reply: [Mail], leads: [Search], search: [TriangleAlert, 'care'], due: [Clock], tomorrow: [CalendarCheck], late: [ReceiptText, 'late'], given: [UserCheck], mail: [MailWarning, 'late'], mailbox: [MailWarning, 'late'], budget: [ChartNoAxesColumn, 'care'] };

export function Bell() {
  const { href } = useStore(), box = useRef<HTMLDivElement>(null), [open, setOpen] = useState(false), [unread, setUnread] = useState(0), [items, setItems] = useState<Notice[] | null>(null), [failed, setFailed] = useState(false);
  const load = () => { setFailed(false); get<{ items: Notice[]; unread: number }>('/notifications').then((x) => { setItems(x.items); setUnread(x.unread); }, () => setFailed(true)); };
  useEffect(() => {
    const look = () => { if (!document.hidden) get<{ unread: number }>('/notifications/count').then((x) => setUnread(x.unread), () => undefined); };
    look(); const t = setInterval(look, EVERY); document.addEventListener('visibilitychange', look);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', look); };
  }, []);
  // Something new came in: the open list shows it too.
  useEffect(() => { if (open) load(); }, [open, unread]);
  const shut = () => { setOpen(false); box.current?.querySelector<HTMLElement>('.bellbtn')?.focus(); };
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }, key = (e: KeyboardEvent) => { if (e.key === 'Escape') shut(); }, gone = () => setOpen(false);
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', key); addEventListener('hashchange', gone);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', key); removeEventListener('hashchange', gone); };
  }, [open]);
  const read = (id?: string) => { setItems((l) => l && l.map((x) => (!id || x.id === id ? { ...x, read: true } : x))); post<{ unread: number }>('/notifications/read', id ? { id } : {}).then((x) => setUnread(x.unread), () => undefined); };
  const row = (n: Notice) => { const [I, tone] = LOOK[n.kind] ?? [BellIcon]; return <li key={n.id}><a className={`noterow ${n.read ? '' : 'new'} ${tone ?? ''}`} href={`#/${n.page}`} onClick={() => { if (!n.read) read(n.id); setOpen(false); }}><span className="notepic"><I aria-hidden className="i" /></span><span className="notetxt"><b>{!n.read && <span className="sr">New: </span>}{n.title}</b>{n.detail && <small>{n.detail}</small>}</span><time dateTime={n.at}>{ago(n.at)}</time></a></li>; };
  return <div ref={box} className={`bell ${open ? 'open' : ''}`}>
    <button className="btn icon bellbtn" aria-expanded={open} aria-label={`Notifications${unread ? `, ${unread} new` : ''}`} onClick={() => setOpen(!open)}><BellIcon aria-hidden className="i" />{unread > 0 && <span className="belln" aria-hidden>{unread > 99 ? '99+' : unread}</span>}</button>
    {open && <section className="bellbox" aria-label="Notifications">
      <header><h2>Notifications</h2>{unread > 0 && <button className="btn small quiet" onClick={() => read()}>Mark all read</button>}<button className="btn icon small bellshut" aria-label="Close notifications" onClick={shut}><X aria-hidden className="i" /></button></header>
      <div className="belllist">{items ? items.length ? split(items).map(([name, list]) => <div key={name}><h3>{name}</h3><ul>{list.map(row)}</ul></div>) : <p className="bellnone">Nothing yet</p> : failed ? <p className="bellnone">Could not read this. <button className="link" onClick={load}>Try again</button></p> : <div className="reading noteload" role="status"><span className="sr">Reading your notifications</span>{[0, 1, 2, 3, 4].map((i) => <div key={i}><i /><span><i /><i /></span></div>)}</div>}</div>
      <footer><a className="btn quiet" href={href('settings', 'alerts')} onClick={() => setOpen(false)}><SlidersHorizontal aria-hidden className="i" />Choose what you get</a></footer>
    </section>}
  </div>;
}

interface Choice { kind: string; label: string; app: boolean | null; email: boolean | null }
/** One row for each kind, with a switch for the app and one for email. */
export function NoticeChoices() {
  const { say } = useStore(), [list, setList] = useState<Choice[] | null>(null), [failed, setFailed] = useState(false), [busy, setBusy] = useState(false);
  const load = () => { setFailed(false); get<Choice[]>('/notifications/choices').then(setList, () => setFailed(true)); };
  useEffect(load, []);
  if (!list) return failed ? <p>Could not read this. <button className="link" onClick={load}>Try again</button></p> : <div className="reading" role="status"><span className="sr">Reading your notifications</span><i /><i /><i /><i /></div>;
  const set = async (c: Choice, way: 'app' | 'email') => { setBusy(true); try { setList(await put<Choice[]>('/notifications/choices', { way, kind: c.kind, on: !c[way] })); } catch (e) { say(said(e), true); } finally { setBusy(false); } };
  const cell = (c: Choice, way: 'app' | 'email') => <td>{c[way] !== null && <button className="switch" aria-pressed={c[way]!} aria-label={`${c.label}, ${way === 'app' ? 'in the app' : 'by email'}`} disabled={busy} onClick={() => void set(c, way)} />}</td>;
  return <table className="choices"><thead><tr><th scope="col"><span className="sr">Notification</span></th><th scope="col">App</th><th scope="col">Email</th></tr></thead>
    <tbody>{list.map((c) => <tr key={c.kind}><th scope="row">{c.label}</th>{cell(c, 'app')}{cell(c, 'email')}</tr>)}<tr><th scope="row">Password changed</th><td /><td><small>Always</small></td></tr></tbody></table>;
}
