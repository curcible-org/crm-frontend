import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Bell, Camera, CalendarDays, ChartNoAxesColumn, Inbox as InboxIcon, Menu as MenuIcon, Plus, Search, Settings as SettingsIcon, LogOut, SquareKanban, Sun, Telescope, Users, X, type LucideIcon } from 'lucide-react';
import { ChatPanel } from './app/ChatPanel.tsx';
import { Forms } from './app/forms.tsx';
import { Failsafe, Seal, Toast, todayCount } from './app/parts.tsx';
import { loadMe, signOut, spaceOf, switchTo, useMe, useSession } from './app/session.ts';
import { said } from './app/api.ts';
import { StoreProvider, focusOn, useStore, type Route } from './app/store.tsx';
import { inbox } from './core/crm.ts';
import { Bookings } from './pages/Bookings.tsx';
import { Calendar } from './pages/Calendar.tsx';
import { Finder } from './pages/Finder.tsx';
import { FollowUps } from './pages/FollowUps.tsx';
import { Inbox } from './pages/Inbox.tsx';
import { Leads } from './pages/Leads.tsx';
import { Pipeline } from './pages/Pipeline.tsx';
import { Record as CustomerRecord } from './pages/Record.tsx';
import { GATES, Gate, Invite } from './pages/Gate.tsx';
import { Reports } from './pages/Reports.tsx';
import { Settings } from './pages/Settings.tsx';
import { Today } from './pages/Today.tsx';
import './app/app.css';

// Three groups: people to answer, days to fill, and looking further.
const NAV: [string, string, LucideIcon][][] = [
  [['today', 'Today', Sun], ['inbox', 'Inbox', InboxIcon], ['followups', 'Follow-ups', Bell], ['leads', 'Leads', Users]],
  [['pipeline', 'Pipeline', SquareKanban], ['calendar', 'Calendar', CalendarDays], ['bookings', 'Bookings', Camera]],
  [['finder', 'Lead Finder', Telescope], ['reports', 'Reports', ChartNoAxesColumn], ['settings', 'Settings', SettingsIcon]],
];
const PAGES: Record<string, () => ReactNode> = { today: Today, inbox: Inbox, followups: FollowUps, leads: Leads, record: CustomerRecord, pipeline: Pipeline, calendar: Calendar, bookings: Bookings, finder: Finder, reports: Reports, settings: Settings };
const TITLES: Record<string, string> = { record: 'Customer record', ...Object.fromEntries(NAV.flat().map(([id, label]) => [id, label])) };

function App() {
  const { route, href, state, open, load, go, kept } = useStore(), [menu, setMenu] = useState(false), main = useRef<HTMLElement>(null), Page = PAGES[route.page], me = useMe();
  // A record belongs to the page it was opened from, in the menu and in its way back.
  if (route.page !== 'record') kept.set('from', route.page);
  const here = route.page === 'record' ? (kept.get('from') as string) ?? 'today' : route.page;
  const counts: Record<string, number> = load === 'ready' ? { today: todayCount(state), inbox: inbox(state).filter((t) => t.needs).length + state.strays.length } : {};
  const find = () => { setMenu(false); go('leads'); focusOn('.find input'); };
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!document.querySelector('dialog[open]')) find(); } if (e.key === 'Escape') setMenu(false); };
    document.addEventListener('keydown', f); return () => document.removeEventListener('keydown', f);
  }, []);
  const link = ([id, label, I]: [string, string, LucideIcon]) => <a key={id} href={href(id)} aria-current={here === id ? 'page' : undefined} onClick={() => { setMenu(false); if (route.page === id && !route.id) focusOn('h1'); }}><I aria-hidden className="i" /><span>{label}</span>{counts[id] > 0 && <b aria-label={`${counts[id]} waiting`}>{counts[id]}</b>}</a>;
  return <div className="stage">
    <button className="skip" onClick={() => focusOn('h1')}>Skip to the page</button>
    <div className="app">
      <aside className={`side ${menu ? 'on' : ''}`} id="menu">
        <a className="home" href={href('today')} onClick={() => setMenu(false)}><Seal name={me.workspace.name} /><span>{me.workspace.name}</span></a>
        <div className="sidetop"><button className="btn add" onClick={() => { setMenu(false); open('add'); }}><Plus aria-hidden className="i" /><span>New enquiry</span></button><button className="finder1" onClick={find}><Search aria-hidden className="i" /><span>Find someone</span><kbd aria-hidden>Ctrl K</kbd></button></div>
        <nav aria-label="Main">{NAV.map((g, i) => <div key={i}>{g.map(link)}</div>)}</nav>
        <Account />
      </aside>
      <main ref={main} key={`${route.page}/${route.page === 'inbox' ? '' : route.id ?? ''}`}>{Page ? <Page /> : <div className="page"><h1 tabIndex={-1}>There is no page here</h1><a className="btn" href={href('today')}>Go to Today</a></div>}</main>
      <nav className="bottom" aria-label="Main, short">{[NAV[0][0], NAV[0][3], NAV[0][1], NAV[1][1]].map(link)}<button aria-expanded={menu} aria-controls="menu" onClick={() => setMenu(!menu)}>{menu ? <X aria-hidden className="i" /> : <MenuIcon aria-hidden className="i" />}<span>{menu ? 'Close' : 'More'}</span></button></nav>
    </div>
    <Toast />
  </div>;
}

