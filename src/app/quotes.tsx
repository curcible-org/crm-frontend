// The lines of a quote while it is typed, and the quotes that were sent. The app adds them up; it never works out tax.
import { openFirst } from './parts.tsx';
import { useId } from 'react';
import { Copy, Plus, TriangleAlert, X } from 'lucide-react';
import { shortDate, type EventRec } from '../core/model.ts';
import { blankLine, lineOf, quoteText, quotesOf, signed, type Package, type SentQuote, type Typed } from '../core/stage2.ts';
import { useMe } from './session.ts';
import { useStore } from './store.tsx';

export const useCopy = () => { const { say } = useStore(); return async (text: string) => { try { await navigator.clipboard.writeText(text); say('Copied. Nothing is sent yet.'); } catch { say('Copying is blocked here.', true); } }; };

export function Lines({ lines, set, currency, setCurrency, bad, error }: { lines: Typed[]; set: (l: Typed[]) => void; currency: string; setCurrency: (c: 'CAD' | 'USD') => void; bad: number; error?: string }) {
  const { state } = useStore(), id = useId(), offered = (state.packages ?? []).filter((p) => p.active), priced = lines.some((l) => l.amount.trim());
  const change = (i: number, x: Partial<Typed>) => set(lines.map((l, j) => (j === i ? { ...l, ...x } : l)));
  const other = (p: Package) => priced && p.currency !== currency;
  // The first package takes the place of the line that is still empty.
  const add = (p: Package) => { if (other(p)) return; setCurrency(p.currency); set([...lines.filter((l) => l.amount.trim()), lineOf(p)]); };
  return <fieldset className="lines" aria-describedby={error ? id : undefined}><legend>What it is for</legend>
    {offered.length > 0 && lines.length < 20 && <label className="fromlist">Add from the price list<select onKeyDown={openFirst} value="" onChange={(e) => { const p = offered.find((x) => x.id === e.target.value); if (p) add(p); }}><option value="">Choose a package</option>{offered.map((p) => <option key={p.id} value={p.id} disabled={other(p)}>{p.name}, {p.currency} {signed(p.cents)}{other(p) ? ', another currency' : ''}</option>)}</select></label>}
    {lines.map((l, i) => <div key={i} className="line1"><input aria-label={`Line ${i + 1}, what`} placeholder="What" maxLength={200} value={l.text} aria-invalid={error && !l.text.trim() ? true : undefined} onChange={(e) => change(i, { text: e.target.value })} /><input aria-label={`Line ${i + 1}, amount`} placeholder="Amount" inputMode="decimal" value={l.amount} aria-invalid={error && bad === i ? true : undefined} onChange={(e) => change(i, { amount: e.target.value })} /><select aria-label={`Line ${i + 1} is a price or a reduction`} value={l.less ? 'less' : 'add'} onChange={(e) => change(i, { less: e.target.value === 'less' })}><option value="add">Price</option><option value="less">Reduction</option></select>{lines.length > 1 && <button type="button" className="btn icon" aria-label={`Remove line ${i + 1}`} onClick={() => set(lines.filter((_, j) => j !== i))}><X aria-hidden className="i" /></button>}</div>)}
    {lines.length < 20 && <button type="button" className="btn small" onClick={() => set([...lines, blankLine()])}><Plus aria-hidden className="i" />Add a line</button>}
    {error && <p id={id} className="err"><TriangleAlert aria-hidden className="i" />{error}</p>}</fieldset>;
}

/** Every quote that was sent, newest first. None of them can be changed. */
export function Quotes({ event }: { event: EventRec }) {
  const { state } = useStore(), all = quotesOf(state, event), [newest, ...older] = all; if (!newest) return null;
  return <section className="quotes"><h2>{older.length ? 'Quotes' : 'Quote'}</h2><One q={newest} title={event.title} now={older.length > 0} />{older.length > 0 && <details className="plainopen"><summary>{older.length} older {older.length === 1 ? 'quote' : 'quotes'}</summary>{older.map((q) => <One key={q.version} q={q} title={event.title} />)}</details>}</section>;
}
function One({ q, title, now }: { q: SentQuote; title: string; now?: boolean }) {
  const { workspace: w } = useMe(), copy = useCopy(), from = q.package;
  return <article className="sent"><h3>{now === true ? `Quote ${q.version}, the newest` : `Quote ${q.version}`}</h3><p className="hint">Sent {shortDate(q.issued)}, ends {shortDate(q.expires)}{q.by && `, recorded by ${q.by}`}{from && `. From the package ${from}`}</p>
    {q.lines.length > 0 && <table className="sum"><caption className="sr">Lines of quote {q.version}</caption><tbody>{q.lines.map((l, i) => <tr key={i}><th scope="row">{l.text}</th><td>{signed(l.cents)}</td></tr>)}</tbody></table>}
    <p className="total"><span>Total</span><strong>{q.currency} {signed(q.cents)}</strong></p><button className="btn small" onClick={() => void copy(quoteText({ title, studio: w.name, ...q }))} aria-label={`Copy quote ${q.version}`}><Copy aria-hidden className="i" />Copy the quote</button></article>;
}
