// Settings: the studio, who works in it, how many shoots a day takes, message wording and who must not be contacted.
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Copy, Plug, Unplug, X } from 'lucide-react';
import { TODAY, shortDate } from '../core/model.ts';
import { roomOn } from '../core/capacity.ts';
import { formatCents, readAmount } from '../core/money.ts';
import { leadsFor, type Member } from '../core/studio.ts';
import { del, get, patch, post, put, said } from '../app/api.ts';
import { costText, loadSearches, useFound } from '../app/found.ts';
import { distance, fits, milesFrom, mostOf, shown, unitOf } from '../app/distance.ts';
import { service, serviceCode } from '../app/leadchat.ts';
import { Account } from '../app/Account.tsx';
import { DeleteAccount, DeleteStudio } from './Gate.tsx';
import { Empty, Head, Menu, Places, Ready } from '../app/parts.tsx';
import { ZONES, changeWorkspace, loadMe, useMe, whenAt, type Role, type Workspace } from '../app/session.ts';
import { Field, FormError, Tick, useErrorFocus } from '../app/forms.tsx';
import { Activity, Blocked } from './Activity.tsx';
import { Prices } from './Prices.tsx';
import { Checklist } from '../app/after.tsx';
import { Templates } from '../app/templates.tsx';
import { useSave } from '../app/save.ts';
import { Files } from '../app/files.tsx';
import { Website } from '../app/website.tsx';
import { CalendarLink } from '../app/calendarlink.tsx';
import { useForm, useKept, useStore } from '../app/store.tsx';

/** In the order of the page. */
const GROUPS = [
  ['You and team', [['you', 'Your account'], ['team', 'Team']]],
  ['Studio', [['studio', 'Studio'], ['booking', 'Shoots on one day'], ['days', 'Days that are different'], ['calendar', 'Calendar link']]],
  ['Selling', [['prices', 'Price list'], ['messages', 'Messages'], ['website', 'Website form']]],
  ['Customers', [['partners', 'Partners'], ['after', 'After a shoot'], ['blocked', 'Do not contact']]],
  ['Data', [['activity', 'Activity'], ['files', 'Import and export'], ['connected', 'Connections'], ['delete', 'Delete the studio']]],
] as const;
/** The section that is read now: the last one that reached the upper third of the page. After a choice it is that one, until somebody scrolls. */
function useInView(ready: boolean) {
  const [at, setAt] = useState('you'), chosen = useRef(-100);
  useEffect(() => {
    const look = () => { const main = document.querySelector('main'), all = [...document.querySelectorAll<HTMLElement>('.sets > section')]; if (!main || !all.length || Math.abs(main.scrollTop - chosen.current) < 40) return; chosen.current = -100; const end = main.scrollTop > 0 && main.scrollTop + main.clientHeight >= main.scrollHeight - 2, line = main.getBoundingClientRect().top + main.clientHeight / 3; setAt(((end ? all : all.filter((s) => s.getBoundingClientRect().top < line)).at(-1) ?? all[0]).id.slice(4)); };
    look(); document.addEventListener('scroll', look, true); return () => document.removeEventListener('scroll', look, true);
  }, [ready]);
  return [at, (id: string) => { chosen.current = document.querySelector('main')?.scrollTop ?? -100; setAt(id); }] as const;
}

