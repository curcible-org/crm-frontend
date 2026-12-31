import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { consequences, publicTextProblems, type Command, type Row } from '../core/rules.ts';
import { NOW, TOMORROW, type Channel } from '../core/model.ts';
import type { AnyCommand, CrmCommand } from '../core/crm.ts';
import { GAP, TEAM, openingFor, t12, type Studio } from '../core/studio.ts';
import { EVERY, SHOWS_FOUND, loadFound, loadLeads, refreshFound, whenSearchEnds } from './found.ts';
import { keptFor, spaceOf, useMe } from './session.ts';
import { Sync, type Same, type Saved } from './sync.ts';
import { contactBasis } from './basis.ts';

export interface Route { page: string; id?: string }
export type Load = 'ready' | 'loading' | 'failed';
export type FormId = 'reply' | 'close' | 'add' | 'book' | 'quote' | 'remind' | 'lose' | 'restrict' | 'change' | 'cancel' | 'details' | 'note' | 'contact' | 'message' | 'take' | 'deferLead' | 'dismissLead' | 'restrictLead' | 'deleteLead' | 'customer' | 'merge' | 'pay' | 'refund' | 'crossOut' | 'plan' | 'steps' | 'erase' | 'eraseRecord';
/** An event by its id, also when it is closed and has no row any more. */
export interface About { id: string; paymentId?: string }
let n = 0;
/** A message about copied words is shown only while the record still stands as it did. */
interface Copy { id: string; basis: string | null }
interface Store {
  state: Studio; run: (c: AnyCommand, inForm?: boolean, sent?: string) => Promise<Saved>; newKey: () => string; kept: Map<string, unknown>;
  message: { text: string; bad: boolean; n: number; undo?: () => void; about?: Copy; /** a job was booked or paid */ won?: boolean; /** where to see it */ go?: string } | null; say: (text: string, bad?: boolean, undo?: () => void, about?: Copy, more?: { won?: boolean; go?: string }) => void; hush: () => void;
  load: Load; offline: boolean; again: () => void; /** the records as the server has them now, or null when that cannot be known */ fresh: () => Promise<Studio | null>; /** which state of the records this page shows */ version: number;
  form: { id: FormId; row?: Row; leadId?: string; contactId?: string; about?: About } | null; open: (id: FormId, row?: Row, leadId?: string, contactId?: string, about?: About) => void; shut: () => void;
  route: Route; go: (page: string, id?: string) => void; href: (page: string, id?: string) => string;
}
const Ctx = createContext<Store>(null!);
export const useStore = () => useContext(Ctx);
/** The name this person gave in this business. The account's own name can still be the start of their email address. */
export const useMyName = () => { const { load } = useStore(), me = useMe(); return ((load === 'ready' && TEAM.find((m) => m.id === 'you')?.full) || me.user.name).trim(); };
/** Without a name until the records are here, so nobody is greeted with the wrong one first. */
export const useHello = () => { const { load } = useStore(), name = useMyName(), hour = +NOW.slice(11, 13); return `${hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'}${load === 'ready' ? `, ${name.split(/\s+/)[0]}` : ''}`; };
/** What a page reads while nothing has arrived yet. */
const EMPTY: Studio = { contacts: [], events: [], tasks: [], sources: [], restrictions: [], jobs: [], history: [], receipts: {}, failNextSave: false, seq: 0, capacity: { usual: 1, most: 2, days: {} }, moreDays: {}, known: {}, looksAfter: {}, strays: [], partners: [], signOff: '', threads: {}, bookings: {}, archive: [] };

