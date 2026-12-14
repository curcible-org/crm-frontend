// What to do now for one customer: one question at a time. The record and the inbox use this same piece.
import { useState, type ReactNode } from 'react';
import { ArrowLeft, Check, Copy } from 'lucide-react';
import { NOW, TODAY, addDays, longDate, shortDate, weekday } from '../core/model.ts';
import { TOMORROW, actionsFor, askOf, type Row } from '../core/rules.ts';
import { daysOf, roomOn } from '../core/capacity.ts';
import { TEAM, clock, daysLeft, memberName, stamp, willSay } from '../core/studio.ts';
import { Answers, Field, FormError, Restriction, useErrorFocus } from './forms.tsx';
import { Dial, Places } from './parts.tsx';
import { canBeDone, isDone, lastDay, partOf, stepsOf, ticked } from '../core/after.ts';
import { Happened, useDone } from './after.tsx';
import { Subject, UseTemplate } from './templates.tsx';
import { copyLabel, firstOf, focusOn, useKept, useLog, useStore, useWrite } from './store.tsx';

const Card = ({ title, why, children, form }: { title: string; why?: ReactNode; children: ReactNode; form?: string }) => <section className="next" data-form={form}><h2 tabIndex={-1}>{title}</h2>{why && <p className="why">{why}</p>}{children}</section>;
const after = () => focusOn('.next h2');

const cap = (x: string) => x[0].toUpperCase() + x.slice(1);
export function NextStep({ row }: { row: Row }) {
  const { state, run, newKey, open } = useStore(), [anyway, setAnyway] = useState(false), e = row.event!, first = firstOf(row), mark = useDone();
  const give = async (to: string) => { if ((await run({ type: 'assign', key: newKey(), eventIds: [e.id], to })).ok) after(); };
  if (e.stage === 'booked') {
    const b = state.bookings[e.id], by = b ? memberName(b.by) : 'Not recorded', owed = row.task && row.task.due.slice(0, 10) <= TODAY, days = daysOf(state, e);
    const facts = <dl><div><dt>Photographer</dt><dd>{by}</dd></div><div><dt>Amount</dt><dd>{b?.amount ?? 'Not recorded'}</dd></div><div><dt>Confirmed by</dt><dd>{b?.evidence ?? 'Not recorded'}</dd></div>{days.map((d) => <div key={d}><dt>{days.length > 1 ? shortDate(d) : 'That day'}</dt><dd><Places room={roomOn(state, d)} /></dd></div>)}</dl>, alter = <button className="btn" onClick={() => open('change', row)}>Change booking</button>, done = isDone(state, e.id), over = canBeDone(state, e), past = over && lastDay(state, e)! < TODAY, next = done ? stepsOf(state, e.id).find((x) => !ticked(state, e.id, x)) : undefined;
    const title = done ? (partOf(state, e) === 'finished' ? 'Everything is done' : 'The shoot is done') : e.day ? `Booked, ${daysLeft(e.day)}` : 'Booked', happened = over && !past && <button className="btn" onClick={async () => { if ((await mark(e.id, true)).ok) after(); }}>Mark as done</button>;
    if (row.blocked) return <Card title={`Booked. You cannot write to ${first}`}><Restriction row={row} />{facts}<p className="acts"><button className="btn main" onClick={() => open('reply', row)}>Record what they said</button>{alter}{happened}</p>{past && <Happened row={row} />}</Card>;
    // Somebody booked can still write, and can still be owed an answer.
    if (owed || anyway) return <><Steps key={row.task?.id ?? 'x'} row={row} done={() => { setAnyway(false); after(); }} /><section className="facts"><h2>The booking</h2>{facts}{past ? <><h3>Did this shoot happen?</h3><Happened row={row} /></> : <p className="acts">{alter}{happened}</p>}</section></>;
    if (past) return <Card title="Did this shoot happen?" why={`It was booked for ${shortDate(lastDay(state, e)!)}.`}>{facts}<Happened row={row} main /></Card>;
    return <Card title={title} why={row.task ? `${row.task.why}, ${shortDate(row.task.due)}.` : next && `Next: ${next.text.toLowerCase()}, ${shortDate(next.due)}.`}>{facts}
      <p className="acts"><button className="btn main" onClick={() => { setAnyway(true); after(); }}>{e.channel === 'phone' ? `Call ${first}` : `Write to ${first}`}</button>{alter}{happened}</p></Card>;
  }
  const acts = actionsFor(state, row);
  if (row.blocked) return <Card title={`You cannot write to ${first}`}><Restriction row={row} /><p>If {first} writes or calls, record it here.</p><p className="acts"><button className="btn main" onClick={() => open('reply', row)}>Record what they said</button>{acts.some((a) => a.id === 'close') && <button className="btn" onClick={() => open('close', row)}>Close this follow-up</button>}</p></Card>;
  if (!e.owner) return <Card title={`Who will answer ${first}?`} why={`Nobody has taken this yet. Choosing somebody does not contact ${first}.`}>
    <p className="acts"><button className="btn main" onClick={() => give('you')}>Assign to me</button>{TEAM.filter((m) => m.id !== 'you').map((m) => <button key={m.id} className="btn" onClick={() => give(m.id)}>{m.name}</button>)}</p></Card>;
  if (acts.length === 1 && !anyway) return <Card title={row.due ? `Nothing to do until ${row.due.slice(0, 10) <= addDays(TODAY, 6) ? weekday(row.due, true) : shortDate(row.due)}` : 'No reminder is set'} why={row.task ? `${row.task.why}.${e.waitingOn ? ` ${e.waitingOn}.` : ''}` : e.waitingOn ? `${e.waitingOn}.` : 'Set one so this is not forgotten.'}>
    <p className="acts"><button className="btn main" onClick={() => open('reply', row)}>{cap(first)} replied</button><button className="btn" onClick={() => open('remind', row)}>{row.task ? 'Change reminder' : 'Set a reminder'}</button><button className="btn" onClick={() => { setAnyway(true); after(); }}>{e.channel === 'phone' ? 'Call now' : 'Write now'}</button></p></Card>;
  return <Steps key={row.task?.id ?? 'x'} row={row} done={() => { setAnyway(false); after(); }} />;
}

