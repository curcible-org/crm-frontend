// Every form that changes a record, in one dialog. The daily work (write, send, remind) has its own place: NextStep.tsx.
import { cloneElement, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Ban, Copy, Eye, Plus, TriangleAlert, X } from 'lucide-react';
import { HEARD, NOW, aTrade, TODAY, addDays, longDate, shortDate, type Channel, type Task } from '../core/model.ts';
import { TOMORROW, askOf, consequences, digits, labelOf, openTasks, owesAnswer, ownOf, type Command, type Row } from '../core/rules.ts';
import { daysOf, roomOn } from '../core/capacity.ts';
import { EXAMPLE, formatCents, readAmount } from '../core/money.ts';
import { blankLine, quoteText, quotesOf, signed, total, type Typed } from '../core/stage2.ts';
import { CANCELLED, LOST, isRemote, reachText, type AnyCommand, type CrmCommand } from '../core/crm.ts';
import { byWhom, TEAM, rowFor, sameDay, stamp, willSay, type BookCommand } from '../core/studio.ts';
import { Places } from './parts.tsx';
import { Lines, useCopy } from './quotes.tsx';
import { EraseForm } from './erase.tsx';
import { CustomerForm, MergeForm } from './people.tsx';
import { isDone } from '../core/after.ts';
import { StepsForm } from './after.tsx';
import { CrossOut, How, Parts, PayForm, PlanForm, typed } from './payments.tsx';
import { cash, planOf, type TypedPart } from '../core/payments.ts';
import { customers } from '../core/customers.ts';
import { useMe } from './session.ts';
import { wrong } from '../core/typed.ts';
import { loadLeads, useFound, type FoundLead } from './found.ts';
import { post, said } from './api.ts';
import { nameOf as leadName } from './reallead.ts';
import { CONFLICT, type Same } from './sync.ts';
import { DOUBT } from './NextStep.tsx';
import { focusOn, useAnswers, useForm, useKept, useStore, type Errors, type FormId } from './store.tsx';

export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: (p: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true }) => ReactNode }) {
  // Said when the field is left, and taken back as soon as it is typed in again. What the save says comes first.
  const id = useId(), [early, setEarly] = useState(''), bad = error || early;
  return <div className="field" onBlur={(e) => setEarly(wrong(e.target as unknown as HTMLInputElement))} onInput={() => { if (early) setEarly(''); }}><label htmlFor={id}>{label}</label>{children({ id, 'aria-describedby': bad || hint ? `${id}n` : undefined, 'aria-invalid': bad ? true : undefined })}{(bad || hint) && <p id={`${id}n`} className={bad ? 'err' : 'hint'}>{bad && <TriangleAlert aria-hidden className="i" />}{bad || hint}</p>}</div>;
}
export function Tick({ label, checked, set, error }: { label: string; checked: boolean; set: (v: boolean) => void; error?: string }) {
  const id = useId();
  return <div className="tick"><label><input type="checkbox" checked={checked} onChange={(e) => set(e.target.checked)} aria-invalid={error ? true : undefined} aria-describedby={error ? id : undefined} /><span>{label}</span></label>{error && <p id={id} className="err"><TriangleAlert aria-hidden className="i" />{error}</p>}</div>;
}
/** Moves the cursor to the first problem after a save is refused. */
export function useErrorFocus(errors: Errors) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (errors) (ref.current?.querySelector<HTMLElement>('.formerr, [aria-invalid]'))?.focus(); }, [errors]);
  return ref;
}
export const FormError = ({ text }: { text?: string }) => (text ? <p className="formerr" tabIndex={-1} role="alert"><TriangleAlert aria-hidden className="i" />{text}</p> : null);

const RULES = new Set(['receiveForm', 'claim', 'logContact', 'recordReply', 'closeFollowUp', 'addEnquiry']);
export function Shell({ name, errors, command, submit, onSubmit, after, onCancel, back = 'Cancel', busy, row, children }: { name: string; errors: Errors; command: AnyCommand; busy: boolean; row?: Row; submit: string | null; onSubmit: () => void; after?: string; onCancel?: () => void; back?: string; children: ReactNode }) {
  const { state, shut } = useStore(), ref = useErrorFocus(errors), will = after ?? (!isRemote(command) && RULES.has(command.type) ? willSay(consequences(state, command as Command)) : '');
  return (
    <form ref={ref} data-form={name} noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); if (submit) onSubmit(); }}>
      <div className="mid"><FormError text={errors?.form} />{errors?.form === CONFLICT && row && <Changed id={row.id} />}{children}
      {will && <p className="will"><strong>When you save:</strong> {will}</p>}</div>
      <p className="acts">{submit && <button className="btn main" type="submit" disabled={busy}>{busy ? 'Saving' : submit}</button>}<button className="btn" type="button" onClick={() => { onCancel?.(); shut(); }}>{submit ? back : 'Close'}</button></p>
    </form>
  );
}
type P = { row: Row; done: (id?: string) => void };
const first = (row: Row) => (row.event?.contactId ? row.who.split(' ')[0] : 'the customer'), First = (row: Row) => { const x = first(row); return x[0].toUpperCase() + x.slice(1); };

/** The questions still open for this customer, each with a place for the answer. */
export function Answers({ row, legend, answers: [v, set] }: { row: Row; legend: string; answers: ReturnType<typeof useAnswers> }) {
  const open = row.event!.missing;
  return open.length ? <fieldset className="answers"><legend>{legend}</legend>{open.map((m) => <Field key={m.label} label={m.label} hint={askOf(row.event!, m)}>{(a) => <input {...a} type={m.label === 'Exact date' ? 'date' : 'text'} min={m.label === 'Exact date' ? TODAY : undefined} value={v[m.label] ?? ''} autoComplete="off" onChange={(x) => set({ ...v, [m.label]: x.target.value })} />}</Field>)}</fieldset> : null;
}
/** The further days of one event, for example the evening before a wedding. */
function OtherDays({ days, set, error }: { days: string[]; set: (d: string[]) => void; error?: string }) {
  const id = useId();
  return <fieldset className="otherdays" aria-describedby={error ? id : undefined}><legend>{days.length ? 'Other days of this event' : 'Does it take more than one day?'}</legend>
    {days.map((d, i) => <p key={i}><input type="date" aria-label={`Other day ${i + 1}`} aria-invalid={error ? true : undefined} min={TODAY} value={d} onChange={(x) => set(days.map((y, j) => (j === i ? x.target.value : y)))} /><button type="button" className="btn icon" aria-label={`Remove other day ${i + 1}`} onClick={() => set(days.filter((_, j) => j !== i))}><X aria-hidden className="i" /></button></p>)}
    {days.length < 6 && <button type="button" className="btn small" onClick={() => set([...days, ''])}><Plus aria-hidden className="i" />Add a day</button>}
    {error && <p id={id} className="err"><TriangleAlert aria-hidden className="i" />{error}</p>}</fieldset>;
}

