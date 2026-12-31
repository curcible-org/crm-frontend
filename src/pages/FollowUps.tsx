// Follow-ups: every promise to a customer, by the day it is due. Two weeks across the top show which days are heavy.
import { TODAY, addDays, dayNum, longDate, shortDate, weekday } from '../core/model.ts';
import { TOMORROW, inWords } from '../core/rules.ts';
import { ListChecks } from 'lucide-react';
import { allDue } from '../core/after.ts';
import { Empty, Flag, Head, Ready, Seg, Verb } from '../app/parts.tsx';
import { focusOn, useKept, useStore } from '../app/store.tsx';

const SHOWN = 8, KIND = { answer: 'Waiting for your answer', first: 'First message to write', follow: 'Follow up with the customer', own: 'Reminder for you', shoot: 'After the job' };
type Due = ReturnType<typeof allDue>[number];
export function FollowUps() {
  const { state, load } = useStore(), [whose, setWhose] = useKept<'all' | 'mine'>('f:whose', 'all');
  const every = allDue(state).filter((p) => whose === 'all' || (p.row.event!.owner && (state.looksAfter[p.row.id] ?? 'you') === 'you')), held = every.filter((p) => p.row.blocked && !p.step), list = every.filter((p) => !held.includes(p)), late = list.filter((p) => p.late), days = [...Array(14).keys()].map((i) => addDays(TODAY, i)), later = list.filter((p) => p.day > days[13]);
  const groups: [string, string, Due[]][] = [['late', 'Late', late], ...days.map((d): [string, string, Due[]] => [d, d === TODAY ? 'Today' : d === TOMORROW ? 'Tomorrow' : longDate(d), list.filter((p) => p.day === d)]), ['later', `After ${shortDate(days[13])}`, later], ['held', 'Do not contact', held]];
  return <div className="page follow">
    <Head title="Coming up" sub={load === 'ready' ? [[late.length, 'late'], [list.filter((p) => p.day === TODAY).length, 'for today'], [list.filter((p) => p.day > TODAY).length, 'coming up']].filter(([n]) => n).map(([n, w]) => `${n} ${w}`).join(', ') || 'Nothing planned' : ' '}><Seg label="Whose follow-ups" value={whose} set={setWhose} options={[['all', 'Everyone’s'], ['mine', 'Mine']]} /></Head>
    <Ready what="follow-ups" shape="due">
      <ol className="strip" aria-label="The next two weeks">{days.map((d) => { const n = list.filter((p) => p.day === d).length; return <li key={d} className={d === TODAY ? 'is' : ''}>{n ? <button onClick={() => focusOn(`[data-day="${d}"]`)}><span>{weekday(d)}</span> <b>{dayNum(d)}</b> <strong>{n}<span className="sr"> due</span></strong></button> : <span className="off"><span>{weekday(d)}</span><b>{dayNum(d)}</b></span>}</li>; })}</ol>
      {!list.length && !held.length && <Empty title={whose === 'mine' ? 'Nothing is due from you' : 'No follow-ups are set'}>{whose === 'mine' ? 'Someone else may still have follow-ups.' : 'Reminders you set appear here on their day.'}</Empty>}
      {groups.map(([id, title, rows]) => rows.length > 0 && <Day key={id} id={id} title={title} rows={rows} />)}
    </Ready>
  </div>;
}
function Day({ id, title, rows }: { id: string; title: string; rows: Due[] }) {
  const { href } = useStore(), [all, setAll] = useKept(`f:${id}`, false);
  return <section className={id === 'late' ? 'late' : ''}><h2 tabIndex={-1} data-day={id}>{title} <span className="n">{rows.length}</span></h2><ul>{(all ? rows : rows.slice(0, SHOWN)).map((p) => {
    const e = p.row.event!, owed = p.kind === 'answer';
    return <li key={p.id}><a className="line" href={href('record', p.row.id)}><span className={`when ${p.late ? 'late' : ''}`}>{owed ? p.row.owed.big : id === 'late' || id === 'later' || id === 'held' ? shortDate(p.day) : p.time || ''}{owed && <> <small>waiting</small></>}</span><span className="what"><strong>{owed && id !== 'held' ? `Answer ${p.row.event!.contactId ? p.row.who.split(' ')[0] : 'them'}` : inWords(p.why)}</strong><span>{p.row.who}, {p.row.title.toLowerCase()}</span></span><span className="reason">{id !== 'held' && <span className={`kind ${p.kind}`}>{KIND[p.kind]}</span>}{e.quote && e.stage !== 'booked' ? `Quote ends ${shortDate(e.quote.expires)}` : p.row.day ? `Event on ${shortDate(p.row.day)}` : p.row.date}<Flag row={p.row} /></span>{p.step ? <span className="verb"><ListChecks aria-hidden className="i" />Open</span> : <Verb row={p.row} own={p.kind === 'own'} />}</a></li>;
  })}</ul>{rows.length > SHOWN && <button className="btn quiet" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${rows.length}`}</button>}</section>;
}