/** Give it a key for each person and studio, so that nothing is carried from one to the other. */
export function StoreProvider({ route, children }: { route: Route; children: ReactNode }) {
  const where = spaceOf(useMe()), kept = keptFor(where), [sync] = useState(() => new Sync());
  useSyncExternalStore(sync.subscribe, () => sync.snapshot);
  const [message, setMessage] = useState<Store['message']>(null), [form, setForm] = useState<Store['form']>(null);
  useEffect(() => {
    sync.open(); loadFound();
    const back = () => { if (!document.hidden) { void sync.refresh(); sync.tick(); refreshFound(); } };
    document.addEventListener('visibilitychange', back); addEventListener('online', back); addEventListener('focus', refreshFound);
    return () => { sync.close(); document.removeEventListener('visibilitychange', back); removeEventListener('online', back); removeEventListener('focus', refreshFound); };
  }, [sync]);
  useEffect(() => {
    if (!SHOWS_FOUND.includes(route.page)) return;
    refreshFound(); const t = setInterval(() => { if (!document.hidden) refreshFound(); }, EVERY); return () => clearInterval(t);
  }, [route.page]);
  // Going to another page closes an open form. What was typed is kept for when it is opened again.
  useEffect(() => setForm(null), [route.page, route.id]);
  const say: Store['say'] = (text, bad = false, undo, about, more) => setMessage({ text, bad, undo, about, ...more, n: ++n });
  // A search runs for minutes: whoever went to another page hears when it is over.
  useEffect(() => whenSearchEnds((text, bad) => { if (!location.hash.startsWith('#/finder')) say(text, bad, undefined, undefined, { go: '#/finder' }); }), []);
  const href = (page: string, id?: string) => `#/${page}${id ? `/${encodeURIComponent(id)}` : ''}`;
  const run: Store['run'] = async (c, inForm, sent) => {
    const r = await sync.run(c, sent);
    if (r.ok && c.type.endsWith('Lead')) await loadLeads();
    const back = r.ok && undoes(c); if (r.ok || !inForm) say(t12(r.message), !r.ok, back ? () => void run({ ...back, key: crypto.randomUUID() } as AnyCommand) : undefined, undefined, r.ok && !r.replayed && (c.type === 'book' || c.type === 'pay') ? { won: true } : undefined); else setMessage(null);
    if (r.ok && c.type === 'untakeLead' && route.page === 'record') location.hash = href('record', c.leadId);
    return r;
  };
  return <Ctx value={{
    state: sync.state ?? EMPTY, kept, message: message?.about && sync.state && contactBasis(sync.state, message.about.id) !== message.about.basis ? null : message, say, run, hush: () => setMessage(null), newKey: () => crypto.randomUUID(), load: sync.load, offline: sync.offline, version: sync.version, again: () => { void sync.again(); loadFound(); }, fresh: async () => ((await sync.refresh()) ? sync.state : null),
    form, open: (id, row, leadId, contactId, about) => setForm({ id, row, leadId, contactId, about }), shut: () => setForm(null), route, href, go: (page, id) => { location.hash = href(page, id); },
  }}>{children}</Ctx>;
}
/** useState that remembers its value while the page is open, so closing a form, going back or a failed save never loses what was typed or chosen. */
export function useKept<T>(key: string, initial: T | (() => T)): [T, (v: T) => void] {
  const { kept } = useStore(), [, again] = useState(0);
  if (!kept.has(key)) kept.set(key, initial instanceof Function ? initial() : initial);
  return [kept.get(key) as T, (x) => { kept.set(key, x); again((i) => i + 1); }];
}
export type Errors = Record<string, string> | undefined;
/** One key per form, so a double click or a retry records the action once. Nothing typed is let go before the server has saved it. */
export function useForm(prefix: string, onDone: (subjectId?: string) => void) {
  const { run, kept, newKey } = useStore(), [key] = useKept(`${prefix}:key`, newKey), [errors, setErrors] = useState<Errors>(), [busy, setBusy] = useState(false), going = useRef(false), [matches, setMatches] = useState<Same[] | undefined>(kept.get(`${prefix}found`) as Same[] | undefined);
  const forget = () => { for (const k of [...kept.keys()]) if (k.startsWith(prefix)) kept.delete(k); };
  const send = async (c: AnyCommand, sent?: string, told?: (message: string) => void) => {
    if (going.current) return false;
    going.current = true; setBusy(true);
    const r = await run(c, true, sent);
    going.current = false; setBusy(false); setMatches(r.matches);
    if (!r.ok) { setErrors({ ...(r.errors ?? { form: r.message }) }); return false; }
    told?.(r.message); setErrors(undefined); forget(); onDone(r.subjectId); return true;
  };
  return { key, errors, setErrors, busy, matches, send };
}
/** What takes an action back, for those where that is safe. Everything else asks before it saves. */
const undoes = (c: AnyCommand) => c.type === 'dismissLead' || c.type === 'deferLead' ? { type: 'restoreLead', leadId: c.leadId } : c.type === 'takeLead' ? { type: 'untakeLead', leadId: c.leadId } : c.type === 'removePartner' ? { type: 'addPartner', name: c.name } : c.type === 'packageOff' ? { type: 'packageOff', id: c.id, off: !c.off } : null;
export const focusOn = (selector: string) => setTimeout(() => (document.querySelector<HTMLElement>(`.stage ${selector}`) ?? document.querySelector<HTMLElement>('.stage h1'))?.focus(), 40);

// ---- contacting a customer, as logic only ----
export const BY: Record<Channel, string> = { text: 'Text', email: 'Email', phone: 'Phone', public: 'Public reply' };
export const copyLabel: Record<Channel, string> = { text: 'Copy text', email: 'Copy email', phone: 'Copy number', public: 'Copy reply' };
export const firstOf = (row: Row) => (row.event ? (row.event.contactId ? row.who.split(' ')[0] : 'the author') : 'the post');

