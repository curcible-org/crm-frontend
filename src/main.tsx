import { Suspense, lazy, useEffect, useRef, useState, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { CalendarDays, ChartNoAxesColumn, ChevronRight, Inbox as InboxIcon, Menu as MenuIcon, Plus, Search, Settings as SettingsIcon, Sun, Telescope, Users, type LucideIcon } from 'lucide-react';
import { Bell } from './app/bell.tsx';
import { ChatPanel } from './app/ChatPanel.tsx';
import { Find } from './app/Find.tsx';
import { PageBones } from './app/bones.tsx';
import { Forms } from './app/forms.tsx';
import { Avatar, Failsafe, Head, Mark, Menu, Sub, Toast, todayCount } from './app/parts.tsx';
import { over, useFound } from './app/found.ts';
import { listOf } from './app/reallead.ts';
import { PausedNote } from './app/mail.tsx';
import { Account } from './app/Account.tsx';
import { OfferAlerts, mine, quiet } from './app/alerts.tsx';
import { Keys } from './app/keys.tsx';
import { beforeLeaving, loadMe, spaceOf, useAgent, useMe, useSession } from './app/session.ts';
import { StoreProvider, focusOn, useMyName, useStore, type Route } from './app/store.tsx';
import { inbox } from './core/crm.ts';
import { turnOf } from './core/motion.ts';
import { Closing, GATES, Gate, Invite, Offer } from './pages/Gate.tsx';
import { Onboarding } from './pages/Onboarding.tsx';
import './app/app.css';
import './app/stage2.css';
import './app/work.css';
import './app/look.css';
import './app/bell.css';

// Six places and Settings. Pages about the same thing sit together as tabs under one name.
const NAV: [string, string, LucideIcon][][] = [
  [['today', 'Today', Sun], ['inbox', 'Inbox', InboxIcon], ['leads', 'People', Users], ['calendar', 'Calendar', CalendarDays], ['finder', 'Find customers', Telescope], ['reports', 'Reports', ChartNoAxesColumn]],
  [['settings', 'Settings', SettingsIcon]],
];
/** Every menu item opens its own page, and the day starts on Today. Wayland sits beside the page; this is the same conversation as a whole page. */
const WAYLAND = 'wayland', START = 'today';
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
/** The ones at the bottom of a phone. The other three are on the page More. */
const SHORT = ['today', 'inbox', 'leads', 'finder'].map((id) => NAV.flat().find((x) => x[0] === id)!), BRIEF: Record<string, string> = { finder: 'Find' };
const MORE: [string, string][] = [['calendar', 'This week, and your own calendar'], ['reports', 'Your numbers'], ['settings', 'Business, Wayland, messages, team, data']];
/** On a narrow window the chat covers the page, so it comes only when it is asked for. `LAST` is the page it was opened beside. */
const NARROW = '(max-width: 960px)', BESIDE = 'wayland.beside', LAST = 'wayland:last';
const MAC = /Mac|iPhone|iPad/.test(navigator.platform);
const TITLES: Record<string, string> = { [WAYLAND]: 'Wayland', more: 'More', record: 'Customer record', import: 'Import customers', ...Object.fromEntries([...NAV.flat(), ...Object.values(SUB).flat()].map(([id, label]) => [id, label])) };

/** The pages a phone has no room for in its bar, and what the menu's foot holds on a wide window. */
function More({ find }: { find: () => void }) {
  const { href } = useStore();
  return <div className="page morepage"><Head title="More" />
    <nav className="card" aria-label="More pages">{MORE.map(([id, sub]) => { const [, label, I] = NAV.flat().find((x) => x[0] === id)!; return <a key={id} className="setnav" href={href(id)}><span className="prepic"><I aria-hidden className="i" /></span><span><strong>{label}</strong><small>{sub}</small></span><ChevronRight aria-hidden className="i" /></a>; })}
      <button className="setnav" onClick={find}><span className="prepic"><Search aria-hidden className="i" /></span><span><strong>Find someone</strong><small>A customer, an event, a lead or a message</small></span><ChevronRight aria-hidden className="i" /></button></nav>
    <section className="card acctcard" aria-label="Your account"><Account button="setnav" /></section></div>;
}

function App({ chat, show }: { chat: boolean; show: (on: boolean) => void }) {
  const { route, href, state, open, load, kept } = useStore(), [finding, setFinding] = useState(false), myName = useMyName(), Page = PAGES[route.page], me = useMe(), agent = useAgent(), home = route.page === WAYLAND, beside = agent && !home && chat, { leads, searches } = useFound(), busy = !!searches?.runs.some((r) => !over(r));
  // A record belongs to the page it was opened from, in the menu and in its way back.
  if (route.page !== 'record') { kept.set('from', ['settings', 'import', 'more'].includes(route.page) ? START : route.page); kept.set('fromId', route.page === 'customers' ? route.id : undefined); }
  if (!home) kept.set(LAST, location.hash);
  const at = route.page === 'record' ? (kept.get('from') as string) ?? START : route.page, here = HOME[at] ?? at, tabs = route.page === 'record' ? undefined : SUB[here];
  const counts: Record<string, number> = load === 'ready' ? { today: todayCount(state), inbox: inbox(state).filter((t) => t.needs).length + state.strays.length, finder: (leads ?? []).filter((l) => listOf(l) === 'New').length } : {};
  const find = () => setFinding(true);
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!document.querySelector('dialog[open]')) find(); } };
    document.addEventListener('keydown', f); return () => document.removeEventListener('keydown', f);
  }, []);
  const link = ([id, label, I]: [string, string, LucideIcon], brief = false) => <a key={id} href={href(id)} aria-current={here === id ? 'page' : undefined} onClick={() => { if (route.page === id && !route.id) focusOn('h1'); }}><I aria-hidden className="i" /><span>{(brief && BRIEF[id]) || label}</span>{counts[id] > 0 && <b key={counts[id]} aria-label={`${counts[id]} waiting`}>{counts[id]}</b>}</a>;
  const place = NAV.flat().find(([id]) => id === here)?.[1] ?? TITLES[here] ?? TITLES[route.page] ?? '';
  const places = tabs && <nav className="places" aria-label={`In ${NAV.flat().find((x) => x[0] === here)![1]}`}>{tabs.map(([id, label]) => <a key={id} href={href(id)} aria-current={route.page === id ? 'page' : undefined}>{label}</a>)}</nav>;
  const page = <main key={`${route.page}/${['inbox', 'settings'].includes(route.page) ? '' : route.id ?? ''}`}><PausedNote page={route.page} /><Sub.Provider value={places}>{route.page === 'more' ? <More find={find} /> : Page ? <Suspense fallback={<PageBones page={route.page} title={TITLES[route.page]} head={<Head title={route.page === 'leads' ? 'People' : TITLES[route.page]} sub=" " />} tabs={places} month={kept.get('c:as') === 'month'} />}><Page /></Suspense> : <div className="page lost"><Lost /><h1 tabIndex={-1}>Page not found</h1><a className="btn" href={href(START)}>Go to {TITLES[START]}</a></div>}</Sub.Provider></main>;
  // What Wayland did by itself opens in its panel, beside whatever page is open.
  const did = () => { kept.set('chat:tab', 'did'); dispatchEvent(new Event('agent-open')); dispatchEvent(new Event('agent-did')); };
  return <div className="stage">
    <button className="skip" onClick={() => focusOn('h1')}>Skip to the page</button>
    <div className={`app ${agent ? 'first' : ''} ${beside ? 'withpage' : ''} ${home ? 'whole' : ''}`}>
      <aside className="rail" aria-label="Main menu">
        <button className="add" onClick={() => open('add')}><Plus aria-hidden className="i" /><span>New enquiry</span></button>
        <nav aria-label="Main">{NAV.flat().map((x) => link(x))}</nav>
        <Menu className="acct" label={<><Avatar name={myName} /><span className="sr">{myName}, {me.workspace.name}: account</span></>}><p className="acctname"><strong>{me.workspace.name}</strong></p><Account /></Menu>
      </aside>
      <div className="mainw">
        <header className="topbar">
          <span className="tbtitle" aria-hidden>{place}</span>
          <button className="search" title={`Find a person or a page (${MAC ? '⌘' : 'Ctrl'} K)`} onClick={find}><Search aria-hidden className="i" /><span>Find a person or a page</span></button>
          <span className="tbgap" />
          {agent && <button className={`status ${busy ? 'busy' : ''}`} aria-label={`Wayland is ${busy ? 'working' : 'up to date'}. See what it did`} onClick={did}><i aria-hidden className="live" /><span aria-hidden>{busy ? 'Wayland is working' : 'Wayland is up to date'}</span></button>}
          <Bell />
          {agent && (home ? <a className="btn askw on" aria-current="page" href={(kept.get(LAST) as string) || href(START)}><span className="wsmark" aria-hidden><Mark size={15} /></span>Ask Wayland</a>
            : <button className={`btn askw ${beside ? 'on' : ''}`} aria-pressed={!!beside} onClick={() => show(!chat)}><span className="wsmark" aria-hidden><Mark size={15} /></span>Ask Wayland</button>)}
        </header>
        {/* The page has its own frame, so it lays itself out for the room Wayland leaves it. */}
        <div className="workarea">{!home && <div className="pane">{page}</div>}{(home || beside) && <ChatPanel home={home} shut={() => show(false)} page={route.page === 'record' ? place : NAV.flat().find(([id]) => id === route.page)?.[1] ?? TITLES[route.page] ?? place} />}</div>
        <OfferAlerts page={route.page} />
        <nav className="bottombar" aria-label="Main, short">{SHORT.map((x) => link(x, true))}<a href={href('more')} aria-current={['more', ...MORE.map((m) => m[0])].includes(here) ? 'page' : undefined}><MenuIcon aria-hidden className="i" /><span>More</span></a></nav>
      </div>
    </div>
    <Toast /><Keys find={find} />{finding && <Find shut={() => setFinding(false)} pages={Object.entries(TITLES).filter(([id]) => id in FILES && id !== 'record')} />}
  </div>;
}

