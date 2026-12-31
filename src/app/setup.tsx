// What a new business still has to do, and the key that lets a lead finder bring leads in. For owners only.
import { useEffect, useState } from 'react';
import { Check, Circle, Copy } from 'lucide-react';
import { del, get, post, said } from './api.ts';
import { Field } from './forms.tsx';
import { useMe, whenAt } from './session.ts';
import { useStore } from './store.tsx';
import { useCopy } from './website.tsx';
import { Bones } from './bones.tsx';

interface Step { id: string; where: string; done: boolean; needed: boolean }
const STEPS: Record<string, [string, string]> = {
  details: ['Say what you do and where', 'Your services stand in the website form.'],
  mailbox: ['Connect your mailbox', 'So that you can write to customers and read their answers here.'],
  form: ['Open the website form', 'Then put its link on your website.'],
  confirm: ['Switch on the confirmation email', 'Everybody who writes hears at once that it arrived.'],
  alerts: ['Get alerts on your phone', 'Do this on the phone itself.'],
  test: ['Send yourself a test enquiry', 'Open your own form, fill it in and look for it in the Inbox.'],
};
function useSteps(on: boolean) {
  const [steps, setSteps] = useState<Step[] | null>(null), [failed, setFailed] = useState(false), load = () => { setFailed(false); get<Step[]>('/setup').then((x) => setSteps(x.filter((s) => STEPS[s.id])), () => setFailed(true)); };
  useEffect(() => { if (on) load(); }, [on]);
  return { steps, failed, load };
}
export function Setup() {
  const { href } = useStore(), { steps, failed, load } = useSteps(true);
  if (!steps) return failed ? <p>Could not read this. <button className="link" onClick={load}>Try again</button></p> : <Bones shape="few" what="the steps" />;
  const left = steps.filter((s) => s.needed && !s.done).length;
  return <><p className="note" role="status">{left ? `${left} ${left === 1 ? 'step' : 'steps'} left before you are ready.` : 'You are ready for enquiries.'}</p>
    <ol className="people">{steps.map((s) => <li key={s.id}><strong>{s.done ? <Check aria-hidden className="i" /> : <Circle aria-hidden className="i" />}{STEPS[s.id][0]}</strong><span>{s.done ? 'Done' : `${STEPS[s.id][1]}${s.needed ? '' : ' Optional.'}`}</span>{!s.done && <a className="btn small" href={href('settings', s.where)} aria-label={`Open: ${STEPS[s.id][0]}`}>Open</a>}</li>)}</ol>
    <p className="acts"><button className="btn" onClick={load}>Look again</button></p></>;
}
/** One line on Today, until the last needed step is done. */
export function SetupLine() {
  const { href } = useStore(), { steps } = useSteps(useMe().workspace.role === 'owner'), left = steps?.filter((s) => s.needed && !s.done) ?? [];
  return left.length ? <p className="note"><span><strong>Getting started:</strong> {left.length} {left.length === 1 ? 'step' : 'steps'} left. Next: {STEPS[left[0].id][0].toLowerCase()}. <a className="link" href={href('settings', 'setup')}>Open the list</a></span></p> : null;
}

interface Key { made_at: string | null; last_at: string | null; address: string; key?: string }
export function LeadKey() {
  const { say } = useStore(), copy = useCopy(), [data, setData] = useState<Key | null>(null), [failed, setFailed] = useState(false), [busy, setBusy] = useState(false), [sure, setSure] = useState<'' | 'new' | 'stop'>('');
  const load = () => { setFailed(false); get<Key>('/lead-key').then(setData, () => setFailed(true)); };
  useEffect(load, []);
  if (!data) return failed ? <p>Could not read this. <button className="link" onClick={load}>Try again</button></p> : <Bones shape="form" what="the key" />;
  const act = async (f: () => Promise<Key>, words: string) => { setBusy(true); try { setData(await f()); say(words); setSure(''); } catch (e) { say(said(e), true); } finally { setBusy(false); } };
  const make = () => void act(() => post<Key>('/lead-key'), 'The key is ready. Copy it now.'), stop = () => void act(() => del<Key>('/lead-key'), 'The key no longer works.');
  return <><p>A lead finder, such as an automation, can add leads to this account by itself. It needs the address and the key. They appear in Lead Finder, and nobody is contacted.</p>
    <p className={data.made_at ? 'note' : undefined} role="status">{!data.made_at ? 'There is no key yet.' : `The key was made ${whenAt(data.made_at)}. ${data.last_at ? `Leads last came ${whenAt(data.last_at)}.` : 'No leads came with it yet.'}`}</p>
    {data.made_at && <Field label="Address">{(a) => <span className="copyrow"><input {...a} readOnly value={data.address} onFocus={(e) => e.target.select()} /><button type="button" className="btn" onClick={() => void copy(data.address, 'Address')}><Copy aria-hidden className="i" />Copy address</button></span>}</Field>}
    {data.key && <Field label="Key" hint="It is shown only now. Keep it secret: whoever has it can add leads here.">{(a) => <span className="copyrow"><input {...a} readOnly value={data.key} onFocus={(e) => e.target.select()} /><button type="button" className="btn" onClick={() => void copy(data.key!, 'Key')}><Copy aria-hidden className="i" />Copy key</button></span>}</Field>}
    <p className="acts">{data.made_at ? <><button className="btn" disabled={busy} onClick={() => setSure('new')}>Make a new key</button><button className="btn" disabled={busy} onClick={() => setSure('stop')}>Stop the key</button></> : <button className="btn main" disabled={busy} onClick={make}>Make a key</button>}</p>
    {sure && <div className="note care"><div><p><strong>{sure === 'new' ? 'Make a new key?' : 'Stop the key?'}</strong> The old one stops at once. Leads that came in stay.</p><p className="acts"><button className="btn main" disabled={busy} onClick={sure === 'new' ? make : stop}>{sure === 'new' ? 'Make a new key' : 'Stop the key'}</button><button className="btn" onClick={() => setSure('')}>Keep it</button></p></div></div>}</>;
}
