// Light, Dark or Auto. The choice stays on this device; public/theme.js puts it on the page.
import { useId, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { Monitor, Moon, Sun } from 'lucide-react';

const CHOICES = [['light', 'Light', Sun], ['dark', 'Dark', Moon], ['auto', 'Auto', Monitor]] as const;
const now = () => { const x = localStorage.getItem('theme'); return x === 'light' || x === 'dark' ? x : 'auto'; };
const watch = (f: () => void) => { for (const x of ['theme', 'storage']) addEventListener(x, f); return () => { for (const x of ['theme', 'storage']) removeEventListener(x, f); }; };
let newest = 0;
/** The new look opens like a light from the switch that was pressed (motion.css, data-turn=look). Auto that comes out the same as now changes nothing to be seen, so nothing moves. */
const choose = (to: string, from: Element) => {
  const set = () => flushSync(() => { if (to === 'auto') localStorage.removeItem('theme'); else localStorage.setItem('theme', to); dispatchEvent(new Event('theme')); });
  const root = document.documentElement, look = to === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : to;
  if (look === root.dataset.theme || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return set();
  const b = from.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, mine = ++newest;
  for (const [name, n] of [['--x', x], ['--y', y], ['--far', Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))]] as const) root.style.setProperty(name, `${n}px`);
  root.dataset.turn = 'look';
  const light = document.createElement('div'); light.className = 'dawnlight'; document.querySelector('.dawnlight')?.remove(); document.body.append(light);
  void document.startViewTransition(set).finished.catch(() => undefined).then(() => { light.remove(); if (mine === newest) delete root.dataset.turn; });
};
/** A small sheet with a draft and a button, drawn in the colours of that theme. */
const Pic = ({ look, half }: { look: 'light' | 'dark'; half?: boolean }) => <span className={half ? 'half' : ''} data-theme={look}><i /><i /><i /><i /></span>;
/** Real radio buttons, so the arrow keys work. In the account menu a track, in Settings three pictures to choose by eye. */
export function Theme({ pictures = false }: { pictures?: boolean }) {
  const at = useSyncExternalStore(watch, now), name = useId();
  return <fieldset className={pictures ? 'looks' : 'track'}><legend className="sr">How it looks</legend>{CHOICES.map(([id, label, I]) => <label key={id}>
    <input type="radio" name={name} value={id} checked={at === id} onChange={(e) => choose(id, e.currentTarget.parentElement!)} />
    {pictures && <span className="pic" aria-hidden><Pic look={id === 'dark' ? 'dark' : 'light'} />{id === 'auto' && <Pic look="dark" half />}</span>}
    <span><I aria-hidden className="i" />{label}</span></label>)}</fieldset>;
}
