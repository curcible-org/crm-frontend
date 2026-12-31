// Import customers, in steps: choose a file, say what the columns mean, look at the result. Nothing is saved before the last press.
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Ban, Check, TriangleAlert, Upload } from 'lucide-react';
import { MEANINGS, STATES, asRead, people, plan, unfit, wanting, type CheckRow, type Checked, type Choice, type FileRead, type Meaning, type RowState } from '../core/imports.ts';
import { ApiError, del, get, post, said } from '../app/api.ts';
import { LastImport } from '../app/files.tsx';
import { Field, FormError, useErrorFocus } from '../app/forms.tsx';
import { Empty, Head, Pager } from '../app/parts.tsx';
import { useMe } from '../app/session.ts';
import { focusOn, useKept, useStore } from '../app/store.tsx';
import { Bones } from '../app/bones.tsx';

const STEPS = ['Choose a file', 'Say what the columns mean', 'Look at the result'], IMPORT = 'import:', next = () => focusOn('.importing h2');
export function Import() {
  const { href, kept } = useStore(), owner = useMe().workspace.role === 'owner', [file, setFile] = useKept<FileRead | null>(`${IMPORT}file`, null), [step, setStep] = useKept(`${IMPORT}step`, 1), [done, setDone] = useKept<{ added: number; filled: number; skipped: number } | null>(`${IMPORT}done`, null), [ready, setReady] = useState(!!file || !!done), [problem, setProblem] = useState(''), [undone, setUndone] = useState(!!kept.get(`${IMPORT}undone`));
  // A file that was left half way, for example by reloading the page, is still there for a day.
  useEffect(() => { if (owner && !ready) get<{ open: FileRead | null }>('/imports').then((x) => { if (x.open) { setFile(x.open); setStep(2); } }, (e) => setProblem(said(e))).finally(() => setReady(true)); }, []);
  const forget = () => { for (const k of [...kept.keys()]) if (k.startsWith(IMPORT) && k !== 'import:undone') kept.delete(k); };
  const leave = async () => { setProblem(''); try { if (file) await del(`/imports/${file.id}`); } catch (e) { if (!(e instanceof ApiError && e.status === 404)) { setProblem(said(e)); return; } } forget(); setFile(null); setStep(1); setDone(null); setUndone(false); next(); };
  const back = <nav className="queue" aria-label="Back"><a className="link" href={href('settings', 'files')}><ArrowLeft aria-hidden className="i" />Settings</a></nav>;
  if (!owner) return <div className="page">{back}<Head title="Import customers" /><Empty title="Only an owner can import customers" /></div>;
  const gone = () => { forget(); setFile(null); setStep(1); setProblem('This file is no longer here. Choose it again.'); };
  return <div className="page importing">{back}<Head title="Import customers" sub={done ? undefined : 'Nothing is saved before the last step'} />
    {!done && <ol className="count" aria-label="Steps">{STEPS.map((x, i) => <li key={x} aria-current={step === i + 1 ? 'step' : undefined} className={step > i + 1 ? 'did' : ''}><span>{step > i + 1 ? <Check aria-hidden className="i" /> : i + 1}</span>{x}</li>)}</ol>}
    <FormError text={problem} />
    {!ready ? <Bones shape="step" what="the import" /> : done ? <section><h2 tabIndex={-1}>{undone ? 'The import was undone' : `${people(done.added)} added`}</h2>{!undone && <p>{done.filled > 0 && `${people(done.filled)} on file got what was missing. `}{done.skipped > 0 && `${done.skipped} ${done.skipped === 1 ? 'row was' : 'rows were'} left out. `}Nobody was written to, and nothing was put on Today.</p>}<LastImport gone={() => setUndone(true)} /><p className="acts"><a className="btn main" href={href('customers')} onClick={() => { kept.set('c:list', 'none'); kept.set('c:q', ''); kept.set('c:page', 0); forget(); }}>{undone ? 'Go to Customers' : 'See them in Customers'}</a><button className="btn" onClick={() => void leave()}>Import another file</button></p></section>
      : step === 1 || !file ? <Choose done={(f) => { setFile(f); kept.set(`${IMPORT}columns`, f.guess); setProblem(''); setStep(2); next(); }} />
      : step === 2 ? <Columns file={file} gone={gone} leave={() => void leave()} done={() => { setStep(3); next(); }} /> : <Result file={file} gone={gone} leave={() => void leave()} back={() => { setStep(2); next(); }} done={(d) => { setDone(d); next(); }} />}</div>;
}
function Choose({ done }: { done: (f: FileRead) => void }) {
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState(''), input = useRef<HTMLInputElement>(null);
  const read = async (f?: File) => { if (!f || busy) return; const no = unfit(f); if (no) { setProblem(no); return; } setBusy(true); setProblem(''); try { done(await post<FileRead>('/imports', f)); } catch (e) { setProblem(said(e)); } finally { setBusy(false); if (input.current) input.current.value = ''; } };
  return <section><h2 tabIndex={-1}>Choose a file</h2><p>A CSV file with one person on each row and the column names on top. Up to 2,000 rows and 2 MB. In Excel, Numbers or Google Sheets, save or download your list as CSV.</p><FormError text={problem} />
    <p className="acts"><input ref={input} className="sr" type="file" id="importfile" accept=".csv,.tsv,.txt,text/csv" disabled={busy} onChange={(e) => void read(e.target.files?.[0])} /><label className="btn main" htmlFor="importfile"><Upload aria-hidden className="i" />{busy ? 'Reading the file' : 'Choose a file'}</label></p>
    <p className="hint">The file is read only to show you the result. Its rows are removed after the import, or after 24 hours.</p></section>;
}
type Part = { file: FileRead; gone: () => void; leave: () => void };
const left = (e: unknown) => e instanceof ApiError && e.status === 404;
function Columns({ file, done, gone, leave }: Part & { done: () => void }) {
  const { kept } = useStore(), [columns, setColumns] = useKept<Meaning[]>(`${IMPORT}columns`, file.guess), [errors, setErrors] = useState<Record<string, string>>(), [busy, setBusy] = useState(false), ref = useErrorFocus(errors), first = file.sample.slice(0, 5).map((r) => asRead(r, columns));
  const send = async () => { const no = wanting(columns); if (no) { setErrors({ form: no }); return; } setBusy(true); setErrors(undefined); try { const r = await post<Checked>(`/imports/${file.id}/check`, { columns, state: 'new', page: 0 }); kept.set(`${IMPORT}result`, r); done(); } catch (e) { if (left(e)) gone(); else setErrors({ form: said(e) }); } finally { setBusy(false); } };
  return <section><h2 tabIndex={-1}>What do the columns mean?</h2><p>{file.rows.toLocaleString('en-CA')} {file.rows === 1 ? 'row' : 'rows'}. We suggested what we could. A first and a last name can both be “Name”.</p>{file.encoding_note && <p className="note care">{file.encoding_note}</p>}
    <form ref={ref} noValidate onSubmit={(e) => { e.preventDefault(); void send(); }}><FormError text={errors?.form} />
      <div className="cols">{file.columns.map((c, i) => { const eg = file.sample.map((r) => r[i]).find(Boolean); return <Field key={i} label={c || `Column ${i + 1}`} hint={eg ? `For example: ${eg.length > 60 ? `${eg.slice(0, 60)}…` : eg}` : 'Empty in the first rows'}>{(a) => <select {...a} value={columns[i]} onChange={(e) => { setColumns(columns.map((x, k) => (k === i ? (e.target.value as Meaning) : x))); }}>{MEANINGS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>}</Field>; })}</div>
      <section className="asread" aria-label="The first rows, as they will be read"><h3>The first rows, as they will be read</h3><ul className="people">{first.map((r, i) => <li key={i}><strong>{r.name || 'No name'}</strong><span>{r.ways.join(', ') || 'No number or email'}{r.note && <small>{r.note}</small>}{r.blocked && <small>Do not contact: {r.blocked}</small>}</span></li>)}</ul></section>
      <p className="acts"><button className="btn main" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'Comparing' : 'Compare with your customers'}</button><button className="btn" type="button" onClick={leave}>Choose another file</button></p></form></section>;
}
function Result({ file, done, gone, leave, back }: Part & { done: (d: { added: number; filled: number; skipped: number }) => void; back: () => void }) {
  const { again, say, newKey, kept } = useStore(), [columns] = useKept<Meaning[]>(`${IMPORT}columns`, file.guess), [r, setR] = useKept<Checked | null>(`${IMPORT}result`, null), [tab, setTab] = useKept<RowState>(`${IMPORT}tab`, 'new'), [page, setPage] = useKept(`${IMPORT}page`, 0), [known, setKnown] = useKept<'skip' | 'fill'>(`${IMPORT}known`, 'skip'), [choices, setChoices] = useKept<Record<string, Choice>>(`${IMPORT}choices`, {}), [key, setKey] = useKept(`${IMPORT}key`, newKey), [problem, setProblem] = useState(''), [busy, setBusy] = useState(false), going = useRef(false), asked = useRef(0);
  const look = async (state: RowState, n: number) => { const at = ++asked.current; setProblem(''); try { const x = await post<Checked>(`/imports/${file.id}/check`, { columns, state, page: n }); if (at === asked.current) { setR(x); setTab(state); setPage(n); } } catch (e) { if (left(e)) gone(); else setProblem(said(e)); } };
  useEffect(() => { void look(tab, page); }, []);
  if (!r) return problem ? <FormError text={problem} /> : <p role="status">Comparing</p>;
  const p = plan(r.counts, known, choices), empty = p.add + p.fill === 0 && !p.every;
  const choose = (n: number, c: Choice) => { const x = { ...choices }; if (c === known) delete x[n]; else x[n] = c; setChoices(x); };
  const run = async () => {
    if (going.current) return; going.current = true; setBusy(true); setProblem('');
    try { const d = await post<{ added: number; filled: number; skipped: number }>(`/imports/${file.id}/run`, { columns, known, choices, key, checked: r.checked }); kept.delete('import:undone'); again(); say(`${people(d.added)} added.`); done(d); }
    // Somebody changed a customer meanwhile. The choices were made about another result, so a person looks again.
    catch (e) { if (left(e)) gone(); else { if (e instanceof ApiError && e.code === 'changed') { setKey(newKey()); setChoices({}); await look('known', 0); } setProblem(said(e)); } } finally { going.current = false; setBusy(false); }
  };
  return <section><h2 tabIndex={-1}>Look at the result</h2><FormError text={problem} />
    <nav className="tabs" aria-label="Rows">{STATES.map(([id, label]) => <button key={id} aria-pressed={tab === id} onClick={() => void look(id, 0)}>{label}<span className="n">{r.counts[id]}</span></button>)}</nav>
    <p className="hint">{{ new: 'These people are added.', known: 'The same number or email is on file. Nothing on file is ever overwritten.', twice: 'The row above it with the same number or email is used. These rows are left out.', unread: 'These rows are left out. Correct them in your file if you need them, and import that file again.' }[tab]}</p>
    {tab === 'known' && r.counts.known > 0 && <Field label="For everybody already on file">{(a) => <select {...a} value={known} onChange={(e) => { setKnown(e.target.value as 'skip'); setChoices(Object.fromEntries(Object.entries(choices).filter(([, c]) => c === 'add'))); }}><option value="skip">Leave them out</option><option value="fill">Add the numbers and emails that are missing</option></select>}</Field>}
    {r.rows.length ? <ul className="people rows">{r.rows.map((x) => <One key={x.n} x={x} choice={choices[x.n] ?? known} choose={(c) => choose(x.n, c)} />)}</ul> : <p>There are no rows here.</p>}
    {r.pages > 1 && <Pager page={page} pages={r.pages} set={(n) => void look(tab, n)} label="Pages of rows" />}
    <p className="will"><strong>When you import:</strong> {people(p.add)} {p.add === 1 ? 'is' : 'are'} added{p.fill > 0 && `, ${people(p.fill)} on file ${p.fill === 1 ? 'gets' : 'get'} what is missing`}{p.every ? ', people already on file get the numbers and emails they miss, and the rest is left out' : `, ${p.skip} ${p.skip === 1 ? 'row is' : 'rows are'} left out`}. Nobody is written to. You can undo it for 7 days.</p>
    <p className="acts"><button className="btn main" disabled={busy || empty} aria-busy={busy} onClick={() => void run()}>{busy ? 'Importing' : 'Import'}</button><button className="btn" onClick={back}><ArrowLeft aria-hidden className="i" />Change the columns</button><button className="btn quiet" onClick={leave}>Leave this file</button></p></section>;
}
function One({ x, choice, choose }: { x: CheckRow; choice: Choice; choose: (c: Choice) => void }) {
  const one = x.matches.length === 1 ? x.matches[0] : null, can = !!one?.adds.length;
  return <li><strong>{x.name || 'No name'}<small>Row {x.n}</small></strong><span>{x.ways.map((w) => w.address).join(', ') || 'No number or email'}{x.blocked && <small className="late"><Ban aria-hidden className="i" />Do not contact</small>}{x.why && <small>{x.state === 'unread' && <TriangleAlert aria-hidden className="i" />}{x.why}{x.matches.length > 0 && ` ${x.matches.map((m) => m.name).join(', ')}.`}</small>}{one && <small>{can ? `Not on file: ${one.adds.join(', ')}` : 'Nothing is missing.'}</small>}</span>
    {x.state === 'known' && <select aria-label={`What to do with ${x.name}, row ${x.n}`} value={choice === 'fill' && !can ? 'skip' : choice} onChange={(e) => choose(e.target.value as Choice)}><option value="skip">Leave out</option>{can && <option value="fill">Add what is missing</option>}<option value="add">Add as a new person</option></select>}</li>;
}
