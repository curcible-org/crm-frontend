// What to do now for one customer: one question at a time. The record and the inbox use this same piece.
import { useState, type ReactNode } from 'react';
import { ArrowLeft, Bell, Check, Copy, Mail, MessageSquare } from 'lucide-react';
import { NOW, TODAY, addDays, longDate, shortDate, weekday } from '../core/model.ts';
import { TOMORROW, actionsFor, askOf, inWords, openTasks, owesAnswer, ownOf, smsLink, type Row } from '../core/rules.ts';
import { daysOf, roomOn } from '../core/capacity.ts';
import { TEAM, clock, daysLeft, memberName, stamp, willSay } from '../core/studio.ts';
import { Answers, Field, FormError, Restriction, useErrorFocus } from './forms.tsx';
import { By, Dial, Places } from './parts.tsx';
import { canBeDone, isDone, lastDay, partOf, stepsOf, ticked } from '../core/after.ts';
import { Happened, useDone } from './after.tsx';
import { Subject, UseTemplate } from './templates.tsx';
import { Approve, Draft, Following, Unsettled, subjectOf, useMail, type MailOf, type Plan } from './mail.tsx';
import { copyLabel, firstOf, focusOn, useKept, useLog, useStore, useWrite } from './store.tsx';

const Card = ({ title, why, children, form }: { title: string; why?: ReactNode; children: ReactNode; form?: string }) => <section className="next" data-form={form}><h2 tabIndex={-1}>{title}</h2>{why && <p className="why">{why}</p>}{children}</section>;
const after = () => focusOn('.next h2');

