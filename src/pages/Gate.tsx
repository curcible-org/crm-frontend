// Before the app: sign in, sign up, a forgotten password, a new password, and an invitation to a studio.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, X } from 'lucide-react';
import { ApiError, get, post, said } from '../app/api.ts';
import { Field, FormError, useErrorFocus } from '../app/forms.tsx';
import { Captcha } from '../app/captcha.tsx';
import { Hold, Mark } from '../app/parts.tsx';
import { Art, type Wrong } from '../app/trouble.tsx';
import { ZONES, accountGone, enter, hereZone, loadMe, sawLeft, signOut, signedIn, studioChanged, switchTo, useSession, whenAt, type Me } from '../app/session.ts';

export const GATES = ['sign-in', 'sign-up', 'reset', 'new-password', 'invite'];
function Card({ title, art, children }: { title: string; art?: Wrong; children: ReactNode }) {
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { document.title = title; h.current?.focus(); }, [title]);
  return <main className="gate"><section><p className="brand"><span className="face"><Mark size={24} /></span><span><strong>Wayland</strong><small>by Curcible</small></span></p>{art && <Art kind={art} />}<h1 tabIndex={-1} ref={h}>{title}</h1>{children}</section></main>;
}
const Opening = ({ what }: { what: string }) => <main className="boot" role="status" aria-label={`Opening ${what}`}><Mark size={44} /><span className="boot-dots"><i /><i /><i /></span></main>;
type E = Record<string, string> | undefined;
const mail = (x: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(x.trim());
const LEAST = 10, LONG = `Use at least ${LEAST} characters.`;

/** One form: checks the fields, sends once, and shows what went wrong next to the field. */
function Form({ button, check, send, children, danger }: { button: string; /** it deletes, so its button is held */ danger?: boolean; check: () => Record<string, string | false>; send: () => Promise<unknown>; children: (e: E) => ReactNode }) {
  const [errors, setErrors] = useState<E>(), [busy, setBusy] = useState(false), going = useRef(false), ref = useErrorFocus(errors);
  const go = async () => {
    if (going.current) return;
    const bad = Object.fromEntries(Object.entries(check()).filter(([, v]) => v)) as Record<string, string>;
    if (Object.keys(bad).length) return setErrors(bad);
    going.current = true; setBusy(true); setErrors(undefined);
    try { await send(); } catch (e) { setErrors({ form: said(e) }); } finally { going.current = false; setBusy(false); }
  };
  return <form ref={ref} noValidate onSubmit={(e) => { e.preventDefault(); if (!busy && !danger) void go(); }}><FormError text={errors?.form} />{children(errors)}<p className="acts">{danger ? <Hold to={button} go={go} /> : <button className="btn main" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'One moment' : button}</button>}</p></form>;
}
const Text = ({ label, error, hint, value, set, type = 'text', auto }: { label: string; error?: string; hint?: string; value: string; set: (v: string) => void; type?: string; auto: string }) => <Field label={label} error={error} hint={hint}>{(a) => <input {...a} type={type} autoComplete={auto} value={value} onChange={(e) => set(e.target.value)} />}</Field>;

