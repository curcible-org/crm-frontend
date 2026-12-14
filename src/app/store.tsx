import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { TOMORROW, consequences, publicTextProblems, type Command, type Row } from '../core/rules.ts';
import { NOW, type Channel, type Conditions } from '../core/model.ts';
import { act, makeBusy, type CrmCommand } from '../core/crm.ts';
import { GAP, makeStudio, openingFor, type Studio, type StudioCommand, type StudioResult } from '../core/studio.ts';

export interface Route { page: string; id?: string }
export type Load = 'ready' | 'loading' | 'failed';
export type FormId = 'reply' | 'close' | 'verify' | 'defer' | 'dismiss' | 'add' | 'book' | 'quote' | 'remind' | 'lose' | 'restrict' | 'deposit' | 'change' | 'cancel' | 'details';
let n = 0;
interface Store {
  state: Studio; run: (c: CrmCommand, inForm?: boolean, sent?: string) => StudioResult; newKey: () => string; kept: Map<string, unknown>;
  message: { text: string; bad: boolean; n: number } | null; say: (text: string, bad?: boolean) => void; hush: () => void;
  load: Load; setLoad: (l: Load) => void; reset: (c?: Partial<Conditions> | number) => void; patch: (s: Partial<Studio>, words: string) => void;
  form: { id: FormId; row?: Row } | null; open: (id: FormId, row?: Row) => void; shut: () => void;
  route: Route; go: (page: string, id?: string) => void; href: (page: string, id?: string) => string;
}
const Ctx = createContext<Store>(null!);
export const useStore = () => useContext(Ctx);

export function StoreProvider({ route, children }: { route: Route; children: ReactNode }) {
  const live = useRef<Studio>(null!); live.current ??= makeStudio();
  const [state, setState] = useState(live.current), [message, setMessage] = useState<Store['message']>(null), [load, setLoad] = useState<Load>('ready'), [form, setForm] = useState<Store['form']>(null);
  const kept = useRef(new Map<string, unknown>()).current;
  // Going to another page closes an open form. What was typed is kept for when it is opened again.
  useEffect(() => setForm(null), [route.page, route.id]);
  const say = (text: string, bad = false) => setMessage({ text, bad, n: ++n }), set = (s: Studio) => { live.current = s; setState(s); };
  const href = (page: string, id?: string) => `#/${page}${id ? `/${id}` : ''}`;
  const run: Store['run'] = (c, inForm, sent) => {
    const r = act(live.current, c, sent); set(r.state);
    if (r.replayed && inForm) return r;
    if (r.ok || !inForm) say(r.message, !r.ok); else setMessage(null);
    return r;
  };
  // A practice search takes a moment, so the running state can be seen. If the review restarts meanwhile, the run is gone and nothing happens.
  const running = state.runs.find((r) => r.state === 'running')?.id;
  useEffect(() => { if (!running) return; const t = setTimeout(() => run({ type: 'found', key: `key-${++n}`, runId: running }), 2600); return () => clearTimeout(t); }, [running]);
  return <Ctx value={{
    state, kept, message, say, run, hush: () => setMessage(null), newKey: () => `key-${++n}`, load, setLoad, form, open: (id, row) => setForm({ id, row }), shut: () => setForm(null),
    route, href, go: (page, id) => { location.hash = href(page, id); },
    reset: (c) => { kept.clear(); set(typeof c === 'number' ? makeBusy(c) : makeStudio(c)); setLoad('ready'); setMessage(null); setForm(null); },
    patch: (s, words) => { set({ ...live.current, ...s }); say(words); },
  }}>{children}</Ctx>;
}
/** useState that remembers its value while the page is open, so closing a form, going back or a failed save never loses what was typed or chosen. */
export function useKept<T>(key: string, initial: T | (() => T)): [T, (v: T) => void] {
  const { kept } = useStore(), [, again] = useState(0);
  if (!kept.has(key)) kept.set(key, initial instanceof Function ? initial() : initial);
  return [kept.get(key) as T, (x) => { kept.set(key, x); again((i) => i + 1); }];
}
export type Errors = Record<string, string> | undefined;
/** One key per form, so a double click or a retry records the action once. */
export function useForm(prefix: string, onDone: (subjectId?: string) => void) {
  const { run, kept, newKey } = useStore(), [key] = useKept(`${prefix}:key`, newKey), [errors, setErrors] = useState<Errors>();
  const forget = () => { for (const k of [...kept.keys()]) if (k.startsWith(prefix)) kept.delete(k); };
  return { key, errors, setErrors, send: (c: CrmCommand, sent?: string) => { const r = run(c, true, sent); if (!r.ok) { setErrors({ ...r.errors }); return false; } setErrors(undefined); forget(); onDone(r.subjectId); return true; } };
}
export const focusOn = (selector: string) => setTimeout(() => (document.querySelector<HTMLElement>(`.stage ${selector}`) ?? document.querySelector<HTMLElement>('.stage h1'))?.focus(), 40);

