import { useState } from 'react';
import { Avatar, openFirst } from './parts.tsx';
import { LogOut } from 'lucide-react';
import { said } from './api.ts';
import { signOut, switchTo, useMe } from './session.ts';
import { useMyName, useStore } from './store.tsx';
import { Theme } from './theme.tsx';

/** Who is signed in, and the way to another studio or out. In Settings the look has a place of its own. */
export function Account({ button = 'finder1', look = true }: { button?: string; look?: boolean }) {
  const me = useMe(), name = useMyName(), { say } = useStore(), [busy, setBusy] = useState(false);
  const to = async (f: () => Promise<void>) => { setBusy(true); try { await f(); } catch (e) { say(said(e), true); setBusy(false); } };
  return <div className="account"><p><Avatar name={name} /><span><strong>{name}</strong><small>{me.user.email}</small></span></p>
    {me.workspaces.length > 1 && <label>Business<select onKeyDown={openFirst} value={me.workspace.id} disabled={busy} onChange={(e) => { const id = e.target.value; void to(() => switchTo(id)); }}>{me.workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>}
    {look && <Theme />}
    <button className={button} disabled={busy} onClick={() => void to(signOut)}><LogOut aria-hidden className="i" /><span>Sign out</span></button></div>;
}
