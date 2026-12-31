// The form on the studio's website: its settings for an owner, and the doubtful enquiries that a person has to look at.
import { Press } from './parts.tsx';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Copy } from 'lucide-react';
import { HEARD, shortDate, type Channel } from '../core/model.ts';
import { tagOf } from '../public/check.ts';
import { stamp } from '../core/studio.ts';
import { get, post, put, said } from './api.ts';
import { CallSettings, type Calls } from './calls.tsx';
import { Field, FormError, Tick } from './forms.tsx';
import { useSave } from './save.ts';
import { studioTime, whenAt } from './session.ts';
import { BY, focusOn, useKept, useStore } from './store.tsx';
import { Bones } from './bones.tsx';

export interface WebForm { on: boolean; link: string | null; frame_code: string | null; welcome: string; thanks: string; ask: string[]; privacy_url: string | null; elsewhere: string; sites: string[]; calls?: Calls | null; last_enquiry_at: string | null; limited_at: string | null; held: number }
export interface Held { id: string; at: string; name: string; words: string; why: string[]; kind: string; day: string; place: string; reply_by: Channel; address: string; other?: string | null; heard?: string | null }
const ASKS = [['day', 'Date'], ['place', 'City or venue'], ['words', 'What matters to you'], ['heard', 'How they found you']] as const;
const WHY: Record<string, string> = { hidden: 'A field that people cannot see was filled in', fast: 'It was sent within 3 seconds', stamp: 'The page was too old, or was not opened first', links: 'It has many links', changed: 'The visitor changed their answers after sending them' };
export interface Alert { id: string; code: string; at: string; state: 'delayed' | 'failed' | 'unknown'; tries: number }
const ALERT = { delayed: 'Not sent yet', failed: 'Could not be sent', unknown: 'May or may not have been sent' };
export const reasons = (why: string[]) => why.map((w) => WHY[w] ?? 'It looked unusual');
export function useCopy() { const { say } = useStore(); return async (text: string, what: string) => { try { await navigator.clipboard.writeText(text); say(`${what} copied.`); } catch { say('Copying is blocked here. Select the text and copy it.', true); } }; }

