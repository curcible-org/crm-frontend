// Payments that people record by hand: what was agreed, what came in, and what is due when. The app takes no money itself.
import { useId, useState } from 'react';
import { Plus, TriangleAlert, Undo2, X } from 'lucide-react';
import { TODAY, shortDate } from '../core/model.ts';
import { formatCents, readAmount, stored } from '../core/money.ts';
import { HOW, cash, filled, owedText, paymentsOf, planOf, unsure, usual, type Payment, type TypedPart } from '../core/payments.ts';
import type { AnyCommand } from '../core/crm.ts';
import { Field, Shell, Tick } from './forms.tsx';
import { useForm, useKept, useStore, type Errors } from './store.tsx';

type P = { id: string; done: (id?: string) => void };
export const How = ({ a, value, set }: { a: object; value: string; set: (v: string) => void }) => <select {...a} value={value} onChange={(e) => set(e.target.value)}><option value="">Choose</option>{HOW.map((h) => <option key={h}>{h}</option>)}</select>;

export function Money({ id, closed }: { id: string; closed?: boolean }) {
  const { state, open } = useStore(), m = state.money?.[id], list = paymentsOf(state, id), to = (form: 'pay' | 'refund' | 'plan') => open(form, undefined, undefined, undefined, { id });
  if (!m) return null;
  const parts = m.agreed === null ? [] : filled(planOf(state, id), m.paid), unknown = unsure(state, id);
  return <section className="facts money"><h2>Money</h2>
    {m.agreed === null ? <p>{m.paid > 0 ? `${cash(m.paid, m.currency)} was paid. Nothing is owed any more.` : 'Everything that was paid was given back or crossed out.'}</p>
      : <dl><div><dt>Agreed</dt><dd>{cash(m.agreed, m.currency)}</dd></div><div><dt>Paid</dt><dd>{cash(m.paid, m.currency)}{unknown && <small>A deposit was received, but not how much</small>}</dd></div><div><dt>Still owed</dt><dd>{owedText(state, id, m, true)}</dd></div></dl>}
    {m.late > 0 && <p className="latemoney"><TriangleAlert aria-hidden className="i" />{cash(m.late, m.currency)} is late{m.late_since && ` since ${shortDate(m.late_since)}`}</p>}
    {m.over > 0 && <p>Paid {cash(m.over, m.currency)} more than agreed.</p>}
    {parts.length > 0 && <><h3>Due</h3><ul className="parts">{parts.map((p) => <li key={p.id}><span>{p.what}<small>{shortDate(p.due)}</small></span><span>{formatCents(p.cents)}<small className={p.missing && p.due < TODAY ? 'late' : ''}>{!p.missing ? 'Paid' : p.missing < p.cents ? `${formatCents(p.missing)} missing` : p.due < TODAY ? 'Late' : 'Not paid yet'}</small></span></li>)}</ul></>}
    {list.length > 0 && <><h3>Recorded</h3><ul className="parts paid">{list.map((p) => <Row key={p.id} p={p} id={id} />)}</ul></>}
    <p className="acts">{!closed && m.agreed !== null && <button className="btn small" onClick={() => to('pay')}>{unknown ? 'Add the deposit amount' : 'Record a payment'}</button>}{m.paid > 0 && <button className="btn small" onClick={() => to('refund')}>Record a refund</button>}{!closed && m.agreed !== null && <button className="btn small" onClick={() => to('plan')}>{parts.length ? 'Change what is due when' : 'Say what is due when'}</button>}</p></section>;
}
function Row({ p, id }: { p: Payment; id: string }) {
  const { open } = useStore(), what = p.kind === 'refund' ? 'Refund' : 'Payment', sum = `${p.kind === 'refund' ? '-' : ''}${formatCents(p.cents)}`;
  return <li><span>{p.crossed ? <><span className="sr">Crossed out: </span><s>{what}, {p.how}</s></> : `${what}, ${p.how}`}<small>{shortDate(p.on)}, recorded by {p.by}</small>{p.note && <small>{p.note}</small>}{p.crossed && <small className="late">Crossed out by {p.crossed.by}: {p.crossed.reason}</small>}</span>
    <span>{p.crossed ? <s>{sum}</s> : sum}{!p.crossed && <button className="link" aria-label={`Cross out ${what.toLowerCase()} of ${formatCents(p.cents)}, ${shortDate(p.on)}`} onClick={() => open('crossOut', undefined, undefined, undefined, { id, paymentId: p.id })}>Cross out</button>}</span></li>;
}

