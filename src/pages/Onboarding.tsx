// The first thing a new owner sees: a talk with Wayland that sets the business up. It opens once; after that they land on Today.
import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, CircleAlert } from 'lucide-react';
import { post, said } from '../app/api.ts';
import { Mark } from '../app/parts.tsx';
import { changeWorkspace, signOut, spaceOf, useMe, type Workspace } from '../app/session.ts';

interface Line { role: 'user' | 'assistant'; text: string; read?: string }
interface Answer { reply: string; setup: { website?: string | null }; options: string[]; done: boolean; search: boolean; read: { pages: number } | null }
// Only decides what the waiting line says. The server decides what is read.
const SITE = /(?:https?:\/\/|www\.)?(?:[a-z0-9-]+\.)+[a-z]{2,}/i;

export function Onboarding() {
  const me = useMe(), name = me.workspace.name, key = `setup:${spaceOf(me)}`;
  // A reload in the middle carries on where it was.
  const [kept] = useState(() => { try { return JSON.parse(sessionStorage.getItem(key) ?? 'null'); } catch { return null; } });
  const [lines, setLines] = useState<Line[]>(kept?.lines ?? [{ role: 'assistant', text: `Hi ${me.user.name.split(' ')[0]}, I’m Wayland. I’ll set up ${name} with you, which takes about a minute. Do you have a website? Paste its address and I’ll read it, or tell me in a sentence what you do.` }]);
  const [setup, setSetup] = useState<Answer['setup']>(kept?.setup ?? {}), [options, setOptions] = useState<string[]>(kept?.options ?? ['I don’t have a website']), [end, setEnd] = useState<'' | 'search' | 'open'>(kept?.end ?? '');
  const [text, setText] = useState(''), [busy, setBusy] = useState(''), [problem, setProblem] = useState(''), log = useRef<HTMLDivElement>(null);
  useEffect(() => { sessionStorage.setItem(key, JSON.stringify({ lines, setup, options, end })); log.current!.scrollTop = log.current!.scrollHeight; }, [lines, busy, problem]);
  useEffect(() => { document.title = `Set up ${name}`; }, [name]);
  const send = async (t: string) => {
    t = t.trim(); if (busy || !t) return;
    const all: Line[] = [...lines, { role: 'user', text: t }], site = !setup.website && SITE.exec(t)?.[0];
    setLines(all); setText(''); setProblem(''); setBusy(site ? `Reading ${site}` : 'Wayland is thinking');
    try {
      const a = await post<Answer>('/onboarding', { messages: all.slice(-40).map((l) => ({ role: l.role, text: l.text })), setup }), n = a.read?.pages;
      setLines([...all, { role: 'assistant', text: a.reply, read: n ? `Read ${n} ${n === 1 ? 'page' : 'pages'} of your website` : undefined }]);
      setSetup(a.setup); setOptions(a.options); setEnd(a.done ? (a.search ? 'search' : 'open') : '');
    } catch (e) { setLines(lines); setText(t); setProblem(said(e)); } // what they wrote goes back into the box
    setBusy('');
  };
  /** Saves what is known so far, also when they skip, and opens the app. */
  const finish = async (to: string) => {
    if (busy) return; setBusy('Opening your workspace'); setProblem('');
    try { const w = await post<Workspace>('/onboarding/finish', { setup }); sessionStorage.removeItem(key); location.hash = to; changeWorkspace(w); } catch (e) { setProblem(said(e)); setBusy(''); }
  };
  return <main className="onb">
    <header><span className="face"><Mark /></span><div><h1>Wayland</h1><p>Setting up {name}</p></div><button className="btn quiet small" disabled={!!busy} onClick={() => void finish('#/today')}>Skip setup</button></header>
    <div className="chatlog" ref={log} role="log" aria-label="Conversation" tabIndex={0}>
      {lines.map((l, i) => l.role === 'user' ? <p key={i} className="me">{l.text}</p> : <div key={i} className="bot">{l.read && <p className="readnote"><Check aria-hidden className="i" />{l.read}</p>}<p>{l.text}</p></div>)}
      {busy && <p className="dots" role="status"><i /><i /><i /><span>{busy}</span></p>}
      {problem && <p className="problem" role="alert"><CircleAlert aria-hidden className="i" />{problem}</p>}
    </div>
    <div className="onbfoot">
      {end ? <p className="acts">{end === 'search' ? <><button className="btn main" disabled={!!busy} onClick={() => void finish('#/finder')}>Yes, find customers</button><button className="btn" disabled={!!busy} onClick={() => void finish('#/today')}>Later</button></> : <button className="btn main" disabled={!!busy} onClick={() => void finish('#/today')}>Open Wayland</button>}</p>
        : !busy && options.length > 0 && <div className="nexts">{options.map((o) => <button key={o} onClick={() => void send(o)}>{o}</button>)}</div>}
      <form className="chatbox" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
        <textarea autoFocus={matchMedia('(min-width: 761px)').matches} aria-label="Message" rows={1} maxLength={2000} placeholder={end ? 'Or tell me what to change' : 'Message Wayland'} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(text); } }} />
        <button aria-label="Send" title="Send" disabled={!!busy || !text.trim()}><ArrowUp aria-hidden className="i" /></button>
      </form>
      <small>You can change all of this later in Settings. <button className="link" onClick={() => void signOut()}>Sign out</button></small>
    </div>
  </main>;
}
