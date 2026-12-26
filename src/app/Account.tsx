import { useState } from 'react';
import { openFirst } from './parts.tsx';
import { LogOut, Moon, Sun } from 'lucide-react';
import { said } from './api.ts';
import { signOut, switchTo, useMe } from './session.ts';
import { useStore } from './store.tsx';

/** Who is signed in, and the way to another studio or out. */
export function Account({ button = 'finder1' }: { button?: string }) {
  const me = useMe(), { say } = useStore(), [busy, setBusy] = useState(false);
  const to = async (f: () => Promise<void>) => { setBusy(true); try { await f(); } catch (e) { say(said(e), true); setBusy(false); } };
  const [dark, setDark] = useState(document.documentElement.dataset.theme === 'dark');
  const flip = () => { const to = dark ? 'light' : 'dark'; localStorage.setItem('theme', to); document.documentElement.dataset.theme = to; setDark(!dark); };
  return <div className="account"><p><span className="avatar" aria-hidden>{me.user.name.trim().split(/\s+/).map((x) => x[0]).filter((_, i, a) => i === 0 || i === a.length - 1).join('').toUpperCase()}</span><span><strong>{me.user.name}</strong><small>{me.user.email}</small></span></p>
    {me.workspaces.length > 1 && <label>Business<select onKeyDown={openFirst} value={me.workspace.id} disabled={busy} onChange={(e) => { const id = e.target.value; void to(() => switchTo(id)); }}>{me.workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>}
    <button className={button} onClick={flip}>{dark ? <Sun aria-hidden className="i" /> : <Moon aria-hidden className="i" />}<span>{dark ? 'Light mode' : 'Dark mode'}</span></button>
    <button className={button} disabled={busy} onClick={() => void to(signOut)}><LogOut aria-hidden className="i" /><span>Sign out</span></button></div>;
}
