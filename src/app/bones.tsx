import { useLayoutEffect, useRef, type ReactNode } from 'react';

/** What stands in a page's place while it is on its way: grey shapes inside the page's own containers, so the page keeps its form and nothing jumps when the real parts arrive. */
export type Shape = 'rows' | 'today' | 'inbox' | 'cards' | 'table' | 'board' | 'week' | 'month' | 'due' | 'reports' | 'settings' | 'record' | 'person' | 'line' | 'figures' | 'few' | 'notes' | 'form' | 'step';

const B = ({ w, h, c }: { w?: number | string; h?: number; c?: string }) => <i className={c ? `bone ${c}` : 'bone'} style={{ width: w, height: h }} />;
const times = (n: number, f: (i: number) => ReactNode) => Array.from({ length: n }, (_, i) => f(i));
/** Line lengths that do not repeat in step, so lines of text look like text. */
const W = ['72%', '54%', '86%', '63%', '78%', '48%'];
const lines = (i: number) => <span className="bonecol"><B w={W[i % 6]} h={16} /><B w={W[(i + 2) % 6]} /></span>;
const head = (w: number) => <header className="cardhead"><B w={w} h={24} /></header>;
const buttons = <span className="bonerow"><B c="pill" w={152} h={40} /><B c="pill" w={112} h={40} /></span>;
/** What was said, the next step, and the details beside. */
const person = <div className="pv"><div className="pvmain bonepad"><B c="soft" h={72} /><B c="soft" w="62%" h={88} /><B c="soft right" w="54%" h={64} /><B h={160} />{buttons}</div>
  <aside className="pvside">{times(2, (i) => <div className="bonecol bonepad" key={i}><B w={120} h={20} />{times(4, (k) => <B key={k} w={W[(i + k) % 6]} />)}</div>)}</aside></div>;
const calHead = <header><B c="round" w={40} h={40} /><B c="fit" w={220} h={24} /><B c="round" w={40} h={40} /></header>;

