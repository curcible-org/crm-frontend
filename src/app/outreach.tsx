// Writing to somebody who was found: who they are, the draft, and the approval. An email goes out only after a person approved exactly what is on the screen.
import { useState, type ReactNode } from 'react';
import { ArrowLeft, Copy, Mail } from 'lucide-react';
import { STUDIO } from '../core/model.ts';
import { digits } from '../core/rules.ts';
import { stamp } from '../core/studio.ts';
import { post } from './api.ts';
import { loadLeads, type FoundLead } from './found.ts';
import { Field, FormError } from './forms.tsx';
import { Seg } from './parts.tsx';
import { askedIn, draftTo, foundIn, postOf, sourceOf, subjectTo, web } from './reallead.ts';
import { useSave } from './save.ts';
import { focusOn, useKept, useStore } from './store.tsx';

const path = (l: FoundLead, x: string) => `/leads/${encodeURIComponent(l.id)}/${x}`;
const Out = ({ to, children, cls = 'link' }: { to: string; children: ReactNode; cls?: string }) => <a className={cls} href={to} target="_blank" rel="noopener noreferrer">{children}</a>;
type P = { lead: FoundLead; /** reads the lead again */ again: () => void };

const FROM = { post: 'They wrote it in their post', hand: 'Added by your business' };
/** How to reach them, and where each detail comes from. */
export function Contact({ lead: l, again }: P) {
  const [open, setOpen] = useState(false), p = `${l.id}:contact:`, from = (k: 'name' | 'email' | 'phone' | 'profile') => { const x = l.contact?.from?.[k]; return <small>{x ? FROM[x] : `From ${sourceOf(l)}, found by the search`}</small>; };
  const profile = web(l.social_url), site = web(l.website), at = postOf(l), none = !l.email && !l.phone;
  if (open) return <Edit lead={l} p={p} shut={() => { setOpen(false); focusOn('.reach h2'); }} again={again} />;
  return <section className="facts reach"><h2 tabIndex={-1}>How to reach them</h2>
    <dl>{l.contact?.name && <div><dt>Name</dt><dd>{l.contact.name}{from('name')}</dd></div>}
      {l.phone && <div><dt>Phone</dt><dd><a className="link" href={`tel:${l.phone.replace(/[^\d+]/g, '')}`}>{l.phone}</a>{from('phone')}</dd></div>}
      {l.email && <div><dt>Email</dt><dd>{l.email}{from('email')}</dd></div>}
      {profile && <div><dt>Profile</dt><dd><Out to={profile}>Open their profile</Out>{from('profile')}</dd></div>}</dl>
    {none && <p className="hint">No email or phone number is known.{askedIn(l) && at && ` Open the ${askedIn(l)}, and add what they wrote about themselves.`}</p>}
    <p className="acts">{askedIn(l) && at ? <Out to={at} cls="btn">Open the {askedIn(l)}</Out> : site && <Out to={site} cls="btn">Open their website</Out>}<button className="btn" onClick={() => setOpen(true)}>{none ? 'Add contact details' : 'Change'}</button></p></section>;
}
function Edit({ lead: l, p, shut, again }: P & { p: string; shut: () => void }) {
  const f = useSave(p), x = f.errors, [words, setWords] = useKept(`${p}words`, ''), [name, setName] = useKept(`${p}name`, l.contact?.name ?? ''), [email, setEmail] = useKept(`${p}email`, l.email ?? ''), [phone, setPhone] = useKept(`${p}phone`, l.phone ?? ''), [profile, setProfile] = useKept(`${p}profile`, l.social_url ?? '');
  const read = (text: string) => { const got = foundIn(text); setWords(text); if (got.email && !email) setEmail(got.email); if (got.phone && !phone) setPhone(got.phone); };
  const save = async () => { if (await f.save({ phone: !!phone.trim() && digits(phone).length !== 10 && 'Enter a 10-digit number.' }, async () => { await post(path(l, 'contact'), { name, email, phone, profile, words }); return 'Contact details saved. Nothing was sent.'; })) { again(); void loadLeads(); shut(); } };
  return <section className="facts reach"><h2 tabIndex={-1}>How to reach them</h2><form ref={f.ref} noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}><FormError text={x?.form} />
    {askedIn(l) && <Field label={`Text of their ${askedIn(l)}`} error={x?.words} hint={`Copy it from the ${askedIn(l)}. An email or phone number in it is filled in below. It replaces what the search found.`}>{(a) => <textarea {...a} rows={4} maxLength={5000} value={words} onChange={(e) => read(e.target.value)} />}</Field>}
    <Field label="Name" error={x?.name}>{(a) => <input {...a} type="text" autoComplete="off" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
    <Field label="Email address" error={x?.email}>{(a) => <input {...a} type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
    <Field label="Phone number" error={x?.phone}>{(a) => <input {...a} type="tel" autoComplete="off" value={phone} onChange={(e) => setPhone(e.target.value)} />}</Field>
    <Field label="Link to their profile" error={x?.profile} hint="On Facebook, open their name and copy the address.">{(a) => <input {...a} type="url" autoComplete="off" value={profile} onChange={(e) => setProfile(e.target.value)} />}</Field>
    <p className="hint">Add only what they shared themselves.</p>
    <p className="acts"><button className="btn" type="submit" disabled={f.busy}>{f.busy ? 'Saving' : 'Save details'}</button><button className="btn" type="button" onClick={shut}>Back</button></p></form></section>;
}

const hostOf = (url: string) => { try { return new URL(url).hostname; } catch { return ''; } };
/** Only a page that is really there may be called Facebook: people sign in where a button says so. */
export const onFacebook = (url: string | null | undefined) => !!url && /^https:/i.test(url) && /(^|\.)facebook\.com$/i.test(hostOf(url));
/** The one message to them: written, looked over, approved. Afterwards, what was sent. */
export function Write({ lead: l, again }: P) {
  const p = `${l.id}:write:`, f = useSave(p), { state } = useStore(), mail = l.mail, canMail = !!l.email && !!mail, there = web(l.social_url) ?? postOf(l), app = onFacebook(there) ? 'Facebook' : there && sourceOf(l) === 'Facebook' ? hostOf(there) : web(l.social_url) ? 'their profile' : `the ${askedIn(l) ?? 'listing'}`;
  const [way, setWay] = useKept<'email' | 'by_hand' | ''>(`${p}way`, ''), [typed, setText] = useKept<string | null>(`${p}text`, null), [about, setAbout] = useKept<string | null>(`${p}subject`, null), [looked, setLook] = useKept(`${p}look`, false), [byHand, setByHand] = useState(false);
  const email = canMail && way !== 'by_hand', text = typed ?? draftTo(l, STUDIO, state.signOff), subject = about ?? subjectTo(l), whole = email ? text.trim() + mail!.footer : text.trim(), sent = l.outreach, x = f.errors;
  // Words that somebody typed are for the name and address of that moment.
  const who = JSON.stringify([l.name, l.email]), [meant, setMeant] = useKept(`${p}to`, who), moved = meant !== who && (typed !== null || about !== null), look = looked && !(email && moved);
  const turn = (on: boolean) => { setLook(on); focusOn('.writeto h2'); }, done = () => { again(); void loadLeads(); focusOn('.writeto h2'); };
  const settle = (yes: boolean) => void f.save({}, async () => { await post(path(l, 'message/settle'), { sent: yes }); return yes ? 'Saved as sent.' : 'Saved as not sent.'; }).then(done);
  if (sent && l.outreach_state) return <section className="facts writeto preview"><h2 tabIndex={-1}>{l.outreach_state === 'sent' ? 'Message sent' : 'Was this email sent?'}</h2><FormError text={x?.form} />
    {l.outreach_state !== 'sent' && <p role="status">The mail server did not answer clearly. Look in the Sent folder of {sent.from}. The app does not send it again by itself.</p>}
    <dl><div><dt>To</dt><dd>{sent.channel === 'email' ? sent.to : sent.to && web(sent.to) ? <Out to={sent.to}>Open where it was sent</Out> : 'Not recorded'}</dd></div>{sent.from && <div><dt>From</dt><dd>{sent.from}</dd></div>}<div><dt>{sent.channel === 'email' ? 'Approved by' : 'Sent by'}</dt><dd>{sent.by}, {stamp(sent.at)}</dd></div>{sent.subject && <div><dt>Subject</dt><dd>{sent.subject}</dd></div>}</dl>
    <pre>{sent.text}</pre>{sent.test && <p className="hint">This went to the test mailbox. Nobody received it.</p>}
    {l.outreach_state !== 'sent' ? <p className="acts"><button className="btn" disabled={f.busy} onClick={() => settle(true)}>It was sent</button><button className="btn" disabled={f.busy} onClick={() => settle(false)}>It was not sent</button></p>
      : <><p className="hint">Press Take to make it an enquiry. The message goes along, with a reminder to look for a reply.</p>{sent.channel === 'by_hand' && <p className="acts"><button className="btn quiet" disabled={f.busy} onClick={() => settle(false)}>I did not send it</button></p>}</>}</section>;
  const send = (words: string) => f.save({}, async () => { const r = await post<{ state: string }>(path(l, 'message'), { channel: email ? 'email' : 'by_hand', to: email ? l.email : '', subject: email ? subject : '', text: whole, confirmed: true }); return r.state === 'sent' ? words : 'It is not clear whether the email was sent. Look at the message.'; }).then(done);
  const copy = async () => { try { await navigator.clipboard.writeText(whole); setByHand(false); } catch { setByHand(true); } turn(true); };
  return <section className="facts writeto preview"><h2 tabIndex={-1}>{!look ? 'Write to them' : email ? 'Approve this email' : 'Now send it yourself'}</h2><FormError text={x?.form ?? x?.to} />
    {!look ? <>
      {canMail && there && <Seg label="Send it by" value={email ? 'email' : 'by_hand'} set={setWay} options={[['email', 'Email'], ['by_hand', app === 'Facebook' ? 'Facebook' : 'Their page']]} />}
      {email && <Field label="Subject" error={x?.subject}>{(a) => <input {...a} type="text" maxLength={150} value={subject} onChange={(e) => { if (!moved) setMeant(who); setAbout(e.target.value); }} />}</Field>}
      <Field label="Message" hint="The app wrote this from what it knows about them. Read it, and change what isn’t right.">{(a) => <textarea {...a} rows={7} maxLength={4500} value={text} onChange={(e) => { if (!moved) setMeant(who); setText(e.target.value); }} />}</Field>
      {l.email && !mail && <p className="hint">No mailbox is connected yet. An owner can do that in Settings, under Email. Copy the message, or <a className="link" href={`mailto:${encodeURIComponent(l.email)}`}>write from your own mailbox</a>.</p>}
      {email && moved && <div role="status"><p>The name or address changed after these words were written. Read them before you send them to {l.email}.</p><p className="acts"><button type="button" className="btn" onClick={() => setMeant(who)}>Use these words</button></p></div>}
      <p className="acts">{email ? <button className="btn" disabled={!text.trim() || !subject.trim() || moved} onClick={() => turn(true)}><Mail aria-hidden className="i" />Look it over</button> : <button className="btn" disabled={!text.trim()} onClick={() => void copy()}><Copy aria-hidden className="i" />Copy the message</button>}</p>
      {!l.form_link && <p className="hint">An owner can open the website form in Settings. New drafts then have a link to it, and what people send there arrives in your Inbox.</p>}
      <p className="hint">Nothing is sent yet.</p></>
    : email ? <>
      <dl><div><dt>To</dt><dd>{l.email}</dd></div><div><dt>From</dt><dd>{STUDIO}, {mail!.from}</dd></div><div><dt>Subject</dt><dd>{subject}</dd></div></dl><pre>{whole}</pre>
      <p className="hint">{mail!.test ? 'This is the test mailbox: nobody will receive it.' : 'It goes out as soon as you press the button, and cannot be called back.'}</p>
      <p className="acts"><button className="btn main" disabled={f.busy} onClick={() => void send(mail!.test ? 'Sent to the test mailbox. Nobody received it.' : `Sent to ${l.email}.`)}>{f.busy ? 'Sending' : 'Approve and send'}</button><button className="btn" disabled={f.busy} onClick={() => turn(false)}><ArrowLeft aria-hidden className="i" />Change the words</button></p></>
    : <>
      {byHand ? <Field label="Copy these words" hint="Copying is blocked here. Press in the box, then Ctrl+C or ⌘C.">{(a) => <textarea {...a} rows={6} readOnly value={whole} onFocus={(e) => e.target.select()} />}</Field> : <p role="status">The message is copied.</p>}
      <p>{app === 'Facebook' ? (web(l.social_url) ? 'Open their profile, press Message, paste it and send it.' : 'Open the post, press their name, then Message. If the post has no name, write a comment under it.') : `Open ${app}, paste it and send it.`} {app === 'Facebook' && 'Facebook does not let an app write to somebody who has not written to you first.'}</p>
      <p className="acts">{there && <Out to={there} cls="btn">{app === 'Facebook' ? 'Open Facebook' : `Open ${app}`}</Out>}<button className="btn main" disabled={f.busy} onClick={() => void send('Saved as sent by you.')}>I sent it</button><button className="btn" onClick={() => turn(false)}><ArrowLeft aria-hidden className="i" />Change the words</button></p></>}</section>;
}