// The words somebody is writing belong to the customer, not to one task: they stay when the record changes underneath.
interface Words { text: string; from: string }
const wordsFor = (kept: Map<string, unknown>, s: Studio, row: Row): Words => { const w = kept.get(`${row.id}:words`) as Words | undefined; if (w && w.text !== w.from) return w; const from = openingFor(s, row); return { text: s.drafts?.[row.id]?.text ?? from, from }; };
/** True when someone changed the prepared words and has not recorded them as sent. */
export const hasDraft = (kept: Map<string, unknown>, s: Studio, row: Row) => { const w = wordsFor(kept, s, row); return w.text !== w.from; };

/** Puts the assistant's draft into the reply to this customer, where a person reads it before anything is copied or sent. Gives back what restores the words that were there. */
export function fillWords(kept: Map<string, unknown>, s: Studio, row: Row, text: string) {
  const e = row.event!, step = `${row.id}:${row.task?.id}:step`, now = { [`${row.id}:words`]: { ...wordsFor(kept, s, row), text }, [`${row.id}:tpl`]: text, [`${row.id}:ai`]: true, [`${row.id}:to`]: JSON.stringify([e.channel, e.address, row.who]), [step]: 1 }, was = Object.keys(now).map((k) => [k, kept.get(k)] as const);
  for (const [k, v] of Object.entries(now)) kept.set(k, v);
  return () => { for (const [k, v] of was) if (v === undefined) kept.delete(k); else kept.set(k, v); };
}

