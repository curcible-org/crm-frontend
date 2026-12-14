// Files in and out, in Settings. Only an owner sees this, and every download is in Activity.
import { useEffect, useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { shortDate } from '../core/model.ts';
import { people, type FileRead, type Last, type Undone } from '../core/imports.ts';
import { get, post, said, save } from './api.ts';
import { whenAt } from './session.ts';
import { focusOn, useKept, useStore } from './store.tsx';

const OUT = [['customers', 'Customers', 'Names, numbers, emails and notes, and who must not be contacted'], ['shoots', 'Shoots', 'Every enquiry and booking, also closed ones, with the amounts'], ['payments', 'Payments', 'Every payment and refund, also those that were crossed out'], ['blocked', 'Do not contact', 'Every blocked number and email, also those without a customer, with the reason'], ['leads', 'Found leads', 'What your searches found']] as const;
export const getFile = (what: string) => (what === 'leads' ? save('/leads/export.csv', 'leads.csv') : save(`/export/${what}`, `${what === 'blocked' ? 'do-not-contact' : what}.csv`, 'POST'));
export function Files() {
  const { say, href } = useStore(), [busy, setBusy] = useState(''), going = useRef(false);
  const take = async (what: string, name: string) => { if (going.current) return; going.current = true; setBusy(what); try { await getFile(what); say(`${name} downloaded.`); } catch (e) { say(said(e), true); } finally { going.current = false; setBusy(''); } };
  return <><h3>Download</h3><p>Each file opens in a spreadsheet. It holds private details, so keep it somewhere safe.</p>
    <ul className="people files">{OUT.map(([id, name, about]) => <li key={id}><strong>{name}</strong><span>{about}</span><button className="btn small" aria-label={`Download ${name.toLowerCase()}`} disabled={!!busy} onClick={() => void take(id, name)}><Download aria-hidden className="i" />{busy === id ? 'Preparing' : 'Download'}</button></li>)}</ul>
    <h3>Import customers</h3><p>Bring in a list from a spreadsheet or another app. You see the result before anything is saved.</p><LastImport /><p className="acts"><a className="btn" href={href('import')}><Upload aria-hidden className="i" />Import customers</a></p></>;
}
/** The last import, and the way back for 7 days. */
export function LastImport({ gone }: { gone?: () => void }) {
  const { say, again, href } = useStore(), [last, setLast] = useState<Last | null>(null), [sure, setSure] = useState(false), [busy, setBusy] = useState(false), [undone, setUndone] = useKept<Undone | null>('import:undone', null), going = useRef(false);
  useEffect(() => { let on = true; get<{ open: FileRead | null; last: Last | null }>('/imports').then((x) => on && setLast(x.last), () => undefined); return () => { on = false; }; }, []);
  const undo = async () => { if (!last || going.current) return; going.current = true; setBusy(true); try { const r = await post<Undone>(`/imports/${last.id}/undo`, { key: last.id }); setUndone(r); setLast(null); setSure(false); again(); gone?.(); say(`${people(r.removed)} removed again.`); focusOn('.undone strong'); } catch (e) { say(said(e), true); } finally { going.current = false; setBusy(false); } };
  if (undone && !last) return <div className="note undone"><div><p><strong tabIndex={-1}>The import was undone. {people(undone.removed)} removed.</strong></p>{undone.kept.length > 0 && <><p>{undone.kept.length === 1 ? 'This person stays, because they are' : 'These people stay, because they are'} in use:</p><ul>{undone.kept.map((k) => <li key={k.id}><a className="link" href={href('customers', k.id)}>{k.name}</a>. {k.why}.</li>)}</ul></>}<p><button className="link" onClick={() => setUndone(null)}>Hide</button></p></div></div>;
  if (!last) return null;
  return <div className="note lastone"><div><p>{people(last.added)} added{last.filled > 0 && `, ${people(last.filled)} completed`}, by {last.by} on {whenAt(last.at)}.</p>
    {sure ? <><p><strong tabIndex={-1}>Undo this import?</strong> It removes the people it added, except those who have an event or were changed since. Numbers and emails it added to others go too. Blocks stay.</p><p className="acts"><button className="btn main" disabled={busy} onClick={() => void undo()}>{busy ? 'One moment' : 'Undo the import'}</button><button className="btn" onClick={() => { setSure(false); focusOn('.lastone button'); }}>Keep it</button></p></> : <p><button className="link" onClick={() => { setSure(true); focusOn('.lastone strong'); }}>Undo this import</button> Possible until {shortDate(last.until)}.</p>}</div></div>;
}
