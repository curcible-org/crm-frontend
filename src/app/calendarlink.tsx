// A link that a phone's own calendar can read. It is a secret, so it is shown once.
import { useEffect, useRef, useState } from 'react';
import { Copy, X } from 'lucide-react';
import { del, get, post, said } from './api.ts';
import { Field } from './forms.tsx';
import { whenAt } from './session.ts';
import { focusOn, useStore } from './store.tsx';
import { useCopy } from './website.tsx';
import { Bones } from './bones.tsx';

type What = 'mine' | 'all';
interface Link { on: boolean; what: What | null; created_at: string | null; last_read_at: string | null; link?: string }
const WHAT = { mine: 'My jobs', all: 'All jobs' };
export function CalendarLink() {
  const { say } = useStore(), copy = useCopy(), [data, setData] = useState<Link | null>(null), [failed, setFailed] = useState(false), [what, setWhat] = useState<What>('mine'), [sure, setSure] = useState<'' | 'new' | 'stop'>(''), [busy, setBusy] = useState(false), going = useRef(false);
  const load = () => { setFailed(false); get<Link>('/calendar-link').then((x) => { setData(x); setWhat(x.what ?? 'mine'); }, () => setFailed(true)); };
  useEffect(load, []);
  const act = async (f: () => Promise<Link>, words: string, to: string) => { if (going.current) return; going.current = true; setBusy(true); try { setData(await f()); setSure(''); say(words); focusOn(to); } catch (e) { say(said(e), true); } finally { going.current = false; setBusy(false); } };
  if (!data) return failed ? <p>Could not read this. <button className="link" onClick={load}>Try again</button></p> : <Bones shape="form" what="your calendar link" />;
  const make = () => void act(() => post<Link>('/calendar-link', { what }), 'Your link is ready.', '#set-calendar .copyrow input'), stop = () => void act(async () => { await del('/calendar-link'); return { on: false, what: null, created_at: null, last_read_at: null }; }, 'The link no longer works.', '#set-calendar h2');
  return <>
    <p className="note">Anyone with the link can see each job’s type, first name, place and day. Nothing else.</p>
    {data.link && <div className="note care"><div><Field label="Your calendar link" hint="Shown only now. Add it to your calendar app as a subscription.">{(a) => <span className="copyrow"><input {...a} readOnly value={data.link} onFocus={(e) => e.target.select()} /><button type="button" className="btn" onClick={() => void copy(data.link!, 'Link')}><Copy aria-hidden className="i" />Copy link</button></span>}</Field>
      <p className="acts"><a className="btn" href={data.link.replace(/^https?:/, 'webcal:')}>Add to this device</a><button type="button" className="btn quiet" onClick={() => setData({ ...data, link: undefined })}><X aria-hidden className="i" />Hide</button></p></div></div>}
    {data.on && <p>{WHAT[data.what!]}, made {whenAt(data.created_at!)}. {data.last_read_at ? `Last read ${whenAt(data.last_read_at)}.` : 'No calendar has read it yet.'}</p>}
    <fieldset className="opts"><legend>Show</legend>{(Object.keys(WHAT) as What[]).map((w) => <label key={w}><input type="radio" name="calwhat" checked={what === w} onChange={() => setWhat(w)} /><span>{WHAT[w]}</span></label>)}</fieldset>
    <p className="acts"><button className={`btn ${data.on ? '' : 'main'}`} disabled={busy} onClick={() => (data.on ? setSure('new') : make())}>{data.on ? 'Make a new link' : 'Make a link'}</button>{data.on && <button className="btn" disabled={busy} onClick={() => setSure('stop')}>Stop the link</button>}</p>
    {sure && <div className="note care"><div><p><strong>{sure === 'new' ? `Make a new link for ${WHAT[what].toLowerCase()}?` : 'Stop the link?'}</strong> {sure === 'new' ? 'The old link stops at once. Add the new one to your calendar.' : 'Your calendar no longer gets new jobs. It may keep the old ones until you remove it there.'}</p><p className="acts"><button className="btn main" disabled={busy} onClick={sure === 'new' ? make : stop}>{sure === 'new' ? 'Make a new link' : 'Stop the link'}</button><button className="btn" onClick={() => setSure('')}>Keep it</button></p></div></div>}</>;
}
