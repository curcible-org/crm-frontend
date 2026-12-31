// The captcha for making an account: Cloudflare Turnstile. It shows itself only when it wants a click.
import { useEffect, useRef, useState } from 'react';

type Turnstile = { render: (at: HTMLElement, options: Record<string, unknown>) => string | undefined; remove: (id: string) => void };
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading: Promise<Turnstile> | null = null;
/** Only the page that needs it asks Cloudflare for anything. */
const load = () => loading ??= new Promise<Turnstile>((good, bad) => {
  const script = Object.assign(document.createElement('script'), { src: SCRIPT, async: true });
  const fail = () => { loading = null; script.remove(); bad(new Error('captcha')); };
  script.onload = () => { const it = (window as unknown as { turnstile?: Turnstile }).turnstile; if (it) good(it); else fail(); };
  script.onerror = fail; document.head.append(script);
});

export function Captcha({ site, set }: { site: string; set: (token: string) => void }) {
  const at = useRef<HTMLDivElement>(null), tell = useRef(set), [failed, setFailed] = useState(false); tell.current = set;
  useEffect(() => {
    let id: string | undefined, it: Turnstile | undefined, over = false;
    tell.current('');
    load().then((x) => {
      if (over || !at.current) return;
      it = x; id = x.render(at.current, { sitekey: site, action: 'sign-up', appearance: 'interaction-only', theme: getComputedStyle(document.documentElement).colorScheme === 'dark' ? 'dark' : 'light',
        callback: (token: string) => { setFailed(false); tell.current(token); }, 'expired-callback': () => tell.current(''), 'error-callback': () => { tell.current(''); setFailed(true); return true; } });
    }, () => { if (!over) setFailed(true); });
    return () => { over = true; if (it && id) it.remove(id); };
  }, [site]);
  return <><div ref={at} />{failed && <p className="note" role="alert">We could not check that you are a person. Reload the page, or switch off an ad blocker.</p>}</>;
}
