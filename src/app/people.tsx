// Forms about a person rather than one event: their details, joining two records, and the question whether two are the same.
import { Press } from './parts.tsx';
import { useState } from 'react';
import { ArrowRight, Ban, Plus, TriangleAlert, X } from 'lucide-react';
import { blockedWay, customers, perhapsSame, plain, sameWay, type Customer, type Way } from '../core/customers.ts';
import type { AnyCommand } from '../core/crm.ts';
import { Field, Shell, Tick, Who } from './forms.tsx';
import { CONFLICT } from './sync.ts';
import { focusOn, useForm, useKept, useStore } from './store.tsx';

/** The comparison replaces the list, and back, while the form stays open. */
const inForm = (selector: string) => setTimeout(() => document.querySelector<HTMLElement>(`dialog.form ${selector}`)?.focus(), 40);
type Typed = Omit<Way, 'id'> & { id?: string };
export function CustomerForm({ id, done }: { id?: string; done: (id?: string) => void }) {
  const { state } = useStore(), c = id ? customers(state).get(id) : undefined, p = `customer:${id ?? 'new'}:`, f = useForm(p, done), x = f.errors;
  const [name, setName] = useKept(`${p}name`, c?.name ?? ''), [ways, setWays] = useKept<Typed[]>(`${p}ways`, () => (c?.ways.length ? c.ways.map((w) => ({ ...w })) : [{ kind: 'phone', address: '' }])), [note, setNote] = useKept(`${p}note`, c?.note ?? ''), [who, setWho] = useKept(`${p}who`, '');
  const set = (i: number, y: Partial<Typed>) => setWays(ways.map((w, j) => (j === i ? { ...w, ...y } : w)));
  // The server counts the ways that were sent, so empty rows are left out when its number is looked up.
  const given = ways.filter((w) => w.address.trim()), wrongAt = (w: Typed) => !!x?.ways || (given.includes(w) && !!x?.[`ways.${given.indexOf(w)}`]), waysError = x?.ways ?? Object.entries(x ?? {}).find(([k]) => k.startsWith('ways.'))?.[1];
  const moved = c?.ways.filter((w) => { const now = ways.find((y) => y.id === w.id); return blockedWay(state, w) && now && !sameWay(now, w); }) ?? [];
  // "Yes, it is them" opens that person instead of writing a second record.
  const cmd: AnyCommand = { type: 'customer', key: f.key, ...(id && { contactId: id }), name: name.trim(), ways: given.map((w) => ({ ...(w.id && { id: w.id }), kind: w.kind, address: w.address.trim() })), note: note.trim(), ...(who === 'new' && { sure: true }) };
  const send = () => { if (who && who !== 'new') done(who); else void f.send(cmd); };
  return <Shell name="customer" busy={f.busy} errors={x} command={cmd} submit={who && who !== 'new' ? 'Open their page' : 'Save'} onSubmit={send}>
    {!!f.matches?.length && <Who matches={f.matches} who={who} set={setWho} error={x?.match} />}
    <Field label="Name" error={x?.name}>{(a) => <input {...a} value={name} maxLength={100} autoComplete="off" onChange={(e) => setName(e.target.value)} />}</Field>
    <fieldset className="lines ways1"><legend>Ways to reach them</legend>{ways.map((w, i) => <div className="way1" key={i}><select aria-label={`Way ${i + 1} is a`} value={w.kind} onChange={(e) => set(i, { kind: e.target.value as Way['kind'] })}><option value="phone">Phone</option><option value="email">Email</option></select><input aria-label={`Way ${i + 1}`} type={w.kind === 'email' ? 'email' : 'tel'} autoComplete="off" value={w.address} aria-invalid={wrongAt(w) ? true : undefined} onChange={(e) => set(i, { address: e.target.value })} /><button type="button" className="btn icon" aria-label={`Remove way ${i + 1}`} onClick={() => setWays(ways.filter((_, j) => j !== i))}><X aria-hidden className="i" /></button></div>)}
      {ways.length < 10 && <button type="button" className="btn small" onClick={() => setWays([...ways, { kind: 'phone', address: '' }])}><Plus aria-hidden className="i" />Add a way</button>}{waysError && <p className="err"><TriangleAlert aria-hidden className="i" />{waysError}</p>}
      {moved.map((w) => <p key={w.id} className="note care"><span><Ban aria-hidden className="i" />{w.address} stays blocked. The new {w.kind === 'email' ? 'address' : 'number'} is not blocked by this.</span></p>)}</fieldset>
    <Field label="Note" error={x?.note}>{(a) => <textarea {...a} rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>{id && <p className="hint">A changed number or email changes on all their events.</p>}
  </Shell>;
}

export function MergeForm({ id, done }: { id: string; done: (id?: string) => void }) {
  const { state, kept } = useStore(), all = customers(state), me = all.get(id), p = `merge:${id}:`, f = useForm(p, done), x = f.errors, [other, setOther] = useKept(`${p}other`, ''), [q, setQ] = useKept(`${p}q`, ''), [name, setName] = useKept(`${p}name`, ''), [sure, setSure] = useKept(`${p}sure`, false), [missing, setMissing] = useState<Record<string, string>>();
  const it = all.get(other), near = new Set(perhapsSame(state, id).map((c) => c.id)), t = plain(q.trim()), list = [...all.values()].filter((c) => c.id !== id && (t.length > 1 ? plain([c.name, ...c.ways.map((w) => w.address)].join(' ')).includes(t) : near.has(c.id))).slice(0, 8);
  if (!me) return <p>This customer is no longer here.</p>;
  if (!it) return <div className="pickone"><Field label="Who is the same person?" hint="Type a name, number or email.">{(a) => <input {...a} type="search" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} />}</Field>{list.length > 0 ? <ul className="people">{list.map((c) => <li key={c.id}><strong>{c.name}</strong><span>{c.ways.map((w) => w.address).join(', ') || 'No number or email'}</span><button className="btn small" aria-label={`Compare with ${c.name}`} onClick={() => { setOther(c.id); inForm('.compare h3'); }}>Compare</button></li>)}</ul> : t.length > 1 && <p role="status">Nobody matches.</p>}</div>;
  const names = [...new Set([me.name, it.name])], chosen = names.length === 1 ? names[0] : names.includes(name) ? name : '';
  const cmd: AnyCommand = { type: 'merge', key: f.key, keepId: id, otherId: it.id, name: chosen, confirmed: sure };
  const send = async () => {
    const bad = { ...(!chosen && { name: 'Choose the name that stays.' }), ...(!sure && { confirmed: 'Confirm that this is the same person.' }) }; setMissing(bad); if (Object.keys(bad).length) { f.setErrors(bad); return; }
    if (!(await f.send(cmd))) setSure(false); // look again before the next try
  };
  const e = { ...x, ...missing };
  const side = (c: Customer) => <div className="one"><h3 tabIndex={-1}>{c.name}</h3><ul>{c.ways.map((w) => <li key={w.id}>{w.address}{blockedWay(state, w) && <small className="late">Do not contact</small>}</li>)}{!c.ways.length && <li>No number or email</li>}</ul><p>{c.parts.length} {c.parts.length === 1 ? 'event' : 'events'}{c.parts.length > 0 && `: ${c.parts.map((p) => p.event.title).join(', ')}`}</p>{c.note && <p className="prewrap">{c.note}</p>}</div>;
  return <Shell name="merge" busy={f.busy} errors={x} command={cmd} submit="Join them" onSubmit={() => void send()} after="Both become one customer. Every event, quote, booking and message stays as it is, and blocks stay. You can undo this for 30 days.">
    {x?.form === CONFLICT && <p className="note">Below is how both records are now. Look at them, then tick the box again.</p>}
    <div className="compare">{side(me)}{side(it)}</div><p><button type="button" className="link" onClick={() => { setOther(''); setName(''); setSure(false); kept.delete(`${p}q`); setMissing(undefined); f.setErrors(undefined); inForm('.pickone input'); }}>Choose somebody else</button></p>
    {names.length > 1 && <fieldset className="opts"><legend>Which name stays?</legend>{names.map((n) => <label key={n}><input type="radio" name="staying" checked={chosen === n} aria-invalid={e.name ? true : undefined} onChange={() => setName(n)} /><span>{n}</span></label>)}{e.name && !chosen && <p className="err"><TriangleAlert aria-hidden className="i" />{e.name}</p>}</fieldset>}
    <Tick label="This is the same person" checked={sure} set={setSure} error={sure ? undefined : e.confirmed} />
  </Shell>;
}

/** Only a question. Two planners can share one address, so a person decides. */
export function Perhaps({ id }: { id: string }) {
  const { state, open, run, newKey, kept, href } = useStore(), list = perhapsSame(state, id);
  return <>{list.map((c) => <div className="note perhaps" key={c.id}><div><p><strong>Perhaps the same person:</strong> <a className="link" href={href('customers', c.id)}>{c.name}</a> has the same number or email.</p><p className="acts"><button className="btn small" onClick={() => { kept.set(`merge:${id}:other`, c.id); open('merge', undefined, undefined, id); }}>Compare<ArrowRight aria-hidden className="i" /></button><Press className="btn small" go={() => run({ type: 'notSame', key: newKey(), contactIds: [id, c.id] }).then((r) => { if (r.ok) focusOn('h1'); })}>Not the same</Press></p></div></div>)}</>;
}
