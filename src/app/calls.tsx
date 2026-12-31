// A call at an agreed time: on the customer's record, and in the settings of the website form.
import { Press } from './parts.tsx';
import { useState } from 'react';
import { PhoneCall } from 'lucide-react';
import { TODAY, longDate } from '../core/model.ts';
import type { EventRec } from '../core/model.ts';
import { clock } from '../core/studio.ts';
import { Field, FormError, Tick } from './forms.tsx';
import { focusOn, useForm, useKept, useStore } from './store.tsx';

export function CallTime({ event: e }: { event: EventRec }) {
  const { run, newKey } = useStore(), p = `${e.id}:call:`, [open, setOpen] = useState(false), shut = () => { setOpen(false); focusOn('.calltime h2, .calltime button'); }, f = useForm(p, shut), [at, setAt] = useKept(`${p}at`, e.call?.at ?? ''), past = !!e.call && e.call.at.slice(0, 10) < TODAY;
  if (open) return <section className="facts calltime"><h2 tabIndex={-1}>{e.call ? 'Move the call' : 'Set a time for a call'}</h2><form noValidate onSubmit={(x) => { x.preventDefault(); if (!at) f.setErrors({ at: 'Choose a day and a time.' }); else void f.send({ type: 'call', key: f.key, eventId: e.id, at }); }}><FormError text={f.errors?.form} />
    <Field label="When" error={f.errors?.at} hint="The customer is not told. Tell them yourself.">{(a) => <input {...a} type="datetime-local" min={`${TODAY}T00:00`} value={at} onChange={(x) => setAt(x.target.value)} />}</Field>
    <p className="acts"><button className="btn" type="submit" disabled={f.busy} aria-busy={f.busy}>Save the time</button><button type="button" className="btn quiet" onClick={shut}>Back</button></p></form></section>;
  if (!e.call || past) return <p className="acts calltime"><button className="btn quiet" onClick={() => { setAt(''); setOpen(true); focusOn('.calltime h2'); }}><PhoneCall aria-hidden className="i" />Set a time for a call</button></p>;
  return <section className="facts calltime"><h2 tabIndex={-1}><PhoneCall aria-hidden className="i" />Call</h2><p><strong>{longDate(e.call.at)} at {clock(e.call.at)}</strong>, {e.call.minutes} minutes</p>
    <p className="acts"><button className="btn" onClick={() => { setAt(e.call!.at); setOpen(true); focusOn('.calltime h2'); }}>Move it</button><Press className="btn" go={() => run({ type: 'call', key: newKey(), eventId: e.id, at: '' })}>Take it away</Press></p></section>;
}
export interface Calls { days: number[]; from: string; to: string; minutes: number }
export const USUAL: Calls = { days: [0, 1, 2, 3, 4], from: '09:00', to: '17:00', minutes: 30 };
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
/** When visitors can choose a call. */
export function CallSettings({ value: v, set, error }: { value: Calls | null; set: (c: Calls | null) => void; error?: string }) {
  return <fieldset><legend>Calls</legend><Tick label="Let visitors choose a time for a call" checked={!!v} set={(on) => set(on ? USUAL : null)} />
    {v && <><div className="opts" role="group" aria-label="Days for calls">{DAYS.map((d, i) => <Tick key={d} label={d} checked={v.days.includes(i)} set={(on) => set({ ...v, days: DAYS.map((_, n) => n).filter((n) => (n === i ? on : v.days.includes(n))) })} />)}</div>
      <div className="pair"><Field label="From">{(a) => <input {...a} type="time" value={v.from} onChange={(e) => set({ ...v, from: e.target.value })} />}</Field><Field label="To">{(a) => <input {...a} type="time" value={v.to} onChange={(e) => set({ ...v, to: e.target.value })} />}</Field></div>
      <Field label="Each call takes" error={error}>{(a) => <select {...a} value={v.minutes} onChange={(e) => set({ ...v, minutes: Number(e.target.value) })}>{[15, 20, 30, 45, 60].map((n) => <option key={n} value={n}>{n} minutes</option>)}</select>}</Field>
      <p className="hint">Visitors see free times from a day ahead, up to 30 days. Full and closed days, and calls in this app, are left out. The app does not know about other appointments.</p></>}</fieldset>;
}