export function PayForm({ id, kind, done }: P & { kind: 'payment' | 'refund' }) {
  const { state } = useStore(), m = state.money?.[id], p = `${id}:${kind}:`, f = useForm(p, done), x = f.errors, refund = kind === 'refund';
  const [amount, setAmount] = useKept(`${p}amount`, ''), [on, setOn] = useKept(`${p}on`, TODAY), [how, setHow] = useKept(`${p}how`, ''), [note, setNote] = useKept(`${p}note`, ''), [over, setOver] = useKept(`${p}over`, false), [sure, setSure] = useKept(`${p}sure`, false);
  if (!m) return <p>This booking is no longer here.</p>;
  const more = !refund && (readAmount(amount).cents ?? 0) > m.owed, cmd: AnyCommand = { type: 'pay', key: f.key, eventId: id, kind, on, amount, how, note: note.trim(), ...(more && over && { over }), confirmed: sure };
  const next = refund ? undefined : filled(planOf(state, id), m.paid).find((y) => y.missing), last = refund ? '' : usual(state, id);
  return <Shell name={refund ? 'refund' : 'pay'} busy={f.busy} errors={x} command={cmd} submit={refund ? 'Save refund' : 'Save payment'} onSubmit={() => void f.send(cmd)} after="Only this record changes. The app moves no money and tells nobody.">
    <p>{refund ? `${cash(m.paid, m.currency)} was paid.` : unsure(state, id) ? `A deposit was received, but not how much. ${cash(m.agreed ?? 0, m.currency)} was agreed.` : `${cash(m.owed, m.currency)} is still owed.`}</p>
    {next && readAmount(amount).cents !== next.missing && <p className="quick"><button type="button" className="btn small" onClick={() => setAmount(formatCents(next.missing))}>{next.what}, {cash(next.missing, m.currency)}</button></p>}
    <div className="pair"><Field label={`Amount in ${m.currency}`} error={x?.amount}>{(a) => <input {...a} inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field><Field label={refund ? 'Given back on' : 'Paid on'} error={x?.on}>{(a) => <input {...a} type="date" max={TODAY} value={on} onChange={(e) => setOn(e.target.value)} />}</Field></div>
    {more && <Tick label="They paid more" checked={over} set={setOver} error={x?.over} />}
    <Field label="How" error={x?.how}>{(a) => <How a={a} value={how} set={setHow} />}</Field>
    {last && !how && <p className="quick"><button type="button" className="btn small" onClick={() => setHow(last)}>{last}, like last time</button></p>}
    <Field label="Note" hint="Optional" error={x?.note}>{(a) => <input {...a} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
    <Tick label={refund ? 'I have sent this refund myself' : 'I have seen this payment myself'} checked={sure} set={setSure} error={x?.confirmed} />
  </Shell>;
}
export function CrossOut({ id, paymentId, done }: P & { paymentId: string }) {
  const { state } = useStore(), it = state.payments?.[id]?.find((y) => y.id === paymentId), p = `${id}:cross:${paymentId}:`, f = useForm(p, done), [reason, setReason] = useKept(`${p}why`, ''), cmd: AnyCommand = { type: 'crossOut', key: f.key, eventId: id, paymentId, reason: reason.trim() };
  if (!it) return <p>This payment is no longer here.</p>;
  return <Shell name="crossout" busy={f.busy} errors={f.errors} command={cmd} back="Keep it" submit="Cross it out" onSubmit={() => void f.send(cmd)} after="It stays visible with your reason and is not counted any more.">
    <p>{it.kind === 'refund' ? 'Refund' : 'Payment'} of {cash(it.cents, it.currency)}, {it.how}, {shortDate(it.on)}.</p>
    <Field label="Why" error={f.errors?.reason} hint="For example: typed twice">{(a) => <input {...a} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field></Shell>;
}

/** The parts of the agreed amount. They have to add up to it, and the app says how much is left. */
export function Parts({ parts, set, agreed, currency, errors }: { parts: TypedPart[]; set: (p: TypedPart[]) => void; agreed: number; currency: string; errors: Errors }) {
  const id = useId(), change = (i: number, x: Partial<TypedPart>) => set(parts.map((p, j) => (j === i ? { ...p, ...x } : p))), one = Object.entries(errors ?? {}).find(([k]) => /^parts\.\d+$/.test(k)), error = errors?.parts ?? one?.[1], at = one ? Number(one[0].slice(6)) : -1;
  const left = agreed - parts.reduce((n, p) => n + (readAmount(p.amount).cents ?? 0), 0);
  return <fieldset className="lines" aria-describedby={error ? id : undefined}><legend>What is due when</legend>
    {parts.map((p, i) => { const bad = at === i || (!!errors?.parts && i === 0) ? true : undefined; return <div key={i} className="part1"><input aria-label={`Part ${i + 1}, what`} placeholder="What" maxLength={100} value={p.what} aria-invalid={bad} onChange={(e) => change(i, { what: e.target.value })} /><input aria-label={`Part ${i + 1}, amount`} placeholder="Amount" inputMode="decimal" value={p.amount} aria-invalid={bad} onChange={(e) => change(i, { amount: e.target.value })} /><input aria-label={`Part ${i + 1}, due on`} type="date" value={p.due} aria-invalid={bad} onChange={(e) => change(i, { due: e.target.value })} /><button type="button" className="btn icon" aria-label={`Remove part ${i + 1}`} onClick={() => set(parts.filter((_, j) => j !== i))}><X aria-hidden className="i" /></button></div>; })}
    {parts.length < 6 && <button type="button" className="btn small" onClick={() => set([...parts, { what: '', amount: left > 0 ? formatCents(left) : '', due: '' }])}><Plus aria-hidden className="i" />Add a part</button>}
    {parts.length > 0 && <p className="total" role="status"><span>{left < 0 ? 'Too much' : left ? 'Not divided yet' : 'Adds up to'}</span><strong>{cash(left ? Math.abs(left) : agreed, currency)}</strong></p>}
    {error && <p id={id} className="err"><TriangleAlert aria-hidden className="i" />{error}</p>}</fieldset>;
}
export const typed = (parts: { what: string; cents: number; due: string }[]): TypedPart[] => parts.map((p) => ({ what: p.what, amount: formatCents(p.cents), due: p.due }));
export function PlanForm({ id, done }: P) {
  const { state } = useStore(), e = state.events.find((y) => y.id === id), b = stored(state.bookings[id]?.amount), was = planOf(state, id), p = `${id}:plan:`, f = useForm(p, done), [fresh] = useState(!was.length);
  const [parts, setParts] = useKept<TypedPart[]>(`${p}parts`, () => (was.length ? typed(was) : [{ what: 'Deposit', amount: '', due: TODAY }, { what: 'Balance', amount: '', due: e?.day ?? '' }]));
  if (!b) return <p>This booking has no agreed amount, so nothing can be divided yet.</p>;
  const cmd: AnyCommand = { type: 'plan', key: f.key, eventId: id, parts };
  return <Shell name="plan" busy={f.busy} errors={f.errors} command={cmd} submit="Save" onSubmit={() => void f.send(cmd)} after={parts.length ? 'You see it on Today when a part is late. Nobody is written to.' : 'There are no dates any more, so nothing is ever late.'}>
    <p>{cash(b.cents, b.currency)} was agreed.</p><Parts parts={parts} set={setParts} agreed={b.cents} currency={b.currency} errors={f.errors} />
    {!fresh && parts.length > 0 && <p><button type="button" className="link" onClick={() => setParts([])}><Undo2 aria-hidden className="i" /> Remove all parts</button></p>}</Shell>;
}