const cap = (x: string) => x[0].toUpperCase() + x.slice(1);
/** The studio's own reminder, beside what the customer is owed and never mixed with it. */
function Own({ row }: { row: Row }) {
  const { state, run, newKey, open, kept } = useStore(), own = ownOf(state, row.id)!, day = own.due.slice(0, 10), [busy, setBusy] = useState(false);
  const finish = async () => { setBusy(true); const r = await run({ type: 'closeFollowUp', key: newKey(), eventId: row.id, reason: '', taskId: own.id }); setBusy(false); if (r.ok) after(); };
  return <section className="own" aria-label="Your reminder"><h2><Bell aria-hidden className="i" />Your reminder, {day === TODAY ? 'today' : day === TOMORROW ? 'tomorrow' : shortDate(day)}{day < TODAY && <span className="latetag on">Late</span>}</h2><p>{own.why}</p><p className="hint">Only the business sees this.</p>
    <p className="acts"><button className="btn" disabled={busy} onClick={() => void finish()}><Check aria-hidden className="i" />Mark as done</button>{!row.blocked && <button className="btn" onClick={() => { kept.set('remind:kind', 'own'); open('remind', row); }}>Change</button>}</p></section>;
}
export function NextStep({ row: given }: { row: Row }) {
  const { state } = useStore(), own = ownOf(state, given.id), task = openTasks(state, given.id).find((t) => t.purpose !== 'internal');
  // The step is about the customer, so the studio's own reminder never takes its place.
  const row = given.task?.purpose === 'internal' ? { ...given, task, due: task?.due ?? '', why: task?.why ?? given.event!.waitingOn ?? 'No reminder set' } : given, due = !!own && own.due.slice(0, 10) <= TODAY && !owesAnswer(row.task), { mail, again } = useMail(row), last = mail?.mails.at(-1)?.state;
  return <>{due && <Own row={given} />}{mail && (last === 'unknown' || last === 'sending') ? <Unsettled row={row} mail={mail} again={again} /> : <Step row={row} mail={mail} />}{mail && <Following row={row} mail={mail} again={again} />}{own && !due && <Own row={given} />}</>;
}
type M = { mail: MailOf | null | undefined };
function Step({ row, mail }: { row: Row } & M) {
  const { state, run, newKey, open, kept } = useStore(), [anyway, setAnyway] = useState(false), e = row.event!, first = firstOf(row), mark = useDone();
  const give = async (to: string) => { if ((await run({ type: 'assign', key: newKey(), eventIds: [e.id], to })).ok) after(); };
  if (e.stage === 'booked') {
    const b = state.bookings[e.id], by = b ? memberName(b.by) : 'Not recorded', owed = row.task && row.task.due.slice(0, 10) <= TODAY, days = daysOf(state, e);
    const facts = <dl><div><dt>Who does it</dt><dd>{by}</dd></div><div><dt>Amount</dt><dd>{b?.amount ?? 'Not recorded'}</dd></div><div><dt>Confirmed by</dt><dd>{b?.evidence ?? 'Not recorded'}</dd></div>{days.map((d) => <div key={d}><dt>{days.length > 1 ? shortDate(d) : 'That day'}</dt><dd><Places room={roomOn(state, d)} /></dd></div>)}</dl>, alter = <button className="btn" onClick={() => open('change', row)}>Change booking</button>, done = isDone(state, e.id), over = canBeDone(state, e), past = over && lastDay(state, e)! < TODAY, next = done ? stepsOf(state, e.id).find((x) => !ticked(state, e.id, x)) : undefined;
    const title = done ? (partOf(state, e) === 'finished' ? 'Everything is done' : 'The job is done') : e.day ? `Booked, ${daysLeft(e.day)}` : 'Booked', happened = over && !past && <button className="btn" onClick={async () => { if ((await mark(e.id, true)).ok) after(); }}>Mark as done</button>;
    if (row.blocked) return <Card title={`Booked. You cannot write to ${first}`}><Restriction row={row} />{facts}<p className="acts"><button className="btn main" onClick={() => open('reply', row)}>Record what they said</button>{alter}{happened}</p>{past && <Happened row={row} />}</Card>;
    // Somebody booked can still write, and can still be owed an answer.
    if (owed || anyway) return <><Steps key={row.task?.id ?? 'x'} row={row} mail={mail} done={() => { setAnyway(false); after(); }} /><section className="facts"><h2>The booking</h2>{facts}{past ? <><h3>Did this job happen?</h3><Happened row={row} /></> : <p className="acts">{alter}{happened}</p>}</section></>;
    if (past) return <Card title="Did this job happen?" why={`It was booked for ${shortDate(lastDay(state, e)!)}.`}>{facts}<Happened row={row} main /></Card>;
    return <Card title={title} why={row.task ? `${row.task.why}, ${shortDate(row.task.due)}.` : next && `Next: ${next.text.toLowerCase()}, ${shortDate(next.due)}.`}>{facts}
      <p className="acts"><button className="btn main" onClick={() => { setAnyway(true); after(); }}>{e.channel === 'phone' ? `Call ${first}` : `Write to ${first}`}</button>{alter}{happened}</p></Card>;
  }
  const acts = actionsFor(state, row);
  if (row.blocked) return <Card title={`You cannot write to ${first}`}><Restriction row={row} /><p>If {first} writes or calls, record it here.</p><p className="acts"><button className="btn main" onClick={() => open('reply', row)}>Record what they said</button>{acts.some((a) => a.id === 'close') && <button className="btn" onClick={() => open('close', row)}>Close this follow-up</button>}</p></Card>;
  if (!e.owner) return <Card title={`Who will answer ${first}?`} why={`Nobody has taken this yet. Choosing somebody does not contact ${first}.`}>
    <p className="acts"><button className="btn main" onClick={() => give('you')}>Assign to me</button>{TEAM.filter((m) => m.id !== 'you').map((m) => <button key={m.id} className="btn" onClick={() => give(m.id)}>{m.name}</button>)}</p></Card>;
  if (acts.length === 1 && !anyway) return <Card title={row.due ? `Nothing to do until ${row.due.slice(0, 10) <= addDays(TODAY, 6) ? weekday(row.due, true) : shortDate(row.due)}` : 'No reminder is set'} why={row.task ? `${row.task.why}.${e.waitingOn ? ` ${e.waitingOn}.` : ''}` : e.waitingOn ? `${e.waitingOn}.` : 'Set one so this is not forgotten.'}>
    <p className="acts"><button className="btn main" onClick={() => open('reply', row)}>{cap(first)} replied</button><button className="btn" onClick={() => { kept.set('remind:kind', 'follow'); open('remind', row); }}>{row.task ? 'Change the follow-up' : 'Set a reminder'}</button><button className="btn" onClick={() => { setAnyway(true); after(); }}>{e.channel === 'phone' ? 'Call now' : 'Write now'}</button></p></Card>;
  return <Steps key={row.task?.id ?? 'x'} row={row} mail={mail} done={() => { setAnyway(false); after(); }} />;
}

