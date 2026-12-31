// Deleting one customer, or the record of somebody who only wrote a public post. It cannot be undone, so it says what goes
// and what stays, and asks for the name, or for a tick where there is no name.
import { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { blockedWay, customers, type Part, type Way } from '../core/customers.ts';
import { TODAY } from '../core/model.ts';
import { laterText, nameless, sayList, some, staysText, talkText, type Gone } from '../core/erase.ts';
import type { Studio } from '../core/studio.ts';
import { ApiError, get, post, said, save } from './api.ts';
import { loadLeads } from './found.ts';
import { Field, FormError, Tick } from './forms.tsx';
import { useSave } from './save.ts';
import { focusOn, useKept, useStore } from './store.tsx';

function whatGoes(s: Studio, parts: Part[], ways: Way[], note: string) {
  const ids = parts.map((p) => p.event.id), count = (o?: Record<string, unknown[]>) => ids.reduce((n, id) => n + (o?.[id]?.length ?? 0), 0);
  return { go: [...some(ids.length, 'event'), ...some(count(s.threads), 'message'), ...some(count(s.quotes as Record<string, unknown[]>), 'quote'), ...some(ways.length, 'number or email', 'numbers and emails'), ...(note ? ['the note'] : [])], payments: ids.reduce((n, id) => n + (s.payments?.[id]?.filter((p) => !p.crossed).length ?? 0), 0), blocked: ways.filter((w) => blockedWay(s, w)).length, page: parts.some((p) => s.restrictions.some((r) => r.channel === 'profile' && r.address === p.event.profile)), coming: parts.filter((p) => !p.closed && p.event.stage === 'booked' && (!p.event.day || p.event.day >= TODAY)) };
}
/** `id` is a customer's, or that of the event of somebody without a name, number or email. */
export function EraseForm({ id }: { id: string }) {
  const { state, shut, go, href, say, kept, again, newKey, version } = useStore(), c = customers(state).get(id), post1 = c ? undefined : nameless(state, id), p = `erase:${id}:`, f = useSave(p), x = f.errors, [key] = useKept(`${p}key`, newKey), [name, setName] = useState(''), [sure, setSure] = useState(false), [seen, setSeen] = useState(version), [busy, setBusy] = useState(false), done = useRef(false);
  const [gone, setGone] = useState<Gone | null | undefined>(), there = !!(c || post1);
  // How much was said to Agent about them. Only numbers, because everybody's conversation is their own.
  useEffect(() => { if (!there) return; let late = false; get<Gone>(`/customers/${encodeURIComponent(id)}/delete`).then((g) => { if (!late) setGone(g); }, () => { if (!late) setGone(null); }); return () => { late = true; }; }, [id, version, there]);
  if (!there) return <p>{done.current ? 'Deleted.' : 'This record is no longer here.'}</p>;
  const parts = c?.parts ?? [post1!], { go: goes, payments, blocked, page, coming } = whatGoes(state, parts, c?.ways ?? [], c?.note ?? ''), first = c?.name.split(' ')[0] ?? 'They', whom = c ? first : 'them', stays = staysText(gone?.kept);
  const file = async () => { setBusy(true); try { await save(`/customers/${encodeURIComponent(id)}/export`, 'customer.txt', 'POST'); say('Downloaded. Keep the file somewhere safe.'); } catch (e) { say(said(e), true); } finally { setBusy(false); } };
  if (coming.length) return <div className="erase"><p><strong>{c ? `${first} has` : 'This record has'} a job to come.</strong> Cancel the booking first. Then you can delete {c ? 'them' : 'it'}.</p><ul>{coming.map((e) => <li key={e.event.id}><a className="link" href={href('record', e.event.id)} onClick={shut}>{e.event.title}</a></li>)}</ul><p className="acts"><button className="btn" onClick={shut}>Close</button></p></div>;
  const send = () => f.save(c ? { name: name.trim().toLowerCase() !== c.name.trim().toLowerCase() && `Type ${c.name}.` } : { sure: !sure && 'Tick the box to delete this record.' }, async () => {
    // A name was typed right, capitals aside. The server wants it exactly as it is on file.
    let left: Gone['kept'] | undefined; try { left = (await post<Gone>(`/customers/${encodeURIComponent(id)}/delete`, { ...(c ? { name: c.name } : { sure }), seen: seen < 0 ? version : seen, key })).kept; } catch (e) { if (e instanceof ApiError && e.code === 'changed') { again(); setName(''); setSure(false); setSeen(-1); } throw e; }
    done.current = true; const mine = [id, ...parts.map((q) => q.event.id)]; for (const k of [...kept.keys()]) if (mine.some((m) => k.split(':').includes(m))) kept.delete(k);
    shut(); go(c ? 'customers' : 'leads'); again(); void loadLeads(); focusOn('h1'); return [c ? 'The customer was deleted.' : 'The record was deleted.', staysText(left)].filter(Boolean).join(' ');
  });
  return <form ref={f.ref} className="erase" data-form="erase" noValidate onSubmit={(e) => { e.preventDefault(); void send(); }}><div className="mid"><FormError text={x?.form} />
    <p className="note care"><strong>This can’t be undone.</strong></p>
    <div><h3>What goes</h3><p>{c ? first : 'Their post and its words'}{goes.length ? `, with ${sayList(goes)}` : ''}. Also reminders, steps{c ? ', messages from them that were not matched' : ''}, and what Wayland was told about them{talkText(gone)}.</p></div>
    <div><h3>What stays</h3><ul>{payments > 0 && <li>{payments === 1 ? 'One payment' : `${payments} payments`}, only as a date and an amount, so Reports still matches your bank</li>}{(blocked > 0 || page) && <li>The block on {[blocked > 0 && (blocked === 1 ? 'their number or email' : 'their numbers and emails'), page && 'their profile'].filter(Boolean).join(' and ')}, without a name, so nobody writes to them by accident</li>}{stays && <li>{stays}{!!gone?.kept.lines && gone.kept.facts !== undefined && ' Each person can clear their own conversation by starting a new one.'}</li>}<li>“Deleted a customer” in Activity, without the name</li>{!c && <li>The address of the post, so a search doesn’t bring it back</li>}</ul></div>
    <div><h3>What the app can’t reach</h3><p>{c ? 'Files' : 'The post itself, files'} somebody downloaded, what is written about {whom} in other people’s records, a phone’s calendar, and backups until they expire.</p><p>{laterText(c?.ways.length ?? 0, blocked)}</p></div>
    {c && <p><button type="button" className="btn" disabled={busy} onClick={() => void file()}><Download aria-hidden className="i" />Download everything first</button></p>}
    {c ? <Field label="Type their name to delete them" hint={c.name} error={x?.name}>{(a) => <input {...a} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />}</Field> : <Tick label="Yes, delete this record for good" checked={sure} set={setSure} error={x?.sure} />}
    </div><p className="acts"><button className="btn danger" type="submit" disabled={f.busy}>{f.busy ? 'Deleting' : 'Delete for good'}</button><button className="btn quiet" type="button" onClick={shut}>{c ? 'Keep them' : 'Keep it'}</button></p></form>;
}
