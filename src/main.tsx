import { Suspense, lazy, useEffect, useRef, useState, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { CalendarDays, ChartNoAxesColumn, Inbox as InboxIcon, Menu as MenuIcon, Plus, Search, Settings as SettingsIcon, Sun, Telescope, Users, X, type LucideIcon } from 'lucide-react';
import { ChatPanel } from './app/ChatPanel.tsx';
import { Find } from './app/Find.tsx';
import { Forms } from './app/forms.tsx';
import { Failsafe, Head, Mark, Seal, Toast, todayCount } from './app/parts.tsx';
import { PausedNote } from './app/mail.tsx';
import { Account } from './app/Account.tsx';
import { mine, quiet } from './app/alerts.tsx';
import { beforeLeaving, loadMe, spaceOf, useAgent, useMe, useSession } from './app/session.ts';
import { StoreProvider, focusOn, useStore, type Route } from './app/store.tsx';
import { inbox } from './core/crm.ts';
import { Closing, GATES, Gate, Invite } from './pages/Gate.tsx';
import { Onboarding } from './pages/Onboarding.tsx';
import './app/app.css';
// The look somebody chose on this device, set before anything is drawn. The public form does not load this file and stays light.
document.documentElement.dataset.theme = localStorage.getItem('theme') === 'dark' ? 'dark' : 'light';
import './app/stage2.css';
import './app/work.css';

// Six places and Settings. Pages about the same thing sit together as tabs under one name.
const NAV: [string, string, LucideIcon][][] = [
  [['today', 'Today', Sun], ['inbox', 'Inbox', InboxIcon], ['leads', 'People', Users], ['calendar', 'Calendar', CalendarDays], ['finder', 'Find customers', Telescope], ['reports', 'Reports', ChartNoAxesColumn]],
  [['settings', 'Settings', SettingsIcon]],
];
const SUB: Record<string, [string, string][]> = { today: [['today', 'Today'], ['followups', 'Coming up']], leads: [['leads', 'Enquiries'], ['pipeline', 'Board'], ['customers', 'Customers']], calendar: [['calendar', 'Calendar'], ['bookings', 'Booked jobs']] };
/** The menu place each tab belongs to. */
const HOME: Record<string, string> = { ...Object.fromEntries(Object.entries(SUB).flatMap(([place, tabs]) => tabs.map(([id]) => [id, place]))), import: 'settings' };
// Each page is loaded when it is first opened. The others follow when the browser has nothing else to do.
const FILES = {
  today: () => import('./pages/Today.tsx').then((m) => m.Today), inbox: () => import('./pages/Inbox.tsx').then((m) => m.Inbox), followups: () => import('./pages/FollowUps.tsx').then((m) => m.FollowUps), leads: () => import('./pages/Leads.tsx').then((m) => m.Leads),
  customers: () => import('./pages/Customers.tsx').then((m) => m.Customers), record: () => import('./pages/Record.tsx').then((m) => m.Record), pipeline: () => import('./pages/Pipeline.tsx').then((m) => m.Pipeline), calendar: () => import('./pages/Calendar.tsx').then((m) => m.Calendar), bookings: () => import('./pages/Bookings.tsx').then((m) => m.Bookings),
  finder: () => import('./pages/Finder.tsx').then((m) => m.Finder), reports: () => import('./pages/Reports.tsx').then((m) => m.Reports), settings: () => import('./pages/Settings.tsx').then((m) => m.Settings), import: () => import('./pages/Import.tsx').then((m) => m.Import),
};
const PAGES: Record<string, ComponentType> = Object.fromEntries(Object.entries(FILES).map(([id, load]) => [id, lazy(() => load().then((page) => ({ default: page })))]));
/** The page’s own heading and grey lines stay in place while it loads. */
const Opening = ({ title }: { title: string }) => <div className="page"><Head title={title} /><div className="reading" role="status"><span className="sr">Opening {title}</span><i /><i /><i /><i /></div></div>;
/** The ones at the bottom of a phone, around the Ask button. Calendar takes its place where the assistant is off. */
const SHORT = ['today', 'inbox', 'leads', 'calendar'].map((id) => NAV.flat().find((x) => x[0] === id)!);
const MAC = /Mac|iPhone|iPad/.test(navigator.platform);
const TITLES: Record<string, string> = { record: 'Customer record', import: 'Import customers', ...Object.fromEntries([...NAV.flat(), ...Object.values(SUB).flat()].map(([id, label]) => [id, label])) };

function App() {
  const { route, href, state, open, load, kept } = useStore(), [menu, setMenu] = useState(false), [finding, setFinding] = useState(false), main = useRef<HTMLElement>(null), Page = PAGES[route.page], me = useMe(), agent = useAgent();
  // A record belongs to the page it was opened from, in the menu and in its way back.
  if (route.page !== 'record') { kept.set('from', ['settings', 'import'].includes(route.page) ? 'today' : route.page); kept.set('fromId', route.page === 'customers' ? route.id : undefined); }
  const at = route.page === 'record' ? (kept.get('from') as string) ?? 'today' : route.page, here = HOME[at] ?? at, tabs = route.page === 'record' ? undefined : SUB[here];
  const counts: Record<string, number> = load === 'ready' ? { today: todayCount(state), inbox: inbox(state).filter((t) => t.needs).length + state.strays.length } : {};
  const find = () => { setMenu(false); setFinding(true); };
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
        <div className="sidetop"><button className="btn add" onClick={() => { setMenu(false); open('add'); }}><Plus aria-hidden className="i" /><span>New enquiry</span></button><button className="finder1" onClick={find}><Search aria-hidden className="i" /><span>Find someone</span><kbd aria-hidden>{MAC ? '⌘' : 'Ctrl'} K</kbd></button></div>
        <nav aria-label="Main">{NAV.map((g, i) => <div key={i}>{g.map(link)}</div>)}</nav>
        <Account />
      </aside>
      <main ref={main} key={`${route.page}/${['inbox', 'settings'].includes(route.page) ? '' : route.id ?? ''}`}><PausedNote page={route.page} />{tabs && <nav className="places" aria-label={`In ${NAV.flat().find((x) => x[0] === here)![1]}`}>{tabs.map(([id, label]) => <a key={id} href={href(id)} aria-current={route.page === id ? 'page' : undefined}>{label}</a>)}</nav>}{Page ? <Suspense fallback={<Opening title={TITLES[route.page]} />}><Page /></Suspense> : <div className="page"><h1 tabIndex={-1}>There is no page here</h1><a className="btn" href={href('today')}>Go to Today</a></div>}</main>
      <nav className="bottom" aria-label="Main, short">{SHORT.slice(0, 2).map(link)}{agent ? <button className="askbtn" aria-label="Ask Wayland" onClick={() => { setMenu(false); dispatchEvent(new Event('agent-open')); }}><span><Mark size={24} /></span>Ask</button> : link(SHORT[3])}{link(SHORT[2])}<button aria-expanded={menu} aria-controls="menu" onClick={() => setMenu(!menu)}>{menu ? <X aria-hidden className="i" /> : <MenuIcon aria-hidden className="i" />}<span>{menu ? 'Close' : 'More'}</span></button></nav>
    </div>
    <Toast />{finding && <Find shut={() => setFinding(false)} />}
  </div>;
}

// A link from an email or an invitation has a secret in the address. It is read once and taken out at once,
// so it is not kept in the history, in a bookmark or on a shared screen.
const letter = { token: '', invite: '', note: '' };
const take = () => {
  const p = new URLSearchParams(location.hash.replace(/^#\/?/, '')), [, page, secret] = /^#\/(new-password|invite)\/(.+)$/.exec(location.hash) ?? [];
  const out = (hash: string) => history.replaceState(null, '', `${location.pathname}${hash}`);
  if (page === 'invite') { letter.invite = plain(secret); out('#/invite'); }
  else if (page) { letter.token = plain(secret); out('#/new-password'); }
  else if (p.has('error') || p.has('error_code')) { letter.note = 'This link does not work any more. Ask for a new one.'; out('#/sign-in'); }
  else if (p.has('access_token')) {
    if (p.get('type') === 'recovery') { letter.token = p.get('access_token')!; out('#/new-password'); }
    else { letter.note = 'Your email is confirmed. Sign in to begin.'; out('#/sign-in'); }
  }
};
const plain = (x: string) => { try { return decodeURIComponent(x); } catch { return x; } };
const read = (): Route => { take(); const [page, id] = location.hash.replace(/^#\/?/, '').split('/'); return { page: page || 'today', id: id ? plain(id) : undefined }; };
function Root() {
  const { status, me } = useSession();
  const [route, set] = useState(read), trail = useRef<{ hash: string; top: number; link: string }[]>([]), first = useRef(true);
  // The chat is there when it is asked for. It opens by itself only on a wide screen, for somebody who left it open.
  const [chat, setChat] = useState(() => matchMedia('(min-width: 1101px)').matches && localStorage.getItem('leadchat.open') === 'yes');
  const show = (on: boolean) => { setChat(on); localStorage.setItem('leadchat.open', on ? 'yes' : 'no'); if (on) setTimeout(() => document.querySelector<HTMLElement>('.chat header h2')?.focus(), 40); else focusOn('.agentopen'); };
  useEffect(() => {
    const at = () => location.hash || '#/today', main = () => document.querySelector<HTMLElement>('.stage main');
    let now = at(), top = 0, link = '', back: { top: number; link: string } | null = null;
    const scrolled = (e: Event) => { if (e.target === main()) top = main()!.scrollTop; }, clicked = (e: Event) => { link = (e.target as HTMLElement).closest?.('.stage main a[href^="#"]')?.getAttribute('href') ?? ''; };
    const f = () => {
      const t = trail.current, to = at();
      // Going back to the page before returns to the same place on it, with the cursor on the row that was opened.
      if (t.at(-1)?.hash === to) back = t.pop()!; else { t.push({ hash: now, top, link }); back = null; }
      now = to; top = 0; link = ''; set(read());
      if (matchMedia('(max-width: 760px)').matches) setChat(false); // there it covers the whole page
      const go = back; setTimeout(() => { const m = main(); if (!go || !m) return; m.scrollTop = go.top; top = go.top; const a = go.link && m.querySelector<HTMLElement>(`a[href="${CSS.escape(go.link).replace(/\\([#/])/g, '$1')}"]`); if (a) a.focus({ preventScroll: true }); }, 70);
    };
    addEventListener('hashchange', f); document.addEventListener('scroll', scrolled, true); document.addEventListener('click', clicked, true);
    return () => { removeEventListener('hashchange', f); document.removeEventListener('scroll', scrolled, true); document.removeEventListener('click', clicked, true); };
  }, []);
  // A new page puts the cursor on its heading, except while someone is typing in a search box.
  useEffect(() => { if (!me || me.workspace.deleted_on || me.workspace.onboarded === false || route.page === 'invite' || route.page === 'new-password') return; document.title = `${TITLES[route.page] ?? 'Not found'}${me ? `, ${me.workspace.name}` : ''}`; if (first.current) first.current = false; else if ((document.activeElement as HTMLInputElement)?.type !== 'search') focusOn(route.page === 'inbox' && route.id ? '.thread h2' : 'h1'); }, [route.page, route.id, me?.workspace.name, me?.workspace.deleted_on]);
  // A window that is made narrow must not end up with the chat covering the page.
  useEffect(() => { const m = matchMedia('(max-width: 760px)'), f = () => { if (m.matches) setChat(false); }; m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  useEffect(() => { const f = () => show(true); addEventListener('agent-open', f); return () => removeEventListener('agent-open', f); }, []);
  useEffect(() => { void loadMe(); }, []);
  useEffect(() => { if (status === 'in' && me) void mine(); }, [status, me?.user.id]);
  useEffect(() => { if (status === 'in') { const t = setTimeout(() => Object.values(FILES).forEach((load) => void load().catch(() => undefined)), 1500); return () => clearTimeout(t); } }, [status]);
  if (status === 'in' && me && route.page === 'invite' && letter.invite) return <Invite key={letter.invite} token={letter.invite} done={() => { letter.invite = ''; }} />;
  if (status !== 'in' || !me || (route.page === 'new-password' && letter.token)) return <Gate page={route.page} letter={letter} />;
  if (me.workspace.deleted_on) return <Closing />;
  // A new business is set up by talking with Wayland first. Only its owner, only once, and only where the assistant is on.
  if (me.workspace.onboarded === false && me.workspace.role === 'owner' && me.workspace.assistant !== false) return <Onboarding key={spaceOf(me)} />;
  const gone = GATES.includes(route.page) || route.page === 'onboarding'; // set up already: that link opens Today
  if (route.page === 'onboarding') history.replaceState(null, '', '#/today');
  return <StoreProvider key={spaceOf(me)} route={gone ? { page: 'today' } : route}><div className="shell">
    <div className="withchat"><App />{chat && me.workspace.assistant !== false && <ChatPanel shut={() => show(false)} />}</div><Forms />
  </div></StoreProvider>;
}
beforeLeaving(quiet);
createRoot(document.getElementById('root')!).render(<Failsafe><Root /></Failsafe>);