function Reply({ row, done }: P) {
  const { kept } = useStore(), answers = useAnswers(row), [learned] = answers, p = `${row.id}:reply:`, f = useForm(p, (id) => { kept.delete(`${row.id}:learn`); done(id); }), [at, setAt] = useKept(`${p}at`, ''), [note, setNote] = useKept(`${p}note`, ''), cmd: CrmCommand = { type: 'recordReply', key: f.key, eventId: row.id, at: at || NOW, note, learned };
  return <Shell name="reply" busy={f.busy} row={row} errors={f.errors} command={cmd} submit="Save their reply" onSubmit={() => { setAt(at || NOW); void f.send(cmd); }}>
    <Field label="What they said" hint="Optional">{(x) => <textarea {...x} rows={4} value={note} onChange={(v) => setNote(v.target.value)} />}</Field>
    <Answers row={row} answers={answers} legend="Did they answer any of these?" />
    <Field label="When it arrived" error={f.errors?.at}>{(x) => <input {...x} type="datetime-local" value={at || NOW} max={NOW} onChange={(v) => setAt(v.target.value)} />}</Field>
  </Shell>;
}
function Close({ row, done }: P) {
  const p = `${row.id}:close:`, f = useForm(p, done), [reason, setReason] = useKept(`${p}reason`, ''), cmd: CrmCommand = { type: 'closeFollowUp', key: f.key, eventId: row.id, reason };
  return <Shell name="close" busy={f.busy} row={row} errors={f.errors} command={cmd} submit="Close follow-up" onSubmit={() => f.send(cmd)}>
    <Field label="Why close it" error={f.errors?.reason}>{(x) => <input {...x} type="text" value={reason} onChange={(v) => setReason(v.target.value)} />}</Field>
  </Shell>;
}
/** What somebody else just did to this record, so it can be compared with what is typed here. */
function Changed({ id }: { id: string }) {
  const { state } = useStore(), last = state.history.filter((h) => h.subjectId === id).slice(-2).reverse();
  return last.length ? <div className="note care"><div><strong>Latest on this record</strong><ul>{last.map((h) => <li key={h.id}>{h.text}. {h.by}, {stamp(h.at)}</li>)}</ul></div></div> : null;
}
/** The server found somebody with the same number or email. Nothing is joined without an answer. */
export function Who({ matches, who, set, error }: { matches: Same[]; who: string; set: (id: string) => void; error?: string }) {
  const { state } = useStore();
  return <fieldset className="when" aria-label="Is this the same person?"><legend>Is this the same person?</legend>
    {matches.map((m) => <label key={m.contactId}><input type="radio" name="same" checked={who === m.contactId} aria-invalid={error ? true : undefined} onChange={() => set(m.contactId)} /><span><strong>Yes, {m.name}</strong> {m.eventIds.map((id) => state.events.find((e) => e.id === id)?.title).filter(Boolean).join(', ')}</span></label>)}
    <label><input type="radio" name="same" checked={who === 'new'} onChange={() => set('new')} /><span><strong>No, somebody else</strong> They only share the number or address</span></label>
    {error && <p className="err"><TriangleAlert aria-hidden className="i" />{error}</p>}</fieldset>;
}
const answer = (who: string) => (who === 'new' ? { sure: true } : who ? { contactId: who } : {});
type L = { lead: FoundLead; done: (id?: string) => void };
function Take({ lead, done }: L) {
  const p = `${lead.id}:take:`, f = useForm(p, done), [who, setWho] = useKept(`${p}who`, ''), cmd: AnyCommand = { type: 'takeLead', key: f.key, leadId: lead.id, ...answer(who) }, name = lead.contact?.name ?? leadName(lead);
  return <Shell name="take" busy={f.busy} errors={f.errors} command={cmd} submit="Take" onSubmit={() => f.send(cmd)} after={lead.outreach_state ? `The message that was sent goes along, with a reminder in 3 days to look for a reply. Nothing more is sent.` : `${name} goes on your list for today, with ${lead.intent === 'asked' ? 'a reply' : 'a first introduction'} to write. Nothing is sent.`}>
    {f.matches?.length ? <Who matches={f.matches} who={who} set={setWho} error={f.errors?.match} /> : <p>{lead.intent === 'asked' ? `${name} asked for ${aTrade()}.` : `${name} has not asked for ${aTrade()}. You would write first.`}</p>}
  </Shell>;
}
function RestrictLead({ lead, done }: L) {
  const p = `${lead.id}:restrict:`, f = useForm(p, done), [reason, setReason] = useKept(`${p}why`, ''), cmd: AnyCommand = { type: 'restrictLead', key: f.key, leadId: lead.id, reason };
  return <Shell name="restrictLead" busy={f.busy} errors={f.errors} command={cmd} submit="Mark do not contact" onSubmit={() => f.send(cmd)} after="Their profile, email and phone number are blocked, as far as they are known. A new post from them is marked too. Only an owner can lift it, in Settings.">
    <Field label="Who asked, and how" error={f.errors?.reason} hint="For example: they asked in Messenger">{(x) => <input {...x} type="text" value={reason} onChange={(v) => setReason(v.target.value)} />}</Field>
  </Shell>;
}
/** For good, and it stays away. Dismissing is the one that can be taken back. */
function DeleteLead({ lead }: { lead: FoundLead }) {
  const { shut, go, say } = useStore(), [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
  const send = async () => { setBusy(true); setProblem(''); try { await post(`/leads/${encodeURIComponent(lead.id)}/delete`, {}); shut(); go('leads'); await loadLeads(); say('Deleted. It will not be shown again.'); focusOn('h1'); } catch (e) { setProblem(said(e)); } finally { setBusy(false); } };
  return <form className="erase" data-form="deleteLead" noValidate onSubmit={(e) => { e.preventDefault(); if (!busy) void send(); }}><FormError text={problem} />
    <p className="note care"><strong>This can’t be undone.</strong></p><p>{lead.intent === 'asked' ? 'This post is never shown to you again.' : 'This business is never shown to you again, also when a search finds it somewhere else.'}</p>
    <p className="acts"><button className="btn main" type="submit" disabled={busy}>{busy ? 'Deleting' : 'Delete for good'}</button><button className="btn" type="button" onClick={shut}>Keep it</button></p></form>;
}
function LeadReason({ lead, done, later = false }: L & { later?: boolean }) {
  const p = `${lead.id}:${later ? 'later' : 'no'}:`, f = useForm(p, done), [reason, setReason] = useKept(`${p}why`, ''), [on, setOn] = useKept(`${p}on`, addDays(TODAY, 7)), cmd: AnyCommand = later ? { type: 'deferLead', key: f.key, leadId: lead.id, on, reason } : { type: 'dismissLead', key: f.key, leadId: lead.id, reason };
  const send = () => { const e = { ...(later && on <= TODAY && { on: 'Choose a day after today.' }), ...(!reason.trim() && { reason: later ? 'Say why it is put off.' : 'Say why it is dismissed.' }) }; if (Object.keys(e).length) f.setErrors(e); else void f.send(cmd); };
  return <Shell name={later ? 'deferLead' : 'dismissLead'} busy={f.busy} errors={f.errors} command={cmd} submit={later ? 'Put it off' : 'Dismiss it'} onSubmit={send} after={later ? '' : 'You can still find it under Dismissed, and bring it back.'}>
    {later && <Field label="Look again on" error={f.errors?.on}>{(x) => <input {...x} type="date" value={on} min={TOMORROW} onChange={(v) => setOn(v.target.value)} />}</Field>}
    <Field label="Why" error={f.errors?.reason}>{(x) => <input {...x} type="text" value={reason} onChange={(v) => setReason(v.target.value)} />}</Field>
  </Shell>;
}
function Note({ row, done }: P) {
  const p = `${row.id}:note:`, f = useForm(p, done), [text, setText] = useKept(`${p}text`, ''), cmd: AnyCommand = { type: 'note', key: f.key, eventId: row.id, text };
  return <Shell name="note" busy={f.busy} row={row} errors={f.errors} command={cmd} submit="Save note" onSubmit={() => { if (text.trim()) void f.send(cmd); else f.setErrors({ text: 'Write something first.' }); }} after="Only your team sees it.">
    <Field label="Note" error={f.errors?.text}>{(x) => <textarea {...x} rows={4} value={text} onChange={(v) => setText(v.target.value)} />}</Field>
  </Shell>;
}
const WAYS = { phone: 'Phone', text: 'Text', email: 'Email' } as const;
type Way = keyof typeof WAYS;
const addressError = (way: Way, a: string) => (way === 'email' ? (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(a.trim()) ? '' : 'Enter an address like name@example.com.') : digits(a).length === 10 ? '' : 'Enter a 10-digit number.');
const Ways = ({ value, set, legend }: { value: Way; set: (w: Way) => void; legend: string }) => <fieldset className="opts"><legend>{legend}</legend>{(Object.keys(WAYS) as Way[]).map((c) => <label key={c}><input type="radio" name="via" checked={value === c} onChange={() => set(c)} /><span>{WAYS[c]}</span></label>)}</fieldset>;
function ContactForm({ row, done }: P) {
  const e = row.event!, p = `${row.id}:contact:`, f = useForm(p, done), [name, setName] = useKept(`${p}name`, e.contactId ? row.who : ''), [way, setWay] = useKept<Way>(`${p}way`, e.channel === 'public' ? 'email' : e.channel), [address, setAddress] = useKept(`${p}address`, e.address ?? '');
  const cmd: AnyCommand = { type: 'contact', key: f.key, eventId: row.id, name, channel: way, address }, x = f.errors;
  const send = () => { const a = addressError(way, address), errors = { ...(name.trim().length < 2 && { name: 'Enter the customer’s name.' }), ...(a && { address: a }) }; if (Object.keys(errors).length) f.setErrors(errors); else void f.send(cmd); };
  return <Shell name="contact" busy={f.busy} row={row} errors={x} command={cmd} submit="Save contact details" onSubmit={send} after="An address that is marked do not contact stays blocked. Nothing is sent.">
    <Field label="Customer’s name" error={x?.name}>{(a) => <input {...a} type="text" autoComplete="off" value={name} onChange={(v) => setName(v.target.value)} />}</Field>
    <Ways legend="Reply by" value={way} set={setWay} />
    <Field label={way === 'email' ? 'Email address' : 'Phone number'} error={x?.address}>{(a) => <input {...a} type={way === 'email' ? 'email' : 'tel'} autoComplete="off" value={address} onChange={(v) => setAddress(v.target.value)} />}</Field>
  </Shell>;
}
/** A message that arrived in the studio's own mailbox or phone, copied in by a person. */
function Message({ row, done }: { row?: Row; done: P['done'] }) {
  const { state } = useStore(), e = row?.event, p = `message:${row?.id ?? ''}:`, f = useForm(p, done), x = f.errors, [way, setWay] = useKept<Way>(`${p}way`, e && e.channel !== 'public' ? e.channel : 'email'), [from, setFrom] = useKept(`${p}from`, e?.address ?? ''), [at, setAt] = useKept(`${p}at`, ''), [text, setText] = useKept(`${p}text`, ''), [who, setWho] = useKept(`${p}who`, row?.id ?? '');
  const cmd: AnyCommand = { type: 'addMessage', key: f.key, eventId: who || undefined, channel: way, from, at: at || NOW, text };
  const send = () => { const errors = { ...(!from.trim() && { from: 'Enter the number or address it came from.' }), ...(!text.trim() && { text: 'Copy in what they wrote or said.' }), ...((at || NOW) > NOW && { at: 'This time has not happened yet.' }) }; if (Object.keys(errors).length) f.setErrors(errors); else { setAt(at || NOW); void f.send(cmd); } };
  const people = [...state.events].map((y) => [y.id, `${labelOf(state, y)}, ${y.title.toLowerCase()}`] as const).sort((a, b) => a[1].localeCompare(b[1]));
  return <Shell name="message" busy={f.busy} row={row} errors={x} command={cmd} submit="Add message" onSubmit={send} after={who ? 'It goes on your list for today, as a message to answer.' : 'It waits under Unmatched until somebody says who it is from.'}>
    <Ways legend="It came by" value={way} set={setWay} />
    <Field label={way === 'email' ? 'From this email address' : 'From this number'} error={x?.from}>{(a) => <input {...a} type="text" autoComplete="off" value={from} onChange={(v) => setFrom(v.target.value)} />}</Field>
    <Field label="What they wrote or said" error={x?.text ?? x?.note}>{(a) => <textarea {...a} rows={5} value={text} onChange={(v) => setText(v.target.value)} />}</Field>
    <div className="pair"><Field label="Who it is from" error={x?.eventId}>{(a) => <select {...a} value={who} onChange={(v) => setWho(v.target.value)}><option value="">I do not know yet</option>{people.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>}</Field>
      <Field label="When it arrived" error={x?.at}>{(a) => <input {...a} type="datetime-local" max={NOW} value={at || NOW} onChange={(v) => setAt(v.target.value)} />}</Field></div>
  </Shell>;
}

/** Confirming a booking, or changing one. The places on every day are counted first, and a day that is full asks a different question instead of the same one again. */
function Book({ row, done, change = false }: P & { change?: boolean }) {
  const { state, href, shut, kept } = useStore(), me = useMe().workspace, money = me.currency, owner = me.role === 'owner', e = row.event!, was = change ? state.bookings[e.id] : undefined, p = `${e.id}:${change ? 'change' : 'book'}:`, f = useForm(p, done), price = (was?.amount ?? e.quote?.amount)?.split(' ') ?? [], x = f.errors;
  // While the form is open nothing typed is lost, even when somebody else changes the record.
  // What was prepared belongs to this quote, this day and this booking. When one of them changes, or on Cancel, the form starts again from the record.
  const basis = JSON.stringify([e.day, state.moreDays[e.id], e.quote?.version, was]), forget = () => { for (const k of [...kept.keys()]) if (k.startsWith(p)) kept.delete(k); };
  const opened = useRef(false);
  if (!opened.current && kept.get(`${p}basis`) !== basis) { const key = kept.get(`${p}key`); forget(); kept.set(`${p}key`, key); kept.set(`${p}basis`, basis); }
  opened.current = true;
  const [day, setDay] = useKept(`${p}day`, e.day ?? ''), [more, setMore] = useKept<string[]>(`${p}more`, () => state.moreDays[e.id] ?? []), [amount, setAmount] = useKept(`${p}amount`, price[1] ?? ''), [currency, setCurrency] = useKept<BookCommand['currency']>(`${p}cur`, (price[0] as 'CAD') ?? money), [evidence, setEvidence] = useKept(`${p}ev`, was?.evidence ?? ''), [got, setGot] = useKept(`${p}dep`, false), [paid, setPaid] = useKept(`${p}paid`, { amount: '', on: TODAY, how: '' }), plan = planOf(state, e.id), [parts, setParts] = useKept<TypedPart[]>(`${p}parts`, () => typed(plan)), now = readAmount(amount).cents, deposit = change ? was?.deposit === 'received' : got;
  // A new amount does not fit the old parts. The person says again what is due when, the app never guesses.
  const divide = change && plan.length > 0 && !!now && now !== plan.reduce((n, y) => n + y.cents, 0);
  const shot = change && isDone(state, e.id), held = change ? daysOf(state, e) : [], keeps = held.includes(day), room = roomOn(state, day, e.id), n = room.booked.length, next = n + 1, full = !!day && !keeps && room.left === 0, closed = !!day && !keeps && room.limit === 0, extra = full && room.mayAdd, others = more.filter((d) => d && d !== day), days = [day, ...others].filter(Boolean);
  const busyOn = (id: string) => days.flatMap((d) => roomOn(state, d, e.id).booked).find((b) => (state.bookings[b.id]?.by ?? 'you') === id), shooters = TEAM.filter((m) => m.shoots), free = shooters.filter((m) => !busyOn(m.id)), usual = free.find((m) => m.id === (was?.by ?? 'you'))?.id ?? '';
  // The answers about an extra shoot belong to these days and to the bookings on them, as they were. If any of that changes, they start empty.
  const beside = room.booked.map((b) => b.id), about = `${days}:${days.flatMap((d) => roomOn(state, d, e.id).booked.map((b) => state.history.filter((h) => h.subjectId === b.id && h.text.startsWith('Booking ')).at(-1)?.id ?? b.id))}`, [by, setBy] = useKept(`${p}by:${about}`, extra && !change ? '' : usual), [why, setWhy] = useKept(`${p}why:${about}`, '');
  const want = sameDay(state, day, e.id).filter((l) => l.turn !== 'booked'), nobody = !!day && !free.length, second = !owner && days.some((d) => !held.includes(d) && roomOn(state, d, e.id).booked.length > 0), stop = closed || (full && !room.mayAdd) || nobody || second, names = room.booked.map((b) => labelOf(state, b));
  const cmd: BookCommand = { type: 'book', key: f.key, eventId: e.id, day, more: others, amount, currency, evidence, deposit, by: by || 'nobody', extra: extra ? { limit: next, why, beside } : undefined, ...(change && { change }), ...(got && !change && { paid }), ...(divide && { parts }) };
  const photographer = <select value={by} onChange={(v) => setBy(v.target.value)}><option value="">Choose</option>{shooters.map((m) => <option key={m.id} value={m.id} disabled={!!busyOn(m.id)}>{m.name}{busyOn(m.id) ? ', already booked that day' : ''}</option>)}</select>;
  return <Shell name={change ? 'change' : 'book'} busy={f.busy} row={row} errors={x} command={cmd} submit={stop ? null : extra ? `Book as job ${next} of ${next} that day` : change ? 'Save changes' : 'Confirm booking'} onSubmit={() => f.send(cmd)} onCancel={forget}
    after={stop ? '' : change ? `The booking is updated. ${First(row)} is not told. Nothing is sent.${days.length && row.task && row.task.due.slice(0, 10) > [...days].sort().at(-1)! ? ` A reminder is set for ${shortDate(row.task.due.slice(0, 10))}, after the event.` : ''}` : `${e.day && e.day !== day ? `The event moves to ${shortDate(day)}. ` : ''}Follow-ups for ${first(row)} are finished.${row.task?.purpose === 'review-reply' ? ' Their last message still needs an answer.' : ''}${extra ? ` ${shortDate(day)} takes ${next} jobs from now on.` : ''} Nothing is sent.`}>
    <Field label="Event date" error={x?.day} hint={shot ? 'This job is done. To change the day, mark it as not done first.' : change && !owner ? 'Only an owner can move a booking.' : undefined}>{(a) => <input {...a} type="date" readOnly={shot || (change && !owner)} value={day} min={keeps ? undefined : TODAY} onChange={(v) => setDay(v.target.value)} />}</Field>
    {!shot && (!change || owner) && <OtherDays days={more} set={setMore} error={x?.more} />}
    {day && <section className={`daybox ${full ? 'stop' : ''}`} aria-label="Openings on this day">
      <p className="daybox-top"><strong>{longDate(day)}</strong><Places room={keeps ? roomOn(state, day) : room} /></p>
      {keeps && <p>This booking already has this day.</p>}
      {closed ? <p>The business is closed on this day: {room.why}.</p> : n > 0 && <p>{names.join(' and ')} {n === 1 ? 'is' : 'are'} booked{full ? ', so this day is full.' : '.'}</p>}
      {want.length > 0 && <p>{want.map((l) => l.name).join(' and ')} also {want.length === 1 ? 'wants' : 'want'} this day. Booking {first(row)} does not tell them.</p>}
      {others.map((d) => { const r = roomOn(state, d, held.includes(d) ? '' : e.id), too = sameDay(state, d, e.id).filter((l) => l.turn !== 'booked'); return <p key={d} className="daybox-top"><strong>{longDate(d)}</strong><Places room={r} />{r.booked.some((b) => b.id !== e.id) && <span>{r.booked.filter((b) => b.id !== e.id).map((b) => labelOf(state, b)).join(' and ')} booked.</span>}{too.length > 0 && <span>{too.map((l) => l.name).join(' and ')} also {too.length === 1 ? 'wants' : 'want'} it.</span>}</p>; })}
      {stop && <p><strong>{second ? 'Only an owner can put a second job on a day. Ask an owner to book this one.' : closed ? owner ? 'Open the day in Settings to book it.' : 'Ask an owner to open the day.' : full && !room.mayAdd ? `${state.capacity.most} is the most you allow on one day, so ${first(row)} cannot be booked here.` : `Nobody is free. Everyone who takes jobs is already booked${others.length ? ' on one of these days' : ' that day'}.`}</strong> {owner && (closed || !nobody) && <a className="link" href={href('settings', closed ? 'days' : 'booking')} onClick={shut}>Open booking settings</a>}</p>}
      {extra && !stop && <><p>To add job number {next}, someone else has to do it. This answer is for {first(row)} only. Another booking on this day will ask again.</p>
        <Field label={`Who does the job for ${first(row)}`} error={x?.by}>{(a) => cloneElement(photographer, a)}</Field>
        <Field label={next === 2 ? 'How you will cover both' : `How you will cover all ${next}`} error={x?.extra} hint="For example: a second team starts at 10 AM">{(a) => <input {...a} type="text" value={why} onChange={(v) => setWhy(v.target.value)} />}</Field></>}
      {x?.room && <p className="err" role="alert"><TriangleAlert aria-hidden className="i" />{x.room}</p>}
    </section>}
    {!stop && <>
      <div className="pair"><Field label="Agreed amount" error={x?.amount} hint={`For example ${EXAMPLE}.${!change && e.quote ? ` Quote version ${e.quote.version} was ${e.quote.amount}.` : ''}`}>{(a) => <input {...a} inputMode="decimal" value={amount} onChange={(v) => setAmount(v.target.value)} />}</Field>
        <Field label="Currency" error={x?.currency}>{(a) => <Currency a={a} value={currency} set={setCurrency} />}</Field></div>
      {!extra && <Field label="Who does it" error={x?.by}>{(a) => cloneElement(photographer, a)}</Field>}
      <Field label="What confirms it" error={x?.evidence} hint="For example: signed agreement">{(a) => <input {...a} type="text" value={evidence} onChange={(v) => setEvidence(v.target.value)} />}</Field>
      {divide && <Parts parts={parts} set={setParts} agreed={now} currency={currency} errors={x?.parts || Object.keys(x ?? {}).some((k) => k.startsWith('parts.')) ? x : undefined} />}
      {!change && <><Tick label="The deposit has been received" checked={got} set={setGot} />{got && <div className="depositnow"><div className="pair"><Field label="Amount received" error={x?.['paid.amount']}>{(a) => <input {...a} inputMode="decimal" value={paid.amount} onChange={(v) => setPaid({ ...paid, amount: v.target.value })} />}</Field><Field label="Received on" error={x?.['paid.on']}>{(a) => <input {...a} type="date" max={TODAY} value={paid.on} onChange={(v) => setPaid({ ...paid, on: v.target.value })} />}</Field></div><Field label="How" error={x?.['paid.how']}>{(a) => <How a={a} value={paid.how} set={(how) => setPaid({ ...paid, how })} />}</Field></div>}</>}
    </>}
  </Shell>;
}
/** Cancelling gives the days back. What happens to the customer afterwards is a choice, not a side effect. */
function Cancel({ row, done }: P) {
  const { state } = useStore(), p = `${row.id}:cancel:`, f = useForm(p, done), [reason, setReason] = useKept(`${p}why`, ''), [keep, setKeep] = useKept<boolean | null>(`${p}keep`, null), cmd: CrmCommand = { type: 'cancel', key: f.key, eventId: row.id, reason, keep: !!keep }, days = daysOf(state, row.event!).map(shortDate).join(' and ');
  return <Shell name="cancel" busy={f.busy} row={row} errors={f.errors} command={cmd} back="Keep the booking" submit="Cancel this booking" onSubmit={() => { if (keep === null) f.setErrors({ ...(reason ? {} : { reason: 'Choose why.' }), keep: 'Choose what happens to the enquiry.' }); else f.send(cmd); }} after={`${days} can be booked by somebody else. ${First(row)} is not told.${keep ? ' They go on your list for today.' : keep === false && row.task?.purpose === 'review-reply' ? ' Their last message is not answered yet.' : ''}${(state.money?.[row.id]?.paid ?? 0) > 0 ? ` ${cash(state.money![row.id].paid, state.money![row.id].currency)} was paid. Any refund is yours to arrange, and can be recorded afterwards.` : state.bookings[row.id]?.deposit === 'received' ? ' A deposit is on record. Any refund is yours to arrange.' : ''}`}>
    <Field label="Why" error={f.errors?.reason}>{(a) => <select {...a} value={reason} onChange={(v) => setReason(v.target.value)}><option value="">Choose</option>{CANCELLED.map((r) => <option key={r}>{r}</option>)}</select>}</Field>
    <fieldset className="when"><legend>What happens to the enquiry</legend>
      <label><input type="radio" name="keep" checked={keep === true} aria-invalid={f.errors?.keep ? true : undefined} onChange={() => setKeep(true)} /><span><strong>Keep it open</strong> They may still book another day</span></label>
      <label><input type="radio" name="keep" checked={keep === false} onChange={() => setKeep(false)} /><span><strong>Close it</strong> It moves to Archived. You can open it again</span></label>
      {f.errors?.keep && <p className="err"><TriangleAlert aria-hidden className="i" />{f.errors.keep}</p>}</fieldset>
  </Shell>;
}
/** What the customer told us. A booked day is changed under Change booking, because places have to be counted. */
function Details({ row, done }: P) {
  const { state } = useStore(), e = row.event!, p = `${row.id}:details:`, f = useForm(p, done), x = f.errors, asks = [...(state.known[e.id] ?? []), ...e.missing.filter((m) => m.label !== 'Exact date')];
  const [day, setDay] = useKept(`${p}day`, e.day ?? ''), [more, setMore] = useKept<string[]>(`${p}more`, () => state.moreDays[e.id] ?? []), [place, setPlace] = useKept(`${p}place`, e.place), [heard, setHeard] = useKept(`${p}heard`, e.heard ?? ''), [a, setA] = useKept<Record<string, string>>(`${p}a`, () => Object.fromEntries((state.known[e.id] ?? []).map((k) => [k.label, k.value]))), cmd: CrmCommand = { type: 'learn', key: f.key, eventId: e.id, answers: a, day, more, place, heard };
  return <Shell name="details" busy={f.busy} row={row} errors={x} command={cmd} submit="Save details" onSubmit={() => f.send(cmd)} after="The record is updated. Nothing is sent.">
    {e.stage !== 'booked' && <><Field label="Event date" error={x?.day} hint="Optional">{(i) => <input {...i} type="date" min={TODAY} value={day} onChange={(v) => setDay(v.target.value)} />}</Field><OtherDays days={more} set={setMore} error={x?.more} /></>}
    <Field label="City or place" error={x?.place}>{(i) => <input {...i} type="text" value={place} onChange={(v) => setPlace(v.target.value)} />}</Field>
    {asks.map((m) => <Field key={m.label} label={m.label} hint={m.ask}>{(i) => <input {...i} type="text" value={a[m.label] ?? ''} autoComplete="off" onChange={(v) => setA({ ...a, [m.label]: v.target.value })} />}</Field>)}
    <FoundUs value={heard} set={setHeard} error={x?.heard} />
  </Shell>;
}
const FoundUs = ({ value, set, error }: { value: string; set: (v: string) => void; error?: string }) => <Field label="How did they find you?" error={error} hint="Optional. Reports use it">{(a) => <select {...a} value={value} onChange={(v) => set(v.target.value)}><option value="">Not known</option>{HEARD.map((h) => <option key={h}>{h}</option>)}</select>}</Field>;
export const Currency = ({ a, value, set }: { a: object; value: string; set: (v: 'CAD') => void }) => <select {...a} value={value} onChange={(v) => set(v.target.value as 'CAD')}><option value="">Choose</option><option value="CAD">CAD, Canadian dollars</option><option value="USD">USD, US dollars</option></select>;

function Quote({ row, done }: P) {
  const { state } = useStore(), w = useMe().workspace, e = row.event!, p = `${e.id}:quote:`, f = useForm(p, done), x = f.errors, copy = useCopy(e.id), last = quotesOf(state, e)[0], [missing, setMissing] = useState(''), [shown, setShown] = useState(false);
  // A correction starts from the newest quote. The first one starts with the kind of shoot, so only the amount is left to type.
  const [lines, setLines] = useKept<Typed[]>(`${p}lines`, () => (last ? (last.lines.length ? last.lines : [{ text: e.title, cents: last.cents }]).map((l, i) => ({ text: l.text, amount: formatCents(Math.abs(l.cents)), less: l.cents < 0, ...(!i && last.package && { from: state.packages?.find((y) => y.name === last.package && y.currency === last.currency)?.id }) })) : [blankLine(e.title)])), [currency, setCurrency] = useKept<'CAD' | 'USD' | ''>(`${p}cur`, last?.currency ?? w.currency), [expires, setExpires] = useKept(`${p}exp`, addDays(TODAY, 14)), [next, setNext] = useKept(`${p}next`, addDays(TODAY, 3)), [confirmed, setConfirmed] = useKept(`${p}sure`, false);
  const sum = total(lines), from = lines.find((l) => state.packages?.some((y) => y.id === l.from && y.active))?.from, wrong = lines.some((l) => !l.text.trim()) ? 'Say what each line is for.' : sum.bad >= 0 ? `Line ${sum.bad + 1}: ${sum.error}` : sum.cents <= 0 ? 'The total must be more than 0.' : '';
  const cmd: CrmCommand = { type: 'quote', key: f.key, eventId: e.id, amount: wrong ? '' : formatCents(sum.cents), currency, expires, next, confirmed, ...(from && { packageId: from }), lines: lines.map((l) => ({ text: l.text.trim(), amount: l.amount.trim(), ...(l.less && { less: true }) })) };
  // One text: what is shown is what is copied.
  const ready = !wrong && !!currency && expires > TODAY, words = ready ? quoteText({ title: e.title, lines: lines.map((l) => ({ text: l.text.trim(), cents: (readAmount(l.amount).cents ?? 0) * (l.less ? -1 : 1) })), cents: sum.cents, currency, expires, studio: w.name }) : '';
  const send = () => { setMissing(wrong); if (wrong) f.setErrors({ ...x, lines: wrong }); else void f.send(cmd); }, error = missing && wrong ? wrong : missing ? undefined : x?.lines ?? x?.packageId ?? x?.amount;
  return <Shell name="quote" busy={f.busy} row={row} errors={x} command={cmd} submit="Record as sent" onSubmit={send} after={`${First(row)} is marked as quoted, and we remind you ${next ? shortDate(next) : 'on the day you choose'}. This app sends nothing.`}>
    <Lines lines={lines} set={(l) => setLines(l)} currency={currency} setCurrency={setCurrency} bad={sum.bad} error={error} />
    <div className="pair"><Field label="Currency" error={x?.currency} hint={from ? 'Set by the package.' : undefined}>{(a) => <Currency a={{ ...a, disabled: !!from }} value={currency} set={setCurrency} />}</Field><p className="total" role="status"><span>Total</span><strong>{sum.bad >= 0 ? 'Not complete' : `${currency} ${signed(sum.cents)}`}</strong></p></div>
    <Field label="Quote ends on" error={x?.expires}>{(a) => <input {...a} type="date" min={TOMORROW} value={expires} onChange={(v) => setExpires(v.target.value)} />}</Field>
    {ready && shown ? <section className="preview" aria-labelledby="pvw"><h3 id="pvw" tabIndex={-1}>What {first(row)} will read</h3><pre tabIndex={0} aria-labelledby="pvw">{words}</pre>
        <p className="acts"><button type="button" className="btn" onClick={() => void copy(words)}><Copy aria-hidden className="i" />Copy this quote</button></p><p className="hint">Copying sends nothing and records nothing. Paste it in {e.channel === 'email' ? `an email to ${e.address}` : e.channel === 'text' ? `a text to ${e.address}` : 'your own message'}.</p></section>
      : <p><button type="button" className="btn" disabled={!ready} aria-describedby={ready ? undefined : 'pvwhy'} onClick={() => { setShown(true); setTimeout(() => { const h = document.getElementById('pvw'); h?.focus({ preventScroll: true }); h?.scrollIntoView({ block: 'start' }); }, 40); }}><Eye aria-hidden className="i" />Preview the quote</button>{!ready && <span id="pvwhy" className="hint"> {wrong ? 'Fill in every line to see it.' : !currency ? 'Choose a currency first.' : 'Choose an end date after today.'}</span>}</p>}
    <section className="aftersent"><h3>After you have sent it</h3><p className="hint">Not sent yet? Close this form. What you typed stays here until you reload the page or sign out.</p>
      <Tick label={`I sent this quote to ${first(row)} myself`} checked={confirmed} set={setConfirmed} error={x?.confirmed} />
      <Field label="Remind me to follow up on" error={x?.next}>{(a) => <input {...a} type="date" min={TOMORROW} value={next} onChange={(v) => setNext(v.target.value)} />}</Field></section>
  </Shell>;
}
/** Two kinds that are never mixed: work for the studio, and writing to the customer again. While the customer waits for an answer only the first can be set. */
function Remind({ row, done }: P) {
  const { state, kept } = useStore(), open = openTasks(state, row.id), waits = open.some(owesAnswer), follow = open.find((t) => t.purpose !== 'internal' && !owesAnswer(t)), [kind, setKind] = useState(() => (kept.get('remind:kind') as 'own' | 'follow' | undefined) ?? (!follow && row.event!.stage === 'booked' ? 'own' : 'follow')), now = waits ? 'own' : kind;
  return <>
    {waits ? <p className="note">{First(row)} still needs an answer and stays under To answer. This reminder is only for you. You can plan a follow-up with {first(row)} after you answer.</p>
      : <fieldset className="when kinds"><legend>What is it for?</legend>{([['follow', `Follow up with ${first(row)}`, 'Write or call again'], ['own', 'Something for me to do', `${First(row)} is not involved`]] as const).map(([id, label, sub]) => <label key={id}><input type="radio" name="remindkind" checked={now === id} onChange={() => setKind(id)} /><span><strong>{label}</strong> {sub}</span></label>)}</fieldset>}
    <RemindOne key={now} row={row} done={done} own={now === 'own'} was={now === 'own' ? ownOf(state, row.id) : follow} />
  </>;
}
function RemindOne({ row, done, own, was }: P & { own: boolean; was?: Task }) {
  const e = row.event!, p = `${row.id}:remind:${own ? 'own' : 'follow'}:`, f = useForm(p, (id) => { done(id); }), x = f.errors, set = was?.due.slice(0, 10) ?? '', [on, setOn] = useKept(`${p}on`, set > TODAY ? set : TOMORROW), [why, setWhy] = useKept(`${p}why`, was?.why ?? '');
  const days = ([...(set > TODAY ? [['Keep the day', set]] : []), ['Tomorrow', TOMORROW], ['In 3 days', addDays(TODAY, 3)], ['In a week', addDays(TODAY, 7)]] as [string, string][]).filter(([, d], i, all) => (!e.day || d < e.day || e.stage === 'booked') && all.findIndex((y) => y[1] === d) === i), [other, setOther] = useKept(`${p}other`, false);
  const cmd: CrmCommand = { type: 'remind', key: f.key, eventId: row.id, on, why, ...(own && { internal: true }) };
  return <Shell name="remind" busy={f.busy} row={row} errors={x} command={cmd} submit={own ? 'Set reminder' : 'Set follow-up'} onSubmit={() => f.send(cmd)} after={`${on ? `We remind you ${shortDate(on)}. ` : ''}${was ? `This takes the place of the one for ${shortDate(set)}. ` : ''}Nothing is sent to ${first(row)}.`}>
    <fieldset className="when"><legend>When?</legend>
      {days.map(([label, d]) => <label key={d}><input type="radio" name="remindday" checked={!other && on === d} onChange={() => { setOther(false); setOn(d); }} /><span><strong>{label}</strong> {shortDate(d)}</span></label>)}
      <label><input type="radio" name="remindday" checked={other} onChange={() => setOther(true)} /><span><strong>Choose a date</strong></span></label>
      {other ? <Field label="Which day" error={x?.on}>{(a) => <input {...a} type="date" min={TOMORROW} value={on} onChange={(v) => setOn(v.target.value)} />}</Field> : x?.on && <p className="err">{x.on}</p>}
    </fieldset>
    <Field label="What to do then" error={x?.why} hint={own ? 'For example: check the calendar, or ask a colleague' : 'For example: ask whether they decided'}>{(a) => <input {...a} type="text" value={why} onChange={(v) => setWhy(v.target.value)} />}</Field>
  </Shell>;
}
function Lose({ row, done }: P) {
  const p = `${row.id}:lose:`, f = useForm(p, done), [reason, setReason] = useKept(`${p}why`, ''), cmd: CrmCommand = { type: 'lose', key: f.key, eventId: row.id, reason };
  return <Shell name="lose" busy={f.busy} row={row} errors={f.errors} command={cmd} submit="Close enquiry" onSubmit={() => f.send(cmd)} after={`It leaves your lists and its reminder is cancelled. You can still find it under Archived. ${First(row)} is not told.`}>
    <Field label="Why it ended" error={f.errors?.reason}>{(a) => <select {...a} value={reason} onChange={(v) => setReason(v.target.value)}><option value="">Choose</option>{LOST.map((r) => <option key={r}>{r}</option>)}</select>}</Field>
  </Shell>;
}
function Restrict({ row, done }: P) {
  const p = `${row.id}:restrict:`, f = useForm(p, done), [reason, setReason] = useKept(`${p}why`, ''), cmd: CrmCommand = { type: 'restrict', key: f.key, eventId: row.id, reason };
  return <Shell name="restrict" busy={f.busy} row={row} errors={f.errors} command={cmd} submit="Mark do not contact" onSubmit={() => f.send(cmd)} after={`${reachText(row.event!)} are blocked on every event. Their own messages can still be recorded.`}>
    <Field label="Who asked, and how" error={f.errors?.reason} hint={`For example: ${First(row)} asked by phone`}>{(a) => <input {...a} type="text" value={reason} onChange={(v) => setReason(v.target.value)} />}</Field>
  </Shell>;
}
/** With `contactId` the enquiry belongs to a customer who is on file. It keeps its own draft, so it never mixes with a new person's. */
function Add({ done, contactId }: { done: P['done']; contactId?: string }) {
  const { state } = useStore(), them = contactId ? customers(state).get(contactId) : undefined, p = contactId ? `add-${contactId}:` : 'add:', way = them?.ways[0], f = useForm(p, done), keep = (k: string, d = '') => useKept(`${p}${k}`, d), e = f.errors;
  const [name, setName] = keep('name', them?.name), [via, setVia] = keep('via', way?.kind ?? 'phone'), [address, setAddress] = keep('address', way?.address), [celebration, setCelebration] = keep('celebration'), [city, setCity] = keep('city'), [day, setDay] = keep('day'), [referral, setReferral] = keep('referral'), [heard, setHeard] = keep('heard'), [words, setWords] = keep('words'), [stray] = keep('stray'), [doubt] = keep('doubt'), [who, setWho] = keep('who');
  const cmd: CrmCommand = { type: 'addEnquiry', key: f.key, name, via: via as Channel, address, celebration, city, day, referral, heard, words, ...(stray && { strayId: stray }), ...(contactId ? { contactId } : answer(who)) };
  const text = (label: string, value: string, set: (v: string) => void, error?: string, type = 'text') => <Field label={label} error={error}>{(x) => <input {...x} type={type} value={value} autoComplete="off" onChange={(v) => set(v.target.value)} />}</Field>;
  return <Shell name="add" busy={f.busy} errors={e} command={cmd} submit="Add enquiry" onSubmit={() => f.send(cmd)}>
    {!!f.matches?.length && <Who matches={f.matches} who={who} set={setWho} error={e?.match} />}
    <div className="pair">{!contactId && text('Customer’s name', name, setName, e?.name)}{text('Event', celebration, setCelebration, e?.celebration)}</div>
    <Ways legend="Reply by" value={via as Way} set={setVia} />
    <div className="pair">{text(via === 'email' ? 'Email address' : 'Phone number', address, setAddress, e?.address, via === 'email' ? 'email' : 'tel')}{text('City', city, setCity, e?.city)}</div>
    <div className="pair"><Field label="Event date" error={e?.day} hint="Optional">{(x) => <input {...x} type="date" value={day} min={TODAY} onChange={(v) => setDay(v.target.value)} />}</Field>
      {state.partners.length > 0 && <Field label="Referred by">{(x) => <select {...x} value={referral} onChange={(v) => setReferral(v.target.value)}><option value="">Nobody</option>{state.partners.map((p) => <option key={p}>{p}</option>)}</select>}</Field>}</div>
    <FoundUs value={heard} set={setHeard} error={e?.heard} />
    {stray && doubt && <p className="hint">{DOUBT}</p>}
    <Field label="What they said" hint="Optional">{(x) => <textarea {...x} rows={3} value={words} onChange={(v) => setWords(v.target.value)} />}</Field>
  </Shell>;
}
export function Restriction({ row }: { row: Row }) {
  const r = row.blocked!, file = row.event?.onFile;
  return <div className="blocked" role="group" data-form="restriction" aria-label="Contact restriction"><p><strong><Ban aria-hidden className="i" />Do not contact</strong></p><p>{r.reason}. Set by {byWhom(r.by)} on {shortDate(r.on)} for {r.address}.</p>{file && <p>There is a {file.channel} number on file too. Please do not use it instead.</p>}</div>;
}

const TITLE: Record<FormId, string> = { eraseRecord: 'Delete this record', reply: 'Record their reply', close: 'Close this follow-up', note: 'Write a note', contact: 'Contact details', message: 'Add a message you received', take: 'Take this lead', restrictLead: 'Mark do not contact', deferLead: 'Put this lead off', dismissLead: 'Dismiss this lead', deleteLead: 'Delete this lead', customer: 'Customer', merge: 'Join two records', add: 'New enquiry', book: 'Confirm a booking', quote: 'Prepare a quote', remind: 'Set a reminder', lose: 'Close this enquiry', restrict: 'Mark do not contact', pay: 'Record a payment', refund: 'Record a refund', crossOut: 'Cross out', plan: 'What is due when', steps: 'Steps after this job', erase: 'Delete this customer', change: 'Change this booking', cancel: 'Cancel this booking', details: 'Change the details' };
/** Where typing starts: the first field that is still empty, or else the first one. The dialog's title is read out with it. */
export const firstField = (d: HTMLElement) => { const all = [...d.querySelectorAll<HTMLInputElement>(':is(form, .pickone) :is(input, select, textarea)')].filter((x) => !x.disabled && !x.readOnly && x.offsetParent); return all.find((x) => x.type !== 'checkbox' && x.type !== 'radio' && !x.value) ?? all[0]; };
/** A form always opens at its top. When its first empty field is further down, typing starts at the first field instead.
 *  A customer that is changed starts there too: an empty note is not what they came for. */
const start = (d: HTMLDialogElement, change = false) => { const mid = d.querySelector('.mid') ?? d, box = mid.getBoundingClientRect(), first = firstField(d), seen = !change && (!first || first.getBoundingClientRect().bottom <= box.bottom); (seen ? first : d.querySelector<HTMLElement>(':is(form, .pickone) :is(input, select, textarea):not(:disabled)'))?.focus({ preventScroll: true }); mid.scrollTop = 0; };
/** How long a dialog takes to leave, as in look.css. */
export const LEAVES = 200;
/** What a form showed stays in sight while its dialog leaves, as a still copy. The form itself is gone at once, with everything it kept. */
function Stays({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!, d = el.parentElement!, typed = (x: HTMLElement) => x.querySelectorAll<HTMLInputElement>('input:not([type=file]), select, textarea');
    d.querySelectorAll(':scope > [inert]').forEach((x) => x.remove());
    return () => {
      const still = el.cloneNode(true) as HTMLElement, was = typed(el), top = el.querySelector('.mid')?.scrollTop ?? 0; still.inert = true;
      typed(still).forEach((x, i) => { x.value = was[i].value; x.checked = was[i].checked; });
      d.append(still); still.querySelector('.mid')?.scrollTo(0, top); setTimeout(() => still.remove(), LEAVES);
    };
  }, []);
  return <div className="inner" ref={ref}>{children}</div>;
}
export function Forms() {
  const { form, shut, go, href, state } = useStore(), { leads } = useFound(), ref = useRef<HTMLDialogElement>(null), lead = leads?.find((l) => l.id === form?.leadId);
  // The record as it is now, not as it was when the form was opened.
  const row = form?.row && (rowFor(state, form.row.id) ?? form.row), ev = form?.about && state.events.find((e) => e.id === form.about!.id), gone = form?.about && state.archive.find((a) => a.id === form.about!.id), about = ev ? `${labelOf(state, ev)}, ${ev.title.toLowerCase()}` : gone ? `${gone.name}, ${gone.title.toLowerCase()}` : '';
  useEffect(() => { const d = ref.current; if (form && d && !d.open) { d.showModal(); start(d, form.id === 'customer' && !!form.contactId); } if (!form && d?.open) d.close(); }, [form]);
  const done = (id?: string) => { const was = form!.id; shut(); if ((was === 'add' || was === 'take') && id) go('record', id); else if (was === 'customer' || was === 'merge') { const to = id ?? form!.contactId; if (to) go('customers', to); focusOn('h1'); } else if (was === 'message' && location.hash.startsWith('#/inbox')) go('inbox', id); else if (was === 'dismissLead' || was === 'deferLead') go('leads'); else if ((was === 'lose' || (was === 'cancel' && !id)) && location.hash.startsWith('#/record')) go('leads'); else focusOn(form!.row && location.hash.startsWith('#/pipeline') ? `.lanes a[href="${href('record', form!.row.id)}"]` : 'h1'); };
  return (
    <dialog ref={ref} className="form" aria-labelledby="formtitle" onClose={() => { if (!ref.current?.open) shut(); }} onClick={(e) => { if (e.target === ref.current) shut(); }}>
      {form && <Stays><header><h2 id="formtitle">{TITLE[form.id]}</h2><button className="btn icon" aria-label="Close this form" onClick={shut}><X aria-hidden className="i" /></button></header>
        {row && <p className="about">{row.who}, {row.title.toLowerCase()}</p>}{lead && <p className="about">{leadName(lead)}</p>}{form.contactId && <p className="about">{customers(state).get(form.contactId)?.name}</p>}
        {about && <p className="about">{about}</p>}{form.about ? form.id === 'eraseRecord' ? <EraseForm key={form.about.id} id={form.about.id} /> : form.id === 'steps' ? <StepsForm id={form.about.id} done={done} /> : form.id === 'plan' ? <PlanForm id={form.about.id} done={done} /> : form.id === 'crossOut' ? <CrossOut id={form.about.id} paymentId={form.about.paymentId!} done={done} /> : <PayForm key={form.id} id={form.about.id} kind={form.id === 'refund' ? 'refund' : 'payment'} done={done} /> : form.id === 'add' ? <Add key={form.contactId ?? ''} done={done} contactId={form.contactId} /> : form.id === 'customer' ? <CustomerForm id={form.contactId} done={done} /> : form.id === 'erase' ? <EraseForm key={form.contactId} id={form.contactId!} /> : form.id === 'merge' ? <MergeForm id={form.contactId!} done={done} /> : form.id === 'reply' ? <Reply row={row!} done={done} /> : form.id === 'message' ? <Message row={row} done={done} /> : form.leadId ? lead && (form.id === 'take' ? <Take lead={lead} done={done} /> : form.id === 'restrictLead' ? <RestrictLead lead={lead} done={done} /> : form.id === 'deleteLead' ? <DeleteLead lead={lead} /> : <LeadReason key={form.id} lead={lead} done={done} later={form.id === 'deferLead'} />) : form.id === 'note' ? <Note row={row!} done={done} /> : form.id === 'contact' ? <ContactForm row={row!} done={done} /> : form.id === 'book' || form.id === 'change' ? <Book key={form.id} row={row!} done={done} change={form.id === 'change'} /> : form.id === 'cancel' ? <Cancel row={row!} done={done} /> : form.id === 'details' ? <Details row={row!} done={done} /> : form.id === 'quote' ? <Quote row={row!} done={done} /> : form.id === 'remind' ? <Remind row={row!} done={done} /> : form.id === 'lose' ? <Lose row={row!} done={done} /> : form.id === 'restrict' ? <Restrict row={row!} done={done} />  : <Close row={row!} done={done} />}</Stays>}
    </dialog>
  );
}
