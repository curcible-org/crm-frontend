// How a conversation with Wayland opens: the day as one list, read from the business's own records. Nothing here asks the assistant.
import { AlarmClock, ArrowRight, CalendarCheck, ListChecks, MessageCircle, ReceiptText, SearchCheck, TriangleAlert, UserPlus, type LucideIcon } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { linesOf, type Kind, type Line } from '../core/brief.ts';
import { NOW, TODAY, longDate, weekday } from '../core/model.ts';
import type { Studio } from '../core/studio.ts';
import { afterToday } from './after.tsx';
import { useFound } from './found.ts';
import { Ready, contests } from './parts.tsx';
import { first, goodNew, toCheck } from './reallead.ts';
import { useMe } from './session.ts';
import { SetupLine } from './setup.tsx';
import { useKept, useStore } from './store.tsx';
import { LeadCards } from './ChatPanel.tsx';
import { useLeadChat } from './leadchat.ts';
import { Work, canWork, toWork, type Open } from './Work.tsx';

export const ICONS: Record<Kind, [LucideIcon, string]> = { answer: [MessageCircle, 'To answer'], late: [AlarmClock, 'Late'], money: [ReceiptText, 'Late payment'], after: [ListChecks, 'After a job'], today: [CalendarCheck, 'Due today'], check: [SearchCheck, 'Check the post'] };
const SHOWN = 6;
export const dayLines = (s: Studio) => linesOf(s, afterToday(s));

export function Opening({ home, open }: { home: boolean; open?: Open }) {
  const { state, href, kept, route, load } = useStore(), { leads } = useFound(), me = useMe(), { thinking } = useLeadChat(), [all, setAll] = useKept('w:all', false);
  const lines = dayLines(state), n = lines.length, can = (l: Line) => !l.blocked && canWork(state, l.id), start = lines.find(can), clash = contests(state), fresh = (leads ?? []).filter((l) => toCheck(l) && !l.blocked && goodNew(l)).sort(first);
  const hour = +NOW.slice(11, 13), hello = `${hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'}, ${me.user.name.trim().split(/\s+/)[0]}`;
  const from = () => { if (home) kept.set('from', 'wayland'); }; // from the whole page, the way back from a record leads here
  const now = open ? lines.findIndex((l) => l.key === open.at) : -1, was = useRef(-1), choose = (key: string) => { open!.set(key); if (key) toWork(); };
  // When the open one is finished it leaves the list, and the next one opens in its place.
  useEffect(() => {
    if (now >= 0) { was.current = now; return; }
    if (!open || was.current < 0 || load !== 'ready') return;
    const next = open.at ? lines.slice(was.current).find(can) ?? start : undefined; was.current = -1;
    if (open.at && !open.at.startsWith('said:') && open.at !== 'leads') { open.set(next?.key ?? ''); if (next) toWork(); }
  });
  return <section className="opening" aria-label="Today">
    <header><h2>{hello}</h2><p>{weekday(TODAY, true)}, {longDate(TODAY).split(', ')[1]}{load === 'ready' && <>. <strong>{n ? `${n} ${n === 1 ? 'thing needs' : 'things need'} you.` : 'Nothing is due.'}</strong></>}</p></header>
    <Ready what="today’s list">
      {home && <SetupLine />}
      {n > 0 && <ol className="due">{(all ? lines : lines.slice(0, Math.max(SHOWN, now + 1))).map((l, i) => {
        const [I, kind] = ICONS[l.kind], text = <><span className={`kind ${l.late ? 'late' : ''}`} title={kind}><I aria-hidden className="i" /><span className="sr">{kind}</span></span><span className="body"><strong>{l.who}</strong><span>{l.what}</span><span>{l.why}</span></span><span className={`tag ${l.late ? 'late' : ''}`}>{l.when}</span></>;
        return <li key={l.key}>{open && canWork(state, l.id) ? <button className="row1" aria-expanded={i === now} onClick={() => choose(i === now ? '' : l.key)}>{text}</button> : <a className="row1" href={href('record', l.id)} onClick={from} aria-current={route.page === 'record' && route.id === l.id ? 'true' : undefined}>{text}</a>}{i === now && <Work id={l.id} kind={l.kind} step={l.kind === 'after' ? l.key.slice(l.id.length + 1) : undefined} />}</li>;
      })}</ol>}
      {n > SHOWN && <button className="btn quiet" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${n}`}</button>}
      <div className="more">
        {open && start && now < 0 && <button className="btn main" onClick={() => choose(start.key)}>Start with the first one<ArrowRight aria-hidden className="i" /></button>}
        {clash.length > 0 && <a className="btn" href={href('calendar', clash[0].day)}><TriangleAlert aria-hidden className="i" />{clash.length} date {clash.length === 1 ? 'conflict' : 'conflicts'}</a>}
        {fresh.length > 0 && (open ? <button className="btn" aria-expanded={open.at === 'leads'} onClick={() => open.set(open.at === 'leads' ? '' : 'leads')}><UserPlus aria-hidden className="i" />{fresh.length} new {fresh.length === 1 ? 'lead' : 'leads'}</button> : <a className="btn" href={href('leads')}><UserPlus aria-hidden className="i" />{fresh.length} new {fresh.length === 1 ? 'lead' : 'leads'}</a>)}
        <a className="btn" href={href('today')}>See the full day</a>
      </div>
      {open?.at === 'leads' && fresh.length > 0 && <LeadCards leads={fresh} busy={thinking} />}
    </Ready>
  </section>;
}
