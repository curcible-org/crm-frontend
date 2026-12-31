// Settings: the studio, who works in it, how many shoots a day takes, message wording and who must not be contacted.
import { Unread } from '../app/trouble.tsx';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ChevronRight, Copy, Mail, Megaphone, Plug, Shield, ShieldCheck, Sparkles, Store, Unplug, Users, Wrench, X } from 'lucide-react';
import { TODAY, shortDate } from '../core/model.ts';
import { roomOn } from '../core/capacity.ts';
import { formatCents, readAmount } from '../core/money.ts';
import { leadsFor, type Member } from '../core/studio.ts';
import { del, get, patch, post, put, said } from '../app/api.ts';
import { loadSearches } from '../app/found.ts';
import { distance, fits, milesFrom, mostOf, shown, unitOf } from '../app/distance.ts';
import { service, serviceCode } from '../app/leadchat.ts';
import { Account } from '../app/Account.tsx';
import { DeleteAccount, DeleteStudio } from './Gate.tsx';
import { Head, Hold, Places, Ready, Press } from '../app/parts.tsx';
import { ZONES, changeWorkspace, loadMe, useAgent, useMe, whenAt, type Role, type Workspace } from '../app/session.ts';
import { KnowsFields, Rows, knownRows } from '../app/knows.tsx';
import { knownOf, tooMuch, typedOf } from '../core/setup.ts';
import { Field, FormError, Tick, useErrorFocus } from '../app/forms.tsx';
import { Activity, Blocked } from './Activity.tsx';
import { Prices } from './Prices.tsx';
import { Checklist } from '../app/after.tsx';
import { Templates } from '../app/templates.tsx';
import { useSave } from '../app/save.ts';
import { Files } from '../app/files.tsx';
import { Alerts, Website } from '../app/website.tsx';
import { PhoneAlerts } from '../app/alerts.tsx';
import { NoticeChoices } from '../app/bell.tsx';
import { Alone, Businesses, EmailSettings, Problems } from '../app/mail.tsx';
import { LeadKey, Setup, SetupLine } from '../app/setup.tsx';
import { useForm, useKept, useStore } from '../app/store.tsx';
import { Bones } from '../app/bones.tsx';
import { Plan } from '../app/left.tsx';
import { Theme } from '../app/theme.tsx';