/** A page that is not there: an empty sheet, and a glass that looks for it. */
const Lost = () => <svg className="lostart" viewBox="0 0 260 210" aria-hidden="true">
  <ellipse className="ground" cx="130" cy="196" rx="92" ry="8" />
  <g transform="rotate(-7 104 100)"><path className="sheet" d="M58 26h66l32 32v104a10 10 0 0 1-10 10H58a10 10 0 0 1-10-10V36a10 10 0 0 1 10-10Z" /><path className="fold" d="M124 26v22a10 10 0 0 0 10 10h22Z" /><path className="lines" d="M66 56h36M66 78h28M66 144h40" /></g>
  <path className="grip" d="m187 151 27 29" /><circle className="glass" cx="156" cy="117" r="45" />
  <g className="eyes"><circle cx="142" cy="111" r="5" /><circle cx="170" cy="111" r="5" /></g><path className="mouth" d="M146 135q10-8 20 0" />
  <path className="spark" d="M214 52v14M207 59h14M30 106v10M25 111h10M232 104v8M228 108h8" />
</svg>;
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
    // Confirming an address and a forgotten password both lead to choosing a password.
    letter.token = p.get('access_token')!; out('#/new-password');
  }
};
const plain = (x: string) => { try { return decodeURIComponent(x); } catch { return x; } };
const read = (): Route => { take(); const [page, id] = location.hash.replace(/^#\/?/, '').split('/'); return { page, id: id ? plain(id) : undefined }; };
function Root() {
  const { status, me } = useSession();
  const [route, set] = useState(read), trail = useRef<{ hash: string; top: number; link: string }[]>([]), first = useRef(true);
  // A page has the whole width until somebody asks Wayland. Then the chat stays beside every page until it is closed.
  const wants = () => !matchMedia(NARROW).matches && localStorage.getItem(BESIDE) === 'yes', [chat, setChat] = useState(wants);
  const show = (on: boolean) => { setChat(on); if (!matchMedia(NARROW).matches) localStorage.setItem(BESIDE, on ? 'yes' : 'no'); if (on) setTimeout(() => document.querySelector<HTMLElement>('.chat header h2')?.focus(), 40); else focusOn('.topbar .askw'); };
  useEffect(() => {
    const at = () => (location.hash.length > 2 ? location.hash : ''), named = (hash: string) => hash || `#/${START}`, main = () => document.querySelector<HTMLElement>('.stage main');
    let now = at(), top = 0, link = '', back: { top: number; link: string } | null = null;
    const scrolled = (e: Event) => { if (e.target === main()) top = main()!.scrollTop; }, clicked = (e: Event) => { link = (e.target as HTMLElement).closest?.('.stage main a[href^="#"]')?.getAttribute('href') ?? ''; card(e.target as HTMLElement); };
    // The card that was pressed is the one that grows into the person's page.
    const card = (el: HTMLElement) => { document.querySelectorAll<HTMLElement>('.pgrid > li').forEach((li) => li.style.removeProperty('view-transition-name')); el.closest?.<HTMLElement>('.pgrid > li')?.style.setProperty('view-transition-name', 'person'); };
    const f = () => {
      const t = trail.current, to = named(at());
      // Going back to the page before returns to the same place on it, with the cursor on the row that was opened.
      if (t.at(-1)?.hash === to) back = t.pop()!; else { t.push({ hash: named(now), top, link }); back = null; }
      const paint = () => { set(read()); if (matchMedia(NARROW).matches) setChat(false); /* there it covers the whole page */ };
      // The old page turns into the new one where the browser can do that and the person has not asked for less motion.
      document.documentElement.dataset.turn = turnOf(now, to);
      // A window nobody is looking at has nothing to animate, and the browser may refuse to there: the page is simply painted.
      if (document.startViewTransition && document.visibilityState === 'visible' && !matchMedia('(prefers-reduced-motion: reduce)').matches) { const t = document.startViewTransition(() => flushSync(paint)); t.finished.catch(() => {}); t.ready.catch(() => {}); } else paint();
      now = to; top = 0; link = '';
      const go = back; setTimeout(() => { const m = main(); if (!go || !m) return; m.scrollTop = go.top; top = go.top; const a = go.link && m.querySelector<HTMLElement>(`a[href="${CSS.escape(go.link).replace(/\\([#/])/g, '$1')}"]`); if (a) a.focus({ preventScroll: true }); }, 70);
    };
    addEventListener('hashchange', f); document.addEventListener('scroll', scrolled, true); document.addEventListener('click', clicked, true);
    return () => { removeEventListener('hashchange', f); document.removeEventListener('scroll', scrolled, true); document.removeEventListener('click', clicked, true); };
  }, []);
  // A new page puts the cursor on its heading, except while someone is typing in a search box.
  useEffect(() => { if (!me || me.offer || me.workspace.deleted_on || me.workspace.onboarded === false || route.page === 'invite' || route.page === 'new-password' || route.page === 'reset') return; document.title = `${TITLES[!route.page || GATES.includes(route.page) ? START : route.page] ?? 'Not found'}${me ? `, ${me.workspace.name}` : ''}`; if (first.current) first.current = false; else if ((document.activeElement as HTMLInputElement)?.type !== 'search') focusOn(route.page === 'inbox' && route.id ? '.inbox > :not(.talks) h2' : 'h1'); }, [route.page, route.id, me?.workspace.name, me?.workspace.deleted_on, me?.offer]);
  // A window that is made narrow must not end up with the chat covering the page.
  useEffect(() => { const m = matchMedia(NARROW), f = () => setChat(wants()); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  useEffect(() => { const f = () => { if (!document.querySelector('.chat')) show(true); }; addEventListener('agent-open', f); return () => removeEventListener('agent-open', f); }, []);
  useEffect(() => { void loadMe(); }, []);
  // A link that was not used is gone with its page: the next person here must not find it.
  useEffect(() => { if (route.page !== 'new-password') letter.token = ''; }, [route.page]);
  useEffect(() => { if (status === 'in') letter.note = ''; if (status === 'in' && me) void mine(); }, [status, me?.user.id]);
  useEffect(() => { if (status === 'in') { const t = setTimeout(() => Object.values(FILES).forEach((load) => void load().catch(() => undefined)), 1500); return () => clearTimeout(t); } }, [status]);
  if (status === 'in' && me && route.page === 'invite' && letter.invite) return <Invite key={letter.invite} token={letter.invite} done={() => { letter.invite = ''; }} />;
  if (status !== 'in' || !me || route.page === 'reset' || (route.page === 'new-password' && letter.token)) return <Gate page={route.page} letter={letter} />;
  if (me.workspace.deleted_on) return <Closing />;
  if (me.offer) return <Offer id={me.offer} />;
  // A new business is set up by talking with Wayland first. Only its owner, only once, and only where the assistant is on.
  if (me.workspace.onboarded === false && me.workspace.role === 'owner' && me.workspace.assistant !== false) return <Onboarding key={spaceOf(me)} />;
  // Nothing in the address, a page for signing in, or one that is not for this business: all open the first page.
  const page = !route.page || GATES.includes(route.page) || route.page === 'onboarding' || (route.page === WAYLAND && me.workspace.assistant === false) ? START : route.page;
  if (route.page === 'onboarding') history.replaceState(null, '', '#/');
  return <StoreProvider key={spaceOf(me)} route={page === route.page ? route : { page }}><div className="shell">
    <div className="withchat"><App chat={chat} show={show} /></div><Forms />
  </div></StoreProvider>;
}
beforeLeaving(quiet);
createRoot(document.getElementById('root')!).render(<Failsafe><Root /></Failsafe>);
