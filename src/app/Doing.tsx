// An action that Wayland prepared. It shows exactly what will be saved, every part can be changed, and only Save writes anything.
import { useEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import { stepsOf } from '../core/after.ts';
import { commandOf, momentOf, type Action, type Filled } from '../core/doing.ts';
import { LOST } from '../core/crm.ts';
import { NOW, TODAY, addDays, longDate } from '../core/model.ts';
import { readAmount } from '../core/money.ts';
import { HOW, cash, usual } from '../core/payments.ts';
import { TOMORROW, labelOf, openTasks, owesAnswer, placed, type Row } from '../core/rules.ts';
import { rowFor } from '../core/studio.ts';
import { Field, FormError, Tick, useErrorFocus } from './forms.tsx';
import { settle } from './leadchat.ts';
import { BY, firstOf, useForm, useKept, useStore } from './store.tsx';

const NONE = 'No reminder', cap = (x: string) => x[0].toUpperCase() + x.slice(1);
/** A few choices, all of them in view. */
const Picks = ({ label, value, set, options, error }: { label: string; value: string; set: (v: string) => void; options: string[]; error?: string }) => <div className="field"><span>{label}</span><div className="picks" role="group" aria-label={label}>{options.map((o) => <button key={o} type="button" className="btn small" aria-pressed={value === o} onClick={() => set(o)}>{o}</button>)}</div>{error && <p className="err" role="alert">{error}</p>}</div>;

export function Doing({ a, item }: { a: Action; item: number }) {
  const { state } = useStore(), row = rowFor(state, a.record_id), said = useRef<HTMLParagraphElement>(null), was = useRef(a.saved);
  useEffect(() => { if (a.saved && !was.current) said.current?.focus(); }, [a.saved]);
  if (a.saved) return <p className="didit" ref={said} tabIndex={-1}><Check aria-hidden className="i" />{typeof a.saved === 'string' ? a.saved : 'Saved.'}</p>;
  return a.gone || !row?.event || (a.kind === 'step' && !stepsOf(state, row.id).some((x) => x.id === a.step_id)) ? null : <Card a={a} item={item} row={row} />;
}
function Card({ a, item, row }: { a: Action; item: number; row: Row }) {
  const { state, run, kept } = useStore(), e = row.event!, who = labelOf(state, e), first = firstOf(row), step = a.kind === 'step' ? stepsOf(state, e.id).find((x) => x.id === a.step_id) : undefined, p = `do:${a.id}:`, money = state.money?.[e.id];
  if (!kept.has(`${p}key`)) kept.set(`${p}key`, a.id);
  // A customer who waits for an answer gets one before a follow-up is planned: until then a reminder is for the business itself.
  const own = a.kind === 'remind' && (a.own || openTasks(state, e.id).some(owesAnswer)), nobody = !e.owner && (a.kind === 'answered' || a.kind === 'remind');
  const f = useForm(p, () => undefined), bad = f.errors, ref = useErrorFocus(bad);
  const [x, set] = useKept<Filled>(`${p}x`, () => ({ text: a.kind === 'close' && !LOST.includes(a.text) ? '' : a.text, at: momentOf(a.happened_on), plan: 'on', on: a.remind_on ?? (a.kind === 'answered' ? TOMORROW : ''), none: '', amount: a.amount, how: a.how || usual(state, e.id), sure: false, over: false })), put = (y: Partial<Filled>) => set({ ...x, ...y });
  const title = { answered: e.channel === 'phone' ? `You called ${first}` : `You answered ${first}`, replied: `${cap(first)} replied`, remind: own ? 'A reminder for you' : `Follow up with ${first}`, note: 'A note', done: 'The job is done', step: `Done: ${step?.text ?? ''}`, payment: `${cap(first)} paid`, close: 'Close this enquiry' }[a.kind];
  const save = async () => {
    if (nobody && !(await run({ type: 'assign', key: `${a.id}:mine`, eventIds: [e.id], to: 'you' })).ok) return;
    let told = ''; const c = commandOf({ ...a, own }, e, x);
    if (a.kind === 'note' && !x.text.trim()) { f.setErrors({ text: 'Write something first.' }); return; }
    if (!(await f.send(c, '', (m) => { told = m; }))) return;
    if (a.kind === 'answered') for (const k of ['learn', 'words', 'copied', 'subject', 'tpl', 'ai', 'to']) kept.delete(`${row.id}:${k}`);
    settle(item, a.id, { saved: told || 'Saved.' });
  };
  const days = ([['Tomorrow', TOMORROW], ['In 3 days', addDays(TODAY, 3)], ['In a week', addDays(TODAY, 7)]] as const).filter(([, d]) => !e.day || d < e.day || e.stage === 'booked'), more = a.kind === 'payment' && !!money && (readAmount(x.amount).cents ?? 0) > money.owed, past = !!a.happened_on && a.happened_on < TODAY;
  const what = { replied: 'What they said', remind: 'What to do then', note: 'Note' }[a.kind as string];
  return <form ref={ref} className="chatcard doing" aria-label={`${title}, ${who}`} data-form="doing" noValidate onSubmit={(v) => { v.preventDefault(); void save(); }}>
    <h2>{title}</h2><p className="about">{who}<small>{placed(row.title, row.place)}</small>{a.kind === 'answered' && <small>{BY[e.channel]}{e.address ? ` to ${e.address}` : ''}</small>}</p><FormError text={bad?.form} />
    {what && <Field label={what} error={bad?.why ?? bad?.text ?? bad?.note}>{(y) => (a.kind === 'remind' ? <input {...y} type="text" maxLength={300} value={x.text} onChange={(v) => put({ text: v.target.value })} /> : <textarea {...y} rows={3} value={x.text} onChange={(v) => put({ text: v.target.value })} />)}</Field>}
    {(a.kind === 'answered' || a.kind === 'remind') && <><Picks label={a.kind === 'answered' ? 'Remind you' : 'When'} options={[...days.map(([name]) => name), ...(a.kind === 'answered' ? [NONE] : [])]} value={x.plan === 'none' ? NONE : days.find(([, d]) => d === x.on)?.[0] ?? ''} set={(o) => put(o === NONE ? { plan: 'none' } : { plan: 'on', on: days.find(([name]) => name === o)![1] })} />
      {x.plan === 'none' ? <Field label="Why not" error={bad?.next}>{(y) => <input {...y} type="text" maxLength={300} value={x.none} onChange={(v) => put({ none: v.target.value })} />}</Field> : <Field label="Day" error={bad?.on ?? bad?.next} hint={x.on ? longDate(x.on) : undefined}>{(y) => <input {...y} type="date" min={TOMORROW} value={x.on} onChange={(v) => put({ on: v.target.value })} />}</Field>}</>}
    {(a.kind === 'answered' || a.kind === 'replied') && (past || bad?.at) && <Field label="When it happened" error={bad?.at}>{(y) => <input {...y} type="datetime-local" max={NOW} value={x.at} onChange={(v) => put({ at: v.target.value })} />}</Field>}
    {a.kind === 'payment' && <>
      {money && <p className="hint">{cash(money.owed, money.currency)} is owed.</p>}
      <div className="pair"><Field label={`Amount${money ? ` in ${money.currency}` : ''}`} error={bad?.amount}>{(y) => <input {...y} inputMode="decimal" autoComplete="off" value={x.amount} onChange={(v) => put({ amount: v.target.value })} />}</Field><Field label="Paid on" error={bad?.on}>{(y) => <input {...y} type="date" max={TODAY} value={x.at.slice(0, 10)} onChange={(v) => put({ at: `${v.target.value}T12:00` })} />}</Field></div>
      {more && <Tick label="They paid more" checked={x.over} set={(over) => put({ over })} error={bad?.over} />}
      <Picks label="How" options={HOW} value={x.how} set={(how) => put({ how })} error={bad?.how} />
      <Tick label="I have seen this payment myself" checked={x.sure} set={(sure) => put({ sure })} error={bad?.confirmed} />
    </>}
    {a.kind === 'close' && <Picks label="Why it ended" options={LOST} value={x.text} set={(text) => put({ text })} error={bad?.reason} />}
    {nobody && <p className="hint">You will look after {who}.</p>}
    <div className="acts"><button className="btn main" type="submit" disabled={f.busy} aria-busy={f.busy}>{f.busy ? 'Saving' : 'Save'}</button><button type="button" className="btn" disabled={f.busy} onClick={() => settle(item, a.id, { gone: true }, `The user did not want this saved: ${a.kind}, about record ${a.record_id}.`)}>Not now</button></div>
  </form>;
}
