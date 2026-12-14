// After the shoot: "did it happen?", the steps that follow on one record, and the studio's own list in Settings.
import { Check, ListChecks, Plus, X } from 'lucide-react';
import { useId } from 'react';
import { TODAY, daysBetween, shortDate, type EventRec } from '../core/model.ts';
import { labelOf, placed, type Row } from '../core/rules.ts';
import { ASK, dueNow, isDone, partOf, stepsOf, ticked } from '../core/after.ts';
import { lateMoney, owedText } from '../core/payments.ts';
import { rowFor, stamp } from '../core/studio.ts';
import type { AnyCommand } from '../core/crm.ts';
import { FormError, Shell, useErrorFocus } from './forms.tsx';
import { Tile } from './parts.tsx';
import { focusOn, useForm, useKept, useStore } from './store.tsx';

export function useDone() { const { run, newKey } = useStore(); return (eventId: string, done: boolean) => run({ type: 'done', key: newKey(), eventId, done }); }
/** The three answers when a shoot's last day is over. */
export function Happened({ row, main }: { row: Row; main?: boolean }) {
  const { open } = useStore(), done = useDone(), small = main ? '' : ' small';
  return <p className="acts"><button className={`btn${main ? ' main' : small}`} aria-label={`Mark as done: ${row.who}`} onClick={async () => { if ((await done(row.id, true)).ok) focusOn(main ? '.next h2' : 'h1'); }}><Check aria-hidden className="i" />Mark as done</button><button className={`btn${small}`} onClick={() => open('change', row)}>Change booking</button><button className={`btn${small}`} onClick={() => open('cancel', row)}>Cancel this booking</button></p>;
}
export function AfterShoot({ event: e }: { event: EventRec }) {
  const { state, run, newKey, open } = useStore(), list = stepsOf(state, e.id), b = state.bookings[e.id], m = state.money?.[e.id]; if (!isDone(state, e.id)) return null;
  return <section className="facts after"><h2>After the shoot</h2><p className="hint">Marked as done on {shortDate(b.done!.on)} by {b.done!.by}.{list.length > 0 && partOf(state, e) === 'finished' && ' Every step is done.'}</p>
    {list.length > 0 ? <ul className="steps">{list.map((x) => { const ok = ticked(state, e.id, x), late = !ok && x.due < TODAY, sub = <small className={late ? 'late' : ''}>{x.done && !x.money ? `${stamp(x.done.at)}, ${x.done.by}` : ok ? 'Nothing is owed' : `${late ? 'Was due' : 'Due'} ${shortDate(x.due)}${x.money && m ? `, ${owedText(state, e.id, m)} is owed` : ''}`}</small>;
      return <li key={x.id}>{x.money ? <div><span className={`autotick ${ok ? 'did' : ''}`}>{ok && <Check aria-hidden className="i" />}</span><span><span className="sr">{ok ? 'Done: ' : 'Not done: '}</span>{x.text}{sub}{!ok && <small>Ticks itself when nothing is owed</small>}</span></div> : <label><input type="checkbox" checked={ok} onChange={(v) => void run({ type: 'step', key: newKey(), eventId: e.id, stepId: x.id, done: v.target.checked })} /><span>{x.text}{sub}</span></label>}</li>; })}</ul> : <p>There are no steps for this shoot.</p>}
    <p className="acts"><button className="btn small" onClick={() => open('steps', undefined, undefined, undefined, { id: e.id })}>{list.length ? 'Change the steps' : 'Add a step'}</button></p></section>;
}
interface Line { id?: string; text: string; when: string; money?: boolean }
/** The same few fields for one shoot (a day) and for the studio's list (a number of days). */
function Lines({ lines, set, kind, errors, name }: { lines: Line[]; set: (l: Line[]) => void; kind: 'day' | 'days'; errors?: Record<string, string>; name: string }) {
  const id = useId(), change = (i: number, x: Partial<Line>) => set(lines.map((l, j) => (j === i ? { ...l, ...x } : l))), one = Object.entries(errors ?? {}).find(([k]) => k.startsWith(`${name}.`)), error = errors?.[name] ?? one?.[1], at = one ? Number(one[0].split('.')[1]) : errors?.[name] ? 0 : -1;
  return <fieldset className="lines" aria-describedby={error ? id : undefined}><legend>Steps</legend>
    {lines.map((l, i) => <div key={i} className={`step1 ${kind}`}><input aria-label={`Step ${i + 1}, what to do`} placeholder="What to do" maxLength={200} value={l.text} aria-invalid={at === i || undefined} onChange={(e) => change(i, { text: e.target.value })} />
      {kind === 'day' ? <input aria-label={`Step ${i + 1}, due on`} type="date" value={l.when} aria-invalid={at === i || undefined} onChange={(e) => change(i, { when: e.target.value })} /> : <span className="unit"><input aria-label={`Step ${i + 1}, days after the shoot`} inputMode="numeric" value={l.when} aria-invalid={at === i || undefined} onChange={(e) => change(i, { when: e.target.value })} />days</span>}
      <button type="button" className="btn icon" aria-label={`Remove step ${i + 1}${l.text && `, ${l.text}`}`} onClick={() => set(lines.filter((_, j) => j !== i))}><X aria-hidden className="i" /></button>{l.money && <small>Ticks itself when nothing is owed</small>}</div>)}
    {lines.length < 20 && <button type="button" className="btn small" onClick={() => set([...lines, { text: '', when: '' }])}><Plus aria-hidden className="i" />Add a step</button>}
    {error && <p id={id} className="err">{error}</p>}</fieldset>;
}
export function StepsForm({ id, done }: { id: string; done: (id?: string) => void }) {
  const { state } = useStore(), p = `${id}:steps:`, f = useForm(p, done), [lines, set] = useKept<Line[]>(`${p}lines`, () => { const l = stepsOf(state, id).map((x): Line => ({ id: x.id, text: x.text, when: x.due, money: x.money })); return l.length ? l : [{ text: '', when: '' }]; });
  const cmd: AnyCommand = { type: 'steps', key: f.key, eventId: id, steps: lines.map((l) => ({ ...(l.id && { id: l.id }), text: l.text.trim(), due: l.when })) };
  return <Shell name="steps" busy={f.busy} errors={f.errors} command={cmd} submit="Save steps" onSubmit={() => void f.send(cmd)} after="Only this shoot changes. The studio’s own list stays as it is."><Lines lines={lines} set={set} kind="day" errors={f.errors} name="steps" /></Shell>;
}
export function Checklist({ owner }: { owner: boolean }) {
  const { state } = useStore(), list = state.checklist ?? [], p = 's:after:', f = useForm(p, () => undefined), ref = useErrorFocus(f.errors), [lines, set] = useKept<Line[] | null>(`${p}lines`, null), now = lines ?? list.map((i): Line => ({ id: i.id, text: i.text, when: String(i.days), money: i.money }));
  if (!owner) return list.length ? <ul className="people">{list.map((i) => <li key={i.id}><strong>{i.text}</strong><span>{i.days} {i.days === 1 ? 'day' : 'days'} after</span></li>)}</ul> : <p>The studio has no steps yet. An owner can add them.</p>;
  return <form ref={ref} data-form="checklist" noValidate onSubmit={(e) => { e.preventDefault(); void f.send({ type: 'checklist', key: f.key, items: now.map((l) => ({ ...(l.id && { id: l.id }), text: l.text.trim(), days: /^\d+$/.test(l.when.trim()) ? Number(l.when) : -1, ...(l.money && { money: true }) })) }); }}><FormError text={f.errors?.form} />
    <Lines lines={now} set={set} kind="days" errors={f.errors} name="items" />
    {!now.some((l) => l.money) && now.length < 20 && <p><button type="button" className="link" onClick={() => set([...now, { text: 'Collect the balance', when: '21', money: true }])}>Add “Collect the balance”, which ticks itself</button></p>}
    <p className="acts"><button className="btn" type="submit" disabled={f.busy}>{f.busy ? 'Saving' : 'Save steps'}</button></p><p className="hint">Shoots that are already marked as done keep their steps.</p></form>;
}
/** Today's part: shoots nobody has said anything about, and steps that are due. Late money has its own block. */
export const afterToday = (s: Parameters<typeof dueNow>[0]) => { const unpaid = new Set(lateMoney(s).map((x) => x.event.id)); return dueNow(s).filter((d) => !(unpaid.has(d.eventId) && stepsOf(s, d.eventId).find((x) => x.id === d.stepId)?.money)); };
export function AfterToday() {
  const { state, href } = useStore(), list = afterToday(state), [all, setAll] = useKept('t:after', false); if (!list.length) return null;
  return <section><h2>After a shoot <span className="n">{list.length}</span></h2><ol>{(all ? list : list.slice(0, 6)).map((d) => { const row = rowFor(state, d.eventId), n = daysBetween(d.on, TODAY); if (!row) return null; return <li key={d.eventId + d.stepId}><a className="line" href={href('record', d.eventId)}><span className={`when ${n ? 'late' : ''}`}>{n ? `${n} ${n === 1 ? 'day' : 'days'}` : 'Today'}{n > 0 && <small>late</small>}</span><Tile day={row.day} note={row.date} /><span className="what"><strong>{labelOf(state, row.event!)}</strong><span>{placed(row.title, row.place)}</span></span><span className="reason">{d.text}</span><span className="verb"><ListChecks aria-hidden className="i" />Open</span></a>{d.stepId === ASK && <Happened row={row} />}</li>; })}</ol>{list.length > 6 && <button className="btn quiet" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${list.length}`}</button>}</section>;
}
