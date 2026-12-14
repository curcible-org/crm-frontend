// Deleting one customer. It cannot be undone, so it says what goes and what stays, and asks for the name.
import { useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { blockedWay, customers, type Customer } from '../core/customers.ts';
import { TODAY } from '../core/model.ts';
import type { Studio } from '../core/studio.ts';
import { ApiError, post, said, save } from './api.ts';
import { loadLeads } from './found.ts';
import { Field, FormError } from './forms.tsx';
import { useSave } from './save.ts';
import { focusOn, useKept, useStore } from './store.tsx';

const some = (n: number, one: string, many = `${one}s`) => (n ? [`${n} ${n === 1 ? one : many}`] : []);
export function whatGoes(s: Studio, c: Customer) {
  const ids = c.parts.map((p) => p.event.id), count = (o?: Record<string, unknown[]>) => ids.reduce((n, id) => n + (o?.[id]?.length ?? 0), 0);
  return { go: [...some(ids.length, 'event'), ...some(count(s.threads), 'message'), ...some(count(s.quotes as Record<string, unknown[]>), 'quote'), ...some(c.ways.length, 'number or email', 'numbers and emails'), ...(c.note ? ['the note'] : [])], payments: ids.reduce((n, id) => n + (s.payments?.[id]?.filter((p) => !p.crossed).length ?? 0), 0), blocked: c.ways.filter((w) => blockedWay(s, w)).length, coming: c.parts.filter((p) => !p.closed && p.event.stage === 'booked' && (!p.event.day || p.event.day >= TODAY)) };
}
export const sayList = (x: string[]) => (x.length > 1 ? `${x.slice(0, -1).join(', ')} and ${x.at(-1)}` : x[0] ?? '');
export function EraseForm({ id }: { id: string }) {
  const { state, shut, go, href, say, kept, again, newKey, version } = useStore(), c = customers(state).get(id), p = `erase:${id}:`, f = useSave(p), x = f.errors, [key] = useKept(`${p}key`, newKey), [name, setName] = useState(''), [seen, setSeen] = useState(version), [busy, setBusy] = useState(false), done = useRef(false);
  if (!c) return <p>{done.current ? 'Deleted.' : 'This customer is no longer here.'}</p>;
  const { go: goes, payments, blocked, coming } = whatGoes(state, c), first = c.name.split(' ')[0];
  const file = async () => { setBusy(true); try { await save(`/customers/${encodeURIComponent(id)}/export`, 'customer.txt', 'POST'); say('Downloaded. Keep the file somewhere safe.'); } catch (e) { say(said(e), true); } finally { setBusy(false); } };
  if (coming.length) return <div className="erase"><p><strong>{first} has a shoot to come.</strong> Cancel the booking first. Then you can delete them.</p><ul>{coming.map((e) => <li key={e.event.id}><a className="link" href={href('record', e.event.id)} onClick={shut}>{e.event.title}</a></li>)}</ul><p className="acts"><button className="btn" onClick={shut}>Close</button></p></div>;
  const send = () => f.save({ name: name.trim().toLowerCase() !== c.name.trim().toLowerCase() && `Type ${c.name}.` }, async () => {
    // It was typed right, capitals aside. The server wants it exactly as it is on file.
    try { await post(`/customers/${encodeURIComponent(id)}/delete`, { name: c.name, seen: seen < 0 ? version : seen, key }); } catch (e) { if (e instanceof ApiError && e.code === 'changed') { again(); setName(''); setSeen(-1); } throw e; }
    done.current = true; const mine = [id, ...c.parts.map((q) => q.event.id)]; for (const k of [...kept.keys()]) if (mine.some((m) => k.split(':').includes(m))) kept.delete(k);
    shut(); go('customers'); again(); void loadLeads(); focusOn('h1'); return 'The customer was deleted.';
  });
  return <form ref={f.ref} className="erase" data-form="erase" noValidate onSubmit={(e) => { e.preventDefault(); void send(); }}><FormError text={x?.form} />
    <p className="note care"><strong>This can’t be undone.</strong></p>
    <div><h3>What goes</h3><p>{first}{goes.length ? `, with ${sayList(goes)}` : ''}. Also reminders, steps, messages from them that were not matched, and what Agent was told about them.</p></div>
    <div><h3>What stays</h3><ul>{payments > 0 && <li>{payments === 1 ? 'One payment' : `${payments} payments`}, only as a date and an amount, so Reports still matches your bank</li>}{blocked > 0 && <li>The block on {blocked === 1 ? 'their number or email' : 'their numbers and emails'}, without a name, so nobody writes to them by accident</li>}<li>“Deleted a customer” in Activity, without the name</li></ul></div>
    <div><h3>What the app can’t reach</h3><p>Files somebody downloaded, what is written about {first} in other people’s records, a phone’s calendar, and backups until they expire.</p></div>
    <p><button type="button" className="btn" disabled={busy} onClick={() => void file()}><Download aria-hidden className="i" />Download everything first</button></p>
    <Field label="Type their name to delete them" hint={c.name} error={x?.name}>{(a) => <input {...a} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />}</Field>
    <p className="acts"><button className="btn main" type="submit" disabled={f.busy}>{f.busy ? 'Deleting' : 'Delete for good'}</button><button className="btn" type="button" onClick={shut}>Keep them</button></p></form>;
}