export function Website() {
  const [data, setData] = useState<WebForm | null>(null), [failed, setFailed] = useState(false), load = () => { setFailed(false); get<WebForm>('/form').then(setData, () => setFailed(true)); };
  useEffect(load, []);
  if (!data) return failed ? <p>Could not read this. <button className="link" onClick={load}>Try again</button></p> : <Bones shape="form" what="the form" />;
  return <WebsiteForm data={data} set={setData} />;
}
/** Staff alerts about enquiries that are late, failed or uncertain. The enquiries themselves are saved. */
function Alerts() {
  const { say } = useStore(), [list, setList] = useState<Alert[]>([]), [busy, setBusy] = useState(false);
  useEffect(() => { get<Alert[]>('/form/alerts').then(setList, () => undefined); }, []);
  const again = async (id: string) => { setBusy(true); try { setList(await post<Alert[]>(`/form/alerts/${id}`, {})); say('Asked again.'); } catch (e) { say(said(e), true); } finally { setBusy(false); } };
  if (!list.length) return null;
  return <section className="note care" aria-label="Staff alerts with a problem"><div><p><strong>{list.length === 1 ? 'A staff alert about an enquiry has a problem.' : `${list.length} staff alerts about enquiries have a problem.`}</strong> The enquiries are saved. Look in the Inbox.</p>
    <ul>{list.map((a) => <li key={a.id}>{ALERT[a.state]}: reference {a.code}, {whenAt(studioTime(a.at))} {a.state !== 'delayed' && <button type="button" className="btn" disabled={busy} onClick={() => void again(a.id)}>{a.state === 'failed' ? 'Send again' : 'Check again'}</button>}</li>)}</ul></div></section>;
}
function WebsiteForm({ data, set }: { data: WebForm; set: (f: WebForm) => void }) {
  const p = 's:web:', { say, href, kept } = useStore(), f = useSave(p), x = f.errors, copy = useCopy(), [sure, setSure] = useState<'' | 'off' | 'renew'>(''), going = useRef(false);
  const [welcome, setWelcome] = useKept(`${p}welcome`, data.welcome), [thanks, setThanks] = useKept(`${p}thanks`, data.thanks), [asks, setAsks] = useKept(`${p}ask`, data.ask), [privacy, setPrivacy] = useKept(`${p}privacy`, data.privacy_url ?? ''), [elsewhere, setElsewhere] = useKept(`${p}elsewhere`, data.elsewhere), [calls, setCalls] = useKept<Calls | null>(`${p}calls`, data.calls ?? null), [sites, setSites] = useKept(`${p}sites`, data.sites.join('\n'));
  const list = sites.split(/\s+/).filter(Boolean), site = x?.sites ?? Object.entries(x ?? {}).filter(([k]) => k.startsWith('sites.')).map(([k, v]) => `${list[Number(k.slice(6))] ?? 'This address'}: ${v}`)[0];
  const kept_ = { welcome: data.welcome, thanks: data.thanks, ask: data.ask, privacy_url: data.privacy_url, elsewhere: data.elsewhere, sites: data.sites, calls: data.calls ?? null };
  const save = () => f.save({ privacy_url: !!privacy.trim() && !/^https:\/\/\S+\.\S+$/i.test(privacy.trim()) && 'Start with https://' }, async () => { set(await put<WebForm>('/form', { on: true, welcome: welcome.trim(), thanks: thanks.trim(), ask: asks, privacy_url: privacy.trim() || null, elsewhere: elsewhere.trim(), sites: list, calls })); return data.on ? 'Website form saved.' : 'The form is open. Copy its link to your website.'; });
  const act = async (g: () => Promise<WebForm>, words: string) => { if (going.current) return; going.current = true; try { set(await g()); say(words); setSure(''); focusOn('#set-website h2'); } catch (e) { say(said(e), true); } finally { going.current = false; } };
  return <>
    <p className={data.on ? 'note' : data.link ? 'note care' : undefined} role="status">{data.on ? `The form is open. ${data.last_enquiry_at ? `The last enquiry came ${whenAt(data.last_enquiry_at)}.` : 'No enquiries yet.'}` : data.link ? 'The form is closed. Its link says so.' : 'There is no form yet.'}</p>
    {data.limited_at && <p className="note care">Too many enquiries came at once on {whenAt(data.limited_at)}. Some visitors were asked to try later.</p>}
    <Alerts />
    {data.held > 0 && <p><a className="link" href={href('inbox')} onClick={() => kept.set('i:show', 'held')}>{data.held} held {data.held === 1 ? 'enquiry' : 'enquiries'} to look at</a></p>}
    {data.on && data.link && <><Field label="Link to the form">{(a) => <span className="copyrow"><input {...a} readOnly value={data.link!} onFocus={(e) => e.target.select()} /><button type="button" className="btn" onClick={() => void copy(data.link!, 'Link')}><Copy aria-hidden className="i" />Copy link</button></span>}</Field>
      <Tagged link={data.link} />
      {data.sites.length > 0 && data.frame_code && <Field label="Code to show it inside your website">{(a) => <span className="copyrow"><textarea {...a} readOnly rows={3} value={data.frame_code!} onFocus={(e) => e.target.select()} /><button type="button" className="btn" onClick={() => void copy(data.frame_code!, 'Code')}><Copy aria-hidden className="i" />Copy code</button></span>}</Field>}
      <p className="acts"><a className="btn" href={data.link} target="_blank" rel="noopener noreferrer">Open the form<span className="sr"> in a new page</span></a><button type="button" className="btn" onClick={() => setSure('renew')}>Make a new link</button><button type="button" className="btn" onClick={() => setSure('off')}>Close the form</button></p>
      {sure && <div className="note care"><div><p><strong>{sure === 'off' ? 'Close the form?' : 'Make a new link?'}</strong> {sure === 'off' ? 'Visitors see that it is closed. You can open it again with the same link.' : 'The old link stops at once. Put the new one on your website.'}</p><p className="acts"><Press className="btn main" go={() => act(sure === 'off' ? () => put<WebForm>('/form', { ...kept_, on: false }) : () => post<WebForm>('/form/renew'), sure === 'off' ? 'The form is closed.' : 'The new link is ready. The old one no longer works.')}>{sure === 'off' ? 'Close the form' : 'Make a new link'}</Press><button type="button" className="btn" onClick={() => setSure('')}>Keep it</button></p></div></div>}</>}
    <form ref={f.ref} data-form="website" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}><FormError text={x?.form ?? x?.ask} />
      <Field label="Welcome" error={x?.welcome} hint="Shown above the form">{(a) => <textarea {...a} rows={2} maxLength={1000} value={welcome} onChange={(e) => setWelcome(e.target.value)} />}</Field>
      <Field label="Thank you" error={x?.thanks} hint="Shown after sending">{(a) => <textarea {...a} rows={2} maxLength={1000} value={thanks} onChange={(e) => setThanks(e.target.value)} />}</Field>
      <fieldset><legend>Also ask for</legend>{ASKS.map(([id, label]) => <Tick key={id} label={label} checked={asks.includes(id)} set={(on) => setAsks(ASKS.map(([i]) => i).filter((i) => (i === id ? on : asks.includes(i))))} />)}</fieldset>
      <CallSettings value={calls} set={setCalls} error={x?.calls} />
      <Field label="Privacy page" error={x?.privacy_url}>{(a) => <input {...a} type="url" placeholder="https://" value={privacy} onChange={(e) => setPrivacy(e.target.value)} />}</Field>
      <Field label="Other contact" error={x?.elsewhere} hint="Shown when the form is busy">{(a) => <input {...a} maxLength={200} value={elsewhere} onChange={(e) => setElsewhere(e.target.value)} />}</Field>
      <Field label="Websites that embed the form" error={site} hint="One address per line">{(a) => <textarea {...a} rows={2} placeholder="https://www.example.com" value={sites} onChange={(e) => setSites(e.target.value)} />}</Field>
      <p className="acts"><button className="btn main" type="submit" disabled={f.busy}>{data.on ? 'Save form' : 'Save and open the form'}</button></p></form></>;
}

