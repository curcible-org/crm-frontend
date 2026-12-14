// Settings: how many shoots a day takes, the team, message wording, who must not be contacted, and what is connected.
import { useEffect } from 'react';
import { Ban, Unplug } from 'lucide-react';
import { TODAY, shortDate } from '../core/model.ts';
import { roomOn } from '../core/capacity.ts';
import { TEAM, leadsFor } from '../core/studio.ts';
import { Head, Places, Ready } from '../app/parts.tsx';
import { Field, FormError, useErrorFocus } from '../app/forms.tsx';
import { focusOn, useForm, useKept, useStore } from '../app/store.tsx';

const PARTS = [['booking', 'Shoots on one day'], ['days', 'Days that are different'], ['team', 'Team'], ['words', 'Message ending'], ['blocked', 'Do not contact'], ['connected', 'Connections']] as const;
const OUTSIDE = [['Website form', 'New enquiries from the studio website'], ['Email', 'Reading and preparing emails'], ['Texts and calls', 'Text messages and call records'], ['Calendar', 'The studio’s existing calendar'], ['Finder', 'Searching public posts']];

export function Settings() {
  const { state, kept, href } = useStore(), blocked = state.restrictions.filter((r, i, all) => all.findIndex((x) => x.address === r.address) === i);
  useEffect(() => { const to = kept.get('s:goto'); if (to) { kept.delete('s:goto'); setTimeout(() => { document.getElementById(`set-${to}`)?.scrollIntoView(); focusOn(`#set-${to} h2`); }, 60); } }, []);
  const went = (id: string) => { document.getElementById(`set-${id}`)?.scrollIntoView(); focusOn(`#set-${id} h2`); };
  return <div className="page settings"><Head title="Settings" sub="Changes here last until you reload this prototype" />
    <Ready what="settings"><div className="setgrid"><nav aria-label="Settings sections">{PARTS.map(([id, label]) => <button key={id} onClick={() => went(id)}>{label}</button>)}</nav><div className="sets">
      <section id="set-booking"><h2 tabIndex={-1}>Shoots on one day</h2><p>These numbers are a starting guess, not a decision. The studio still has to approve them.</p><Numbers /></section>
      <section id="set-days"><h2 tabIndex={-1}>Days that are different</h2><p>Close a day, or let one day take more or fewer shoots. Bookings already made are never removed.</p><Days /></section>
      <section id="set-team"><h2 tabIndex={-1}>Team</h2><ul className="people">{TEAM.map((m) => { const n = leadsFor(state).filter((l) => l.row?.event && l.stage !== 'Booked' && l.owner === m.name).length; return <li key={m.id}><strong>{m.name}</strong><span>{m.role}</span><span>{n} open {n === 1 ? 'enquiry' : 'enquiries'}</span></li>; })}</ul><p className="hint">Inviting people and choosing what they may do is not part of this prototype.</p></section>
      <section id="set-words"><h2 tabIndex={-1}>Message ending</h2><p>Added to the end of every new email and text draft.</p><Ending /></section>
      <section id="set-blocked"><h2 tabIndex={-1}>Do not contact</h2>{blocked.length ? <ul className="people">{blocked.slice(0, 20).map((r, i) => <li key={i}><strong><Ban aria-hidden className="i" />{r.address}</strong><span>{r.reason}</span><span>{shortDate(r.on)}</span></li>)}</ul> : <p>Nobody is on this list.</p>}{blocked.length > 20 && <p className="hint">and {blocked.length - 20} more</p>}<p className="hint">Add someone from their record, under More. Who may lift a block is still to be decided, so it cannot be done here.</p></section>
      <section id="set-connected"><h2 tabIndex={-1}>Connections</h2><ul className="people">{OUTSIDE.map(([name, what]) => <li key={name}><strong><Unplug aria-hidden className="i" />{name}</strong><span>{what}</span><span>Not connected</span></li>)}</ul><p className="hint">This prototype connects to nothing. <a className="link" href={href('about')}>See what is real and what is practice</a></p></section>
    </div></div></Ready>
  </div>;
}
function Numbers() {
  const { state, say } = useStore(), f = useForm('s:num:', () => undefined), ref = useErrorFocus(f.errors), [usual, setUsual] = useKept('s:num:u', () => String(state.capacity.usual)), [most, setMost] = useKept('s:num:m', () => String(state.capacity.most));
  const same = Number(usual) === state.capacity.usual && Number(most) === state.capacity.most;
  return <form ref={ref} data-form="capacity" noValidate onSubmit={(e) => { e.preventDefault(); if (same) say('Nothing was changed.'); else f.send({ type: 'capacity', key: f.key, usual: Number(usual || NaN), most: Number(most || NaN) }); }}><FormError text={f.errors?.form} />
    <div className="pair"><Field label="A usual day takes" error={f.errors?.usual} hint="Shoots. A day with this many bookings is full.">{(a) => <input {...a} type="number" min={1} max={9} inputMode="numeric" value={usual} onChange={(e) => setUsual(e.target.value)} />}</Field><Field label="Never more than" error={f.errors?.most} hint="Nobody can go past this while booking.">{(a) => <input {...a} type="number" min={1} max={9} inputMode="numeric" value={most} onChange={(e) => setMost(e.target.value)} />}</Field></div>
    <p className="will"><strong>What happens on a full day:</strong> {Number(most) > Number(usual) ? `the booking form stops and asks who photographs the extra shoot and how it is covered. It asks again for each extra shoot, up to ${most}.` : 'the booking form refuses another booking.'}</p>
    <p className="acts"><button className="btn main" type="submit">Save numbers</button></p></form>;
}
function Days() {
  const { state, run, newKey, href } = useStore(), f = useForm('s:day', () => undefined), ref = useErrorFocus(f.errors), [day, setDay] = useKept('s:day', ''), [limit, setLimit] = useKept('s:day:n', ''), [why, setWhy] = useKept('s:day:w', ''), list = Object.entries(state.capacity.days).sort();
  const choices = [...Array(state.capacity.most + 1).keys()];
  return <>{list.length > 0 && <ul className="people">{list.map(([d, x]) => <li key={d}><strong><a className="link" href={href('calendar', d)}>{shortDate(d)}</a></strong><span>{x.why}<Places room={roomOn(state, d)} /></span><button className="btn small" aria-label={`Make ${shortDate(d)} a usual day again`} onClick={() => run({ type: 'day', key: newKey(), day: d, limit: null, why: '' })}>Back to usual</button></li>)}</ul>}
    <form ref={ref} data-form="day" noValidate onSubmit={(e) => { e.preventDefault(); if (limit === '') f.setErrors({ limit: 'Choose how many shoots.' }); else f.send({ type: 'day', key: f.key, day, limit: Number(limit), why }); }}><FormError text={f.errors?.form} />
      <div className="pair"><Field label="Day" error={f.errors?.day}>{(a) => <input {...a} type="date" min={TODAY} value={day} onChange={(e) => { const d = e.target.value; setDay(d); if (d) { setLimit(String(roomOn(state, d).limit)); setWhy(state.capacity.days[d]?.why ?? ''); } }} />}</Field><Field label="This day takes" error={f.errors?.limit}>{(a) => <select {...a} value={limit} onChange={(e) => setLimit(e.target.value)}><option value="">Choose</option>{choices.map((n) => <option key={n} value={n}>{n === 0 ? 'Nothing, we are closed' : `${n} ${n === 1 ? 'shoot' : 'shoots'}`}</option>)}</select>}</Field></div>
      <Field label="Why" error={f.errors?.why} hint="For example: family holiday, or two teams working">{(a) => <input {...a} type="text" value={why} onChange={(e) => setWhy(e.target.value)} />}</Field>
      <p className="acts"><button className="btn" type="submit">Save this day</button></p></form></>;
}
function Ending() {
  const { state } = useStore(), f = useForm('s:end:', () => undefined), [text, setText] = useKept('s:end:t', () => state.signOff);
  return <form data-form="ending" noValidate onSubmit={(e) => { e.preventDefault(); f.send({ type: 'signOff', key: f.key, text }); }}><FormError text={f.errors?.form} /><Field label="Ending" hint="For example: Warmly, the Photo Factory team. Drafts you already started do not change.">{(a) => <textarea {...a} rows={2} value={text} onChange={(e) => setText(e.target.value)} />}</Field><p className="acts"><button className="btn" type="submit">Save ending</button></p></form>;
}
