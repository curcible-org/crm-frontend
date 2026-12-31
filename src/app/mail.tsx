// The studio's own mailbox: approving an email to a customer, the follow-ups, the pause, and what does not work.
import { useEffect, useState } from 'react';
import { ArrowLeft, Check, CirclePause, CirclePlay, Sparkles } from 'lucide-react';
import { STUDIO, shortDate } from '../core/model.ts';
import { type Row } from '../core/rules.ts';
import { ApiError, del, get, patch, post, put, said } from './api.ts';
import { count, loadSearches, useFound } from './found.ts';
import { words } from './leadchat.ts';
import { Field, FormError, Tick } from './forms.tsx';
import { By, SavedHere, Seg, useSaved } from './parts.tsx';
import { useSave } from './save.ts';
import { useAgent, whenAt } from './session.ts';
import { focusOn, useKept, useStore, type useWrite } from './store.tsx';
import { Bones } from './bones.tsx';

const at = (id: string, x: string) => `/records/${encodeURIComponent(id)}/${x}`;
export interface Sent { id: string; at: string; by: string; to: string; subject: string; state: 'sending' | 'sent' | 'unknown' | 'returned' | 'failed'; text?: string }
export interface MailOf { from: string | null; test: boolean; paused: boolean; ending: string; subject: string; follow: number[] | false; following: boolean; mails: Sent[] }
/** What is needed to write to this customer from here. Undefined while it is read, null when it cannot be. */
export function useMail(row: Row) {
  const { version, load } = useStore(), email = row.event?.channel === 'email', [mail, setMail] = useState<{ id: string; is: MailOf | null }>(), [n, setN] = useState(0);
  useEffect(() => { if (!email || load !== 'ready') return; let on = true; get<MailOf>(at(row.id, 'email')).then((is) => on && setMail({ id: row.id, is }), () => on && setMail({ id: row.id, is: null })); return () => { on = false; }; }, [row.id, email, version, load, n]);
  return { mail: !email ? null : mail?.id === row.id ? mail.is : undefined, again: () => setN((x) => x + 1) };
}
export interface Plan { plan: 'on' | 'none'; on: string; none: string }
/** Exactly what goes out, and the button that sends it. */
export function Approve({ row, w, mail, plan, back, done, children }: { row: Row; w: ReturnType<typeof useWrite>; mail: MailOf; plan: Plan; back: () => void; done: () => void; children: (error?: string) => React.ReactNode }) {
  const { newKey, fresh, kept } = useStore(), e = row.event!, p = `${row.id}:mail:`, f = useSave(p), [key, setKey] = useKept(`${p}key`, newKey), [follow, setFollow] = useKept(`${p}follow`, false), whole = w.text.trim() + mail.ending, x = f.errors, [sent, setSent] = useState(0); // the width the button had when the email went, for it to close from
  const send = async () => {
    if (w.held) return;
    let went = false;
    const ok = await f.save({ next: plan.plan === 'on' ? !plan.on && 'Choose a day.' : !plan.none.trim() && 'Say why no reminder is needed.' }, async () => {
      try {
        const r = await post<{ state: string }>(at(row.id, 'email'), { to: e.address, subject: subjectOf(w, mail, row), text: whole, confirmed: true, next: plan.plan === 'on' ? { on: plan.on } : { none: plan.none }, follow: !!mail.follow && follow, key });
        went = r.state === 'sent'; return !went ? 'It is not clear whether the email was sent. Look at the message.' : mail.test ? 'Sent to the test mailbox. Nobody received it.' : `Sent to ${e.address}.`;
      } catch (no) { if (no instanceof ApiError && no.status && no.status !== 500) setKey(newKey()); throw no; } // a clear no: the next press is a new try. Otherwise the same key, so it never goes out twice
    });
    if (!ok) return;
    // The button says it went, for a moment. Reading the records again comes after it, as that puts the next thing in this one's place. So does forgetting the words, which are still on the page.
    if (went) { setSent(f.ref.current?.querySelector<HTMLElement>('.btn.main')?.offsetWidth || 1); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) await new Promise((r) => setTimeout(r, 700)); }
    for (const k of ['learn', 'words', 'copied', 'subject', 'tpl', 'ai', 'to']) kept.delete(`${row.id}:${k}`);
    await fresh(); done();
  };
  return <form className="preview" ref={f.ref} noValidate onSubmit={(v) => { v.preventDefault(); void send(); }}><FormError text={x?.form ?? x?.subject ?? x?.to} />
    <dl><div><dt>To</dt><dd>{e.address}</dd></div><div><dt>From</dt><dd>{STUDIO}, {mail.from}</dd></div><div><dt>Subject</dt><dd>{subjectOf(w, mail, row)}</dd></div></dl>{w.wayland ? <div className={`draft ${sent ? 'settled' : ''}`}><By sent={sent > 0 && `Sent to ${e.address}`} /><p className="words">{whole}</p></div> : <pre>{whole}</pre>}
    <h3>When should we remind you?</h3>{children(x?.next)}
    {mail.follow && <Tick label={`If they do not answer, write again by itself after ${mail.follow.join(' and ')} days`} checked={follow} set={setFollow} />}
    {mail.paused && <p role="status">Sending is paused. An owner can start it again in Settings.</p>}
    {w.held && <p role="status">The name or address changed after these words were written. Go back and read them again.</p>}
    <p className="hint">{mail.test ? 'This is the test mailbox: nobody will receive it.' : 'It goes out as soon as you press the button, and cannot be called back.'}</p>
    <p className="acts"><button className={`btn main ${sent ? 'ticked' : ''}`} style={sent ? { '--w': `${sent}px` } as React.CSSProperties : undefined} type="submit" disabled={f.busy || !!sent || mail.paused || w.held}>{sent ? <><Check aria-hidden className="i" /><span className="sr">Sent</span></> : f.busy ? 'Sending' : 'Approve and send'}</button><button type="button" className="btn" disabled={f.busy || !!sent} onClick={back}><ArrowLeft aria-hidden className="i" />Change the words</button></p></form>;
}
export const subjectOf = (w: ReturnType<typeof useWrite>, mail: MailOf, row: Row) => (w.subject ?? (mail.subject || `${row.event!.title}, ${STUDIO}`)).trim();
/** The assistant writes a first version. It is not told who the customer is. */
export function Draft({ row, w }: { row: Row; w: ReturnType<typeof useWrite> }) {
  const on = useAgent(), { say } = useStore(), [busy, setBusy] = useState(false);
  if (!on) return null;
  const ask = async () => { setBusy(true); try { w.use((await post<{ text: string }>(at(row.id, 'draft'))).text, '', 'Wayland wrote this. Read it and change what isn’t right. Nothing is sent.', true); } catch (e) { say(said(e), true); } finally { setBusy(false); } };
  return <><p className="acts"><button type="button" className="btn" aria-describedby="draftnote" aria-busy={busy} disabled={busy} onClick={() => void ask()}><Sparkles aria-hidden className="i" />{busy ? 'Writing' : w.wayland ? 'Write another draft' : 'Write a draft for me'}</button></p><p className="hint" id="draftnote">Don’t use this when they write about health, money or legal matters. An AI company reads their message, without their name.</p></>;
}
/** An email whose fate is not known. Only a person who looks in the mailbox can say. */
export function Unsettled({ row, mail, again }: { row: Row; mail: MailOf; again: () => void }) {
  const { say, fresh } = useStore(), [busy, setBusy] = useState(false), m = mail.mails.at(-1)!;
  const settle = async (sent: boolean) => { setBusy(true); try { await post(at(row.id, `email/${m.id}/settle`), { sent }); say(sent ? 'Saved as sent.' : 'Saved as not sent.'); await fresh(); again(); focusOn('.next h2'); } catch (e) { say(said(e), true); } finally { setBusy(false); } };
  if (m.state === 'sending') return <section className="next"><h2 tabIndex={-1}>An email is being sent</h2><p role="status">Wait two minutes, then look again.</p><p className="acts"><button className="btn" onClick={again}>Look again</button></p></section>;
  return <section className="next preview"><h2 tabIndex={-1}>Was this email sent?</h2><p role="status">The mail server did not answer clearly. Look in the Sent folder of {mail.from}. The app does not send it again by itself.</p>
    <dl><div><dt>To</dt><dd>{m.to}</dd></div><div><dt>Subject</dt><dd>{m.subject}</dd></div></dl>{m.text && <pre>{m.text}</pre>}
    <p className="acts"><button className="btn" disabled={busy} onClick={() => void settle(true)}>It was sent</button><button className="btn" disabled={busy} onClick={() => void settle(false)}>It was not sent</button></p></section>;
}
export function Following({ row, mail, again }: { row: Row; mail: MailOf; again: () => void }) {
  const { say } = useStore(), stop = async () => { try { await post(at(row.id, 'follow-ups/stop')); say('No more follow-ups to them.'); again(); } catch (e) { say(said(e), true); } };
  if (!mail.following || !mail.follow) return null;
  return <section className="own" aria-label="Automatic follow-ups"><h2>The app follows up by itself</h2><p>After {mail.follow.join(' and ')} days, until they answer.{mail.paused && ' Sending is paused now.'}</p><p className="acts"><button className="btn" onClick={() => void stop()}>Stop the follow-ups</button></p></section>;
}