/** Six places, and a seventh for who runs the service. Each is one page with its sections under one another; a section's own address opens its place with that section in sight. */
const GROUPS = [
  ['business', 'Your business', 'Details, prices, days', ['setup', 'studio', 'prices', 'booking', 'days'], Store],
  ['wayland', 'Wayland', 'What it knows, plan, switches', ['knows', 'plan', 'alone', 'problems'], Sparkles],
  ['messages', 'Messages', 'Email, wording, after a job', ['email', 'messages', 'after'], Mail],
  ['customers', 'Getting customers', 'Website form, partners', ['website', 'partners'], Megaphone],
  ['team', 'You and your team', 'Account, look, notifications', ['you', 'look', 'alerts', 'team'], Users],
  ['data', 'Data and privacy', 'Import, export, delete', ['blocked', 'files', 'delete'], Shield],
  ['service', 'Behind the scenes', 'Only you see this', ['businesses', 'connected', 'activity', 'staffalerts', 'leadkey'], Wrench],
] as const;
/** One headed group in a place's card: a name, one line about it, and its own form or list. */
const Sect = ({ id, on, title, sub, children }: { id: string; on: boolean; title: string; sub?: string; children: ReactNode }) => <section id={`set-${id}`} hidden={!on}><div className="sethead"><h2 tabIndex={-1}>{title}</h2>{sub && <small>{sub}</small>}</div><div className="setin">{children}</div></section>;
/** The place a place's or a section's address opens, if there is one. */
const placeOf = (id?: string) => GROUPS.find(([place, , , list]) => place === id || (list as readonly string[]).includes(id!))?.[0];
export function Settings() {
  const { state, kept, route, href, go } = useStore(), me = useMe(), owner = me.workspace.role === 'owner', service = !!me.operator && owner, agent = useAgent(), may = (id: string) => (placeOf(id) === 'service' ? service : owner || !['setup', 'problems', 'website', 'files', 'delete'].includes(id)), known = (id?: string) => !!placeOf(id) && may(id!);
  // One place at a time. On a wide screen the last one is open at first. On a phone the list comes first.
  const at = placeOf(known(route.id) ? route.id : known(kept.get('s:at') as string) ? (kept.get('s:at') as string) : undefined) ?? 'business';
  useEffect(() => { if (!known(route.id)) return; kept.set('s:at', route.id); const t = setTimeout(() => { const h = document.querySelector<HTMLElement>(`#set-${route.id} h2`); (h ?? document.querySelector<HTMLElement>(`#set-${route.id}`) ?? document.querySelector<HTMLElement>('.setcard > section:not([hidden]) h2'))?.focus({ preventScroll: true }); const to = h ?? document.querySelector<HTMLElement>(`#set-${route.id}`); if (to) to.scrollIntoView(); else document.querySelector('main')?.scrollTo(0, 0); }, 60); return () => clearTimeout(t); }, [route.id]);
  useEffect(() => { if (route.id === 'calendar') go('calendar'); }, [route.id]); // the link for a phone's calendar is on the Calendar page now
  const place = GROUPS.find((g) => g[0] === at)!;
  return <div className={`page settings ${route.id ? 'one' : ''}`}><Head title="Settings" />
    {route.id !== 'setup' && <SetupLine />}
    <Ready what="settings" shape="settings"><div className="setg">
      <nav className="card setlist" aria-label="Settings">{GROUPS.filter(([id]) => id !== 'service' || service).map(([id, name, sub, , I]) => <a key={id} className="setnav" href={href('settings', id)} aria-current={id === at ? 'page' : undefined}><span className="prepic"><I aria-hidden className="i" /></span><span><strong>{name}</strong><small>{sub}</small></span><ChevronRight aria-hidden className="i" /></a>)}</nav>
      <div className="setbody">
        <a className="btn small quiet backset" href={href('settings')}><ArrowLeft aria-hidden className="i" />Settings</a>
        {at === 'wayland' && <p className="note shield"><ShieldCheck aria-hidden className="i" /><span>Wayland never sends a first answer, a quote or a message to a found lead by itself. You read and approve each one.</span></p>}
        <div className="card setcard" role="group" aria-label={place[1]}>
          {owner && route.id === 'setup' && <Sect id="setup" on title="Getting started" sub="What is left before the first customer"><Setup /></Sect>}
          <Sect id="studio" on={at === 'business'} title="Business details" sub="What customers and Wayland know about you"><StudioForm owner={owner} /></Sect>
          <Sect id="prices" on={at === 'business'} title="Price list" sub="Wayland uses these in quotes and never invents a price"><Prices owner={owner} /></Sect>
          <Sect id="booking" on={at === 'business'} title="Working days" sub="Jobs per day and special days, in one place">{owner ? <Numbers /> : <p>A usual day takes {state.capacity.usual}, and never more than {state.capacity.most}.</p>}
            <div id="set-days" tabIndex={-1}><h3>Days off and special days</h3><p>{owner ? 'Close a day, or change how many jobs it takes.' : 'Only an owner can close a day or change how many jobs it takes.'}</p><Days owner={owner} /></div></Sect>
          <Sect id="knows" on={at === 'wayland'} title="What Wayland knows" sub="It works from this and your business details when it searches, writes and answers"><Knows owner={owner} agent={agent} /></Sect>
          {agent && <Sect id="plan" on={at === 'wayland'} title="Your plan" sub="Searches and the assistant share the credits">{at === 'wayland' && <Plan />}</Sect>}
          <Sect id="alone" on={at === 'wayland'} title="What Wayland does alone" sub={owner ? 'Every switch can be turned off at any time' : 'Only an owner can change these'}>{at === 'wayland' && <Alone owner={owner} />}</Sect>
          {owner && <Sect id="problems" on={at === 'wayland'} title="Needs your attention" sub="Things that stopped working and that you can put right">{at === 'wayland' && <Problems />}</Sect>}
          <Sect id="email" on={at === 'messages'} title="Email" sub="The mailbox Wayland reads and you send from"><EmailSettings owner={owner} /></Sect>
          <Sect id="messages" on={at === 'messages'} title="Wording" sub="The messages you send often, and how you sign them"><Templates /><h3 className="endhead">Sign-off</h3><Ending /></Sect>
          <Sect id="after" on={at === 'messages'} title="After a job" sub="Steps for every finished job, and how many days later"><Checklist owner={owner} /></Sect>
          {owner && <Sect id="website" on={at === 'customers'} title="Website form" sub="Enquiries from your website land in the Inbox"><Website /></Sect>}
          <Sect id="partners" on={at === 'customers'} title="Partners" sub="People who send you customers"><Partners /></Sect>
          <Sect id="you" on={at === 'team'} title="Your account"><Account button="btn" look={false} /><DeleteAccount /></Sect>
          <Sect id="look" on={at === 'team'} title="How it looks" sub="Kept on this device. Auto follows the device"><Theme pictures /></Sect>
          <Sect id="alerts" on={at === 'team'} title="Notifications and calendar" sub="For you only"><NoticeChoices /><h3>On this phone or computer</h3><PhoneAlerts /><div className="setrow"><span><strong>Your calendar</strong><small>Connect your own calendar, or share this one, on the Calendar page</small></span><a className="btn small" href={href('calendar')}>Open Calendar</a></div></Sect>
          <Sect id="team" on={at === 'team'} title="Team" sub="Who can sign in, and what they may do"><Team owner={owner} /></Sect>
          <Sect id="blocked" on={at === 'data'} title="Do not contact" sub="People who asked not to be written to. Wayland never drafts for them"><Blocked owner={owner} /></Sect>
          {owner && <Sect id="files" on={at === 'data'} title="Import and export"><Files /></Sect>}
          {owner && <Sect id="delete" on={at === 'data'} title="Delete the business" sub="Removes everything, the website form and calendar links too"><DeleteStudio also=", the website form and calendar links too" /></Sect>}
          {service && at === 'service' && <><Sect id="businesses" on title="All businesses" sub="What each one has a problem with, and what it costs this month"><Businesses /></Sect>
            <Sect id="connected" on title="Connections" sub="The outside services that searches and the assistant use"><Connections /></Sect>
            <Sect id="activity" on title="Activity" sub="Who did what in this business, Wayland included"><Activity /></Sect>
            <Sect id="staffalerts" on title="Staff alerts" sub="Alerts about website enquiries that did not go out"><Alerts /></Sect>
            <Sect id="leadkey" on title="Lead finder key" sub="Lets another lead tool add leads to this business"><LeadKey /></Sect></>}
        </div>
        <p className="setfoot">Only an owner can change the business, the team and the prices. Everybody can change their own account and notifications.</p>
      </div>
    </div></Ready>
  </div>;
}
interface Connection { name: string; connected: boolean; /** missing from an older server */ paid?: boolean }
function Connections() {
  const [list, setList] = useState<Connection[] | null>(null), [failed, setFailed] = useState(false), load = () => { setFailed(false); get<Connection[]>('/connections').then(setList, () => setFailed(true)); };
  useEffect(load, []);
  if (!list) return failed ? <Unread again={load} /> : <Bones shape="few" what="the connections" />;
  return <ul className="people">{list.map((c) => <li key={c.name}><strong>{c.connected ? <Plug aria-hidden className="i" /> : <Unplug aria-hidden className="i" />}{c.name}</strong>{c.paid !== undefined && <span>{c.paid ? 'Paid, uses credits' : 'Free'}</span>}<span>{c.connected ? 'Connected' : 'Not connected'}</span></li>)}</ul>;
}
interface Area { city: string; far: string; /** the miles it stands for, until another number is typed */ was?: number }
const PER = { job: 'a job', day: 'a day', hour: 'an hour' } as const;
/** What was typed is kept, but only while the saved value is still the one it was typed over: another owner's change is not undone. */
const useDraft = <T,>(key: string, saved: T) => useKept<T>(`${key}:${JSON.stringify(saved)}`, saved);
function StudioForm({ owner }: { owner: boolean }) {
  const { workspace: w } = useMe(), { again } = useStore(), p = 's:studio:', f = useSave(p), x = f.errors;
  const [name, setName] = useDraft(`${p}name`, w.name), [zone, setZone] = useDraft(`${p}zone`, w.timezone), [country, setCountry] = useDraft<Workspace['country']>(`${p}country`, w.country), [currency, setCurrency] = useDraft<Workspace['currency']>(`${p}currency`, w.currency);
  const [kinds, setKinds] = useDraft(`${p}kinds`, (w.services ?? []).map(service).join(', ')), [areas, setAreas] = useDraft(`${p}areas`, (w.service_areas ?? []).map((a): Area => ({ city: a.city, far: shown(a.radius_miles, w.country), was: a.radius_miles }))), [trade, setTrade] = useDraft(`${p}trade`, w.trade ?? 'photographer'), [site, setSite] = useDraft(`${p}site`, w.portfolio_url ?? ''), [prices, setPrices] = useDraft(`${p}prices`, (w.lowest ?? []).map((l) => ({ ...l, amount: formatCents(l.cents) })));
  const codes = [...new Set(kinds.split(',').map((x) => x.trim()).filter(Boolean).map(serviceCode))], places = areas.filter((a) => a.city.trim()), lows = prices.filter((l) => l.amount.trim()).map((l) => ({ currency: l.currency, per: l.per, ...readAmount(l.amount) }));
  if (!owner) return <dl className="plaindl"><div><dt>Name</dt><dd>{w.name}</dd></div><div><dt>Time zone</dt><dd>{w.timezone.replace(/_/g, ' ')}</dd></div><div><dt>Currency</dt><dd>{w.currency}</dd></div><div><dt>Works as</dt><dd>{w.trade ?? 'photographer'}</dd></div>{!!w.services?.length && <div><dt>Offers</dt><dd>{w.services.map(service).join(', ')}</dd></div>}{!!w.service_areas?.length && <div><dt>Works in</dt><dd>{w.service_areas.map((a) => `${a.city}, ${distance(a.radius_miles, w.country)} around`).join('; ')}</dd></div>}{!!w.lowest?.length && <div><dt>Lowest price</dt><dd>{w.lowest.map((l) => `${l.currency} ${formatCents(l.cents)} ${PER[l.per]}`).join(', ')}</dd></div>}</dl>;
  const send = () => f.save({ name: name.trim().length < 2 && 'Enter the name customers know.', trade: !/^\p{L}[\p{L} &'’/-]{1,39}$/u.test(trade.trim()) && 'Enter a few words, such as event planner.', areas: places.some((a) => !fits(a.far, country)) && `Enter a distance from 1 to ${mostOf(country)} ${unitOf(country)} for each city.`, site: !!site.trim() && !/^https?:\/\/\S+\.\S+/i.test(site.trim()) && 'Start with https://', prices: lows.find((l) => l.error)?.error || (new Set(lows.map((l) => l.currency + l.per)).size < lows.length && 'Keep one price for each currency and way of paying.') }, async () => {
    // Only what was changed here is sent, so two owners do not undo each other's work.
    const all: Partial<Workspace> = { name: name.trim(), trade: trade.trim(), timezone: zone, country, currency, services: codes, service_areas: places.map((a) => ({ city: a.city.trim(), radius_miles: milesFrom(a.far, a.was, country) })), portfolio_url: site.trim() || null, lowest: lows.map((l) => ({ currency: l.currency, per: l.per, cents: l.cents! })) }, changed = Object.fromEntries(Object.entries(all).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(w[k as keyof Workspace] ?? (Array.isArray(v) ? [] : null))));
    if (!Object.keys(changed).length) return 'Nothing was changed.';
    changeWorkspace(await put<Workspace>('/workspace', changed)); again(); void loadSearches(); return 'Business saved.'; });
  // The same distance, in what the other country uses.
  const move = (to: Workspace['country']) => { setAreas(areas.map((a) => { if (!Number(a.far)) return a; const was = milesFrom(a.far, a.was, country); return { ...a, far: shown(was, to), was }; })); setCountry(to); };
  return <form ref={f.ref} data-form="studio" noValidate onSubmit={(e) => { e.preventDefault(); void send(); }}><FormError text={x?.form} />
    <Field label="Name" error={x?.name}>{(a) => <input {...a} value={name} autoComplete="organization" onChange={(e) => setName(e.target.value)} />}</Field>
    <div className="pair"><Field label="Country">{(a) => <select {...a} value={country} onChange={(e) => move(e.target.value as 'CA')}><option value="CA">Canada</option><option value="US">United States</option></select>}</Field><Field label="Usual currency">{(a) => <select {...a} value={currency} onChange={(e) => setCurrency(e.target.value as 'CAD')}><option value="CAD">CAD, Canadian dollars</option><option value="USD">USD, US dollars</option></select>}</Field></div>
    <div className="pair"><Field label="Time zone">{(a) => <select {...a} value={zone} onChange={(e) => setZone(e.target.value)}>{[...new Set([w.timezone, ...ZONES])].map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}</select>}</Field></div>
    <Field label="What you are" error={x?.trade} hint="One or two words, such as photographer or event planner. It stands in messages to new leads.">{(a) => <input {...a} value={trade} maxLength={40} onChange={(e) => setTrade(e.target.value)} />}</Field>
    <Field label="What you offer" hint="Separate with commas">{(a) => <input {...a} value={kinds} onChange={(e) => setKinds(e.target.value)} />}</Field>
    <fieldset className="otherdays"><legend>Where you work</legend>{areas.map((a, i) => <p key={i}><input aria-label={`City ${i + 1}`} placeholder="City" value={a.city} onChange={(e) => setAreas(areas.map((y, j) => (j === i ? { ...y, city: e.target.value } : y)))} /><span className="around"><input type="number" min={1} max={mostOf(country)} step="any" inputMode="decimal" aria-label={`Around city ${i + 1}, ${unitOf(country)}`} value={a.far} aria-invalid={x?.areas ? true : undefined} onChange={(e) => setAreas(areas.map((y, j) => (j === i ? { ...y, far: e.target.value } : y)))} />{unitOf(country)} around</span><button type="button" className="btn icon" aria-label={`Remove city ${i + 1}`} onClick={() => setAreas(areas.filter((_, j) => j !== i))}><X aria-hidden className="i" /></button></p>)}<button type="button" className="btn small" onClick={() => setAreas([...areas, { city: '', far: shown(25, country), was: 25 }])}>Add a city</button>{x?.areas && <p className="err">{x.areas}</p>}</fieldset>
    <fieldset className="otherdays"><legend>Lowest price</legend><p className="hint">Leads that pay less are ranked lower.</p>{prices.map((l, i) => { const set = (y: object) => setPrices(prices.map((z, j) => (j === i ? { ...z, ...y } : z))); return <p key={i}><input aria-label={`Lowest price ${i + 1}`} placeholder="Amount" inputMode="decimal" value={l.amount} aria-invalid={x?.prices ? true : undefined} onChange={(e) => set({ amount: e.target.value })} /><select aria-label={`Currency of price ${i + 1}`} value={l.currency} onChange={(e) => set({ currency: e.target.value })}><option>CAD</option><option>USD</option></select><select aria-label={`Price ${i + 1} is for`} value={l.per} onChange={(e) => set({ per: e.target.value })}>{Object.entries(PER).map(([id, t]) => <option key={id} value={id}>{t}</option>)}</select><button type="button" className="btn icon" aria-label={`Remove price ${i + 1}`} onClick={() => setPrices(prices.filter((_, j) => j !== i))}><X aria-hidden className="i" /></button></p>; })}{prices.length < 6 && <button type="button" className="btn small" onClick={() => setPrices([...prices, { currency, per: 'job', cents: 0, amount: '' }])}>Add a price</button>}{x?.prices && <p className="err">{x.prices}</p>}</fieldset>
    <Field label="Your portfolio" error={x?.site}>{(a) => <input {...a} type="url" placeholder="https://" value={site} onChange={(e) => setSite(e.target.value)} />}</Field>
    <p className="acts"><button className="btn main" type="submit" disabled={f.busy} aria-busy={f.busy}>{f.busy ? 'Saving' : 'Save business'}</button></p></form>;
}
interface Invitation { id: string; email: string; role: Role; expires_at: string }
function Team({ owner }: { owner: boolean }) {
  const { state, say, again: refresh } = useStore(), me = useMe(), [data, setData] = useState<{ members: Member[]; invites: Invitation[] } | null>(null), [failed, setFailed] = useState(false), [open, setOpen] = useState(''), [sure, setSure] = useState(''), [busy, setBusy] = useState(false), [link, setLink] = useState<{ email: string; link: string; expires_at: string; emailed?: boolean } | null>(null);
  const load = async () => { try { setData(await get('/team')); setFailed(false); } catch { setFailed(true); } };
  useEffect(() => { void load(); }, []);
  const going = useRef(false), act = async (f: () => Promise<string>) => { if (going.current) return; going.current = true; setBusy(true); try { say(await f()); setSure(''); await load(); refresh(); } catch (e) { say(said(e), true); } finally { going.current = false; setBusy(false); } };
  if (!data) return failed ? <Unread text="The team could not be read. Nothing was changed." again={() => void load()} /> : <Bones shape="few" what="the team" />;
  const owners = data.members.filter((m) => m.role === 'owner' && m.signs_in).length, jobs = (m: Member) => leadsFor(state).filter((l) => l.row?.event && l.stage !== 'Booked' && l.row.event.owner && (state.looksAfter[l.id] ?? 'you') === m.id).length;
  const copy = async () => { try { await navigator.clipboard.writeText(link!.link); say('Copied. Send it yourself.'); } catch { say('Copying is blocked here. Select the link and copy it.', true); } };
  return <><ul className="people team">{data.members.map((m) => { const n = jobs(m), last = m.role === 'owner' && m.signs_in && owners < 2; return <li key={m.id}><strong>{m.name}{m.id === 'you' && ' (you)'}</strong><span>{[/^(owner|member)$/i.test(m.role_title ?? '') && m.signs_in ? '' : m.role_title, m.signs_in ? (m.role === 'owner' ? 'Owner' : 'Member') : 'Does not sign in', m.shoots ? 'takes jobs' : ''].filter(Boolean).join(', ')}. {n} open {n === 1 ? 'enquiry' : 'enquiries'}</span>
      {owner && <span className="rowacts"><button className="btn small" aria-expanded={open === m.id} onClick={() => { setOpen(open === m.id ? '' : m.id); setSure(''); }} aria-label={`Change ${m.name}`}>Change</button>{!last && <button className="btn small" disabled={busy} onClick={() => setSure(m.id)} aria-label={`Remove ${m.name}`}>Remove</button>}</span>}
      {open === m.id && <Person m={m} last={last} done={() => { setOpen(''); void load(); refresh(); if (m.id === 'you') void loadMe(); }} />}
      {sure === m.id && <div className="note care wide"><div><p><strong>Remove {m.name}?</strong> {m.signs_in && 'They cannot open the business any more. '}Their open enquiries go back to nobody. Jobs they are booked for stay with them until you change each booking.</p><p className="acts"><Hold to={`remove ${m.name.split(' ')[0]}`} disabled={busy} go={() => act(async () => { const r = await del<{ shoots?: { event_id: string; name: string; day: string }[] }>(`/team/${m.id}`); if (m.id === 'you') { void loadMe(); return 'You left the business.'; } return r?.shoots?.length ? `${m.name} cannot sign in any more. Still booked for ${r.shoots.map((s) => `${s.name}, ${shortDate(s.day)}`).join(' and ')}. Choose someone else on each booking.` : `${m.name} was removed.`; })} /><button className="btn" onClick={() => setSure('')}>Keep them</button></p></div></div>}</li>; })}</ul>
    {data.invites.length > 0 && <><h3>Invited, not joined yet</h3><ul className="people">{data.invites.map((i) => <li key={i.id}><strong>{i.email}</strong><span>{i.role === 'owner' ? 'Owner' : 'Member'}{Date.parse(i.expires_at) <= Date.now() ? '. This invitation has ended' : `, until ${whenAt(i.expires_at)}`}</span>{owner && <button className="btn small" disabled={busy} onClick={() => void act(async () => { await del(`/invites/${i.id}`); if (link?.email === i.email) setLink(null); return 'Invitation cancelled. Its link no longer works.'; })} aria-label={`Cancel the invitation for ${i.email}`}>Cancel</button>}</li>)}</ul></>}
    {link && <div className="note" role="status"><div><p><strong>{link.emailed ? `We are emailing this link to ${link.email}.` : `Send this link to ${link.email} yourself.`}</strong> It works once, until {whenAt(link.expires_at)}. It is shown only now.</p><p><input readOnly aria-label="Invitation link" value={link.link} onFocus={(e) => e.target.select()} /></p><p className="acts"><button className="btn" onClick={copy}><Copy aria-hidden className="i" />Copy link</button><button className="btn quiet" onClick={() => setLink(null)}><X aria-hidden className="i" />Hide</button></p></div></div>}
    {owner ? <Join made={(l) => { setLink(l); void load(); refresh(); }} again={() => void load()} /> : <p className="hint">An owner of {me.workspace.name} can invite people.</p>}</>;
}
function Person({ m, last, done }: { m: Member; last: boolean; done: () => void }) {
  const p = `s:person:${m.id}:`, f = useSave(p), [name, setName] = useDraft(`${p}name`, m.name), [title, setTitle] = useDraft(`${p}title`, m.role_title ?? ''), [role, setRole] = useDraft<Role>(`${p}role`, m.role), [shoots, setShoots] = useDraft(`${p}jobs`, m.shoots);
  return <form ref={f.ref} className="wide" data-form="person" noValidate onSubmit={(e) => { e.preventDefault(); void f.save({ name: name.trim().length < 2 && 'Enter a name.' }, async () => { await patch(`/team/${m.id}`, { name: name.trim(), role_title: title.trim(), shoots, ...(m.signs_in && role !== m.role && { role }) }); return role === 'owner' && m.role !== 'owner' ? `Saved. ${name.trim()} is asked to be an owner when they open the app.` : 'Saved.'; }).then((ok) => ok && done()); }}><FormError text={f.errors?.form} />
    <div className="pair"><Field label="Name" error={f.errors?.name}>{(a) => <input {...a} value={name} onChange={(e) => setName(e.target.value)} />}</Field><Field label="What they do">{(a) => <input {...a} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field></div>
    {m.signs_in && !last && <Field label="May do">{(a) => <select {...a} value={role} onChange={(e) => setRole(e.target.value as Role)}><option value="member">Daily work</option><option value="owner">Everything, as an owner</option></select>}</Field>}
    <Tick label="Takes jobs" checked={shoots} set={setShoots} /><p className="acts"><button className="btn" type="submit" disabled={f.busy} aria-busy={f.busy}>Save</button></p></form>;
}
/** Somebody who signs in gets a link. Somebody who only photographs is just a name to give bookings to. */
function Join({ made, again }: { again: () => void; made: (l: { email: string; link: string; expires_at: string; emailed?: boolean } | null) => void }) {
  const p = 's:join:', f = useSave(p), x = f.errors, [signs, setSigns] = useKept(`${p}signs`, true), [name, setName] = useKept(`${p}name`, ''), [email, setEmail] = useKept(`${p}email`, ''), [title, setTitle] = useKept(`${p}title`, ''), [role, setRole] = useKept<Role>(`${p}role`, 'member'), [shoots, setShoots] = useKept(`${p}jobs`, true);
  const send = async () => { let out: { email: string; link: string; expires_at: string; emailed?: boolean } | null = null; if (await f.save({ name: name.trim().length < 2 && 'Enter their name.', email: signs && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) && 'Enter their email address.' }, async () => { if (!signs) { await post('/team', { name: name.trim(), role_title: title.trim(), shoots }); return `${name.trim()} was added.`; } out = { email: email.trim(), ...(await post<{ link: string; expires_at: string; emailed?: boolean }>('/invites', { email: email.trim(), role, name: name.trim(), shoots })) }; return out.emailed ? 'The invitation is on its way by email.' : 'The invitation is ready. Send the link yourself.'; }, signs ? undefined : `No answer came. Look at the list above first: ${name.trim()} may already be there.`)) made(out); else again(); };
  return <form ref={f.ref} data-form="join" noValidate onSubmit={(e) => { e.preventDefault(); void send(); }}><h3>Add somebody</h3><FormError text={x?.form} />
    <fieldset className="opts"><legend>Will they use this app?</legend><label><input type="radio" name="signs" checked={signs} onChange={() => setSigns(true)} /><span>Yes, invite them</span></label><label><input type="radio" name="signs" checked={!signs} onChange={() => setSigns(false)} /><span>No, they only work with us</span></label></fieldset>
    <div className="pair"><Field label="Their name" error={x?.name}>{(a) => <input {...a} value={name} autoComplete="off" onChange={(e) => setName(e.target.value)} />}</Field>{signs ? <Field label="Their email" error={x?.email}>{(a) => <input {...a} type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field> : <Field label="What they do">{(a) => <input {...a} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>}</div>
    {signs && <Field label="May do" hint="Owners also manage the team and business.">{(a) => <select {...a} value={role} onChange={(e) => setRole(e.target.value as Role)}><option value="member">Daily work</option><option value="owner">Everything, as an owner</option></select>}</Field>}
    <Tick label="Takes jobs" checked={shoots} set={setShoots} /><p className="acts"><button className="btn" type="submit" disabled={f.busy} aria-busy={f.busy}>{signs ? 'Make an invitation link' : 'Add them'}</button></p></form>;
}
function Partners() {
  const { state, run, newKey } = useStore(), f = useForm('s:partner:', () => undefined), ref = useErrorFocus(f.errors), [name, setName] = useKept('s:partner:name', '');
  return <>{state.partners.length > 0 && <ul className="people">{state.partners.map((p) => { const n = state.events.filter((e) => e.referral === p).length; return <li key={p}><strong>{p}</strong><span>{n ? `Sent ${n} ${n === 1 ? 'customer' : 'customers'}` : 'Nobody yet'}</span><Press className="btn small" aria-label={`Remove ${p}`} go={() => run({ type: 'removePartner', key: newKey(), name: p })}>Remove</Press></li>; })}</ul>}
    <form ref={ref} data-form="partner" noValidate onSubmit={(e) => { e.preventDefault(); if (name.trim()) void f.send({ type: 'addPartner', key: f.key, name: name.trim() }); else f.setErrors({ name: 'Enter a name.' }); }}><FormError text={f.errors?.form} /><Field label="Name" error={f.errors?.name}>{(a) => <input {...a} value={name} autoComplete="off" onChange={(e) => setName(e.target.value)} />}</Field><p className="acts"><button className="btn" type="submit" disabled={f.busy} aria-busy={f.busy}>Add partner</button></p></form></>;
}
function Numbers() {
  const { state, say } = useStore(), f = useForm('s:num:', () => undefined), ref = useErrorFocus(f.errors), [usual, setUsual] = useKept('s:num:u', () => String(state.capacity.usual)), [most, setMost] = useKept('s:num:m', () => String(state.capacity.most));
  const same = Number(usual) === state.capacity.usual && Number(most) === state.capacity.most;
  return <form ref={ref} data-form="capacity" noValidate onSubmit={(e) => { e.preventDefault(); if (same) { f.setErrors(undefined); say('Nothing was changed.'); } else void f.send({ type: 'capacity', key: f.key, usual: Number(usual || NaN), most: Number(most || NaN) }); }}><FormError text={f.errors?.form} />
    <div className="pair"><Field label="Usual day" error={f.errors?.usual}>{(a) => <input {...a} type="number" min={1} max={9} inputMode="numeric" value={usual} onChange={(e) => setUsual(e.target.value)} />}</Field><Field label="Maximum" error={f.errors?.most}>{(a) => <input {...a} type="number" min={1} max={9} inputMode="numeric" value={most} onChange={(e) => setMost(e.target.value)} />}</Field></div>
    <p className="acts"><button className="btn main" type="submit" disabled={f.busy} aria-busy={f.busy}>Save numbers</button></p></form>;
}
function Days({ owner }: { owner: boolean }) {
  const { state, run, newKey, href } = useStore(), f = useForm('s:day', () => undefined), ref = useErrorFocus(f.errors), [day, setDay] = useKept('s:day', ''), [limit, setLimit] = useKept('s:day:n', ''), [why, setWhy] = useKept('s:day:w', ''), list = Object.entries(state.capacity.days).sort();
  const choices = [...Array(state.capacity.most + 1).keys()];
  return <>{list.length > 0 && <ul className="people">{list.map(([d, x]) => <li key={d}><strong><a className="link" href={href('calendar', d)}>{shortDate(d)}</a></strong><span>{x.why}<Places room={roomOn(state, d)} /></span>{owner && <Press className="btn small" aria-label={`Make ${shortDate(d)} a usual day again`} go={() => run({ type: 'day', key: newKey(), day: d, limit: null, why: '' })}>Back to usual</Press>}</li>)}</ul>}
    {owner && <form ref={ref} data-form="day" noValidate onSubmit={(e) => { e.preventDefault(); if (limit === '') f.setErrors({ limit: 'Choose how many jobs.' }); else void f.send({ type: 'day', key: f.key, day, limit: Number(limit), why }); }}><FormError text={f.errors?.form} />
      <div className="pair"><Field label="Day" error={f.errors?.day}>{(a) => <input {...a} type="date" min={TODAY} value={day} onChange={(e) => { const d = e.target.value; setDay(d); if (d) { setLimit(String(roomOn(state, d).limit)); setWhy(state.capacity.days[d]?.why ?? ''); } }} />}</Field><Field label="This day takes" error={f.errors?.limit}>{(a) => <select {...a} value={limit} onChange={(e) => setLimit(e.target.value)}><option value="">Choose</option>{choices.map((n) => <option key={n} value={n}>{n === 0 ? 'Nothing, we are closed' : `${n} ${n === 1 ? 'shoot' : 'shoots'}`}</option>)}</select>}</Field></div>
      <Field label="Why" error={f.errors?.why}>{(a) => <input {...a} type="text" value={why} onChange={(e) => setWhy(e.target.value)} />}</Field>
      <p className="acts"><button className="btn" type="submit" disabled={f.busy} aria-busy={f.busy}>Save this day</button></p></form>}</>;
}
function Knows({ owner, agent }: { owner: boolean; agent: boolean }) {
  const { workspace: w } = useMe(), p = 's:knows:', f = useSave(p), [value, put_] = useKept(`${p}v`, () => typedOf({ ...w.profile, target_clients: w.target_clients }));
  if (!owner) return <Rows rows={knownRows({ ...w.profile, target_clients: w.target_clients }, 'target_clients')} />;
  return <form ref={f.ref} data-form="knows" noValidate onSubmit={(e) => { e.preventDefault(); void f.save(tooMuch(value), async () => { changeWorkspace(await put<Workspace>('/profile', knownOf(value))); void loadSearches(); return 'Saved. Wayland works from this now.'; }); }}><FormError text={f.errors?.form} />
    <KnowsFields value={value} put={put_} errors={f.errors} />
    <p className="acts"><button className="btn main" type="submit" disabled={f.busy} aria-busy={f.busy}>Save</button>{agent && <a className="btn" href="#/onboarding">Talk it through with Wayland</a>}</p></form>;
}
function Ending() {
  const { state } = useStore(), f = useForm('s:end:', () => undefined), [text, setText] = useKept('s:end:t', () => state.signOff);
  return <form data-form="ending" noValidate onSubmit={(e) => { e.preventDefault(); void f.send({ type: 'signOff', key: f.key, text }); }}><FormError text={f.errors?.form} /><Field label="Sign-off" hint="Added to new emails and texts.">{(a) => <textarea {...a} rows={2} value={text} onChange={(e) => setText(e.target.value)} />}</Field><p className="acts"><button className="btn" type="submit" disabled={f.busy} aria-busy={f.busy}>Save sign-off</button></p></form>;
}
