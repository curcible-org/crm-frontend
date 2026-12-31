// A person's own calendar, connected by its private link. The server reads only when they are busy, and only they see it.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { X } from 'lucide-react';
import { ApiError, del, get, put, said } from './api.ts';
import { Field } from './forms.tsx';
import { useMe, whenAt } from './session.ts';
import { useStore } from './store.tsx';
import type { Busy } from '../core/busy.ts';

interface Own { can_connect: boolean; on: boolean; read_at: string | null; problem: string | null; partly: boolean; busy: Busy[] }
const listeners = new Set<() => void>();
let seen: { who: string; data: Own | null } = { who: '', data: null };
const set = (who: string, data: Own | null) => { seen = { who, data }; listeners.forEach((f) => f()); };
/** `who` is the business and the person in it: one person's busy times are never shown to another. */
export function useOwnCalendar() {
  const me = useMe(), who = `${me.workspace.id}:${me.user.id}`;
  useEffect(() => { if (seen.who !== who) { set(who, null); get<Own>('/own-calendar').then((x) => { if (seen.who === who) set(who, x); }, () => {}); } }, [who]);
  const now = useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => seen);
  return { data: now.who === who ? now.data : null, keep: (x: Own) => set(who, x) };
}

/** The strip above the calendar. Nothing is shown where the server can't keep a link safely. */
export function OwnCalendar() {
  const { say } = useStore(), { data, keep } = useOwnCalendar(), [open, setOpen] = useState(false), [link, setLink] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false), box = useRef<HTMLDialogElement>(null);
  // The link is asked for in a dialog, like the app's other forms.
  useEffect(() => { const d = box.current; if (open && d && !d.open) { d.showModal(); d.querySelector('input')?.focus(); } if (!open && d?.open) d.close(); }, [open]);
  const shut = () => { setOpen(false); setError(''); };
  if (!data || (!data.can_connect && !data.on)) return null;
  const act = async (f: () => Promise<Own>, words: string) => { if (busy) return; setBusy(true); setError(''); try { keep(await f()); setLink(''); setOpen(false); say(words); } catch (e) { if (e instanceof ApiError && e.errors?.link) setError(e.errors.link); else say(said(e), true); } finally { setBusy(false); } };
  if (data.on) return <section className="owncal" aria-label="Your own calendar">
    <p><strong>Your own calendar is connected.</strong> Days show when you are busy. Only you see this. {data.read_at && `Read ${whenAt(data.read_at)}.`}</p>
    <button type="button" className="btn quiet small" disabled={busy} onClick={() => void act(async () => { await del('/own-calendar'); return { ...data, on: false, read_at: null, problem: null, partly: false, busy: [] }; }, 'Your own calendar is no longer read.')}>Disconnect</button>
    {data.problem && <p className="warn" role="status">It could not be read the last time, so the busy times may be old. {data.problem}</p>}
    {data.partly && <p className="hint">A repeating entry with an unusual rule is shown only once.</p>}
  </section>;
  return <section className="owncal" aria-label="Your own calendar">
    <p><strong>See when you are busy.</strong> Connect your own calendar, and each day shows the times you are not free.</p>
    <button type="button" className="btn small" onClick={() => setOpen(true)}>Connect my calendar</button>
    <dialog ref={box} className="form" aria-labelledby="owncaltitle" onClose={shut} onClick={(e) => { if (e.target === box.current) shut(); }}><div className="inner"><header><h2 id="owncaltitle">Connect my calendar</h2><button type="button" className="btn icon" aria-label="Close this form" onClick={shut}><X aria-hidden className="i" /></button></header>
    <form onSubmit={(e) => { e.preventDefault(); void act(() => put<Own>('/own-calendar', { link }), 'Your own calendar is connected.'); }}><div className="mid">
      <Field label="Private link to your calendar" error={error} hint="In Google Calendar: Settings, your calendar, “Secret address in iCal format”. In Outlook: Settings, Calendar, Shared calendars, Publish a calendar, the ICS link.">{(a) => <input {...a} type="url" inputMode="url" autoComplete="off" spellCheck={false} required minLength={8} maxLength={2000} placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} />}</Field>
      <p className="hint">Only the start and the end of each entry are read. Never what it is called, where it is or who is in it. Only you see your busy times, and you can disconnect at any time.</p>
      </div><p className="acts"><button className="btn main" disabled={busy || !link.trim()}>{busy ? 'Reading it' : 'Connect'}</button><button type="button" className="btn quiet" onClick={shut}>Cancel</button></p>
    </form></div></dialog>
  </section>;
}
