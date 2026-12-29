// Settings: the studio, who works in it, how many shoots a day takes, message wording and who must not be contacted.
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, Copy, Plug, Unplug, X } from 'lucide-react';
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
import { Empty, Head, Places, Ready } from '../app/parts.tsx';
import { ZONES, changeWorkspace, loadMe, useMe, whenAt, type Role, type Workspace } from '../app/session.ts';
import { Field, FormError, Tick, useErrorFocus } from '../app/forms.tsx';
import { Activity, Blocked } from './Activity.tsx';
import { Prices } from './Prices.tsx';
import { Checklist } from '../app/after.tsx';
import { Templates } from '../app/templates.tsx';
import { useSave } from '../app/save.ts';
import { Files } from '../app/files.tsx';
import { Website } from '../app/website.tsx';
import { PhoneAlerts } from '../app/alerts.tsx';
import { EmailSettings, Problems } from '../app/mail.tsx';
import { LeadKey, Setup } from '../app/setup.tsx';
import { CalendarLink } from '../app/calendarlink.tsx';
import { useForm, useKept, useStore } from '../app/store.tsx';

/** In the order of the page. */
const GROUPS = [
  ['You and team', [['setup', 'Getting started'], ['you', 'Your account'], ['alerts', 'Phone alerts'], ['team', 'Team']]],
  ['Business', [['studio', 'Business'], ['booking', 'Jobs per day'], ['days', 'Special days'], ['calendar', 'Calendar link']]],
  ['Selling', [['prices', 'Price list'], ['messages', 'Messages'], ['email', 'Email'], ['website', 'Website form'], ['leadkey', 'Lead finder']]],
  ['Customers', [['partners', 'Partners'], ['after', 'After a job'], ['blocked', 'Do not contact']]],
  ['Data', [['problems', 'Problems and costs'], ['activity', 'Activity'], ['files', 'Import and export'], ['connected', 'Connections'], ['delete', 'Delete the business']]],
] as const;
export function Settings() {
  const { state, kept, route, href } = useStore(), owner = useMe().workspace.role === 'owner', may = (id: string) => owner || !['setup', 'leadkey', 'problems', 'activity', 'website', 'files', 'delete'].includes(id), known = (id?: string) => GROUPS.some(([, l]) => l.some(([x]) => x === id)) && may(id!);
  // One section at a time, each with its own address. The others stay in the page, so what was typed or shown once in them is still there.
  // On a wide screen the last one is open at first. On a phone the list comes first.
  const at = known(route.id) ? route.id! : known(kept.get('s:at') as string) ? (kept.get('s:at') as string) : 'you';
  useEffect(() => { if (!known(route.id)) return; kept.set('s:at', route.id); const t = setTimeout(() => { document.querySelector<HTMLElement>(`#set-${route.id} h2`)?.focus({ preventScroll: true }); document.querySelector('main')?.scrollTo(0, 0); }, 60); return () => clearTimeout(t); }, [route.id]);
  // In a low window the list scrolls by itself, so the open section is brought into sight in it.
  useEffect(() => { const nav = document.querySelector<HTMLElement>('.setgrid > nav'), on = nav?.querySelector<HTMLElement>('[aria-current]'); if (!nav || !on) return; const n = nav.getBoundingClientRect(), o = on.getBoundingClientRect(); if (o.bottom > n.bottom) nav.scrollTop += o.bottom - n.bottom + 40; else if (o.top < n.top) nav.scrollTop -= n.top - o.top + 40; }, [at]);
  return <div className={`page settings ${route.id ? 'one' : ''}`}><Head title="Settings" sub={owner ? undefined : 'Only an owner can change the business, team and prices'} />
    <a className="link backset" href={href('settings')}><ArrowLeft aria-hidden className="i" />Settings</a>
    <Ready what="settings"><div className="setgrid"><nav aria-label="Settings sections">{GROUPS.map(([name, list]) => <div key={name} role="group" aria-label={name}><p aria-hidden>{name}</p>{list.filter(([id]) => may(id)).map(([id, label]) => <a key={id} href={href('settings', id)} aria-current={id === at ? 'page' : undefined}>{label}<ChevronRight aria-hidden className="i" /></a>)}</div>)}</nav><div className="sets">
      {owner && <section id="set-setup" hidden={at !== 'setup'}><h2 tabIndex={-1}>Getting started</h2>{at === 'setup' && <Setup />}</section>}
      <section id="set-you" hidden={at !== 'you'}><h2 tabIndex={-1}>Your account</h2><Account button="btn" /><DeleteAccount /></section>
      <section id="set-alerts" hidden={at !== 'alerts'}><h2 tabIndex={-1}>Phone alerts</h2><PhoneAlerts /></section>
      <section id="set-team" hidden={at !== 'team'}><h2 tabIndex={-1}>Team</h2><Team owner={owner} /></section>
      <section id="set-studio" hidden={at !== 'studio'}><h2 tabIndex={-1}>Business</h2><StudioForm owner={owner} /></section>
      <section id="set-booking" hidden={at !== 'booking'}><h2 tabIndex={-1}>Jobs per day</h2>{owner ? <Numbers /> : <p>A usual day takes {state.capacity.usual}, and never more than {state.capacity.most}.</p>}</section>
      <section id="set-days" hidden={at !== 'days'}><h2 tabIndex={-1}>Special days</h2><p>{owner ? 'Close a day, or change how many jobs it takes.' : 'Only an owner can close a day or change how many jobs it takes.'}</p><Days owner={owner} /></section>
      <section id="set-calendar" hidden={at !== 'calendar'}><h2 tabIndex={-1}>Calendar link</h2><CalendarLink /></section>
      <section id="set-prices" hidden={at !== 'prices'}><h2 tabIndex={-1}>Price list</h2><Prices owner={owner} /></section>
      <section id="set-messages" hidden={at !== 'messages'}><h2 tabIndex={-1}>Messages</h2><Templates /><h3 className="endhead">Sign-off</h3><Ending /></section>
      <section id="set-email" hidden={at !== 'email'}><h2 tabIndex={-1}>Email</h2><EmailSettings owner={owner} /></section>
      {owner && <section id="set-website" hidden={at !== 'website'}><h2 tabIndex={-1}>Website form</h2><Website /></section>}
      {owner && <section id="set-leadkey" hidden={at !== 'leadkey'}><h2 tabIndex={-1}>Lead finder</h2><LeadKey /></section>}
      <section id="set-partners" hidden={at !== 'partners'}><h2 tabIndex={-1}>Partners</h2><p>People who send you customers.</p><Partners /></section>
      <section id="set-after" hidden={at !== 'after'}><h2 tabIndex={-1}>After a job</h2><p>Steps for every finished job, and how many days later.</p><Checklist owner={owner} /></section>
      <section id="set-blocked" hidden={at !== 'blocked'}><h2 tabIndex={-1}>Do not contact</h2><Blocked owner={owner} /></section>
      {owner && <section id="set-problems" hidden={at !== 'problems'}><h2 tabIndex={-1}>Problems and costs</h2>{at === 'problems' && <Problems />}</section>}
      {owner && <section id="set-activity" hidden={at !== 'activity'}><h2 tabIndex={-1}>Activity</h2><Activity /></section>}
      {owner && <section id="set-files" hidden={at !== 'files'}><h2 tabIndex={-1}>Import and export</h2><Files /></section>}
      <section id="set-connected" hidden={at !== 'connected'}><h2 tabIndex={-1}>Connections</h2><Connections /></section>
      {owner && <section id="set-delete" hidden={at !== 'delete'}><h2 tabIndex={-1}>Delete the business</h2><DeleteStudio also=", the website form and calendar links too" /></section>}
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
/** What was typed is kept, but only while the saved value is still the one it was typed over: another owner's change is not undone. */
const useDraft = <T,>(key: string, saved: T) => useKept<T>(`${key}:${JSON.stringify(saved)}`, saved);
function StudioForm({ owner }: { owner: boolean }) {
  const { workspace: w } = useMe(), { again } = useStore(), { searches } = useFound(), p = 's:studio:', f = useSave(p), x = f.errors;
  const [name, setName] = useDraft(`${p}name`, w.name), [zone, setZone] = useDraft(`${p}zone`, w.timezone), [country, setCountry] = useDraft<Workspace['country']>(`${p}country`, w.country), [currency, setCurrency] = useDraft<Workspace['currency']>(`${p}currency`, w.currency), [money, setMoney] = useDraft(`${p}money`, String(w.allowance_usd));
  const [kinds, setKinds] = useDraft(`${p}kinds`, (w.services ?? []).map(service).join(', ')), [areas, setAreas] = useDraft(`${p}areas`, (w.service_areas ?? []).map((a): Area => ({ city: a.city, far: shown(a.radius_miles, w.country), was: a.radius_miles }))), [trade, setTrade] = useDraft(`${p}trade`, w.trade ?? 'photographer'), [site, setSite] = useDraft(`${p}site`, w.portfolio_url ?? ''), [prices, setPrices] = useDraft(`${p}prices`, (w.lowest ?? []).map((l) => ({ ...l, amount: formatCents(l.cents) })));
  const codes = [...new Set(kinds.split(',').map((x) => x.trim()).filter(Boolean).map(serviceCode))], places = areas.filter((a) => a.city.trim()), lows = prices.filter((l) => l.amount.trim()).map((l) => ({ currency: l.currency, per: l.per, ...readAmount(l.amount) }));
  if (!owner) return <dl className="plaindl"><div><dt>Name</dt><dd>{w.name}</dd></div><div><dt>Time zone</dt><dd>{w.timezone.replace(/_/g, ' ')}</dd></div><div><dt>Currency</dt><dd>{w.currency}</dd></div><div><dt>Works as</dt><dd>{w.trade ?? 'photographer'}</dd></div>{!!w.services?.length && <div><dt>Offers</dt><dd>{w.services.map(service).join(', ')}</dd></div>}{!!w.service_areas?.length && <div><dt>Works in</dt><dd>{w.service_areas.map((a) => `${a.city}, ${distance(a.radius_miles, w.country)} around`).join('; ')}</dd></div>}{!!w.lowest?.length && <div><dt>Lowest price</dt><dd>{w.lowest.map((l) => `${l.currency} ${formatCents(l.cents)} ${PER[l.per]}`).join(', ')}</dd></div>}<div><dt>Searches, each month</dt><dd>up to US${w.allowance_usd.toFixed(2)}</dd></div></dl>;
  const send = () => f.save({ name: name.trim().length < 2 && 'Enter the name customers know.', trade: !/^\p{L}[\p{L} &'’/-]{1,39}$/u.test(trade.trim()) && 'Enter a few words, such as event planner.', money: !(money.trim() && Number(money) >= 0) && 'Enter an amount, or 0 for no searches.', areas: places.some((a) => !fits(a.far, country)) && `Enter a distance from 1 to ${mostOf(country)} ${unitOf(country)} for each city.`, site: !!site.trim() && !/^https?:\/\/\S+\.\S+/i.test(site.trim()) && 'Start with https://', prices: lows.find((l) => l.error)?.error || (new Set(lows.map((l) => l.currency + l.per)).size < lows.length && 'Keep one price for each currency and way of paying.') }, async () => {
    // Only what was changed here is sent, so two owners do not undo each other's work.
    const all: Partial<Workspace> = { name: name.trim(), trade: trade.trim(), timezone: zone, country, currency, allowance_usd: Number(money), services: codes, service_areas: places.map((a) => ({ city: a.city.trim(), radius_miles: milesFrom(a.far, a.was, country) })), portfolio_url: site.trim() || null, lowest: lows.map((l) => ({ currency: l.currency, per: l.per, cents: l.cents! })) }, changed = Object.fromEntries(Object.entries(all).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(w[k as keyof Workspace] ?? (Array.isArray(v) ? [] : null))));
    if (!Object.keys(changed).length) return 'Nothing was changed.';
    changeWorkspace(await put<Workspace>('/workspace', changed)); again(); void loadSearches(); return 'Business saved.'; });
  // The same distance, in what the other country uses.
  const move = (to: Workspace['country']) => { setAreas(areas.map((a) => { if (!Number(a.far)) return a; const was = milesFrom(a.far, a.was, country); return { ...a, far: shown(was, to), was }; })); setCountry(to); };
  return <form ref={f.ref} data-form="studio" noValidate onSubmit={(e) => { e.preventDefault(); void send(); }}><FormError text={x?.form} />
    <Field label="Name" error={x?.name}>{(a) => <input {...a} value={name} autoComplete="organization" onChange={(e) => setName(e.target.value)} />}</Field>
    <div className="pair"><Field label="Country">{(a) => <select {...a} value={country} onChange={(e) => move(e.target.value as 'CA')}><option value="CA">Canada</option><option value="US">United States</option></select>}</Field><Field label="Usual currency">{(a) => <select {...a} value={currency} onChange={(e) => setCurrency(e.target.value as 'CAD')}><option value="CAD">CAD, Canadian dollars</option><option value="USD">USD, US dollars</option></select>}</Field></div>
    <div className="pair"><Field label="Time zone">{(a) => <select {...a} value={zone} onChange={(e) => setZone(e.target.value)}>{[...new Set([w.timezone, ...ZONES])].map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}</select>}</Field><Field label="Monthly search limit, US$" error={x?.money} hint={costText(w.search_most_usd ?? searches?.search_most_usd, money) || undefined}>{(a) => <input {...a} type="number" min={0} step="0.5" inputMode="decimal" value={money} onChange={(e) => setMoney(e.target.value)} />}</Field></div>
    <Field label="What you are" error={x?.trade} hint="One or two words, such as photographer or event planner. It stands in messages to new leads.">{(a) => <input {...a} value={trade} maxLength={40} onChange={(e) => setTrade(e.target.value)} />}</Field>
    <Field label="What you offer" hint="Separate with commas">{(a) => <input {...a} value={kinds} onChange={(e) => setKinds(e.target.value)} />}</Field>
    <fieldset className="otherdays"><legend>Where you work</legend>{areas.map((a, i) => <p key={i}><input aria-label={`City ${i + 1}`} placeholder="City" value={a.city} onChange={(e) => setAreas(areas.map((y, j) => (j === i ? { ...y, city: e.target.value } : y)))} /><span className="around"><input type="number" min={1} max={mostOf(country)} step="any" inputMode="decimal" aria-label={`Around city ${i + 1}, ${unitOf(country)}`} value={a.far} aria-invalid={x?.areas ? true : undefined} onChange={(e) => setAreas(areas.map((y, j) => (j === i ? { ...y, far: e.target.value } : y)))} />{unitOf(country)} around</span><button type="button" className="btn icon" aria-label={`Remove city ${i + 1}`} onClick={() => setAreas(areas.filter((_, j) => j !== i))}><X aria-hidden className="i" /></button></p>)}<button type="button" className="btn small" onClick={() => setAreas([...areas, { city: '', far: shown(25, country), was: 25 }])}>Add a city</button>{x?.areas && <p className="err">{x.areas}</p>}</fieldset>
    <fieldset className="otherdays"><legend>Lowest price</legend><p className="hint">Leads that pay less are ranked lower.</p>{prices.map((l, i) => { const set = (y: object) => setPrices(prices.map((z, j) => (j === i ? { ...z, ...y } : z))); return <p key={i}><input aria-label={`Lowest price ${i + 1}`} placeholder="Amount" inputMode="decimal" value={l.amount} aria-invalid={x?.prices ? true : undefined} onChange={(e) => set({ amount: e.target.value })} /><select aria-label={`Currency of price ${i + 1}`} value={l.currency} onChange={(e) => set({ currency: e.target.value })}><option>CAD</option><option>USD</option></select><select aria-label={`Price ${i + 1} is for`} value={l.per} onChange={(e) => set({ per: e.target.value })}>{Object.entries(PER).map(([id, t]) => <option key={id} value={id}>{t}</option>)}</select><button type="button" className="btn icon" aria-label={`Remove price ${i + 1}`} onClick={() => setPrices(prices.filter((_, j) => j !== i))}><X aria-hidden className="i" /></button></p>; })}{prices.length < 6 && <button type="button" className="btn small" onClick={() => setPrices([...prices, { currency, per: 'job', cents: 0, amount: '' }])}>Add a price</button>}{x?.prices && <p className="err">{x.prices}</p>}</fieldset>
    <Field label="Your portfolio" error={x?.site}>{(a) => <input {...a} type="url" placeholder="https://" value={site} onChange={(e) => setSite(e.target.value)} />}</Field>
    <p className="acts"><button className="btn main" type="submit" disabled={f.busy}>{f.busy ? 'Saving' : 'Save business'}</button></p></form>;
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
  return <><ul className="people team">{data.members.map((m) => { const n = jobs(m), last = m.role === 'owner' && m.signs_in && owners < 2; return <li key={m.id}><strong>{m.name}{m.id === 'you' && ' (you)'}</strong><span>{[/^(owner|member)$/i.test(m.role_title ?? '') && m.signs_in ? '' : m.role_title, m.signs_in ? (m.role === 'owner' ? 'Owner' : 'Member') : 'Does not sign in', m.shoots ? 'takes jobs' : ''].filter(Boolean).join(', ')}. {n} open {n === 1 ? 'enquiry' : 'enquiries'}</span>
      {owner && <span className="rowacts"><button className="btn small" aria-expanded={open === m.id} onClick={() => { setOpen(open === m.id ? '' : m.id); setSure(''); }} aria-label={`Change ${m.name}`}>Change</button>{!last && <button className="btn small" disabled={busy} onClick={() => setSure(m.id)} aria-label={`Remove ${m.name}`}>Remove</button>}</span>}
      {open === m.id && <Person m={m} last={last} done={() => { setOpen(''); void load(); refresh(); if (m.id === 'you') void loadMe(); }} />}
      {sure === m.id && <div className="note care wide"><div><p><strong>Remove {m.name}?</strong> {m.signs_in && 'They cannot open the business any more. '}Their open enquiries go back to nobody. Jobs they are booked for stay with them until you change each booking.</p><p className="acts"><button className="btn main" disabled={busy} onClick={() => void act(async () => { const r = await del<{ shoots?: { event_id: string; name: string; day: string }[] }>(`/team/${m.id}`); if (m.id === 'you') { void loadMe(); return 'You left the business.'; } return r?.shoots?.length ? `${m.name} cannot sign in any more. Still booked for ${r.shoots.map((s) => `${s.name}, ${shortDate(s.day)}`).join(' and ')}. Choose someone else on each booking.` : `${m.name} was removed.`; })}>Remove {m.name.split(' ')[0]}</button><button className="btn" onClick={() => setSure('')}>Keep them</button></p></div></div>}</li>; })}</ul>
    {data.invites.length > 0 && <><h3>Invited, not joined yet</h3><ul className="people">{data.invites.map((i) => <li key={i.id}><strong>{i.email}</strong><span>{i.role === 'owner' ? 'Owner' : 'Member'}{Date.parse(i.expires_at) <= Date.now() ? '. This invitation has ended' : `, until ${whenAt(i.expires_at)}`}</span>{owner && <button className="btn small" disabled={busy} onClick={() => void act(async () => { await del(`/invites/${i.id}`); if (link?.email === i.email) setLink(null); return 'Invitation cancelled. Its link no longer works.'; })} aria-label={`Cancel the invitation for ${i.email}`}>Cancel</button>}</li>)}</ul></>}
    {link && <div className="note" role="status"><div><p><strong>Send this link to {link.email} yourself.</strong> It works once, until {whenAt(link.expires_at)}. It is shown only now.</p><p><input readOnly aria-label="Invitation link" value={link.link} onFocus={(e) => e.target.select()} /></p><p className="acts"><button className="btn" onClick={copy}><Copy aria-hidden className="i" />Copy link</button><button className="btn quiet" onClick={() => setLink(null)}><X aria-hidden className="i" />Hide</button></p></div></div>}
    {owner ? <Join made={(l) => { setLink(l); void load(); refresh(); }} again={() => void load()} /> : <p className="hint">An owner of {me.workspace.name} can invite people.</p>}</>;
}
function Person({ m, last, done }: { m: Member; last: boolean; done: () => void }) {
  const p = `s:person:${m.id}:`, f = useSave(p), [name, setName] = useDraft(`${p}name`, m.name), [title, setTitle] = useDraft(`${p}title`, m.role_title ?? ''), [role, setRole] = useDraft<Role>(`${p}role`, m.role), [shoots, setShoots] = useDraft(`${p}jobs`, m.shoots);
  return <form ref={f.ref} className="wide" data-form="person" noValidate onSubmit={(e) => { e.preventDefault(); void f.save({ name: name.trim().length < 2 && 'Enter a name.' }, async () => { await patch(`/team/${m.id}`, { name: name.trim(), role_title: title.trim(), shoots, ...(m.signs_in && role !== m.role && { role }) }); return role === 'owner' && m.role !== 'owner' ? `Saved. ${name.trim()} is asked to be an owner when they open the app.` : 'Saved.'; }).then((ok) => ok && done()); }}><FormError text={f.errors?.form} />
    <div className="pair"><Field label="Name" error={f.errors?.name}>{(a) => <input {...a} value={name} onChange={(e) => setName(e.target.value)} />}</Field><Field label="What they do">{(a) => <input {...a} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field></div>
    {m.signs_in && !last && <Field label="May do">{(a) => <select {...a} value={role} onChange={(e) => setRole(e.target.value as Role)}><option value="member">Daily work</option><option value="owner">Everything, as an owner</option></select>}</Field>}
    <Tick label="Takes jobs" checked={shoots} set={setShoots} /><p className="acts"><button className="btn" type="submit" disabled={f.busy}>Save</button></p></form>;
}
/** Somebody who signs in gets a link. Somebody who only photographs is just a name to give bookings to. */
function Join({ made, again }: { again: () => void; made: (l: { email: string; link: string; expires_at: string } | null) => void }) {
  const p = 's:join:', f = useSave(p), x = f.errors, [signs, setSigns] = useKept(`${p}signs`, true), [name, setName] = useKept(`${p}name`, ''), [email, setEmail] = useKept(`${p}email`, ''), [title, setTitle] = useKept(`${p}title`, ''), [role, setRole] = useKept<Role>(`${p}role`, 'member'), [shoots, setShoots] = useKept(`${p}jobs`, true);
  const send = async () => { let out: { email: string; link: string; expires_at: string } | null = null; if (await f.save({ name: name.trim().length < 2 && 'Enter their name.', email: signs && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) && 'Enter their email address.' }, async () => { if (!signs) { await post('/team', { name: name.trim(), role_title: title.trim(), shoots }); return `${name.trim()} was added.`; } out = { email: email.trim(), ...(await post<{ link: string; expires_at: string }>('/invites', { email: email.trim(), role, name: name.trim(), shoots })) }; return 'The invitation is ready. Send the link yourself.'; }, signs ? undefined : `No answer came. Look at the list above first: ${name.trim()} may already be there.`)) made(out); else again(); };
  return <form ref={f.ref} data-form="join" noValidate onSubmit={(e) => { e.preventDefault(); void send(); }}><h3>Add somebody</h3><FormError text={x?.form} />
    <fieldset className="opts"><legend>Will they use this app?</legend><label><input type="radio" name="signs" checked={signs} onChange={() => setSigns(true)} /><span>Yes, invite them</span></label><label><input type="radio" name="signs" checked={!signs} onChange={() => setSigns(false)} /><span>No, they only work with us</span></label></fieldset>
    <div className="pair"><Field label="Their name" error={x?.name}>{(a) => <input {...a} value={name} autoComplete="off" onChange={(e) => setName(e.target.value)} />}</Field>{signs ? <Field label="Their email" error={x?.email}>{(a) => <input {...a} type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field> : <Field label="What they do">{(a) => <input {...a} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>}</div>
    {signs && <Field label="May do" hint="Owners also manage the team and business.">{(a) => <select {...a} value={role} onChange={(e) => setRole(e.target.value as Role)}><option value="member">Daily work</option><option value="owner">Everything, as an owner</option></select>}</Field>}
    <Tick label="Takes jobs" checked={shoots} set={setShoots} /><p className="acts"><button className="btn" type="submit" disabled={f.busy}>{signs ? 'Make an invitation link' : 'Add them'}</button></p></form>;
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
    <div className="pair"><Field label="Usual day" error={f.errors?.usual}>{(a) => <input {...a} type="number" min={1} max={9} inputMode="numeric" value={usual} onChange={(e) => setUsual(e.target.value)} />}</Field><Field label="Maximum" error={f.errors?.most}>{(a) => <input {...a} type="number" min={1} max={9} inputMode="numeric" value={most} onChange={(e) => setMost(e.target.value)} />}</Field></div>
    <p className="acts"><button className="btn main" type="submit" disabled={f.busy}>Save numbers</button></p></form>;
}
function Days({ owner }: { owner: boolean }) {
  const { state, run, newKey, href } = useStore(), f = useForm('s:day', () => undefined), ref = useErrorFocus(f.errors), [day, setDay] = useKept('s:day', ''), [limit, setLimit] = useKept('s:day:n', ''), [why, setWhy] = useKept('s:day:w', ''), list = Object.entries(state.capacity.days).sort();
  const choices = [...Array(state.capacity.most + 1).keys()];
  return <>{list.length > 0 && <ul className="people">{list.map(([d, x]) => <li key={d}><strong><a className="link" href={href('calendar', d)}>{shortDate(d)}</a></strong><span>{x.why}<Places room={roomOn(state, d)} /></span>{owner && <button className="btn small" aria-label={`Make ${shortDate(d)} a usual day again`} onClick={() => void run({ type: 'day', key: newKey(), day: d, limit: null, why: '' })}>Back to usual</button>}</li>)}</ul>}
    {owner && <form ref={ref} data-form="day" noValidate onSubmit={(e) => { e.preventDefault(); if (limit === '') f.setErrors({ limit: 'Choose how many jobs.' }); else void f.send({ type: 'day', key: f.key, day, limit: Number(limit), why }); }}><FormError text={f.errors?.form} />
      <div className="pair"><Field label="Day" error={f.errors?.day}>{(a) => <input {...a} type="date" min={TODAY} value={day} onChange={(e) => { const d = e.target.value; setDay(d); if (d) { setLimit(String(roomOn(state, d).limit)); setWhy(state.capacity.days[d]?.why ?? ''); } }} />}</Field><Field label="This day takes" error={f.errors?.limit}>{(a) => <select {...a} value={limit} onChange={(e) => setLimit(e.target.value)}><option value="">Choose</option>{choices.map((n) => <option key={n} value={n}>{n === 0 ? 'Nothing, we are closed' : `${n} ${n === 1 ? 'shoot' : 'shoots'}`}</option>)}</select>}</Field></div>
      <Field label="Why" error={f.errors?.why}>{(a) => <input {...a} type="text" value={why} onChange={(e) => setWhy(e.target.value)} />}</Field>
      <p className="acts"><button className="btn" type="submit" disabled={f.busy}>Save this day</button></p></form>}</>;
}
function Ending() {
  const { state } = useStore(), f = useForm('s:end:', () => undefined), [text, setText] = useKept('s:end:t', () => state.signOff);
  return <form data-form="ending" noValidate onSubmit={(e) => { e.preventDefault(); void f.send({ type: 'signOff', key: f.key, text }); }}><FormError text={f.errors?.form} /><Field label="Sign-off" hint="Added to new emails and texts.">{(a) => <textarea {...a} rows={2} value={text} onChange={(e) => setText(e.target.value)} />}</Field><p className="acts"><button className="btn" type="submit" disabled={f.busy}>Save sign-off</button></p></form>;
}
