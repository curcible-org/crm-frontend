import { useState, type ReactNode } from 'react';
import { Menu, initials, openFirst } from './parts.tsx';
import { LogOut, UserRound } from 'lucide-react';
import { said } from './api.ts';
import { signOut, switchTo, useMe } from './session.ts';
import { useStore } from './store.tsx';

/** Who is signed in, and the way to another studio or out. */
export function Account({ button = 'menuitem', children }: { button?: string; children?: ReactNode }) {
  const me = useMe(), { say } = useStore(), [busy, setBusy] = useState(false);
  const to = async (f: () => Promise<void>) => { setBusy(true); try { await f(); } catch (e) { say(said(e), true); setBusy(false); } };
  return <div className="account"><p><span className="avatar" aria-hidden>{initials(me.user.name)}</span><span><strong>{me.user.name}</strong><small>{me.user.email}</small></span></p>
    {me.workspaces.length > 1 && <label>Studio<select onKeyDown={openFirst} value={me.workspace.id} disabled={busy} onChange={(e) => { const id = e.target.value; void to(() => switchTo(id)); }}>{me.workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>}
    {children}<button className={button} disabled={busy} onClick={() => void to(signOut)}><LogOut aria-hidden className="i" /><span>Sign out</span></button></div>;
}
/** The same, behind the initials in the bar. */
export const UserMenu = () => { const me = useMe(), { href } = useStore(); return <Menu className="usermenu" label={<><span className="avatar" aria-hidden>{initials(me.user.name)}</span><span className="sr">Your account, {me.user.name}</span></>}><Account><a className="menuitem" href={href('settings', 'you')}><UserRound aria-hidden className="i" />Your account</a></Account></Menu>; };