const DRAW: Record<Shape, () => ReactNode> = {
  rows: () => <div className="bonerows">{times(5, (i) => <div className="boneitem" key={i}>{lines(i)}</div>)}</div>,
  // The card with the one thing to do, and the order and the next jobs beside it
  today: () => <div className="qgrid">
    <div className="qmain"><section className="card qneed">{head(180)}
      <div className="qwho"><B c="round" w={40} h={40} />{lines(0)}</div>
      <div className="work"><B c="soft" w="70%" h={88} /><B h={40} /><B h={200} />{buttons}</div></section></div>
    <aside className="qside">
      <section className="card">{head(96)}{times(3, (i) => <div className="boneitem" key={i}><B c="round" w={24} h={24} />{lines(i + 1)}</div>)}</section>
      <section className="card">{head(112)}{times(2, (i) => <div className="boneitem" key={i}><B w={48} h={48} />{lines(i + 3)}</div>)}</section></aside></div>,
  inbox: () => <ul>{times(6, (i) => <li key={i}><span className="boneitem"><B c="round" w={40} h={40} /><span className="bonecol"><B w={W[i % 6]} h={16} /><B h={32} /><B w="40%" /></span></span></li>)}</ul>,
  cards: () => <ul className="pgrid">{times(6, (i) => <li key={i} className="still"><B c="round" w={40} h={40} /><B w={W[(i + 1) % 6]} h={20} /><B w={W[i % 6]} /><B w="36%" /><B h={40} /><B c="pill" w={96} h={24} /><B w="50%" /></li>)}</ul>,
  table: () => <table className="grid"><thead><tr>{times(5, (i) => <th key={i}><B w={72} h={24} /></th>)}</tr></thead><tbody>{times(6, (r) => <tr key={r} className="still">{times(5, (i) => <td key={i}><span className="bonecol"><B w={W[(r + i) % 6]} />{i < 3 && <B w={W[(r + i + 2) % 6]} />}{!i && <B w="40%" />}</span></td>)}</tr>)}</tbody></table>,
  board: () => <div className="lanes">{[2, 3, 1, 2, 1].map((n, i) => <section key={i}><header><B w="60%" h={20} /></header><ul>{times(n, (k) => <li key={k} className="bonecol"><B w={W[(i + k) % 6]} h={20} /><B w={W[(i + k + 3) % 6]} /><B w={W[(i + k + 1) % 6]} /><B c="pill" w={88} h={24} /><B w="45%" /></li>)}</ul></section>)}</div>,
  week: () => <section className="month days7">{calHead}<ol>{times(7, (i) => <li key={i} className="dow"><B w={32} /></li>)}{times(7, (i) => <li key={`d${i}`}><B w={28} h={24} />{i % 3 === 1 && <B h={44} />}{i === 4 && <B h={44} />}</li>)}</ol></section>,
  month: () => <section className="month">{calHead}<ol>{times(7, (i) => <li key={i} className="dow"><B w={32} /></li>)}{times(35, (i) => <li key={`d${i}`}><B w={24} h={20} />{i % 6 === 2 && <B h={20} />}</li>)}</ol></section>,
  // Two weeks in a strip, then the days with what is due on each
  due: () => <><ol className="strip">{times(14, (i) => <li key={i}><span className="off"><B w={28} /><B w={20} h={20} /></span></li>)}</ol>
    <section><h2><B w={120} h={20} /></h2><ul>{times(4, (i) => <li key={i}><span className="boneitem"><B w={56} h={20} />{lines(i)}</span></li>)}</ul></section></>,
  reports: () => <><div className="kpis">{times(4, (i) => <div className="kpi" key={i}><B w={112} /><B w={88} h={32} /><B w={W[i]} /></div>)}</div>
    <div className="sheets"><section className="wideone"><B w={220} h={24} /><B h={76} /></section>{times(4, (i) => <section key={i}><B w={160} h={24} /><span className="bonecol">{times(5, (k) => <B key={k} w={W[(i + k) % 6]} />)}</span></section>)}</div></>,
  settings: () => <div className="setg">
    <nav className="card setlist">{times(6, (i) => <span className="setnav" key={i}><B c="round" w={40} h={40} />{lines(i)}</span>)}</nav>
    <div className="setbody"><div className="card setcard">{times(3, (i) => <section key={i} className="bonecol"><B w={180} h={24} /><B w={W[i]} /><B h={40} /><B w="50%" h={40} /></section>)}</div></div></div>,
  record: () => <><header className="pvhead"><B c="round" w={48} h={48} /><span className="bonecol"><B w={200} h={24} /><B w={260} /></span></header>{person}</>,
  person: () => person,
  line: () => <B c="pill" h={40} />,
  figures: () => <div className="planleft">{times(3, (i) => <div key={i}><B w={96} h={20} /><B w={72} h={24} /></div>)}</div>,
  // A part of a page that reads by itself: a short list, or a few boxes to fill in with their button
  few: () => <div className="bonecol wide">{times(3, (i) => <span className="bonecol" key={i}><B w={W[i]} h={16} /><B w={W[i + 2]} /></span>)}</div>,
  // The list under the bell
  notes: () => <div className="bonerows">{times(5, (i) => <div className="boneitem" key={i}><B c="round" w={40} h={40} />{lines(i)}</div>)}</div>,
  // One step of several: its heading, what it says, its button and a hint
  step: () => <div className="bonecol wide"><B w={160} h={24} /><span className="bonecol"><B /><B w="70%" /></span><B c="pill" w={160} h={40} /><B w="60%" /></div>,
  form: () => <div className="bonecol wide">{times(2, (i) => <span className="bonecol" key={i}><B w={120 + i * 48} /><B h={40} /></span>)}<B c="pill" w={128} h={40} /></div>,
};

