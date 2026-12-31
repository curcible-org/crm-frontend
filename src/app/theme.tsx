// Light, Dark or Auto. The choice stays on this device; public/theme.js puts it on the page.
import { useId, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { Monitor, Moon, Sun } from 'lucide-react';

const CHOICES = [['light', 'Light', Sun], ['dark', 'Dark', Moon], ['auto', 'Auto', Monitor]] as const;
const now = () => { const x = localStorage.getItem('theme'); return x === 'light' || x === 'dark' ? x : 'auto'; };
const watch = (f: () => void) => { for (const x of ['theme', 'storage']) addEventListener(x, f); return () => { for (const x of ['theme', 'storage']) removeEventListener(x, f); }; };
const choose = (to: string) => {
  const set = () => flushSync(() => { if (to === 'auto') localStorage.removeItem('theme'); else localStorage.setItem('theme', to); dispatchEvent(new Event('theme')); });
  delete document.documentElement.dataset.turn; // so that it fades and does not slide like a page on a phone
  if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(set).finished.catch(() => {}); else set();
};
/** A small sheet with a draft and a button, drawn in the colours of that theme. */
const Pic = ({ look, half }: { look: 'light' | 'dark'; half?: boolean }) => <span className={half ? 'half' : ''} data-theme={look}><i /><i /><i /><i /></span>;
/** Real radio buttons, so the arrow keys work. In the account menu a track, in Settings three pictures to choose by eye. */
export function Theme({ pictures = false }: { pictures?: boolean }) {
  const at = useSyncExternalStore(watch, now), name = useId();
  return <fieldset className={pictures ? 'looks' : 'track'}><legend className="sr">How it looks</legend>{CHOICES.map(([id, label, I]) => <label key={id}>
    <input type="radio" name={name} value={id} checked={at === id} onChange={() => choose(id)} />
    {pictures && <span className="pic" aria-hidden><Pic look={id === 'dark' ? 'dark' : 'light'} />{id === 'auto' && <Pic look="dark" half />}</span>}
    <span><I aria-hidden className="i" />{label}</span></label>)}</fieldset>;
}