// ---- settings ----
interface Box { can_connect: boolean; connected: boolean; address: string | null; postal: string | null; last_read_at: string | null; error: string | null; paused: boolean; paused_by: string | null; paused_at: string | null; follow_on: boolean; steps: { days: number; text: string }[]; fill: string[]; confirm_on: boolean; confirm: string; confirm_fill: string[]; draft_on: boolean; servers?: string[] }
const CHANGED = 'mailbox-changed';
function useBox(when?: unknown) {
  const [box, setBox] = useState<Box | null>(null), [failed, setFailed] = useState(false), read = () => { setFailed(false); get<Box>('/mailbox').then(setBox, () => setFailed(true)); };
  useEffect(() => { read(); addEventListener(CHANGED, read); return () => removeEventListener(CHANGED, read); }, [when]);
  return { box, failed, read, set: (b: Box) => { setBox(b); dispatchEvent(new Event(CHANGED)); } };
}
/** On every page while nothing goes out, so that nobody waits for an answer to an email that never left. */
export function PausedNote({ page }: { page: string }) {
  const { href } = useStore(), { box } = useBox(page);
  return box?.paused ? <p className="note care pausednote" role="status"><span><strong>Sending is paused</strong>{box.paused_by && ` by ${box.paused_by}`}. No email goes out. <a className="link" href={href('settings', 'email')}>Open Email settings</a></span></p> : null;
}
export const HOSTS = { private: ['Private Email', 'mail.privateemail.com', 'mail.privateemail.com'], gmail: ['Gmail', 'imap.gmail.com', 'smtp.gmail.com'], other: ['Other', '', ''] } as const;
export function EmailSettings({ owner }: { owner: boolean }) {
  const { say } = useStore(), agent = useAgent(), { box, failed, read, set } = useBox(), [busy, setBusy] = useState(false), [sure, setSure] = useState(false), [change, setChange] = useState(false);
  if (!box) return failed ? <p>Could not read this. <button className="link" onClick={read}>Try again</button></p> : <Bones shape="form" what="the mailbox" />;
  const act = async (f: () => Promise<Box>, words: string) => { setBusy(true); try { set(await f()); say(words); setSure(false); } catch (e) { say(said(e), true); } finally { setBusy(false); } };
  return <>
    <p className={box.error || box.paused ? 'note care' : box.connected ? 'note' : undefined} role="status"><span>{!box.connected ? 'No mailbox is connected. You copy each email and send it yourself.' : box.error ? `${box.address} does not work: ${box.error}` : `Emails go out from ${box.address}. ${box.last_read_at ? `Answers were last read ${whenAt(box.last_read_at)}.` : 'Answers are read every two minutes.'}`}</span></p>
    {box.connected && !!box.servers?.length && <p className="hint">Mail server: {box.servers.join(', ')}</p>}
    <h3>Pause</h3><p>{box.paused ? `${box.paused_by} paused all sending${box.paused_at ? `, ${whenAt(box.paused_at)}` : ''}. Answers still come in.` : 'Stops every email at once, follow-ups too. Answers still come in.'}</p>
    <p className="acts">{!box.paused ? <button className="btn" disabled={busy} onClick={() => void act(() => post<Box>('/mailbox/pause', { on: true }), 'All sending is paused.')}><CirclePause aria-hidden className="i" />Pause all sending</button> : owner ? <button className="btn main" disabled={busy} onClick={() => void act(() => post<Box>('/mailbox/pause', { on: false }), 'Sending is on again.')}><CirclePlay aria-hidden className="i" />Start sending again</button> : 'Only an owner can start it again.'}</p>
    {owner && <><h3>Mailbox</h3>{box.connected && !change ? <><p className="acts"><button className="btn" onClick={() => setChange(true)}>Change the mailbox</button><button className="btn" onClick={() => setSure(true)}>Disconnect</button></p>
      {sure && <div className="note care"><div><p><strong>Disconnect {box.address}?</strong> The app forgets the password, and stops sending and reading. Conversations stay.</p><p className="acts"><button className="btn danger" disabled={busy} onClick={() => void act(() => del<Box>('/mailbox'), 'The mailbox is disconnected.')}>Disconnect</button><button className="btn" onClick={() => setSure(false)}>Keep it</button></p></div></div>}</>
      : box.can_connect ? <Connect box={box} done={(b) => { set(b); setChange(false); focusOn('#set-email h2'); }} shut={box.connected ? () => setChange(false) : undefined} /> : <p>Connecting a mailbox is not set up on this server yet.</p>}
    <h3>Confirmation</h3><Confirmation key={`c${box.connected}`} box={box} set={set} />
    <h3>Follow-ups</h3><FollowUps key={String(box.connected)} box={box} set={set} />
    {agent && <><h3>Drafts for new messages</h3><p>{box.draft_on ? 'On. ' : 'Off. '}When a customer’s email comes in, or a website enquiry that asks for an answer by email, Wayland writes a first answer and keeps it with the record. You read it, change it and approve it. Nothing is sent by itself. At most 20 a day.</p>
      <p className="hint">An AI company then reads each of those messages, without names, numbers, addresses and links. Leave this off if customers write to you about health, money or legal matters.</p>
      <p className="acts"><button className="btn" disabled={busy} aria-pressed={box.draft_on} onClick={() => void act(() => put<Box>('/mailbox/drafts', { on: !box.draft_on }), box.draft_on ? 'Drafts for new messages are off.' : 'Wayland now drafts an answer when a message comes in.')}>{box.draft_on ? 'Stop drafting' : 'Draft answers for me'}</button></p></>}</>}</>;
}
/** Everything the app does without being asked, in one list, each with its switch. */
export function Alone({ owner }: { owner: boolean }) {
  const { say, href } = useStore(), agent = useAgent(), { box, failed, read, set } = useBox(), { searches } = useFound(), [busy, setBusy] = useState(false), [turned, setTurned] = useState<Record<string, boolean>>({}), [saved, setSaved] = useSaved(), runs = (searches?.saved ?? []).filter((s) => s.every !== 'off');
  useEffect(() => { void loadSearches(); }, []);
  if (!box) return failed ? <p>Could not read this. <button className="link" onClick={read}>Try again</button></p> : <Bones shape="few" what="the switches" />;
  // A switch shows its new side at the press and says Saved beside itself. If the server says no, it goes back and the reason is said.
  const act = async (f: () => Promise<unknown>, said_: string, what = '', to = false) => { setBusy(true); if (what) setTurned({ [what]: to }); try { const b = await f(); if (b && typeof b === 'object' && 'draft_on' in b) set(b as Box); else await loadSearches(); if (what) setSaved(what); else say(said_); } catch (e) { say(said(e), true); } finally { setTurned({}); setBusy(false); } };
  const row = (what: string, on: boolean, does: string, f: () => Promise<unknown>, can = true) => { const now = turned[what] ?? on; return <li key={what}><strong>{what}</strong><span>{what in turned ? 'Saving… ' : on ? 'On. ' : 'Off. ' /* the words are the server's: only the knob moves before it has answered */}{does}{!can && !now && ' Needs a mailbox.'}</span>{owner && <span className="onoff"><SavedHere on={saved === what} /><button className="btn small" disabled={busy || (!can && !on)} aria-busy={what in turned || undefined} aria-pressed={now} aria-label={`${now ? 'Turn off' : 'Turn on'}: ${what}`} onClick={() => void act(f, '', what, !on)}>{now ? 'Turn off' : 'Turn on'}</button></span>}</li>; };
  return <>
    {box.paused && <p className="note care" role="status"><span><strong>Sending is paused</strong>{box.paused_by && ` by ${box.paused_by}`}. No email below goes out until an owner starts it again in <a className="link" href={href('settings', 'email')}>Email</a>.</span></p>}
    <ul className="people">
      {agent && row('Drafts for new messages', box.draft_on, 'Writes a first answer when a customer’s message comes in, and keeps it for you to approve.', () => put<Box>('/mailbox/drafts', { on: !box.draft_on }))}
      {row('Confirmation after the website form', box.confirm_on, 'Sends one short email that says the enquiry arrived.', () => put<Box>('/mailbox/confirmation', { on: !box.confirm_on, text: box.confirm }), box.connected)}
      {row('Follow-ups', box.follow_on, `Writes again after ${box.steps.map((s) => s.days).join(' and ')} days, at most twice, and only for an email where you tick it.`, () => put<Box>('/mailbox/follow-ups', { on: !box.follow_on, steps: box.steps }), box.connected)}
      {agent && runs.map((s) => <li key={s.id}><strong>Search for new customers</strong><span>On, every {s.every}. {words(s.search)}.{s.next_at && ` Next ${whenAt(s.next_at)}.`}</span>{owner && <button className="btn small" disabled={busy} aria-pressed aria-label={`Turn off: search for ${words(s.search)}`} onClick={() => void act(() => patch(`/saved-searches/${encodeURIComponent(s.id)}`, { every: 'off' }), 'That search runs only when you ask.')}>Turn off</button>}</li>)}
      {agent && !runs.length && <li><strong>Search for new customers</strong><span>Off. Wayland looks only when you ask.</span><a className="btn small" href={href('finder')}>Open Find customers</a></li>}
    </ul>
    <p className="hint">Without a switch: a connected mailbox is read every two minutes{agent && ', and a first message is written for a found lead when you open it'}. Neither sends anything. The words of the emails are in <a className="link" href={href('settings', 'email')}>Email</a>.</p>
  </>;
}
function Connect({ box, done, shut }: { box: Box; done: (b: Box) => void; shut?: () => void }) {
  const p = 's:mail:', f = useSave(p), x = f.errors, [host, setHost] = useKept<keyof typeof HOSTS>(`${p}host`, 'private'), [address, setAddress] = useKept(`${p}address`, box.address ?? ''), [user, setUser] = useKept(`${p}user`, ''), [postal, setPostal] = useKept(`${p}postal`, box.postal ?? ''), [imap, setImap] = useKept(`${p}imap`, ''), [smtp, setSmtp] = useKept(`${p}smtp`, ''), [password, setPassword] = useState(''); // never kept
  const save = async () => {
    let got: Box | null = null;
    if (await f.save({ address: !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(address.trim()) && 'Enter an address like name@example.com.', password: !password && 'Enter the password.', postal: postal.trim().length < 8 && 'Enter the business’s mailing address.', imap_host: host === 'other' && !imap.trim() && 'Enter the server for incoming mail.', smtp_host: host === 'other' && !smtp.trim() && 'Enter the server for outgoing mail.' }, async () => {
      got = await put<Box>('/mailbox', { address: address.trim(), user: user.trim(), password, postal: postal.trim(), imap_host: host === 'other' ? imap.trim() : HOSTS[host][1], smtp_host: host === 'other' ? smtp.trim() : HOSTS[host][2] }); return 'The mailbox works and is connected.'; })) { setPassword(''); done(got!); }
  };
  return <form ref={f.ref} data-form="mailbox" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}><FormError text={x?.form} />
    <Seg label="Your mail company" value={host} set={setHost} options={(Object.keys(HOSTS) as (keyof typeof HOSTS)[]).map((k) => [k, HOSTS[k][0]])} />
    <Field label="Email address" error={x?.address}>{(a) => <input {...a} type="email" autoComplete="off" value={address} onChange={(e) => setAddress(e.target.value)} />}</Field>
    <Field label={host === 'gmail' ? 'App password' : 'Password'} error={x?.password} hint={host === 'gmail' ? 'Not your usual password. Make an app password in your Google account, under Security. It needs 2-Step Verification.' : 'Kept encrypted. Nobody can read it here again.'}>{(a) => <input {...a} type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
    {host === 'other' && <><Field label="User name" hint="Leave it empty if it is the email address">{(a) => <input {...a} autoComplete="off" value={user} onChange={(e) => setUser(e.target.value)} />}</Field>
      <div className="pair"><Field label="Incoming server (IMAP)" error={x?.imap_host}>{(a) => <input {...a} autoComplete="off" value={imap} onChange={(e) => setImap(e.target.value)} />}</Field><Field label="Outgoing server (SMTP)" error={x?.smtp_host}>{(a) => <input {...a} autoComplete="off" value={smtp} onChange={(e) => setSmtp(e.target.value)} />}</Field></div><p className="hint">Outlook and Microsoft 365 do not take a password here, so they cannot be connected yet.</p></>}
    <Field label="Mailing address of the business" error={x?.postal} hint="Shown under emails to people who have not written to you. The law asks for it.">{(a) => <input {...a} autoComplete="street-address" maxLength={300} value={postal} onChange={(e) => setPostal(e.target.value)} />}</Field>
    <p className="hint">The app looks at who each new email is from, and reads only those from your customers. Older mail is not read.</p>
    <p className="acts"><button className="btn main" type="submit" disabled={f.busy}>{f.busy ? 'Trying it' : 'Try it and connect'}</button>{shut && <button type="button" className="btn" onClick={shut}>Back</button>}</p></form>;
}
function Confirmation({ box, set }: { box: Box; set: (b: Box) => void }) {
  const p = 's:confirm:', f = useSave(p), x = f.errors, [on, setOn] = useKept(`${p}on`, box.confirm_on), [text, setText] = useKept(`${p}text`, box.confirm);
  const save = () => f.save({ text: !text.trim() && 'Write the message.' }, async () => { set(await put<Box>('/mailbox/confirmation', { on, text })); return on ? 'The confirmation is on.' : 'Saved. The confirmation is off.'; });
  return <form ref={f.ref} data-form="confirm" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}><FormError text={x?.form} />
    <p>One short email right after somebody sends the website form, if they gave an email address. It does not count as your answer: the enquiry stays on your list.</p>
    <Tick label="Send a confirmation by itself" checked={on} set={setOn} />
    <Field label="Words" error={x?.text} hint={`Filled in for you: ${box.confirm_fill.map((w) => `{${w}}`).join(', ')}`}>{(a) => <textarea {...a} rows={7} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
    <p className="acts"><button className="btn" type="submit" disabled={f.busy}>Save confirmation</button></p></form>;
}
function FollowUps({ box, set }: { box: Box; set: (b: Box) => void }) {
  const p = 's:follow:', f = useSave(p), x = f.errors, [on, setOn] = useKept(`${p}on`, box.follow_on), [steps, setSteps] = useKept(`${p}steps`, box.steps);
  const edit = (i: number, y: object) => setSteps(steps.map((s, j) => (j === i ? { ...s, ...y } : s)));
  const save = () => f.save({}, async () => { set(await put<Box>('/mailbox/follow-ups', { on, steps: steps.map((s) => ({ days: Number(s.days), text: s.text })) })); return on ? 'Follow-ups are on, for the emails you tick.' : 'Saved. Follow-ups are off.'; });
  return <form ref={f.ref} data-form="followups" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}><FormError text={x?.form ?? x?.days} />
    <p>At most two short emails, between 9:00 and 17:00, only for an email where you tick it. They stop when the customer answers, asks to stop, books, or when anybody writes or calls.</p>
    <Tick label="Allow automatic follow-ups" checked={on} set={setOn} />
    {steps.map((s, i) => <fieldset key={i}><legend>{i ? 'Second and last' : 'First'}</legend><Field label="Days after your email">{(a) => <input {...a} type="number" min={1} max={30} inputMode="numeric" value={s.days} onChange={(e) => edit(i, { days: e.target.value })} />}</Field>
      <Field label="Words" error={x?.[`text${i}`]} hint={`Filled in for you: ${box.fill.map((w) => `{${w}}`).join(', ')}`}>{(a) => <textarea {...a} rows={5} maxLength={2000} value={s.text} onChange={(e) => edit(i, { text: e.target.value })} />}</Field></fieldset>)}
    <p className="hint">Your business’s name, mailing address and how to stop the emails are added below.</p>
    <p className="acts"><button className="btn" type="submit" disabled={f.busy}>Save follow-ups</button></p></form>;
}