/** Only the part of the app a signed-out person may see. A pasted link opens its page after signing in. */
export function Gate({ page, letter }: { page: string; letter: { token: string; key: string; join: boolean; invite: string; note: string } }) {
  const { status, ended, left } = useSession();
  if (status === 'loading') return <Opening what="Wayland" />;
  if (status === 'offline') return <Card art="offline" title="The server is not answering"><p>Check your connection, then try again. Nothing was changed.</p><p className="acts"><button className="btn main" onClick={() => void loadMe()}>Try again</button></p></Card>;
  if (status === 'none' && page !== 'invite' && page !== 'reset' && !(page === 'new-password' && letter.token)) return <NoStudio />;
  if (page === 'sign-up') return <SignUp />;
  if (page === 'reset') return <Reset />;
  if (page === 'new-password') return <NewPassword key={letter.key} token={letter.token} join={letter.join} opened={(t) => { letter.token = t; }} done={() => { letter.token = ''; }} />;
  if (page === 'invite') return letter.invite ? <Invite key={letter.invite} token={letter.invite} done={() => { letter.invite = ''; }} /> : <Card art="gone" title="Open your invitation link again"><p>For safety the link is not kept in the address. Use the one the business sent you.</p><p className="other"><a className="link" href="#/sign-in">Go to sign in</a></p></Card>;
  return <><SignIn note={letter.note || (ended ? 'You were signed out. Sign in to carry on. What you typed is still here.' : '')} />{left && !ended && <Done key={left} text={left} hush={sawLeft} />}</>;
}
/** Something that went well, said at the bottom like in the app. */
function Done({ text, hush }: { text: string; hush: () => void }) {
  const [on, setOn] = useState(true), off = () => { setOn(false); hush(); };
  useEffect(() => { const t = setTimeout(off, 8000); return () => clearTimeout(t); }, []);
  return on && <div className="toast out" role="status"><div><Check aria-hidden className="i" /><p>{text}</p><button className="btn icon" aria-label="Dismiss message" onClick={off}><X aria-hidden className="i" /></button></div></div>;
}
/** Signed in, but no studio has this person any more. */
function NoStudio() {
  const { deleted } = useSession();
  const [problem, setProblem] = useState('');
  const [making, setMaking] = useState(false), [name, setName] = useState(''), [zone, setZone] = useState(hereZone), lost = useRef(false);
  const make = async () => {
    // When the last answer was lost, the studio may be there already. Look first, so it is not made twice.
    if (lost.current) try { enter(await get<Me>('/me')); return; } catch (e) { if (!(e instanceof ApiError && e.status === 403)) throw e; }
    try { const me = await post<Me>('/workspaces', { name: name.trim(), timezone: zone }); location.hash = '#/'; enter(me); await signedIn(); } catch (e) { lost.current = e instanceof ApiError && (!e.status || e.status >= 500); throw e; }
  };
  const out = () => { signOut().catch((e) => setProblem(said(e))); };
  if (making) return <Card title="Make your own business"><Form button="Make the business" check={() => ({ name: name.trim().length < 2 && 'Enter the name customers know.' })} send={make}>
    {(e) => <><Text label="Business name" auto="organization" value={name} set={setName} error={e?.name} hint="It is used in the messages you write to customers." /><Field label="Time zone" hint="Decides what today is.">{(a) => <select {...a} value={zone} onChange={(x) => setZone(x.target.value)}>{[...new Set([zone, ...ZONES])].map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}</select>}</Field></>}</Form><p className="other"><button className="link" onClick={() => setMaking(false)}>Back</button></p></Card>;
  return <Card title={deleted ? `${deleted.name ?? 'The business'} was deleted` : 'You are not in a business'}>{problem && <p className="note care" role="alert">{problem}</p>}{deleted && !deleted.deleted_on ? <p>{deleted.said} You can also make a business of your own.</p> : deleted ? <p>An owner deleted this business. {new Intl.ListFormat('en', { type: 'disjunction' }).format(deleted.owners?.length ? deleted.owners : ['An owner'])} can bring it back until <strong>{whenAt(deleted.deleted_on!)}</strong>. After that, everything in it is removed for good. You can also make a business of your own.</p> : <p>The business may have removed you. Ask an owner for a new invitation and open its link, or make a business of your own.</p>}<p className="acts"><button className="btn main" onClick={() => setMaking(true)}>Make your own business</button><button className="btn" onClick={out}>Sign out</button></p><p className="other"><button className="link" onClick={() => void loadMe()}>Look again</button></p><DeleteAccount /></Card>;
}
/** A studio that an owner deleted. For 7 days they can change their mind; nothing else of it opens. */
export function Closing() {
  const { me } = useSession(), [problem, setProblem] = useState(''), [busy, setBusy] = useState(false), w = me!.workspace, others = me!.workspaces.filter((x) => x.id !== w.id);
  const act = async (f: () => Promise<unknown>) => { if (busy) return; setBusy(true); setProblem(''); try { await f(); } catch (e) { setProblem(said(e)); } finally { setBusy(false); } };
  return <Card title={`${w.name} is being deleted`}>{problem && <p className="note care" role="alert">{problem}</p>}<p>Everything in it is removed for good on <strong>{whenAt(w.deleted_on!)}</strong>. Until then nobody can open it, and its searches don’t run.</p>
    <p className="acts"><button className="btn main" disabled={busy} onClick={() => void act(async () => { await post('/workspace/keep'); await studioChanged(); })}>Keep the business</button><button className="btn" disabled={busy} onClick={() => void act(signOut)}>Sign out</button></p>
    {others.length > 0 && <div className="other"><p>Your other businesses</p><p className="acts">{others.map((x) => <button key={x.id} className="btn" disabled={busy} onClick={() => void act(() => switchTo(x.id))}>Open {x.name}</button>)}</p></div>}
    <DeleteAccount closing={w.name} /></Card>;
}
/** In Settings, for owners. The name is typed, so nobody deletes the wrong studio. */
export function DeleteStudio({ also = '' }: { also?: string }) {
  const { me } = useSession(), w = me!.workspace, [open, setOpen] = useState(false), [name, setName] = useState(''), [password, setPassword] = useState(''), button = useRef<HTMLButtonElement>(null), same = (x: string) => x.trim().toLowerCase();
  const shut = () => { setOpen(false); setName(''); setPassword(''); setTimeout(() => button.current?.focus()); };
  if (!open) return <><p>For a business you don’t need any more.</p><p><button ref={button} className="btn" onClick={() => setOpen(true)}>Delete the business</button></p></>;
  return <div className="leave first" role="group" aria-label="Delete the business"><p><strong>Delete {w.name}?</strong> It closes at once for everybody, and its searches stop{also}. For 7 days an owner can open it again. Then all of it is gone for good: customers, bookings, messages, leads and settings.</p><p>Accounts stay, so everybody can still sign in to their other businesses.</p>
    <Form danger button="delete the business" check={() => ({ name: same(name) !== same(w.name) && `Type ${w.name}.`, password: !password && 'Enter your password.' })} send={async () => { await post('/workspace/delete', { name: w.name, password }); await studioChanged(); }}>
      {(e) => <><Text label="The name of the business" hint={`Type ${w.name}`} auto="off" value={name} set={setName} error={e?.name} /><Text label="Your password" type="password" auto="current-password" value={password} set={setPassword} error={e?.password} /></>}</Form><p className="other"><button className="link" onClick={shut}>Keep the business</button></p></div>;
}
/** Asks for the password, because this cannot be undone. `closing` is a studio that is being deleted, and that goes with its only owner. */
export function DeleteAccount({ closing = '' }: { closing?: string }) {
  const [open, setOpen] = useState(false), [password, setPassword] = useState(''), lost = useRef(false), button = useRef<HTMLButtonElement>(null);
  const shut = () => { setOpen(false); setPassword(''); setTimeout(() => button.current?.focus()); };
  const send = async () => { try { await post('/me/delete', { password }); } catch (e) { if (!(lost.current && e instanceof ApiError && e.status === 401)) { lost.current = e instanceof ApiError && (!e.status || e.status >= 500); throw e; } } location.hash = '#/sign-in'; accountGone(); };
  if (!open) return <p className="other"><button ref={button} className="link" onClick={() => setOpen(true)}>Delete my account</button></p>;
  return <div className="leave" role="group" aria-label="Delete my account"><p><strong>Delete your account?</strong> You cannot sign in any more, and this cannot be undone. If you also use the leads dashboard with this email, you lose that sign-in too. {closing ? `If you are the only owner of ${closing}, it is removed for good at once, and nobody can keep it.` : 'Businesses you work in keep their customers and bookings. A business always needs an owner: if you are the only one, make somebody else an owner first, under Team, or delete the business.'}</p><Form danger button="delete my account" check={() => ({ password: !password && 'Enter your password.' })} send={send}>{(e) => <Text label="Your password" type="password" auto="current-password" value={password} set={setPassword} error={e?.password} />}</Form><p className="other"><button className="link" onClick={shut}>Keep my account</button></p></div>;
}
function SignIn({ note, to, email: known = '' }: { note?: string; to?: () => Promise<void>; email?: string }) {
  const [email, setEmail] = useState(known), [password, setPassword] = useState('');
  return <Card title="Sign in">{note && <p className="note" role="status">{note}</p>}
    <Form button="Sign in" check={() => ({ email: !mail(email) && 'Enter your email address.', password: !password && 'Enter your password.' })} send={async () => { await post('/auth/sign-in', { email: email.trim(), password }); if (to) await to(); else { if (GATES.includes(location.hash.slice(2).split('/')[0])) location.hash = '#/'; await signedIn(); } }}>
      {(e) => <><Text label="Email" type="email" auto="username" value={email} set={setEmail} error={e?.email} /><Text label="Password" type="password" auto="current-password" value={password} set={setPassword} error={e?.password} /></>}</Form>
    <p className="other"><a className="link" href="#/reset">Forgot your password?</a>{!to && <a className="link" href="#/sign-up">Make an account for your business</a>}</p></Card>;
}
// The owner's name and the business name are asked first thing in setting up (Onboarding.tsx); until then the account holds these.
const FIRST_STUDIO = 'My business';
const FIRST_NAME = (email: string) => { const name = email.trim().split('@')[0].slice(0, 60); return !name || /^(you|wayland)$/i.test(name) ? 'Owner' : name; };
function SignUp({ invite }: { invite?: { token: string; studio: string; email: string } }) {
  const [name, setName] = useState(''), [email, setEmail] = useState(invite?.email ?? ''), [sent, setSent] = useState(false), [known, setKnown] = useState(false), [closed, setClosed] = useState(false), [key, setKey] = useState(''), proof = useRef(''), [round, setRound] = useState(0);
  // Where only invited people may join, say so before anybody fills in a form. An older server does not know this question.
  useEffect(() => { if (!invite) get<{ invited: boolean; captcha?: string }>('/auth/sign-up').then((x) => { setClosed(x.invited); setKey(x.captcha ?? ''); }, () => undefined); }, []);
  if (closed) return <Card title="You need an invitation"><p>New businesses can join only with an invitation for now. If you have one, open the link you were sent.</p><p className="other"><a className="link" href="#/sign-in">I already have an account</a></p></Card>;
  if (known && invite) return <SignIn email={invite.email} note={`Sign in to join ${invite.studio}.`} to={() => join(invite.token).catch(async (e) => { await loadMe(); throw e; })} />;
  const have = invite ? <button className="link" onClick={() => setKnown(true)}>I already have an account</button> : <a className="link" href="#/sign-in">I already have an account</a>;
  if (sent) return <Card title="Check your email"><p>We sent a link to {email.trim()}. Open it to choose your password{invite && ` and join ${invite.studio}`}.</p><p className="other">{have}</p></Card>;
  return <Card title={invite ? `Join ${invite.studio}` : 'Make an account for your business'}>{invite && <p>You were invited as {invite.email}. We send a link there to choose your password.</p>}
    <Form button={invite ? 'Join the business' : 'Make the account'} check={() => ({ name: !!invite && name.trim().length < 2 && 'Enter your name.', email: !mail(email) && 'Enter your email address.', form: !!key && !proof.current && 'We are checking that you are a person. If you see a box, tick it, then try again.' })}
      send={async () => { const r = await post<{ link?: string }>('/auth/sign-up', { name: invite ? name.trim() : FIRST_NAME(email), email: email.trim(), ...(invite ? { invite: invite.token } : key && { captcha: proof.current }) }).catch((e) => { proof.current = ''; setRound((n) => n + 1); /* each one works once */ if (!invite && e instanceof ApiError && e.status === 403) setClosed(true); throw e; }); if (r.link) location.hash = r.link.split('#')[1]; /* only a server for development, which sends no email */ else setSent(true); }}>
      {(e) => <>{invite && <Text label="Your name" auto="name" value={name} set={setName} error={e?.name} />}{!invite && <Text label="Email" type="email" auto="username" value={email} set={setEmail} error={e?.email} hint="We send a link there. You choose your password with it." />}{key && <Captcha key={round} site={key} set={(x) => { proof.current = x; }} />}</>}</Form>
    <p className="other">{have}</p></Card>;
}
function Reset() {
  const [email, setEmail] = useState(''), [done, setDone] = useState('');
  return <Card title="Forgot your password?"><p>We send a link to choose a new one.</p>
    <Form button="Send the link" check={() => ({ email: !mail(email) && 'Enter your email address.' })} send={async () => { setDone(''); await post('/auth/reset', { email: email.trim() }); setDone(`If ${email.trim()} has an account, a link is on its way.`); }}>{(e) => <Text label="Email" type="email" auto="username" value={email} set={setEmail} error={e?.email} />}</Form>
    <p className="other"><a className="link" href="#/sign-in">Back to sign in</a></p>{done && <Done text={done} hush={() => setDone('')} />}</Card>;
}
function NewPassword({ token: given, join, opened, done }: { token: string; join: boolean; /** a link of ours is used up when it is opened, and gives what the password is set with */ opened: (token: string) => void; done: () => void }) {
  const [token, setToken] = useState(given);
  const { me, status } = useSession(), [password, setPassword] = useState(''), [again, setAgain] = useState('');
  // Whose link it is. Anybody can send one of their own, and what is typed after it would be in that person's account.
  const [whose, setWhose] = useState<{ email: string; first: boolean; joins: string | null } | null>(null), [problem, setProblem] = useState<{ gone: boolean; text: string } | null>(null);
  const load = () => { setProblem(null); if (token) post<{ email: string; first: boolean; joins: string | null; access_token?: string }>('/auth/link', { access_token: token, join }).then((w) => { if (w.access_token) { setToken(w.access_token); opened(w.access_token); } setWhose(w); }, (e) => setProblem({ gone: e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 429, text: said(e) })); };
  useEffect(load, []);
  if (problem && !problem.gone) return <Card title="Could not open the link"><p>{problem.text}</p><p className="acts"><button className="btn main" onClick={load}>Try again</button></p></Card>;
  if (!token || problem) return <Card title="This link does not work any more"><p>Ask for a new one. Each link works once.</p><p className="other"><a className="link" href="#/reset">Send a new link</a></p></Card>;
  if (!whose) return <main className="gate"><p role="status">Opening the link</p></main>;
  const title = whose.first ? 'Choose a password' : 'Choose a new password';
  if (me ? me.user.email.toLowerCase() !== whose.email.toLowerCase() : status === 'none') return <Card title={title}><p>This link is for {whose.email}. {me ? `You are signed in as ${me.user.email}.` : 'You are signed in already.'}</p><Form button="Sign out, then go on" check={() => ({})} send={signOut}>{() => null}</Form><p className="other"><a className="link" href="#/" onClick={done}>Stay signed in</a></p></Card>;
  return <Card title={title}><p>For {whose.email}{whose.joins && `, to join ${whose.joins}`}.</p><Form button="Save and sign in" check={() => ({ password: password.length < LEAST && LONG, again: again !== password && 'The two passwords are not the same.' })} send={async () => { await post('/auth/new-password', { access_token: token, password, join, ...(whose.first && !join && { name: FIRST_NAME(whose.email), studio: FIRST_STUDIO, timezone: hereZone() }) }); await signedIn(); done(); location.hash = '#/'; }}>
    {(e) => <><Text label={whose.first ? 'Password' : 'New password'} type="password" auto="new-password" value={password} set={setPassword} error={e?.password} hint={LONG} /><Text label="The same password again" type="password" auto="new-password" value={again} set={setAgain} error={e?.again} /></>}</Form><p className="other"><a className="link" href="#/reset">Send a new link</a></p></Card>;
}
/** An owner asked them to be one too. Owners pay for searches and answer for the business, so it is their choice. */
export function Offer({ id }: { id: string }) {
  const { me } = useSession(), name = me!.workspace.name, answer = (what: string) => async () => { try { enter(await post<Me>(`/offers/${encodeURIComponent(id)}/${what}`)); } catch (e) { if (!(e instanceof ApiError && e.status === 404)) throw e; await loadMe(); } };
  const [problem, setProblem] = useState('');
  return <Card title={`Be an owner of ${name}?`}>{problem && <p className="note care" role="alert">{problem}</p>}<p>Owners also manage the team, the settings and what searches may cost.</p><Form button="Be an owner" check={() => ({})} send={answer('accept')}>{() => null}</Form><p className="other"><button className="link" onClick={() => { answer('decline')().catch((e) => setProblem(said(e))); }}>Stay a member</button></p></Card>;
}
async function join(token: string) { const me = await post<Me>('/invites/accept', { token }); location.hash = '#/'; enter(me); await signedIn(); }
/** An invitation link, for somebody who is signed in and for somebody who is not. */
export function Invite({ token, done }: { token: string; done: () => void }) {
  const { me, status } = useSession(), [to, setTo] = useState<{ studio: string; email: string } | null>(null), [problem, setProblem] = useState<{ gone: boolean; text: string } | null>(null);
  const load = () => { setProblem(null); post<{ studio: string; email: string }>('/invites/look', { token }).then(setTo, (e) => setProblem({ gone: e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 429, text: said(e) })); };
  useEffect(load, [token]);
  if (problem) return <Card art={problem.gone ? 'gone' : 'offline'} title={problem.gone ? 'This invitation does not work any more' : 'Could not open the invitation'}><p>{problem.gone ? 'It was used, cancelled, or it is too old. Ask the business for a new one.' : problem.text}</p><p className="acts">{problem.gone ? <a className="btn" href={me ? '#/' : '#/sign-in'}>{me ? 'Go to Today' : 'Sign in'}</a> : <button className="btn main" onClick={load}>Try again</button>}</p></Card>;
  if (!to) return <Opening what="the invitation" />;
  if (!me && status === 'none') return <Card title={`Join ${to.studio}`}><p>This invitation is for {to.email}.</p><Form button="Join the business" check={() => ({})} send={() => join(token).then(done)}>{() => null}</Form><p className="other"><a className="link" href="#/">Not now</a></p></Card>;
  if (!me) return <SignUp invite={{ token, ...to }} />;
  if (me.user.email.toLowerCase() !== to.email.toLowerCase()) return <Card title={`Join ${to.studio}`}><p>This invitation is for {to.email}. You are signed in as {me.user.email}.</p><Form button="Sign out, then join" check={() => ({})} send={signOut}>{() => null}</Form><p className="other"><a className="link" href="#/today">Stay signed in</a></p></Card>;
  return <Card title={`Join ${to.studio}`}><p>You will see its customers and bookings. Your other businesses stay as they are.</p><Form button="Join the business" check={() => ({})} send={() => join(token).then(done)}>{() => null}</Form><p className="other"><a className="link" href="#/today">Not now</a></p></Card>;
}
