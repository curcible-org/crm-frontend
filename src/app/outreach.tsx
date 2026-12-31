// Writing to somebody who was found: who they are, the draft, and the approval. An email goes out only after a person approved exactly what is on the screen.
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowLeft, Check, Copy, Mail, PenLine, Phone } from 'lucide-react';
import { STUDIO } from '../core/model.ts';
import { digits } from '../core/rules.ts';
import { stamp } from '../core/studio.ts';
import { post, said } from './api.ts';
import { loadLeads, type FoundLead } from './found.ts';
import { Field, FormError } from './forms.tsx';
import { By, Seg } from './parts.tsx';
import { askedIn, chatOf, draftTo, foundIn, gapIn, postOf, profileOf, subjectTo, web } from './reallead.ts';
import { useSave } from './save.ts';
import { useAgent } from './session.ts';
import { focusOn, useKept, useStore } from './store.tsx';

const path = (l: FoundLead, x: string) => `/leads/${encodeURIComponent(l.id)}/${x}`;
const Out = ({ to, children, cls = 'link' }: { to: string; children: ReactNode; cls?: string }) => <a className={cls} href={to} target="_blank" rel="noopener noreferrer">{children}</a>;
type P = { lead: FoundLead; /** reads the lead again */ again: () => void };

const FROM = { post: 'They wrote it in their post', hand: 'Added by your business' };
/** How to reach them, and where each detail comes from. */
export function Contact({ lead: l, again }: P) {
  const [open, setOpen] = useState(false), p = `${l.id}:contact:`, from = (k: 'name' | 'email' | 'phone' | 'profile') => { const x = l.contact?.from?.[k]; return <small>{x ? FROM[x] : 'Found by the search'}</small>; };
  const profile = profileOf(l), site = web(l.website), at = postOf(l), none = !l.email && !l.phone;
  // Puts the number on the phone's dial pad; the person presses call themselves. A 10-digit number is in the US or Canada.
  const dial = `tel:${digits(l.phone ?? '').length === 10 ? '+1' : ''}${(l.phone ?? '').replace(/[^\d+]/g, '')}`;
  if (open) return <Edit lead={l} p={p} shut={() => { setOpen(false); focusOn('.reach h2'); }} again={again} />;
  return <section className="facts reach"><h2 tabIndex={-1}>How to reach them</h2>
    <dl>{l.contact?.name && <div><dt>Name</dt><dd>{l.contact.name}{from('name')}</dd></div>}
      {l.phone && <div><dt>Phone</dt><dd><a className="link" href={dial}>{l.phone}</a>{from('phone')}</dd></div>}
      {l.email && <div><dt>Email</dt><dd>{l.email}{from('email')}</dd></div>}
      {profile && <div><dt>Profile</dt><dd><Out to={profile}>Open their profile</Out>{from('profile')}</dd></div>}</dl>
    {none && <p className="hint">No email or phone number is known.{askedIn(l) && at && ` Open the ${askedIn(l)}, and add what they wrote about themselves.`}</p>}
    <p className="acts">{l.phone && <a className="btn" href={dial}><Phone aria-hidden className="i" />Call {l.phone}</a>}{askedIn(l) && at ? <Out to={at} cls="btn">Open the {askedIn(l)}</Out> : site && <Out to={site} cls="btn">Open their website</Out>}<button className="btn" onClick={() => setOpen(true)}>{none ? 'Add contact details' : 'Change'}</button></p></section>;
}
function Edit({ lead: l, p, shut, again }: P & { p: string; shut: () => void }) {
  const f = useSave(p), x = f.errors, [words, setWords] = useKept(`${p}words`, ''), [name, setName] = useKept(`${p}name`, l.contact?.name ?? ''), [email, setEmail] = useKept(`${p}email`, l.email ?? ''), [phone, setPhone] = useKept(`${p}phone`, l.phone ?? ''), [profile, setProfile] = useKept(`${p}profile`, l.social_url ?? '');
  const read = (text: string) => { const got = foundIn(text); setWords(text); if (got.email && !email) setEmail(got.email); if (got.phone && !phone) setPhone(got.phone); };
  const save = async () => { if (await f.save({ phone: !!phone.trim() && digits(phone).length !== 10 && 'Enter a 10-digit number.' }, async () => { await post(path(l, 'contact'), { name, email, phone, profile: profile.trim() || !l.has_profile || l.social_url ? profile : null, words }); return 'Contact details saved. Nothing was sent.'; })) { again(); void loadLeads(); shut(); } };
  return <section className="facts reach"><h2 tabIndex={-1}>How to reach them</h2><form ref={f.ref} noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}><FormError text={x?.form} />
    {askedIn(l) && <Field label={`Text of their ${askedIn(l)}`} error={x?.words} hint={`Copy it from the ${askedIn(l)}. An email or phone number in it is filled in below. It replaces what the search found.`}>{(a) => <textarea {...a} rows={4} maxLength={5000} value={words} onChange={(e) => read(e.target.value)} />}</Field>}
    <Field label="Name" error={x?.name}>{(a) => <input {...a} type="text" autoComplete="off" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
    <Field label="Email address" error={x?.email}>{(a) => <input {...a} type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
    <Field label="Phone number" error={x?.phone}>{(a) => <input {...a} type="tel" autoComplete="off" value={phone} onChange={(e) => setPhone(e.target.value)} />}</Field>
    <Field label="Link to their profile" error={x?.profile} hint={l.has_profile && !l.social_url ? 'We already have one. Type here only to replace it.' : 'Open their name and copy the address.'}>{(a) => <input {...a} type="url" autoComplete="off" value={profile} onChange={(e) => setProfile(e.target.value)} />}</Field>
    <p className="hint">Add only what they shared themselves.</p>
    <p className="acts"><button className="btn" type="submit" disabled={f.busy}>{f.busy ? 'Saving' : 'Save details'}</button><button className="btn" type="button" onClick={shut}>Back</button></p></form></section>;
}

/** The one message to them: written, looked over, approved. Afterwards, what was sent. */
export function Write({ lead: l, again }: P) {
  const p = `${l.id}:write:`, f = useSave(p), { state, say, kept } = useStore(), mail = l.mail, canMail = !!l.email && !!mail, profile = profileOf(l), there = profile ?? postOf(l), chat = chatOf(l), app = profile ? 'their profile' : `the ${askedIn(l) ?? 'listing'}`, agent = useAgent();
  const [way, setWay] = useKept<'email' | 'by_hand' | ''>(`${p}way`, ''), [typed, setText] = useKept<string | null>(`${p}text`, null), [about, setAbout] = useKept<string | null>(`${p}subject`, null), [looked, setLook] = useKept(`${p}look`, false), [byHand, setByHand] = useState(false), [auto, setAuto] = useKept<string | null>(`${p}auto`, null), [writing, setWriting] = useState(false), [by, setBy] = useKept<'ai' | 'me' | null>(`${p}by`, null), [tick, setTick] = useState(0); // the width the button had when the message went, for it to close from
  const email = canMail && way !== 'by_hand', usual = draftTo(l, STUDIO, state.signOff), ai = auto ?? l.draft ?? null, text = typed ?? ai ?? (writing ? '' : usual), own = !!typed?.trim() && typed !== ai && typed !== usual, gap = gapIn(text), wayland = !!text.trim() && (by ? by === 'ai' : typed === null && !!ai) /* it stays Wayland's draft when a person changes some of it */, subject = about ?? subjectTo(l), whole = email ? text.trim() + mail!.footer : text.trim(), sent = l.outreach, x = f.errors;
  // Words are for the name and address of the moment when they were written.
  const who = JSON.stringify([l.contact?.name, l.name, l.email]), [meant, setMeant] = useKept(`${p}to`, who), moved = meant !== who && (typed !== null || about !== null || auto !== null), look = looked && !(email && moved);
  // The assistant writes the first message for this person, or puts the user's own words better. The server keeps the first one, so it is written once.
  const write = async (words = '', again = !words) => {
    setWriting(true);
    try {
      const r = await post<{ text: string }>(path(l, 'draft'), { channel: email ? 'email' : 'by_hand', text: words, again }); setBy('ai');
      if (words) { setText(r.text); say('Wayland put it in better words. Read it before you go on.', false, () => { setText(words); setBy('me'); }); } else { setAuto(r.text); setText(null); setMeant(who); }
    } catch (e) { if (again || words) say(said(e), true); /* by itself it stays quiet: the usual message is there */ } finally { setWriting(false); }
  };
  const first = agent && !l.outreach_state && typed === null && !ai && !kept.has(`${p}asked`);
  useEffect(() => { if (first) { kept.set(`${p}asked`, true); void write('', false); } }, [first]); // eslint-disable-line react-hooks/exhaustive-deps
  const turn = (on: boolean) => { setLook(on); focusOn('.writeto h2'); }, done = () => { again(); void loadLeads(); focusOn('.writeto h2'); };
  const settle = (yes: boolean) => { setTick(0); void f.save({}, async () => { await post(path(l, 'message/settle'), { sent: yes }); return yes ? 'Saved as sent.' : 'Saved as not sent.'; }).then(done); };
  if (sent && l.outreach_state) return <section className="facts writeto preview"><h2 tabIndex={-1}>{l.outreach_state === 'sent' ? 'Message sent' : 'Was this email sent?'}</h2><FormError text={x?.form} />
    {l.outreach_state !== 'sent' && <p role="status">The mail server did not answer clearly. Look in the Sent folder of {sent.from}. The app does not send it again by itself.</p>}
    <dl><div><dt>To</dt><dd>{sent.channel === 'email' ? sent.to : there ? <Out to={there}>Open where it was sent</Out> : 'Not recorded'}</dd></div>{sent.from && <div><dt>From</dt><dd>{sent.from}</dd></div>}<div><dt>{sent.channel === 'email' ? 'Approved by' : 'Sent by'}</dt><dd>{sent.by}, {stamp(sent.at)}</dd></div>{sent.subject && <div><dt>Subject</dt><dd>{sent.subject}</dd></div>}</dl>
    <pre>{sent.text}</pre>{sent.test && <p className="hint">This went to the test mailbox. Nobody received it.</p>}
    {l.outreach_state !== 'sent' ? <p className="acts"><button className="btn" disabled={f.busy} onClick={() => settle(true)}>It was sent</button><button className="btn" disabled={f.busy} onClick={() => settle(false)}>It was not sent</button></p>
      : <><p className="hint">Press Take to make it an enquiry. The message goes along, with a reminder to look for a reply.</p>{sent.channel === 'by_hand' && <p className="acts"><button className="btn quiet" disabled={f.busy} onClick={() => settle(false)}>I did not send it</button></p>}</>}</section>;
  // Once it went, the button says so for a moment. The wait is inside the save, so nothing on the page changes under the tick.
  const send = (words: string, btn: HTMLElement) => f.save({}, async () => {
    const r = await post<{ state: string }>(path(l, 'message'), { channel: email ? 'email' : 'by_hand', to: email ? l.email : '', subject: email ? subject : '', text: whole, confirmed: true });
    if (r.state !== 'sent') return 'It is not clear whether the email was sent. Look at the message.';
    setTick(btn.offsetWidth || 1); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) await new Promise((r) => setTimeout(r, 700));
    return words;
  }).then(done);
  const go = (words: string, label: string, went: string) => <button className={`btn main ${tick ? 'ticked' : ''}`} style={tick ? { '--w': `${tick}px` } as CSSProperties : undefined} disabled={f.busy} onClick={(e) => void send(words, e.currentTarget)}>{tick ? <><Check aria-hidden className="i" /><span className="sr">{went}</span></> : f.busy ? 'Sending' : label}</button>;
  // One press copies the words and opens their page. It opens only after the copy worked, so nobody arrives there with nothing to paste; where the browser blocks the new tab, the Open button of the next step does it.
  const copy = async () => { let hand = false; try { await navigator.clipboard.writeText(whole); } catch { hand = true; } setByHand(hand); if (!hand && (chat ?? there)) window.open((chat ?? there)!, '_blank', 'noopener,noreferrer'); turn(true); };
  return <section className="facts writeto preview"><h2 tabIndex={-1}>{!look ? 'Write to them' : email ? 'Approve this email' : 'Now send it yourself'}</h2><FormError text={x?.form ?? x?.to} />
    {!look ? <>
      {canMail && there && <Seg label="Send it by" value={email ? 'email' : 'by_hand'} set={setWay} options={[['email', 'Email'], ['by_hand', 'By hand']]} />}
      {email && <Field label="Subject" error={x?.subject}>{(a) => <input {...a} type="text" maxLength={150} value={subject} onChange={(e) => { if (!moved) setMeant(who); setAbout(e.target.value); }} />}</Field>}
      <div className={wayland ? 'draft' : undefined}>{wayland && <By />}<Field label="Message" hint={`${typed !== null || ai ? '' : writing ? 'Wayland is writing this for them. ' : 'The app wrote this from what it knows about them. '}Read it, and change what isn’t right.`}>{(a) => <textarea {...a} rows={7} maxLength={4500} value={text} aria-busy={writing} placeholder={writing ? 'Wayland is writing…' : undefined} onChange={(e) => { if (!moved) setMeant(who); setBy(wayland && e.target.value.trim() ? 'ai' : 'me'); setText(e.target.value); }} />}</Field></div>
      {l.email && !mail && <p className="hint">No mailbox is connected yet. An owner can do that in Settings, under Email. Copy the message, or <a className="link" href={`mailto:${encodeURIComponent(l.email)}`}>write from your own mailbox</a>.</p>}
      {email && moved && <div role="status"><p>The name or address changed after these words were written. Read them before you send them to {l.email}.</p><p className="acts"><button type="button" className="btn" onClick={() => setMeant(who)}>Use these words</button></p></div>}
      <p className="acts">{email ? <button className="btn" disabled={!text.trim() || !subject.trim() || !!gap || moved} onClick={() => turn(true)}><Mail aria-hidden className="i" />Look it over</button> : <button className="btn" disabled={!text.trim() || !!gap} onClick={() => void copy()}><Copy aria-hidden className="i" />{chat ? 'Copy and open the chat' : there ? `Copy and open ${app}` : 'Copy the message'}</button>}{agent && <button className="btn" disabled={writing} onClick={() => void write(own ? typed! : '')}><PenLine aria-hidden className="i" />{writing ? 'Wayland is writing' : own ? 'Improve my wording' : ai ? 'Write another' : 'Ask Wayland for a draft'}</button>}{typed === null && ai && <button className="btn quiet" onClick={() => { setText(usual); setBy('me'); }}>Use the usual message</button>}</p>
      {gap && <p className="hint" role="status">Fill in {gap} before you go on.</p>}
      {!l.form_link && <p className="hint">An owner can open the website form in Settings. New drafts then have a link to it, and what people send there arrives in your Inbox.</p>}
      <p className="hint">Nothing is sent yet.</p></>
    : email ? <>
      <dl><div><dt>To</dt><dd>{l.email}</dd></div><div><dt>From</dt><dd>{STUDIO}, {mail!.from}</dd></div><div><dt>Subject</dt><dd>{subject}</dd></div></dl>{wayland ? <div className={`draft ${tick ? 'settled' : ''}`}><By sent={tick > 0 && `Sent to ${l.email}`} /><p className="words">{whole}</p></div> : <pre>{whole}</pre>}
      <p className="hint">{mail!.test ? 'This is the test mailbox: nobody will receive it.' : 'It goes out as soon as you press the button, and cannot be called back.'}</p>
      <p className="acts">{go(mail!.test ? 'Sent to the test mailbox. Nobody received it.' : `Sent to ${l.email}.`, 'Approve and send', 'Sent')}<button className="btn" disabled={f.busy} onClick={() => turn(false)}><ArrowLeft aria-hidden className="i" />Change the words</button></p></>
    : <>
      {byHand ? <Field label="Copy these words" hint="Copying is blocked here. Press in the box, then Ctrl+C or ⌘C.">{(a) => <textarea {...a} rows={6} readOnly value={whole} onFocus={(e) => e.target.select()} />}</Field> : <p role="status">The message is copied.</p>}
      <p>{chat && !byHand ? 'Paste it into the chat and send it. If the chat did not open, open their profile and press Message.' : profile ? 'Open their profile, press Message, paste it and send it.' : askedIn(l) === 'post' ? 'Open the post, press their name, then Message. If the post has no name, write a comment under it.' : `Open ${app}, paste it and send it.`}</p>
      <p className="acts">{chat && <Out to={chat} cls="btn">Open the chat</Out>}{there && <Out to={there} cls="btn">Open {app}</Out>}{go('Saved as sent by you.', 'I sent it', 'Saved')}<button className="btn" disabled={f.busy} onClick={() => turn(false)}><ArrowLeft aria-hidden className="i" />Change the words</button></p></>}</section>;
}