interface Problem { what: string; detail?: string; where?: string; at?: string | null; event_id?: string }
interface Costs { searches_usd: number; assistant_usd: number }
export interface System { problems: Problem[]; credits: { searches: number; assistant: number }; operator: boolean }
interface Platform { studios: { name: string; problems: string[]; costs: Costs | null }[]; used: Costs; limits: Costs }
const usd = (x: number) => `US$${x.toFixed(2)}`;
export function Problems() {
  const { href } = useStore(), [data, setData] = useState<System | null>(null), [failed, setFailed] = useState(false), [all, setAll] = useState<Platform | null>(null);
  const load = () => { setFailed(false); get<System>('/system').then((x) => { setData(x); if (x.operator) get<Platform>('/platform').then(setAll, () => undefined); }, () => setFailed(true)); };
  useEffect(load, []);
  const place = { mailbox: ['settings', 'email'], website: ['settings', 'website'], finder: ['finder', undefined] } as Record<string, [string, string | undefined]>;
  if (!data) return failed ? <p>Could not read this. <button className="link" onClick={load}>Try again</button></p> : <p role="status">Looking for problems</p>;
  return <>{data.problems.length ? <ul className="people">{data.problems.map((x, i) => { const to = x.event_id ? href('record', x.event_id) : x.where && place[x.where] ? href(...place[x.where]) : undefined; return <li key={i}><strong>{x.what}</strong><span>{[x.detail, x.at && (x.at.length > 16 ? whenAt(x.at) : shortDate(x.at))].filter(Boolean).join('. ')}</span>{to && <a className="btn small" href={to} aria-label={`Open: ${x.what}`}>Open</a>}</li>; })}</ul> : <p className="note" role="status">No problems found.</p>}
    <p className="acts"><button className="btn" onClick={load}>Look again</button></p>
    <h3>Credits used this month</h3><dl className="plaindl"><div><dt>Searches</dt><dd>{count(data.credits.searches)}</dd></div><div><dt>Assistant and drafts</dt><dd>{count(data.credits.assistant)}</dd></div></dl>
    {all && <><h3>All businesses</h3><p>Only you see this. Searches: {usd(all.used.searches_usd)} of {usd(all.limits.searches_usd)}. Assistant: {usd(all.used.assistant_usd)} of {usd(all.limits.assistant_usd)}.</p>
      <ul className="people">{all.studios.map((s, i) => <li key={i}><strong>{s.name}</strong><span>{s.problems.length ? s.problems.join('. ') : 'No problems found'}</span><span>{s.costs ? usd(s.costs.searches_usd + s.costs.assistant_usd) : 'Costs not read'}</span></li>)}</ul></>}</>;
}