/** The customer's last words, above the reply, where the conversation itself is further down the page. */
export function Latest({ row }: { row: Row }) {
  const { state } = useStore(), m = state.threads[row.id]?.filter((x) => x.from === 'customer').at(-1);
  return m ? <section className="latest"><h2>{cap(firstOf(row))} said</h2><blockquote className="said">{m.text}</blockquote><p className="hint">{stamp(m.at)}{m.via && `, from ${m.via}`}</p></section> : null;
}
function Steps({ row, done }: { row: Row; done: () => void }) {
  const e = row.event!, call = e.channel === 'phone', first = firstOf(row), { open } = useStore(), [step, setStep] = useKept(`${row.id}:${row.task?.id}:step`, 1), w = useWrite(row), log = useLog(row, done), ref = useErrorFocus(log.errors);
  const names = call ? ['Call', 'Remind me'] : ['Write', 'Send', 'Remind me'], last = step === names.length, to = (n: number) => { setStep(n); after(); };
  const days = ([['Tomorrow', TOMORROW], ['In 3 days', addDays(TODAY, 3)], ['In a week', addDays(TODAY, 7)]] as const).filter(([, d]) => !e.day || d < e.day || e.stage === 'booked'), other = log.plan === 'on' && !days.some(([, d]) => d === log.on);
  const title = last ? 'When should we remind you?' : call ? `Call ${first}` : step === 1 ? (e.channel === 'public' ? 'Write your public reply' : `Write to ${first}`) : 'Now send it yourself';
  return <section className="next" data-form={last ? 'log' : call || step === 1 ? 'write' : 'send'}>
    <ol className="count" aria-label="Steps">{names.map((x, i) => <li key={x} aria-current={step === i + 1 ? 'step' : undefined} className={step > i + 1 ? 'did' : ''}><span>{step > i + 1 ? <Check aria-hidden className="i" /> : i + 1}</span>{x}</li>)}</ol>
    <h2 tabIndex={-1}>{title}</h2>
    {step === 1 && <p className="why">{row.task?.why ?? row.why}.</p>}
    {step === 1 && !call && <>
      <UseTemplate row={row} w={w} /><Subject w={w} />
      <Field label={e.channel === 'public' ? 'Reply that anyone can read' : `${e.channel === 'email' ? 'Email' : 'Text'} to ${e.address}`} error={w.problem} hint={e.channel === 'public' ? 'Leave out names, prices, emails and phone numbers.' : w.hint}>{(x) => <textarea {...x} ref={w.box} rows={6} value={w.text} onChange={(v) => w.setText(v.target.value)} />}</Field>
      {e.missing.length > 0 && e.channel !== 'public' && <fieldset className="asks"><legend>Ask about</legend>{e.missing.map((m) => <label key={m.label}><input type="checkbox" checked={w.text.includes(askOf(e, m))} onChange={() => w.toggle(askOf(e, m))} /><span>{m.label}</span></label>)}</fieldset>}
      <p className="acts"><button className="btn main" disabled={w.problems.length > 0} onClick={async () => { if (await w.copy()) to(2); }}><Copy aria-hidden className="i" />{copyLabel[e.channel]}</button><button className="btn" onClick={() => open('reply', row)}>{cap(first)} replied</button>{e.channel === 'public' && <button className="btn" onClick={() => open('contact', row)}>Add their contact details</button>}</p>
    </>}
    {step === 1 && call && <>
      <Dial address={e.address!} />
      <Answers row={row} answers={log.answers} legend="Ask while you are talking" />
      <p className="acts"><button className="btn main" onClick={() => to(2)}>I called {first}</button><button className="btn" onClick={() => open('reply', row)}>{cap(first)} called me</button></p>
      <p className="hint">Press it after you spoke or left a message.{e.missing.length > 0 && ' What you typed is saved with the call.'}</p>
    </>}
    {step === 2 && !call && <>
      {w.byHand && <Field label="Copy these words" hint="Copying is blocked here. Press in the box, then Ctrl+C or ⌘C.">{(x) => <textarea {...x} rows={6} readOnly value={w.text} onFocus={(v) => v.target.select()} />}</Field>}
      <p>{e.channel === 'public' ? 'Paste it under the original post, from the studio’s own account.' : <>Open your own {e.channel === 'email' ? 'mailbox' : 'phone'}, paste the words and send them to <strong className="to">{e.address}</strong></>}</p>
      <p className="acts"><button className="btn main" onClick={() => to(3)}>I sent it</button><button className="btn" onClick={() => to(1)}><ArrowLeft aria-hidden className="i" />Change the words</button></p>
      <p className="hint">This app sends nothing. {first === 'the author' ? 'The author' : first} is still waiting until you send it.</p>
    </>}
    {last && <form ref={ref} noValidate onSubmit={(x) => { x.preventDefault(); void log.save(); }}>
      <FormError text={log.errors?.form} />
      <fieldset className="when"><legend className="sr">Remind me</legend>
        {days.map(([label, d]) => <label key={d}><input type="radio" name={`${row.id}w`} checked={log.plan === 'on' && log.on === d} onChange={() => { log.setPlan('on'); log.setOn(d); }} /><span><strong>{label}</strong> {shortDate(d)}</span></label>)}
        <label><input type="radio" name={`${row.id}w`} checked={other} onChange={() => { log.setPlan('on'); log.setOn(''); }} /><span><strong>Another day</strong></span></label>
        {other && <Field label="Which day" error={log.errors?.next}>{(x) => <input {...x} type="date" min={TOMORROW} value={log.on} onChange={(v) => log.setOn(v.target.value)} />}</Field>}
        <label><input type="radio" name={`${row.id}w`} checked={log.plan === 'none'} onChange={() => log.setPlan('none')} /><span><strong>No reminder</strong></span></label>
        {log.plan === 'none' && <Field label="Why not" error={log.errors?.next}>{(x) => <input {...x} type="text" value={log.none} onChange={(v) => log.setNone(v.target.value)} />}</Field>}
      </fieldset>
      <details className="plainopen" open={!!log.errors?.at}><summary>{call ? 'Called' : 'Sent'} {log.at === NOW ? 'just now' : `${log.at.slice(0, 10) === TODAY ? 'today' : longDate(log.at)} at ${clock(log.at)}`}. Change the time</summary><Field label="When it happened" error={log.errors?.at}>{(x) => <input {...x} type="datetime-local" max={NOW} value={log.at} onChange={(v) => log.setAt(v.target.value)} />}</Field></details>
      {log.will.length > 0 && <p className="will"><strong>When you save:</strong> {willSay(log.will)}</p>}
      <p className="acts"><button className="btn main" type="submit" disabled={log.busy}>{log.busy ? 'Saving' : 'Save'}</button><button type="button" className="btn" onClick={() => to(step - 1)}><ArrowLeft aria-hidden className="i" />Back</button></p>
      <p className="hint">Saving says that you {call ? 'made the call' : 'sent it'} yourself.</p>
    </form>}
  </section>;
}