/** Who is signed in, and the way to another studio or out. */
function Account() {
  const me = useMe(), { say } = useStore(), [busy, setBusy] = useState(false);
  const to = async (f: () => Promise<void>) => { setBusy(true); try { await f(); } catch (e) { say(said(e), true); setBusy(false); } };
  return <div className="account"><p><strong>{me.user.name}</strong><small>{me.user.email}</small></p>
    {me.workspaces.length > 1 && <label>Studio<select value={me.workspace.id} disabled={busy} onChange={(e) => { const id = e.target.value; void to(() => switchTo(id)); }}>{me.workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>}
    <button className="finder1" disabled={busy} onClick={() => void to(signOut)}><LogOut aria-hidden className="i" /><span>Sign out</span></button></div>;
}

// An emailed link comes back with a secret in the address. It is read once and taken out at once, so it is not kept in the history.
const letter = (() => {
  const p = new URLSearchParams(location.hash.replace(/^#\/?/, '')), secret = /^#\/new-password\/(.+)$/.exec(location.hash)?.[1];
  const out = (hash: string) => history.replaceState(null, '', `${location.pathname}${hash}`);
  if (secret) { out('#/new-password'); return { token: decodeURIComponent(secret), note: '' }; }
  if (p.has('error') || p.has('error_code')) { out('#/sign-in'); return { token: '', note: 'This link does not work any more. Ask for a new one.' }; }
  if (!p.has('access_token')) return { token: '', note: '' };
  if (p.get('type') === 'recovery') { out('#/new-password'); return { token: p.get('access_token')!, note: '' }; }
  out('#/sign-in'); return { token: '', note: 'Your email is confirmed. Sign in to begin.' };
})();
const plain = (x: string) => { try { return decodeURIComponent(x); } catch { return x; } };
const read = (): Route => { const [page, id] = location.hash.replace(/^#\/?/, '').split('/'); return { page: page || 'today', id: id ? plain(id) : undefined }; };
function Root() {
  const { status, me } = useSession();
  const [route, set] = useState(read), trail = useRef<{ hash: string; top: number; link: string }[]>([]), first = useRef(true);
  // The chat is open beside the pages unless it was closed. On a phone it covers the page, so there it starts closed.
  const [chat, setChat] = useState(() => matchMedia('(min-width: 761px)').matches && localStorage.getItem('leadchat.open') !== 'no');
  const show = (on: boolean) => { setChat(on); localStorage.setItem('leadchat.open', on ? 'yes' : 'no'); if (!on) focusOn('.agentopen'); };
  useEffect(() => {
    const at = () => location.hash || '#/today', main = () => document.querySelector<HTMLElement>('.stage main');
    let now = at(), top = 0, link = '', back: { top: number; link: string } | null = null;
    const scrolled = (e: Event) => { if (e.target === main()) top = main()!.scrollTop; }, clicked = (e: Event) => { link = (e.target as HTMLElement).closest?.('.stage main a[href^="#"]')?.getAttribute('href') ?? ''; };
    const f = () => {
      const t = trail.current, to = at();
      // Going back to the page before returns to the same place on it, with the cursor on the row that was opened.
      if (t.at(-1)?.hash === to) back = t.pop()!; else { t.push({ hash: now, top, link }); back = null; }
      now = to; top = 0; link = ''; set(read());
      const go = back; setTimeout(() => { const m = main(); if (!go || !m) return; m.scrollTop = go.top; top = go.top; const a = go.link && m.querySelector<HTMLElement>(`a[href="${CSS.escape(go.link).replace(/\\([#/])/g, '$1')}"]`); if (a) a.focus({ preventScroll: true }); }, 70);
    };
    addEventListener('hashchange', f); document.addEventListener('scroll', scrolled, true); document.addEventListener('click', clicked, true);
    return () => { removeEventListener('hashchange', f); document.removeEventListener('scroll', scrolled, true); document.removeEventListener('click', clicked, true); };
  }, []);
  // A new page puts the cursor on its heading, except while someone is typing in a search box.
  useEffect(() => { document.title = `${TITLES[route.page] ?? 'Not found'}${me ? `, ${me.workspace.name}` : ''}`; if (first.current) first.current = false; else if ((document.activeElement as HTMLInputElement)?.type !== 'search') focusOn(route.page === 'inbox' && route.id ? '.thread h2' : 'h1'); }, [route.page, route.id, me?.workspace.name]);
  useEffect(() => { const f = () => show(true); addEventListener('agent-open', f); return () => removeEventListener('agent-open', f); }, []);
  useEffect(() => { void loadMe(); }, []);
  if (status === 'in' && me && route.page === 'invite' && route.id) return <Invite token={route.id} />;
  if (status !== 'in' || !me || (route.page === 'new-password' && letter.token)) return <Gate page={route.page} id={route.id} token={letter.token} note={letter.note} />;
  return <StoreProvider key={spaceOf(me)} route={GATES.includes(route.page) ? { page: 'today' } : route}><div className="shell">
    <div className="withchat"><App />{chat && <ChatPanel shut={() => show(false)} />}</div><Forms />
  </div></StoreProvider>;
}
createRoot(document.getElementById('root')!).render(<Failsafe><Root /></Failsafe>);