export function useWrite(row: Row) {
  const { state, say, kept, fresh, offline } = useStore(), e = row.event!, box = useRef<HTMLTextAreaElement>(null), [, again] = useState(0), subjectBox = useRef<HTMLInputElement>(null), at = (k: string) => `${row.id}:${k}`, put = (k: string, v: unknown) => { if (v === undefined) kept.delete(at(k)); else kept.set(at(k), v); };
  const words = wordsFor(kept, state, row), text = words.text, setText = (t: string) => { bind(); kept.set(at('ai'), !!t.trim() && wayland); kept.set(`${row.id}:words`, { ...words, text: t }); put('keptat', Date.now()); again((i) => i + 1); };
  /** Wayland wrote these words. They stay its draft, also when a person changed some, until they are approved or written anew. */
  const wayland = !!text.trim() && ((kept.get(at('ai')) as boolean | undefined) ?? !!state.drafts?.[row.id]);
  const subject = e.channel === 'email' ? (kept.get(at('subject')) as string | undefined) ?? null : null, setSubject = (t: string) => { bind(); put('subject', t); again((i) => i + 1); };
  // Words somebody typed, or took from a template, are for the person and address shown then. A change never carries them to another one by itself.
  const recipient = JSON.stringify([e.channel, e.address, row.who]), edited = words.text !== words.from || subject !== null, held = edited && kept.has(at('to')) && kept.get(at('to')) !== recipient;
  const bind = () => { if (!edited || !kept.has(at('to'))) kept.set(at('to'), recipient); };
  const keepWords = () => { kept.set(at('to'), recipient); again((i) => i + 1); }, newWords = () => { for (const k of ['words', 'subject', 'tpl', 'ai', 'to']) kept.delete(at(k)); again((i) => i + 1); };
  /** Typed by a person: neither the prepared words nor a template that nobody changed. */
  const drafted = !!text && text === state.drafts?.[row.id]?.text, typed = !!text.trim() && text !== words.from && text !== kept.get(at('tpl')) && !drafted;
  /** Takes the words of a template. What was there can be brought back. */
  const use = (t: string, title: string, told = 'Filled in from the template. Nothing is sent.', ai = false) => {
    const was = ['words', 'subject', 'tpl', 'ai', 'to'].map((k) => [k, kept.get(at(k))] as const), set = (all: readonly (readonly [string, unknown])[]) => { for (const [k, v] of all) put(k, v); again((i) => i + 1); };
    set([['words', { ...words, text: t }], ['subject', title || undefined], ['tpl', t], ['ai', ai], ['to', held ? kept.get(at('to')) : recipient]]); say(told, false, () => { set(was); box.current?.focus(); }); setTimeout(() => box.current?.focus(), 40);
  };
  const copySubject = async () => { const gap = GAP.exec(subject ?? ''); if (gap) { subjectBox.current?.focus(); subjectBox.current?.setSelectionRange(gap.index, gap.index + gap[0].length); say('First write over the part in brackets.', true); } else await copy(subject ?? ''); };
  const problems = e.channel === 'public' ? publicTextProblems(state, text) : [];
  /** The marked gap is still there, or there are no words. Puts the cursor in it. */
  const unready = (what?: string) => {
    if (held) { say('Not yet. These words were written for somebody else or another address. Read them first.', true); return true; }
    const gap = what === undefined ? GAP.exec(text) : null;
    if (gap) { box.current?.focus(); box.current?.setSelectionRange(gap.index, gap.index + gap[0].length); say('First write over the part in brackets.', true); return true; }
    if (what === undefined && subject && GAP.test(subject)) { void copySubject(); return true; }
    if (what === undefined && !text.trim()) { box.current?.focus(); say('Write something first.', true); return true; }
    return false;
  };
  /** Returns false when the words are not ready to leave. */
  const copy = async (what?: string) => {
    if (unready(what)) return false;
    // The record is read again before the words leave, and once more after the clipboard answers, which can take a while.
    const asked = contactBasis(state, row.id), given = what ?? text, part = () => (what === undefined ? (kept.get(`${row.id}:words`) as Words | undefined)?.text : kept.get(at('subject')));
    const stands = async () => { const now = await fresh(); return !!now && !!asked && contactBasis(now, row.id) === asked && (part() ?? given) === given; };
    if (what === undefined) { kept.delete(at('byhand')); kept.delete(at('for')); }
    if (!(await stands())) { say('Nothing was copied. The record or the words changed, or could not be checked. Look again, then press Copy.', true); return false; }
    let hand = false; try { await navigator.clipboard.writeText(given); } catch { hand = true; }
    if (!(await stands())) { say(hand ? 'Nothing was copied. Look again, then press Copy.' : 'This changed while copying, so do not send what was copied. Look again, then copy again.', true); return false; }
    if (what === undefined) { kept.set(at('copied'), given); kept.set(at('for'), asked); if (hand) kept.set(at('byhand'), true); }
    say(hand ? 'Copying is blocked here. Select the words and press Ctrl+C or ⌘C. Nothing is sent yet.' : 'Copied. Nothing is sent yet.', hand, undefined, { id: row.id, basis: asked });
    return true;
  };
  /** Whether what was copied still belongs to the record as it is shown now. */
  const sendable = !offline && kept.has(at('for')) && kept.get(at('for')) === contactBasis(state, row.id);
  const toggle = (ask: string) => setText(text.includes(ask) ? text.replace(` ${ask}`, '').replace(ask, '').trim() : `${text.trimEnd()} ${ask}`);
  const hint = GAP.test(text) ? 'Fill in the part in brackets.' : undefined;
  return { held, keepWords, newWords, sendable, byHand: !!kept.get(`${row.id}:byhand`), subject, setSubject, subjectBox, copySubject, typed, drafted, wayland, use, e, hint, box, text, setText, /** when the changed words were last kept, while they differ from what was prepared */ keptAt: text !== words.from ? (kept.get(at('keptat')) as number | undefined) : undefined, problems, unready, problem: problems.length ? `Take out ${problems.join(' and ')} before you copy. Anyone can read this reply.` : undefined, copy, toggle };
}
/** Answers typed while talking. They wait here until the call or the reply is saved, and are saved with it. */
export const useAnswers = (row: Row) => useKept<Record<string, string>>(`${row.id}:learn`, {});
export function useLog(row: Row, onDone: (id?: string) => void) {
  const { state, kept } = useStore(), e = row.event!, p = `${row.id}:log:`, f = useForm(p, (id) => { for (const k of ['learn', 'words', 'copied', 'subject', 'tpl', 'ai', 'to']) kept.delete(`${row.id}:${k}`); onDone(id); }), answers = useAnswers(row), [learned] = answers;
  // The time is "just now" until somebody changes it, or until it is first sent.
  const [set, setAt] = useKept(`${p}at`, ''), at = set || NOW, [plan, setPlan] = useKept<'on' | 'none'>(`${p}plan`, 'on'), [on, setOn] = useKept(`${p}on`, TOMORROW), [none, setNone] = useKept(`${p}none`, '');
  const command: CrmCommand = { type: 'logContact', learned, key: f.key, eventId: e.id, channel: e.channel, at, confirmed: true, next: plan === 'on' ? { on } : { none } };
  return { answers, at, setAt, plan, setPlan, on, setOn, none, setNone, errors: f.errors, busy: f.busy, will: consequences(state, command as Command), save: () => { setAt(at); return f.send(command, e.channel === 'phone' ? '' : (kept.get(`${row.id}:copied`) as string | undefined) ?? ''); } };
}