/** The bones hand over to what they stood for: a copy of them stays above it for one sweep of the light, which wipes them away and uncovers the real parts (data-goes and data-comes in motion.css). */
function handOver(bones: HTMLElement) {
  const room = bones.parentElement, before = new Set(room?.children), copy = bones.cloneNode(true) as HTMLElement, { offsetLeft: left, offsetTop: top, offsetWidth: width, offsetHeight: height } = bones;
  // React takes the bones away and puts the parts in right after this.
  queueMicrotask(() => {
    const came = room?.isConnected && !bones.isConnected ? [...room.children].filter((x) => !before.has(x)) : [];
    if (!room || !came.length) return;
    copy.dataset.goes = ''; copy.inert = true; copy.removeAttribute('role'); Object.assign(copy.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
    for (const x of came) x.setAttribute('data-comes', '');
    room.append(copy);
    copy.addEventListener('animationend', (e) => { if (e.target !== copy) return; copy.remove(); for (const x of came) x.removeAttribute('data-comes'); });
  });
}
/** `what` is said to a screen reader once. Without it the shapes are decoration beside another status. */
export function Bones({ shape = 'rows', what }: { shape?: Shape; what?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current!, born = performance.now();
    // What is there almost at once, or is out of sight, never showed its bones, so there is nothing to hand over.
    return () => { if (performance.now() - born > 160 && el.offsetWidth && !matchMedia('(prefers-reduced-motion: reduce)').matches) handOver(el); };
  }, []);
  return <div ref={box} className={`bones b-${shape}`} role={what ? 'status' : undefined}>{what && <span className="sr">Reading {what}</span>}<div aria-hidden>{DRAW[shape]()}</div></div>;
}

const TABS = <nav className="tabs" aria-hidden style={{ overflow: 'hidden' }}>{[96, 120, 84, 104].map((w) => <B key={w} c="pill" w={w} h={32} />)}</nav>;
const TOOLS = <div className="tools" aria-hidden><B c="pill" w={320} h={40} /><B c="pill" w={128} h={40} /><B c="pill" w={128} h={40} /></div>;
/** Each page's shape, its own class, and whether tabs and tools stand above its list. */
const PAGE: Record<string, [Shape, string, boolean?]> = { followups: ['due', 'follow'], leads: ['cards', 'leads', true], customers: ['table', 'customers', true], pipeline: ['board', 'pipeline board'], calendar: ['week', 'calendar'], bookings: ['table', 'bookings'], reports: ['reports', 'reports'], settings: ['settings', 'settings'] };

/** A whole page whose code is still being fetched: the real heading, grey tools where the page has tools, and the page's own shape. */
export function PageBones({ page, title, head, tabs, month }: { page: string; title: string; head: ReactNode; tabs?: ReactNode; month?: boolean }) {
  const what = title.toLowerCase(), h1 = <h1 className="sr" tabIndex={-1}>{title}</h1>;
  if (page === 'today') return <div className="page today">{h1}<header className="dayhead"><div aria-hidden><B w={152} h={16} /><B w={280} h={32} /></div>{tabs && <div className="acts">{tabs}</div>}</header><Bones shape="today" what={what} /></div>;
  if (page === 'inbox') return <div className="inbox"><section className="talks">{head}{TABS}<div className="findrow" aria-hidden><div className="find"><B c="pill" h={40} /></div><B c="round" w={40} h={40} /></div><Bones shape="inbox" what={what} /></section><section className="rec wait"><div className="page record"><Bones shape="record" /></div></section></div>;
  if (page === 'record') return <div className="page record">{h1}<Bones shape="record" what={what} /></div>;
  if (page === 'finder') return <div className="page finder">{head}<div aria-hidden><B h={40} /></div><section className="card allleads"><header className="cardhead" aria-hidden><B w={96} h={24} /></header>{TABS}<Bones what={what} /></section></div>;
  if (page === 'import') return <div className="page importing">{head}<Bones shape="step" what={what} /></div>;
  const [shape, cls, tools] = PAGE[page] ?? ['rows', ''];
  return <div className={`page ${cls}`}>{head}{tools && TABS}{tools && TOOLS}<Bones shape={page === 'leads' && localStorage.getItem('people.look') === 'list' ? 'table' : page === 'calendar' && month ? 'month' : shape} what={what} /></div>;
}