export const DOUBT = 'The mail provider could not confirm that this email is really from them. Call them, or write to the address you know, before you act on it.';
/** The customer's last words, above the reply, where the conversation itself is further down the page. */
export function Latest({ row }: { row: Row }) {
  const { state } = useStore(), m = state.threads[row.id]?.filter((x) => x.from === 'customer').at(-1);
  return m ? <section className="latest"><h2 className="sr">{cap(firstOf(row))} said</h2><div className="msg"><p className="msgmeta"><b>{cap(firstOf(row))}</b><span>{stamp(m.at)}{m.via && `, from ${m.via}`}</span></p><blockquote className="said">{m.text}</blockquote></div>{m.doubt && <p className="hint">{DOUBT}</p>}</section> : null;
}
/** Which day to look again, or why not. */
function When({ id, x, days, error }: { id: string; x: Plan & { setPlan: (p: 'on' | 'none') => void; setOn: (d: string) => void; setNone: (t: string) => void }; days: (readonly [string, string])[]; error?: string }) {
  const other = x.plan === 'on' && !days.some(([, d]) => d === x.on);
  return <fieldset className="when"><legend className="sr">Remind me</legend>
    {days.map(([label, d]) => <label key={d}><input type="radio" name={`${id}w`} checked={x.plan === 'on' && x.on === d} onChange={() => { x.setPlan('on'); x.setOn(d); }} /><span><strong>{label}</strong> {shortDate(d)}</span></label>)}
    <label><input type="radio" name={`${id}w`} checked={other} onChange={() => { x.setPlan('on'); x.setOn(''); }} /><span><strong>Another day</strong></span></label>
    {other && <Field label="Which day" error={error}>{(a) => <input {...a} type="date" min={TOMORROW} value={x.on} onChange={(v) => x.setOn(v.target.value)} />}</Field>}
    <label><input type="radio" name={`${id}w`} checked={x.plan === 'none'} onChange={() => x.setPlan('none')} /><span><strong>No reminder</strong></span></label>
    {x.plan === 'none' && <Field label="Why not" error={error}>{(a) => <input {...a} type="text" value={x.none} onChange={(v) => x.setNone(v.target.value)} />}</Field>}
  </fieldset>;
}
function Steps({ row, done, mail }: { row: Row; done: () => void } & M) {
  const e = row.event!, call = e.channel === 'phone', first = firstOf(row), { open, kept, state } = useStore(), [at, setStep] = useKept(`${row.id}:${row.task?.id}:step`, 1), app = !!mail?.from, step = app ? Math.min(at, 2) : at, w = useWrite(row), log = useLog(row, done), ref = useErrorFocus(log.errors);
  const names = call ? ['Call', 'Remind me'] : app ? ['Write', 'Approve'] : ['Write', 'Send', 'Remind me'], last = !app && step === names.length, to = (n: number) => { setStep(n); after(); };
  const days = ([['Tomorrow', TOMORROW], ['In 3 days', addDays(TODAY, 3)], ['In a week', addDays(TODAY, 7)]] as const).filter(([, d]) => !e.day || d < e.day || e.stage === 'booked');
  // Not ready to answer yet: a note to oneself, and the customer stays on the list.
  const later = e.owner && !ownOf(state, e.id) && <button className="btn quiet" onClick={() => { kept.set('remind:kind', 'own'); open('remind', row); }}><Bell aria-hidden className="i" />Set a reminder for me</button>;
  const room = e.day && e.stage !== 'booked' && e.channel !== 'public' ? roomOn(state, e.day, e.id) : null;
  const stale = !call && !app && step === 2 && !w.sendable, title = last ? 'When should we remind you?' : call ? `Call ${first}` : step === 1 ? (e.channel === 'public' ? 'Write your public reply' : `Write to ${first}`) : app ? 'Approve this email' : stale ? 'Check before you send' : 'Now send it yourself';
  return <section className="next" data-form={last ? 'log' : call || step === 1 ? 'write' : 'send'}>
    <ol className="count" aria-label="Steps">{names.map((x, i) => <li key={x} aria-current={step === i + 1 ? 'step' : undefined} className={step > i + 1 ? 'did' : ''}><span>{step > i + 1 ? <Check aria-hidden className="i" /> : i + 1}</span>{x}</li>)}</ol>
    <h2 tabIndex={-1}>{title}</h2>
    {step === 1 && <p className="why">{inWords(row.task?.why ?? row.why)}.</p>}
    {step === 1 && room && <p className="dayroom"><strong>{shortDate(e.day!)}:</strong> {room.state === 'open' && !room.booked.length ? 'no booking in this app' : <Places room={room} />}. Check your own calendar before you promise it.</p>}
    {step === 1 && !call && <>
      {w.held && <div role="status"><p>The name or address changed after these words were written. Read them before you use them for {first} at <strong className="to">{e.address}</strong>.</p>
        <p className="acts"><button className="btn" onClick={w.keepWords}>Use these words</button><button className="btn" onClick={w.newWords}>Write new words</button></p></div>}
      <UseTemplate row={row} w={w} />{e.channel === 'email' && <Draft row={row} w={w} />}
      {app ? <Field label="Subject">{(x) => <input {...x} ref={w.subjectBox} type="text" maxLength={200} value={w.subject ?? subjectOf(w, mail!, row)} onChange={(v) => w.setSubject(v.target.value)} />}</Field> : <Subject w={w} />}
      <div className={w.wayland ? 'draft' : undefined}>{w.wayland && <By />}<Field label={e.channel === 'public' ? 'Reply that anyone can read' : `${e.channel === 'email' ? 'Email' : 'Text'} to ${e.address}`} error={w.problem} hint={e.channel === 'public' ? 'Read their post first. They may have said the date, the place or the budget already. Leave out names, prices, emails and phone numbers.' : w.hint}>{(x) => <textarea {...x} ref={w.box} rows={6} value={w.text} onChange={(v) => w.setText(v.target.value)} />}</Field></div>
      {w.keptAt && <p className="keptnote" role="status"><Check aria-hidden className="i" />Kept at {new Date(w.keptAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. It stays until you close this tab.</p>}
      {e.missing.length > 0 && e.channel !== 'public' && <fieldset className="asks"><legend>Ask about</legend>{e.missing.map((m) => <label key={m.label}><input type="checkbox" checked={w.text.includes(askOf(e, m))} onChange={() => w.toggle(askOf(e, m))} /><span>{m.label}</span></label>)}</fieldset>}
      <p className="acts">{app ? <button className="btn main" disabled={w.held || !subjectOf(w, mail!, row)} onClick={() => { if (!w.unready()) to(2); }}><Mail aria-hidden className="i" />Look it over</button> : <button className="btn main" disabled={w.problems.length > 0 || w.held || mail === undefined} onClick={async () => { if (await w.copy()) to(2); }}><Copy aria-hidden className="i" />{copyLabel[e.channel]}</button>}<button className="btn" onClick={() => open('reply', row)}>{cap(first)} replied</button>{e.channel === 'public' && <button className="btn" onClick={() => open('contact', row)}>Add their contact details</button>}{later}</p>
    </>}
    {step === 1 && call && <>
      <Dial address={e.address!} />
      <Answers row={row} answers={log.answers} legend="Ask while you are talking" />
      <p className="acts"><button className="btn main" onClick={() => to(2)}>I called {first}</button><button className="btn" onClick={() => open('reply', row)}>{cap(first)} called me</button>{later}</p>
    </>}
    {stale && <>
      <p role="status">This record changed after the words were copied, or cannot be checked now. Do not send what you copied. Look at the record and the words, then copy again.</p>
      <p className="acts"><button className="btn main" onClick={() => to(1)}><ArrowLeft aria-hidden className="i" />Change the words</button></p>
    </>}
    {app && step === 2 && <Approve row={row} w={w} mail={mail!} plan={log} back={() => to(1)} done={done}>{(error) => <When id={row.id} x={log} days={days} error={error} />}</Approve>}
    {step === 2 && !call && !app && !stale && <>
      {w.byHand && <Field label="Copy these words" hint="Copying is blocked here. Press in the box, then Ctrl+C or ⌘C.">{(x) => <textarea {...x} rows={6} readOnly value={w.text} onFocus={(v) => v.target.select()} />}</Field>}
      <p>{e.channel === 'public' ? 'Paste it under the original post, from the business’s own account.' : <>Paste it in your own {e.channel === 'email' ? 'mailbox' : 'phone'} and send it to <strong className="to">{e.address}</strong></>}</p>
      <p className="acts">{e.channel === 'text' && !e.leadId && smsLink(e.address!, w.text) && <a className="btn" href={smsLink(e.address!, w.text)}><MessageSquare aria-hidden className="i" />Open my texting app</a>}<button className="btn main" onClick={() => to(3)}>I sent it</button><button className="btn" onClick={() => to(1)}><ArrowLeft aria-hidden className="i" />Change the words</button></p>
      <p className="hint">The app does not send it for you.</p>
    </>}
    {last && <form ref={ref} noValidate onSubmit={(x) => { x.preventDefault(); void log.save(); }}>
      <FormError text={log.errors?.form} />
      <When id={row.id} x={log} days={days} error={log.errors?.next} />
      <details className="plainopen" open={!!log.errors?.at}><summary>{call ? 'Called' : 'Sent'} {log.at === NOW ? 'just now' : `${log.at.slice(0, 10) === TODAY ? 'today' : longDate(log.at)} at ${clock(log.at)}`}. Change the time</summary><Field label="When it happened" error={log.errors?.at}>{(x) => <input {...x} type="datetime-local" max={NOW} value={log.at} onChange={(v) => log.setAt(v.target.value)} />}</Field></details>
      {log.will.length > 0 && <p className="will"><strong>When you save:</strong> {willSay(log.will)}</p>}
      <p className="acts"><button className="btn main" type="submit" disabled={log.busy} aria-busy={log.busy}>{log.busy ? 'Saving' : 'Save'}</button><button type="button" className="btn" onClick={() => to(step - 1)}><ArrowLeft aria-hidden className="i" />Back</button></p>
    </form>}
  </section>;
}