export function Settings() {
  const { state, kept, load } = useStore(), owner = useMe().workspace.role === 'owner', [at, choose] = useInView(load === 'ready');
  // After the menu on a phone has closed and taken the focus back, which scrolls the page up.
  const went = (id: string) => { setTimeout(() => { const s = document.getElementById(`set-${id}`); s?.querySelector('h2')?.focus({ preventScroll: true }); s?.scrollIntoView(); choose(id); }); };
  useEffect(() => { const to = kept.get('s:goto') as string | undefined; if (to) { kept.delete('s:goto'); setTimeout(() => went(to), 60); } }, []);
  const menu = GROUPS.map(([name, list]) => <div key={name} role="group" aria-label={name}><p aria-hidden>{name}</p>{list.filter(([id]) => owner || !['activity', 'website', 'files', 'delete'].includes(id)).map(([id, label]) => <button key={id} aria-current={id === at ? 'location' : undefined} onClick={() => went(id)}>{label}</button>)}</div>);
  return <div className="page settings"><Head title="Settings" sub={owner ? 'Changes are saved for everybody in the studio' : 'Only an owner changes the studio, the team and the numbers'} />
    <Ready what="settings"><div className="setgrid"><div className="goto"><Menu label={<>Go to<span>{GROUPS.flatMap(([, l]) => [...l]).find(([id]) => id === at)![1]}</span><ChevronDown aria-hidden className="i" /></>}>{menu}</Menu></div><nav aria-label="Settings sections">{menu}</nav><div className="sets">
      <section id="set-you"><h2 tabIndex={-1}>Your account</h2><Account button="btn" /><DeleteAccount /></section>
      <section id="set-team"><h2 tabIndex={-1}>Team</h2><Team owner={owner} /></section>
      <section id="set-studio"><h2 tabIndex={-1}>Studio</h2><StudioForm owner={owner} /></section>
      <section id="set-booking"><h2 tabIndex={-1}>Shoots on one day</h2>{owner ? <Numbers /> : <p>A usual day takes {state.capacity.usual}, and never more than {state.capacity.most}.</p>}</section>
      <section id="set-days"><h2 tabIndex={-1}>Days that are different</h2><p>Close a day, or let one day take more or fewer shoots. Bookings already made are never removed.</p><Days /></section>
      <section id="set-calendar"><h2 tabIndex={-1}>Calendar link</h2><p>See your booked shoots in the calendar on your phone or computer.</p><CalendarLink /></section>
      <section id="set-prices"><h2 tabIndex={-1}>Price list</h2><p>What you sell. A quote can start from a package and be changed for one customer.</p><Prices owner={owner} /></section>
      <section id="set-messages"><h2 tabIndex={-1}>Messages</h2><p>Templates for messages you send often. You choose one where you write. Nothing is sent by itself.</p><Templates /><h3 className="endhead">Ending</h3><p>Added to the end of every new email and text draft.</p><Ending /></section>
      {owner && <section id="set-website"><h2 tabIndex={-1}>Website form</h2><p>A page where visitors send you an enquiry. Each one arrives under “Waiting for your answer”.</p><Website /></section>}
      <section id="set-partners"><h2 tabIndex={-1}>Partners</h2><p>Planners, venues and others who send you customers. You choose them when you add an enquiry.</p><Partners /></section>
      <section id="set-after"><h2 tabIndex={-1}>After a shoot</h2><p>What you do after every shoot, and how many days later. It is copied to a shoot when you mark it as done.</p><Checklist owner={owner} /></section>
      <section id="set-blocked"><h2 tabIndex={-1}>Do not contact</h2><Blocked owner={owner} /></section>
      {owner && <section id="set-activity"><h2 tabIndex={-1}>Activity</h2><p>Who did what, newest first.</p><Activity /></section>}
      {owner && <section id="set-files"><h2 tabIndex={-1}>Import and export</h2><Files /></section>}
      <section id="set-connected"><h2 tabIndex={-1}>Connections</h2><Connections /></section>
      {owner && <section id="set-delete"><h2 tabIndex={-1}>Delete the studio</h2><DeleteStudio also=", the website form and calendar links too" /></section>}
    </div></div></Ready>
  </div>;
}
interface Connection { name: string; connected: boolean; /** missing from an older server */ paid?: boolean }
function Connections() {
  const [list, setList] = useState<Connection[] | null>(null), [failed, setFailed] = useState(false), load = () => { setFailed(false); get<Connection[]>('/connections').then(setList, () => setFailed(true)); };
  useEffect(load, []);
  if (!list) return failed ? <p>Could not read this. <button className="link" onClick={load}>Try again</button></p> : <p role="status">Reading the connections</p>;
  return <ul className="people">{list.map((c) => <li key={c.name}><strong>{c.connected ? <Plug aria-hidden className="i" /> : <Unplug aria-hidden className="i" />}{c.name}</strong><span>{c.paid === undefined ? '' : c.paid ? 'Paid, counts towards the monthly allowance' : 'Free'}</span><span>{c.connected ? 'Connected' : 'Not connected'}</span></li>)}</ul>;
}
interface Area { city: string; far: string; /** the miles it stands for, until another number is typed */ was?: number }
const PER = { job: 'a job', day: 'a day', hour: 'an hour' } as const;
function StudioForm({ owner }: { owner: boolean }) {
  const { workspace: w } = useMe(), { again } = useStore(), { searches } = useFound(), p = 's:studio:', f = useSave(p), x = f.errors;
  const [name, setName] = useKept(`${p}name`, w.name), [zone, setZone] = useKept(`${p}zone`, w.timezone), [country, setCountry] = useKept<Workspace['country']>(`${p}country`, w.country), [currency, setCurrency] = useKept<Workspace['currency']>(`${p}currency`, w.currency), [money, setMoney] = useKept(`${p}money`, String(w.allowance_usd));
  const [kinds, setKinds] = useKept(`${p}kinds`, (w.services ?? []).map(service).join(', ')), [areas, setAreas] = useKept(`${p}areas`, (w.service_areas ?? []).map((a): Area => ({ city: a.city, far: shown(a.radius_miles, w.country), was: a.radius_miles }))), [site, setSite] = useKept(`${p}site`, w.portfolio_url ?? ''), [prices, setPrices] = useKept(`${p}prices`, (w.lowest ?? []).map((l) => ({ ...l, amount: formatCents(l.cents) })));
  const codes = [...new Set(kinds.split(',').map((x) => x.trim()).filter(Boolean).map(serviceCode))], places = areas.filter((a) => a.city.trim()), lows = prices.filter((l) => l.amount.trim()).map((l) => ({ currency: l.currency, per: l.per, ...readAmount(l.amount) }));
  if (!owner) return <dl className="plaindl"><div><dt>Name</dt><dd>{w.name}</dd></div><div><dt>Time zone</dt><dd>{w.timezone.replace(/_/g, ' ')}</dd></div><div><dt>Currency</dt><dd>{w.currency}</dd></div>{!!w.services?.length && <div><dt>Photographs</dt><dd>{w.services.map(service).join(', ')}</dd></div>}{!!w.service_areas?.length && <div><dt>Works in</dt><dd>{w.service_areas.map((a) => `${a.city}, ${distance(a.radius_miles, w.country)} around`).join('; ')}</dd></div>}{!!w.lowest?.length && <div><dt>Lowest price</dt><dd>{w.lowest.map((l) => `${l.currency} ${formatCents(l.cents)} ${PER[l.per]}`).join(', ')}</dd></div>}<div><dt>Searches, each month</dt><dd>up to US${w.allowance_usd.toFixed(2)}</dd></div></dl>;
  const send = () => f.save({ name: name.trim().length < 2 && 'Enter the name customers know.', money: !(money.trim() && Number(money) >= 0) && 'Enter an amount, or 0 for no searches.', areas: places.some((a) => !fits(a.far, country)) && `Enter a distance from 1 to ${mostOf(country)} ${unitOf(country)} for each city.`, site: !!site.trim() && !/^https?:\/\/\S+\.\S+/i.test(site.trim()) && 'Start with https://', prices: lows.find((l) => l.error)?.error || (new Set(lows.map((l) => l.currency + l.per)).size < lows.length && 'Keep one price for each currency and way of paying.') }, async () => {
    // Only what was changed here is sent, so two owners do not undo each other's work.
    const all: Partial<Workspace> = { name: name.trim(), timezone: zone, country, currency, allowance_usd: Number(money), services: codes, service_areas: places.map((a) => ({ city: a.city.trim(), radius_miles: milesFrom(a.far, a.was, country) })), portfolio_url: site.trim() || null, lowest: lows.map((l) => ({ currency: l.currency, per: l.per, cents: l.cents! })) }, changed = Object.fromEntries(Object.entries(all).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(w[k as keyof Workspace] ?? (Array.isArray(v) ? [] : null))));
    if (!Object.keys(changed).length) return 'Nothing was changed.';
    changeWorkspace(await put<Workspace>('/workspace', changed)); again(); void loadSearches(); return 'Studio saved.'; });
  // The same distance, in what the other country uses.
  const move = (to: Workspace['country']) => { setAreas(areas.map((a) => { if (!Number(a.far)) return a; const was = milesFrom(a.far, a.was, country); return { ...a, far: shown(was, to), was }; })); setCountry(to); };
  return <form ref={f.ref} data-form="studio" noValidate onSubmit={(e) => { e.preventDefault(); void send(); }}><FormError text={x?.form} />
    <Field label="Name" error={x?.name} hint="Used in the messages you write to customers.">{(a) => <input {...a} value={name} autoComplete="organization" onChange={(e) => setName(e.target.value)} />}</Field>
    <div className="pair"><Field label="Country">{(a) => <select {...a} value={country} onChange={(e) => move(e.target.value as 'CA')}><option value="CA">Canada</option><option value="US">United States</option></select>}</Field><Field label="Usual currency" hint="Filled in first on quotes and bookings.">{(a) => <select {...a} value={currency} onChange={(e) => setCurrency(e.target.value as 'CAD')}><option value="CAD">CAD, Canadian dollars</option><option value="USD">USD, US dollars</option></select>}</Field></div>
    <div className="pair"><Field label="Time zone" hint="Decides what today is.">{(a) => <select {...a} value={zone} onChange={(e) => setZone(e.target.value)}>{[...new Set([w.timezone, ...ZONES])].map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}</select>}</Field><Field label="Searches, each month, US$" error={x?.money} hint={`Lead Finder stops before it passes this. ${costText(w.search_most_usd ?? searches?.search_most_usd, money)}`.trim()}>{(a) => <input {...a} type="number" min={0} step="0.5" inputMode="decimal" value={money} onChange={(e) => setMoney(e.target.value)} />}</Field></div>
    <Field label="What you photograph" hint="Separate with commas, for example: weddings, events">{(a) => <input {...a} value={kinds} onChange={(e) => setKinds(e.target.value)} />}</Field>
    <fieldset className="otherdays"><legend>Where you work</legend>{areas.map((a, i) => <p key={i}><input aria-label={`City ${i + 1}`} placeholder="City" value={a.city} onChange={(e) => setAreas(areas.map((y, j) => (j === i ? { ...y, city: e.target.value } : y)))} /><span className="around"><input type="number" min={1} max={mostOf(country)} step="any" inputMode="decimal" aria-label={`Around city ${i + 1}, ${unitOf(country)}`} value={a.far} aria-invalid={x?.areas ? true : undefined} onChange={(e) => setAreas(areas.map((y, j) => (j === i ? { ...y, far: e.target.value } : y)))} />{unitOf(country)} around</span><button type="button" className="btn icon" aria-label={`Remove city ${i + 1}`} onClick={() => setAreas(areas.filter((_, j) => j !== i))}><X aria-hidden className="i" /></button></p>)}<button type="button" className="btn small" onClick={() => setAreas([...areas, { city: '', far: shown(25, country), was: 25 }])}>Add a city</button>{x?.areas && <p className="err">{x.areas}</p>}</fieldset>
    <fieldset className="otherdays"><legend>Lowest price</legend><p className="hint">Leads that pay less come lower. Amounts in another currency are not converted.</p>{prices.map((l, i) => { const set = (y: object) => setPrices(prices.map((z, j) => (j === i ? { ...z, ...y } : z))); return <p key={i}><input aria-label={`Lowest price ${i + 1}`} placeholder="Amount" inputMode="decimal" value={l.amount} aria-invalid={x?.prices ? true : undefined} onChange={(e) => set({ amount: e.target.value })} /><select aria-label={`Currency of price ${i + 1}`} value={l.currency} onChange={(e) => set({ currency: e.target.value })}><option>CAD</option><option>USD</option></select><select aria-label={`Price ${i + 1} is for`} value={l.per} onChange={(e) => set({ per: e.target.value })}>{Object.entries(PER).map(([id, t]) => <option key={id} value={id}>{t}</option>)}</select><button type="button" className="btn icon" aria-label={`Remove price ${i + 1}`} onClick={() => setPrices(prices.filter((_, j) => j !== i))}><X aria-hidden className="i" /></button></p>; })}{prices.length < 6 && <button type="button" className="btn small" onClick={() => setPrices([...prices, { currency, per: 'job', cents: 0, amount: '' }])}>Add a price</button>}{x?.prices && <p className="err">{x.prices}</p>}</fieldset>
    <Field label="Your portfolio" error={x?.site}>{(a) => <input {...a} type="url" placeholder="https://" value={site} onChange={(e) => setSite(e.target.value)} />}</Field>
    <p className="acts"><button className="btn main" type="submit" disabled={f.busy}>{f.busy ? 'Saving' : 'Save studio'}</button></p></form>;
}
interface Invitation { id: string; email: string; role: Role; expires_at: string }
function Team({ owner }: { owner: boolean }) {
  const { state, say, again: refresh } = useStore(), me = useMe(), [data, setData] = useState<{ members: Member[]; invites: Invitation[] } | null>(null), [failed, setFailed] = useState(false), [open, setOpen] = useState(''), [sure, setSure] = useState(''), [busy, setBusy] = useState(false), [link, setLink] = useState<{ email: string; link: string; expires_at: string } | null>(null);
  const load = async () => { try { setData(await get('/team')); setFailed(false); } catch { setFailed(true); } };
  useEffect(() => { void load(); }, []);
  const going = useRef(false), act = async (f: () => Promise<string>) => { if (going.current) return; going.current = true; setBusy(true); try { say(await f()); setSure(''); await load(); refresh(); } catch (e) { say(said(e), true); } finally { going.current = false; setBusy(false); } };
  if (!data) return failed ? <Empty title="Could not read the team" action={<button className="btn" onClick={() => void load()}>Try again</button>} /> : <p role="status">Reading the team</p>;
  const owners = data.members.filter((m) => m.role === 'owner' && m.signs_in).length, jobs = (m: Member) => leadsFor(state).filter((l) => l.row?.event && l.stage !== 'Booked' && l.row.event.owner && (state.looksAfter[l.id] ?? 'you') === m.id).length;
  const copy = async () => { try { await navigator.clipboard.writeText(link!.link); say('Copied. Send it yourself.'); } catch { say('Copying is blocked here. Select the link and copy it.', true); } };
  return <><ul className="people team">{data.members.map((m) => { const n = jobs(m), last = m.role === 'owner' && m.signs_in && owners < 2; return <li key={m.id}><strong>{m.name}{m.id === 'you' && ' (you)'}</strong><span>{[/^(owner|member)$/i.test(m.role_title ?? '') && m.signs_in ? '' : m.role_title, m.signs_in ? (m.role === 'owner' ? 'Owner' : 'Member') : 'Does not sign in', m.shoots ? 'takes photographs' : ''].filter(Boolean).join(', ')}. {n} open {n === 1 ? 'enquiry' : 'enquiries'}</span>
      {owner && <span className="rowacts"><button className="btn small" aria-expanded={open === m.id} onClick={() => { setOpen(open === m.id ? '' : m.id); setSure(''); }} aria-label={`Change ${m.name}`}>Change</button>{!last && <button className="btn small" disabled={busy} onClick={() => setSure(m.id)} aria-label={`Remove ${m.name}`}>Remove</button>}</span>}
      {open === m.id && <Person m={m} last={last} done={() => { setOpen(''); void load(); refresh(); if (m.id === 'you') void loadMe(); }} />}
      {sure === m.id && <div className="note care wide"><div><p><strong>Remove {m.name}?</strong> {m.signs_in && 'They cannot open the studio any more. '}Their open enquiries go back to nobody. Shoots they are booked for stay with them until you change each booking.</p><p className="acts"><button className="btn main" disabled={busy} onClick={() => void act(async () => { const r = await del<{ shoots?: { event_id: string; name: string; day: string }[] }>(`/team/${m.id}`); if (m.id === 'you') { void loadMe(); return 'You left the studio.'; } return r?.shoots?.length ? `${m.name} cannot sign in any more. Still booked for ${r.shoots.map((s) => `${s.name}, ${shortDate(s.day)}`).join(' and ')}. Choose someone else on each booking.` : `${m.name} was removed.`; })}>Remove {m.name.split(' ')[0]}</button><button className="btn" onClick={() => setSure('')}>Keep them</button></p></div></div>}</li>; })}</ul>
    {data.invites.length > 0 && <><h3>Invited, not joined yet</h3><ul className="people">{data.invites.map((i) => <li key={i.id}><strong>{i.email}</strong><span>{i.role === 'owner' ? 'Owner' : 'Member'}{Date.parse(i.expires_at) <= Date.now() ? '. This invitation has ended' : `, until ${whenAt(i.expires_at)}`}</span>{owner && <button className="btn small" disabled={busy} onClick={() => void act(async () => { await del(`/invites/${i.id}`); if (link?.email === i.email) setLink(null); return 'Invitation cancelled. Its link no longer works.'; })} aria-label={`Cancel the invitation for ${i.email}`}>Cancel</button>}</li>)}</ul></>}
    {link && <div className="note" role="status"><div><p><strong>Send this link to {link.email} yourself.</strong> It works once, until {whenAt(link.expires_at)}. It is shown only now.</p><p><input readOnly aria-label="Invitation link" value={link.link} onFocus={(e) => e.target.select()} /></p><p className="acts"><button className="btn" onClick={copy}><Copy aria-hidden className="i" />Copy link</button><button className="btn quiet" onClick={() => setLink(null)}><X aria-hidden className="i" />Hide</button></p></div></div>}
    {owner ? <Join made={(l) => { setLink(l); void load(); refresh(); }} again={() => void load()} /> : <p className="hint">An owner of {me.workspace.name} can invite people.</p>}</>;
}
function Person({ m, last, done }: { m: Member; last: boolean; done: () => void }) {
  const p = `s:person:${m.id}:`, f = useSave(p), [name, setName] = useKept(`${p}name`, m.name), [title, setTitle] = useKept(`${p}title`, m.role_title ?? ''), [role, setRole] = useKept<Role>(`${p}role`, m.role), [shoots, setShoots] = useKept(`${p}shoots`, m.shoots);
  return <form ref={f.ref} className="wide" data-form="person" noValidate onSubmit={(e) => { e.preventDefault(); void f.save({ name: name.trim().length < 2 && 'Enter a name.' }, async () => { await patch(`/team/${m.id}`, { name: name.trim(), role_title: title.trim(), shoots, ...(m.signs_in && role !== m.role && { role }) }); return 'Saved.'; }).then((ok) => ok && done()); }}><FormError text={f.errors?.form} />
    <div className="pair"><Field label="Name" error={f.errors?.name}>{(a) => <input {...a} value={name} onChange={(e) => setName(e.target.value)} />}</Field><Field label="What they do">{(a) => <input {...a} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field></div>
    {m.signs_in && !last && <Field label="May do">{(a) => <select {...a} value={role} onChange={(e) => setRole(e.target.value as Role)}><option value="member">Daily work</option><option value="owner">Everything, as an owner</option></select>}</Field>}
    <Tick label="Takes photographs, so bookings can be given to them" checked={shoots} set={setShoots} /><p className="acts"><button className="btn" type="submit" disabled={f.busy}>Save</button></p></form>;
}
/** Somebody who signs in gets a link. Somebody who only photographs is just a name to give bookings to. */
function Join({ made, again }: { again: () => void; made: (l: { email: string; link: string; expires_at: string } | null) => void }) {
  const p = 's:join:', f = useSave(p), x = f.errors, [signs, setSigns] = useKept(`${p}signs`, true), [name, setName] = useKept(`${p}name`, ''), [email, setEmail] = useKept(`${p}email`, ''), [title, setTitle] = useKept(`${p}title`, ''), [role, setRole] = useKept<Role>(`${p}role`, 'member'), [shoots, setShoots] = useKept(`${p}shoots`, true);
  const send = async () => { let out: { email: string; link: string; expires_at: string } | null = null; if (await f.save({ name: name.trim().length < 2 && 'Enter their name.', email: signs && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) && 'Enter their email address.' }, async () => { if (!signs) { await post('/team', { name: name.trim(), role_title: title.trim(), shoots }); return `${name.trim()} was added.`; } out = { email: email.trim(), ...(await post<{ link: string; expires_at: string }>('/invites', { email: email.trim(), role, name: name.trim(), shoots })) }; return 'The invitation is ready. Send the link yourself.'; }, signs ? undefined : `No answer came. Look at the list above first: ${name.trim()} may already be there.`)) made(out); else again(); };
  return <form ref={f.ref} data-form="join" noValidate onSubmit={(e) => { e.preventDefault(); void send(); }}><h3>Add somebody</h3><FormError text={x?.form} />
    <fieldset className="opts"><legend>Will they use this app?</legend><label><input type="radio" name="signs" checked={signs} onChange={() => setSigns(true)} /><span>Yes, invite them</span></label><label><input type="radio" name="signs" checked={!signs} onChange={() => setSigns(false)} /><span>No, they only work with us</span></label></fieldset>
    <div className="pair"><Field label="Their name" error={x?.name}>{(a) => <input {...a} value={name} autoComplete="off" onChange={(e) => setName(e.target.value)} />}</Field>{signs ? <Field label="Their email" error={x?.email}>{(a) => <input {...a} type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field> : <Field label="What they do">{(a) => <input {...a} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>}</div>
    {signs && <Field label="May do" hint="An owner also changes the team, the studio and the allowance.">{(a) => <select {...a} value={role} onChange={(e) => setRole(e.target.value as Role)}><option value="member">Daily work</option><option value="owner">Everything, as an owner</option></select>}</Field>}
    <Tick label="Takes photographs, so bookings can be given to them" checked={shoots} set={setShoots} /><p className="acts"><button className="btn" type="submit" disabled={f.busy}>{signs ? 'Make an invitation link' : 'Add them'}</button></p></form>;
}
function Partners() {
  const { state, run, newKey } = useStore(), f = useForm('s:partner:', () => undefined), ref = useErrorFocus(f.errors), [name, setName] = useKept('s:partner:name', '');
  return <>{state.partners.length > 0 && <ul className="people">{state.partners.map((p) => { const n = state.events.filter((e) => e.referral === p).length; return <li key={p}><strong>{p}</strong><span>{n ? `Sent ${n} ${n === 1 ? 'customer' : 'customers'}` : 'Nobody yet'}</span><button className="btn small" aria-label={`Remove ${p}`} onClick={() => void run({ type: 'removePartner', key: newKey(), name: p })}>Remove</button></li>; })}</ul>}
    <form ref={ref} data-form="partner" noValidate onSubmit={(e) => { e.preventDefault(); if (name.trim()) void f.send({ type: 'addPartner', key: f.key, name: name.trim() }); else f.setErrors({ name: 'Enter a name.' }); }}><FormError text={f.errors?.form} /><Field label="Name" error={f.errors?.name}>{(a) => <input {...a} value={name} autoComplete="off" onChange={(e) => setName(e.target.value)} />}</Field><p className="acts"><button className="btn" type="submit" disabled={f.busy}>Add partner</button></p></form></>;
}
function Numbers() {
  const { state, say } = useStore(), f = useForm('s:num:', () => undefined), ref = useErrorFocus(f.errors), [usual, setUsual] = useKept('s:num:u', () => String(state.capacity.usual)), [most, setMost] = useKept('s:num:m', () => String(state.capacity.most));
  const same = Number(usual) === state.capacity.usual && Number(most) === state.capacity.most;
  return <form ref={ref} data-form="capacity" noValidate onSubmit={(e) => { e.preventDefault(); if (same) { f.setErrors(undefined); say('Nothing was changed.'); } else void f.send({ type: 'capacity', key: f.key, usual: Number(usual || NaN), most: Number(most || NaN) }); }}><FormError text={f.errors?.form} />
    <div className="pair"><Field label="A usual day takes" error={f.errors?.usual} hint="Shoots. A day with this many bookings is full.">{(a) => <input {...a} type="number" min={1} max={9} inputMode="numeric" value={usual} onChange={(e) => setUsual(e.target.value)} />}</Field><Field label="Never more than" error={f.errors?.most} hint="Nobody can go past this while booking.">{(a) => <input {...a} type="number" min={1} max={9} inputMode="numeric" value={most} onChange={(e) => setMost(e.target.value)} />}</Field></div>
    <p className="will"><strong>What happens on a full day:</strong> {Number(most) > Number(usual) ? `the booking form stops and asks who photographs the extra shoot and how it is covered. It asks again for each extra shoot, up to ${most}.` : 'the booking form refuses another booking.'}</p>
    <p className="acts"><button className="btn main" type="submit" disabled={f.busy}>Save numbers</button></p></form>;
}
function Days() {
  const { state, run, newKey, href } = useStore(), f = useForm('s:day', () => undefined), ref = useErrorFocus(f.errors), [day, setDay] = useKept('s:day', ''), [limit, setLimit] = useKept('s:day:n', ''), [why, setWhy] = useKept('s:day:w', ''), list = Object.entries(state.capacity.days).sort();
  const choices = [...Array(state.capacity.most + 1).keys()];
  return <>{list.length > 0 && <ul className="people">{list.map(([d, x]) => <li key={d}><strong><a className="link" href={href('calendar', d)}>{shortDate(d)}</a></strong><span>{x.why}<Places room={roomOn(state, d)} /></span><button className="btn small" aria-label={`Make ${shortDate(d)} a usual day again`} onClick={() => void run({ type: 'day', key: newKey(), day: d, limit: null, why: '' })}>Back to usual</button></li>)}</ul>}
    <form ref={ref} data-form="day" noValidate onSubmit={(e) => { e.preventDefault(); if (limit === '') f.setErrors({ limit: 'Choose how many shoots.' }); else void f.send({ type: 'day', key: f.key, day, limit: Number(limit), why }); }}><FormError text={f.errors?.form} />
      <div className="pair"><Field label="Day" error={f.errors?.day}>{(a) => <input {...a} type="date" min={TODAY} value={day} onChange={(e) => { const d = e.target.value; setDay(d); if (d) { setLimit(String(roomOn(state, d).limit)); setWhy(state.capacity.days[d]?.why ?? ''); } }} />}</Field><Field label="This day takes" error={f.errors?.limit}>{(a) => <select {...a} value={limit} onChange={(e) => setLimit(e.target.value)}><option value="">Choose</option>{choices.map((n) => <option key={n} value={n}>{n === 0 ? 'Nothing, we are closed' : `${n} ${n === 1 ? 'shoot' : 'shoots'}`}</option>)}</select>}</Field></div>
      <Field label="Why" error={f.errors?.why} hint="For example: family holiday, or two teams working">{(a) => <input {...a} type="text" value={why} onChange={(e) => setWhy(e.target.value)} />}</Field>
      <p className="acts"><button className="btn" type="submit" disabled={f.busy}>Save this day</button></p></form></>;
}
function Ending() {
  const { state } = useStore(), f = useForm('s:end:', () => undefined), [text, setText] = useKept('s:end:t', () => state.signOff);
  return <form data-form="ending" noValidate onSubmit={(e) => { e.preventDefault(); void f.send({ type: 'signOff', key: f.key, text }); }}><FormError text={f.errors?.form} /><Field label="Ending" hint="For example: Warmly, and the name of your studio. Drafts you already started do not change.">{(a) => <textarea {...a} rows={2} value={text} onChange={(e) => setText(e.target.value)} />}</Field><p className="acts"><button className="btn" type="submit" disabled={f.busy}>Save ending</button></p></form>;
}
