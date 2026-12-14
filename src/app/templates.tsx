// Message templates: choosing one where a message is written, and the studio's list in Settings.
import { useRef, useState } from 'react';
import { ChevronDown, Copy } from 'lucide-react';
import type { Row } from '../core/rules.ts';
import { USES, WORDS, fill, known, templatesFor, type Template } from '../core/templates.ts';
import { Field, FormError, useErrorFocus } from './forms.tsx';
import { Menu } from './parts.tsx';
import { useMe } from './session.ts';
import { focusOn, useForm, useKept, useStore, type useWrite } from './store.tsx';

const FOR = { any: 'Any message', email: 'Emails', text: 'Texts' } as const;
export function UseTemplate({ row, w }: { row: Row; w: ReturnType<typeof useWrite> }) {
  const { state } = useStore(), me = useMe(), list = templatesFor(state, row), [asked, setAsked] = useState<Template | null>(null); if (!list.length) return null;
  const use = (t: Template) => { const has = known(state, row, me.workspace.name, me.user.name.split(' ')[0]), end = state.signOff.trim(); setAsked(null); w.use(`${fill(t.text, has)}${end && row.event!.channel !== 'public' ? `\n\n${end}` : ''}`, row.event!.channel === 'email' ? fill(t.subject, has) : ''); };
  return <div className="usetpl"><Menu className="left" label={<>Use a template<ChevronDown aria-hidden className="i" /></>}>{list.map((t) => <button key={t.id} type="button" onClick={() => { if (w.typed) { setAsked(t); setTimeout(() => document.getElementById('tplask')?.focus(), 40); } else use(t); }}><span>{t.name}<small>{t.use}</small></span></button>)}</Menu>
    {asked && <div className="asktpl" role="group" aria-labelledby="tplask"><p id="tplask" tabIndex={-1}>Replace what you wrote with “{asked.name}”?</p><p className="acts"><button type="button" className="btn small" onClick={() => use(asked)}>Replace it</button><button type="button" className="btn small" onClick={() => { setAsked(null); w.box.current?.focus(); }}>Keep mine</button></p></div>}</div>;
}
/** Only there when a template has brought a subject, because the prepared words have none. */
export function Subject({ w }: { w: ReturnType<typeof useWrite> }) {
  return w.subject === null ? null : <div className="subject"><Field label="Subject">{(a) => <input {...a} ref={w.subjectBox} value={w.subject!} onChange={(e) => w.setSubject(e.target.value)} />}</Field><button type="button" className="btn" onClick={() => void w.copySubject()}><Copy aria-hidden className="i" />Copy subject</button></div>;
}

export function Templates() {
  const { state, run, newKey } = useStore(), all = [...(state.templates ?? [])].sort((a, b) => USES.indexOf(a.use as 'Other') - USES.indexOf(b.use as 'Other') || a.name.localeCompare(b.name)), [open, setOpen] = useState(''), [sure, setSure] = useState(''), close = () => { setOpen(''); focusOn('#set-messages h2'); };
  return <>{all.length > 0 ? <ul className="people prices">{all.map((t) => <li key={t.id}><strong>{t.name}</strong><span>{t.use}<small>{FOR[t.for]}</small></span><span className="rowacts"><button className="btn small" aria-expanded={open === t.id} aria-label={`Change ${t.name}`} onClick={() => setOpen(open === t.id ? '' : t.id)}>Change</button>{sure === t.id ? <><button className="btn small" aria-label={`Yes, remove ${t.name}`} onClick={async () => { if ((await run({ type: 'templateOff', key: newKey(), id: t.id })).ok) close(); }}>Yes, remove</button><button className="btn small" onClick={() => setSure('')}>Keep it</button></> : <button className="btn small" aria-label={`Remove ${t.name}`} onClick={() => setSure(t.id)}>Remove</button>}</span>
      {open === t.id && <Edit key={t.id} t={t} done={close} />}</li>)}</ul> : <p>There are no templates yet. Write one for a message you send often.</p>}
    {all.length < 50 ? <Edit key="new" done={() => undefined} /> : <p>There are 50 templates. Remove one to add another.</p>}</>;
}
function Edit({ t, done }: { t?: Template; done: () => void }) {
  const k = `s:tpl:${t?.id ?? 'new'}:`, f = useForm(k, done), x = f.errors, ref = useErrorFocus(x), box = useRef<HTMLTextAreaElement>(null);
  const [name, setName] = useKept(`${k}name`, t?.name ?? ''), [kind, setKind] = useKept<Template['for']>(`${k}for`, t?.for ?? 'any'), [use, setUse] = useKept(`${k}use`, t?.use ?? 'Other'), [subject, setSubject] = useKept(`${k}subject`, t?.subject ?? ''), [text, setText] = useKept(`${k}text`, t?.text ?? '');
  /** Puts it where the cursor is, and leaves the cursor behind it. */
  const put = (w: string) => { const b = box.current!, from = b.selectionStart, add = `{${w}}`; setText(text.slice(0, from) + add + text.slice(b.selectionEnd)); setTimeout(() => { b.focus(); b.setSelectionRange(from + add.length, from + add.length); }); };
  return <form ref={ref} className={t ? 'wide' : ''} data-form="template" noValidate onSubmit={(e) => { e.preventDefault(); void f.send({ type: 'template', key: f.key, ...(t && { id: t.id }), name: name.trim(), for: kind, use, subject: kind === 'text' ? '' : subject.trim(), text }); }}>{!t && <h3>Add a template</h3>}<FormError text={x?.form} />
    <Field label="Name" error={x?.name} hint="For example: Balance reminder">{(a) => <input {...a} value={name} maxLength={100} autoComplete="off" onChange={(e) => setName(e.target.value)} />}</Field>
    <div className="pair"><Field label="Used for" error={x?.for}>{(a) => <select {...a} value={kind} onChange={(e) => setKind(e.target.value as 'any')}>{Object.entries(FOR).map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select>}</Field><Field label="When" error={x?.use} hint="Decides which one comes first.">{(a) => <select {...a} value={use} onChange={(e) => setUse(e.target.value)}>{USES.map((u) => <option key={u}>{u}</option>)}</select>}</Field></div>
    {kind !== 'text' && <Field label="Subject" error={x?.subject} hint="Optional, for emails">{(a) => <input {...a} value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} />}</Field>}
    <Field label="Message" error={x?.text} hint="Words in braces are filled in for each customer. What is not known stays open for you to write.">{(a) => <textarea {...a} ref={box} rows={6} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
    <div className="putin" role="group" aria-label="Put into the message" aria-describedby={`${k}money`}>{WORDS.map((w) => <button key={w} type="button" className="btn small" onClick={() => put(w)}>{w}</button>)}</div>
    <p className="hint" id={`${k}money`}>“owed” is everything still open. “due” is the day of the next payment, and “due amount” is what is open for that day.</p>
    <p className="acts"><button className="btn" type="submit" disabled={f.busy}>{f.busy ? 'Saving' : t ? 'Save' : 'Add template'}</button>{t && <button className="btn quiet" type="button" onClick={done}>Cancel</button>}</p></form>;
}