// ---- contacting a customer, as logic only ----
export const BY: Record<Channel, string> = { text: 'Text', email: 'Email', phone: 'Phone', public: 'Public reply' };
export const copyLabel: Record<Channel, string> = { text: 'Copy text', email: 'Copy email', phone: 'Copy number', public: 'Copy reply' };
export const firstOf = (row: Row) => (row.event ? (row.event.contactId ? row.who.split(' ')[0] : 'the author') : 'the post');

const draftKey = (row: Row) => `${row.id}:${row.task?.id}:`;
/** True when someone changed the prepared words and has not recorded them as sent. */
export const hasDraft = (kept: Map<string, unknown>, s: Studio, row: Row) => { const d = kept.get(`${draftKey(row)}draft`); return typeof d === 'string' && d !== openingFor(s, row); };

export function useWrite(row: Row) {
  const { state, say } = useStore(), e = row.event!, box = useRef<HTMLTextAreaElement>(null), key = draftKey(row);
  const [text, setText] = useKept(`${key}draft`, () => openingFor(state, row)), [, setCopied] = useKept(`${key}copied`, false);
  const problems = e.channel === 'public' ? publicTextProblems(state, text) : [];
  /** Returns false when the marked gap is still there, and puts the cursor in it. */
  const copy = async (what?: string) => {
    const gap = what === undefined ? GAP.exec(text) : null;
    if (gap) { box.current?.focus(); box.current?.setSelectionRange(gap.index, gap.index + gap[0].length); say('First write over the part in brackets.', true); return false; }
    if (what === undefined && !text.trim()) { box.current?.focus(); say('Write something first.', true); return false; }
    setCopied(true);
    try { await navigator.clipboard.writeText(what ?? text); say('Copied. Nothing is sent yet.'); } catch { box.current?.select(); say('Copying is blocked here. Select the words and press Ctrl+C. Nothing is sent yet.'); }
    return true;
  };
  const toggle = (ask: string) => setText(text.includes(ask) ? text.replace(` ${ask}`, '').replace(ask, '').trim() : `${text.trimEnd()} ${ask}`);
  const hint = GAP.test(text) ? 'Write over the part in brackets. Everything else is yours to change.' : 'Written from the record. Change anything you like.';
  return { e, hint, box, text, setText, problems, problem: problems.length ? `Take out ${problems.join(' and ')} before you copy. Anyone can read this reply.` : undefined, copy, toggle };
}
/** Answers typed while talking. They wait here until the call or the reply is saved, and are saved with it. */
export const useAnswers = (row: Row) => useKept<Record<string, string>>(`${row.id}:learn`, {});
export function useLog(row: Row, onDone: (id?: string) => void) {
  const { state, kept } = useStore(), e = row.event!, p = `${row.id}:log:`, f = useForm(p, (id) => { kept.delete(`${row.id}:learn`); onDone(id); }), answers = useAnswers(row), [learned] = answers;
  const [at, setAt] = useKept(`${p}at`, NOW), [plan, setPlan] = useKept<'on' | 'none'>(`${p}plan`, 'on'), [on, setOn] = useKept(`${p}on`, TOMORROW), [none, setNone] = useKept(`${p}none`, '');
  const make = (): StudioCommand => ({ type: 'logContact', learned, key: f.key, eventId: e.id, channel: e.channel, at, confirmed: true, next: plan === 'on' ? { on } : { none } });
  const draft = kept.get(`${draftKey(row)}draft`) as string | undefined, copied = kept.get(`${draftKey(row)}copied`);
  return { answers, at, setAt, plan, setPlan, on, setOn, none, setNone, errors: f.errors, will: consequences(state, make() as Command), save: () => f.send(make(), e.channel !== 'phone' && copied ? draft : '') };
}