/** One link for each place, so that reports show which one works. Visitors who come by it are not asked. */
function Tagged({ link }: { link: string }) {
  const copy = useCopy(), [from, setFrom] = useKept('s:web:tag', ''), whole = from && `${link}?from=${tagOf(from)}`;
  return <Field label="A link that remembers where they came from" hint="Choose where you will put it, such as your Instagram page or an ad">{(a) => <span className="copyrow"><select {...a} value={from} onChange={(e) => setFrom(e.target.value)}><option value="">Choose a place</option>{HEARD.slice(0, 5).map((h) => <option key={h}>{h}</option>)}</select><button type="button" className="btn" disabled={!whole} onClick={() => void copy(whole, 'Link')}><Copy aria-hidden className="i" />Copy this link</button></span>}</Field>;
}
export function useHeld() {
  const { load } = useStore(), [held, setHeld] = useState<Held[] | null>(null), [failed, setFailed] = useState(false), read = () => get<Held[]>('/form/held').then((x) => { setHeld(x.map((h) => ({ ...h, at: studioTime(h.at) }))); setFailed(false); }, () => setFailed(true));
  useEffect(() => { if (load === 'ready') void read(); }, [load]);
  return { held, failed, read };
}
export function HeldOne({ h, read }: { h: Held; read: () => void }) {
  const { say, href, go, again } = useStore(), [busy, setBusy] = useState(false), [sure, setSure] = useState(false), going = useRef(false);
  const decide = async (real: boolean) => { if (going.current) return; going.current = true; setBusy(true); try { const r = await post<{ event_id?: string }>(`/form/held/${h.id}`, { real }); read(); if (real && r.event_id) { again(); say(`${h.name} is now an enquiry.`); go('record', r.event_id); } else { say('Removed.'); location.hash = href('inbox'); focusOn('h1'); } } catch (e) { say(said(e), true); read(); } finally { going.current = false; setBusy(false); } };
  return <>
    <section className="thread" aria-label={`Held enquiry from ${h.name}`}><header><a className="btn icon backbtn" href={href('inbox')} aria-label="Back to Inbox"><ArrowLeft aria-hidden className="i" /></a><div><h2 tabIndex={-1}>{h.name}</h2><p>{h.kind}{h.day && `, ${shortDate(h.day)}`}{h.place && `, ${h.place}`}</p></div></header>
      <ol aria-label="What was sent"><li className="customer"><p className="by">{h.name}, {stamp(h.at)}, website form</p><p>{h.words || 'No words were sent.'}</p></li></ol></section>
    <aside className="reply" aria-label="What to do"><section className="next"><h2 tabIndex={-1}>{h.why.includes('changed') ? 'Add these changes to their enquiry?' : 'Is this a real enquiry?'}</h2><p className="why">Deleted after 30 days.</p>
      <dl><div><dt>Held because</dt><dd>{reasons(h.why).join('. ')}</dd></div><div><dt>Answer by</dt><dd>{BY[h.reply_by]}, {h.address}</dd></div>{h.other && <div><dt>Or by</dt><dd>{h.other}</dd></div>}{h.heard && <div><dt>Found you through</dt><dd>{h.heard}</dd></div>}</dl>
      <p className="acts"><button className="btn main" disabled={busy} onClick={() => void decide(true)}>{h.why.includes('changed') ? 'Add the changes' : 'It is real'}</button>{!sure && <button className="btn" disabled={busy} onClick={() => { setSure(true); focusOn('.heldsure button'); }}>Remove</button>}</p>
      {sure && <div className="note care heldsure"><div><p><strong>Remove this enquiry?</strong> What was sent is deleted and can’t be brought back.</p><p className="acts"><button className="btn danger" disabled={busy} onClick={() => void decide(false)}>Remove it</button><button className="btn quiet" onClick={() => { setSure(false); focusOn('.next h2'); }}>Keep it</button></p></div></div>}</section></aside></>;
}
