// Settings, Activity (owner only): who did what and when. And Do not contact, where an owner may lift one block with a reason.
import { Unread } from '../app/trouble.tsx';
import { useEffect, useRef, useState } from 'react';
import { Ban } from 'lucide-react';
import { shortDate, stamp, type Restriction } from '../core/model.ts';
import type { Member } from '../core/studio.ts';
import { get, said } from '../app/api.ts';
import { Field, FormError, Tick, useErrorFocus } from '../app/forms.tsx';
import { whenAt } from '../app/session.ts';
import { focusOn, useForm, useKept, useStore } from '../app/store.tsx';
import { Bones } from '../app/bones.tsx';

interface Entry { id: string; at: string; by: string; kind: string; what: string; subject: { id: string; name: string } | null; reason: string | null }
export const KINDS: Record<string, string> = { sign_in: 'Signing in', team: 'Team', settings: 'Settings', customer: 'Customers', booking: 'Bookings', money: 'Money', contact: 'Do not contact', export: 'Exports', import: 'Imports', delete: 'Deleting', website: 'Website form' };
// The server may write a moment with its time zone, or as the studio's own clock shows it.
export const when = (at: string) => (/(Z|[+-]\d\d:?\d\d)$/.test(at) ? whenAt(at) : stamp(at));

export function Activity() {
  const { state, href } = useStore(), [member, setMember] = useState(''), [kind, setKind] = useState(''), [team, setTeam] = useState<Member[]>([]), [list, setList] = useState<Entry[] | null>(null), [more, setMore] = useState(false), [problem, setProblem] = useState(''), [busy, setBusy] = useState(false), asked = useRef(0), box = useRef<HTMLUListElement>(null);
  const load = async (before?: string) => {
    const n = ++asked.current; setBusy(true); setProblem('');
    try {
      const a = await get<{ entries: Entry[]; more: boolean }>(`/activity?${new URLSearchParams({ ...(before && { before }), ...(member && { member }), ...(kind && { kind }) })}`);
      if (n !== asked.current) return; // a newer choice was made meanwhile
      setList((was) => (before && was ? [...was, ...a.entries] : a.entries)); setMore(a.more);
      if (before && a.entries[0]) setTimeout(() => document.getElementById(`act-${a.entries[0].id}`)?.focus(), 40);
    } catch (e) { if (n === asked.current) setProblem(said(e)); } finally { if (n === asked.current) setBusy(false); }
  };
  useEffect(() => { void load(); return () => { asked.current++; }; }, [member, kind]);
  useEffect(() => { get<{ members: Member[] }>('/team').then((t) => setTeam(t.members), () => undefined); }, []);
  const to = (id: string) => (state.contacts.some((c) => c.id === id) ? href('customers', id) : state.events.some((e) => e.id === id) || state.archive.some((a) => a.id === id) ? href('record', id) : '');
  return <><div className="pair"><Field label="Who">{(a) => <select {...a} value={member} onChange={(e) => setMember(e.target.value)}><option value="">Everybody</option>{team.filter((m) => m.signs_in).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>}</Field><Field label="What">{(a) => <select {...a} value={kind} onChange={(e) => setKind(e.target.value)}><option value="">Everything</option>{Object.entries(KINDS).map(([id, t]) => <option key={id} value={id}>{t}</option>)}</select>}</Field></div>
    {problem && <Unread text={problem} again={() => void load(list && more ? list.at(-1)?.id : undefined)} />}
    {!list ? !problem && <Bones shape="few" what="the activity" /> : !list.length ? <p role="status">{member || kind ? 'Nothing fits these choices.' : 'Nothing was recorded yet.'}</p>
      : <ul className="log" ref={box} aria-busy={busy}>{list.map((x) => <li key={x.id} id={`act-${x.id}`} tabIndex={-1}><time>{when(x.at)}</time><p><strong>{x.by}</strong> {x.what}{x.subject && <>. {to(x.subject.id) ? <a className="link" href={to(x.subject.id)}>{x.subject.name}</a> : x.subject.name}</>}{x.reason && <small>Why: {x.reason}</small>}</p></li>)}</ul>}
    {more && <p><button className="btn" disabled={busy} aria-busy={busy} onClick={() => void load(list!.at(-1)!.id)}>{busy ? 'Reading' : 'Show older'}</button></p>}
    <p className="hint">Kept for 24 months.</p></>;
}

/** A number, an email address or a profile is blocked once for the whole studio. */
export function Blocked({ owner }: { owner: boolean }) {
  const { state } = useStore(), all = state.restrictions.filter((r, i, list) => list.findIndex((x) => x.address === r.address) === i), [every, setEvery] = useState(false), [open, setOpen] = useState('');
  return <>{all.length ? <ul className="people">{(every ? all : all.slice(0, 20)).map((r) => <li key={r.address}><strong><Ban aria-hidden className="i" />{r.address}</strong><span>{r.reason}<small>{shortDate(r.on)}</small></span>{owner && <button className="btn small" aria-expanded={open === r.address} aria-label={`Allow contact again: ${r.address}`} onClick={() => setOpen(open === r.address ? '' : r.address)}>Allow contact again</button>}{open === r.address && <Lift r={r} done={() => { setOpen(''); focusOn('#set-blocked h2'); }} />}</li>)}</ul> : <p>Nobody is on this list.</p>}
    {all.length > 20 && !every && <button className="btn quiet" onClick={() => setEvery(true)}>Show all {all.length}</button>}
    <p className="hint">Add someone from their record, under More, or from a lead.{!owner && ' Only an owner can lift a block.'}</p></>;
}
function Lift({ r, done }: { r: Restriction; done: () => void }) {
  const p = `s:lift:${r.address}:`, f = useForm(p, done), x = f.errors, ref = useErrorFocus(x), [reason, setReason] = useKept(`${p}why`, ''), [sure, setSure] = useKept(`${p}sure`, false), mail = r.channel === 'email';
  return <form ref={ref} className="wide" data-form="unrestrict" noValidate onSubmit={(e) => { e.preventDefault(); void f.send({ type: 'unrestrict', key: f.key, channel: r.channel, address: r.address, reason: reason.trim(), confirmed: sure }); }}><FormError text={x?.form} />
    <Field label="Who asked for this, and how?" error={x?.reason} hint="For example: they called on Monday and asked for a price.">{(a) => <input {...a} value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />}</Field>
    <Tick label="This person agreed to be contacted again" checked={sure} set={setSure} error={x?.confirmed} />
    <p className="will"><strong>When you save:</strong> {mail ? 'email to this address is possible again.' : r.channel === 'profile' ? 'messages to this profile are possible again.' : 'calls and texts to this number are possible again.'} Other blocks on this person stay. Old reminders stay closed.</p>
    <p className="acts"><button className="btn main" type="submit" disabled={f.busy} aria-busy={f.busy}>{f.busy ? 'Saving' : 'Allow contact again'}</button><button className="btn quiet" type="button" onClick={done}>Cancel</button></p></form>;
}
