// Find a person or a page: one box over customers, events, found leads, messages and the app's own pages, with the keyboard alone.
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { around, index, search, type Hit } from '../core/customers.ts';
import { LEAVES } from './parts.tsx';
import { useFound } from './found.ts';
import { service } from './leadchat.ts';
import { useStore } from './store.tsx';

const FEW = 5, MANY = 50;
type Place = Omit<Hit, 'page'> & { page: string };
type Option = { hit: Place; more?: undefined } | { more: string; n: number; hit?: undefined };
export function Find({ shut, pages = [] }: { shut: () => void; /** the app's pages, as [id, title] */ pages?: [string, string][] }) {
  const { state, load, go } = useStore(), { leads } = useFound(), id = useId(), box = useRef<HTMLDialogElement>(null), list = useRef<HTMLDivElement>(null), [q, setQ] = useState(''), [at, setAt] = useState(0), [whole, setWhole] = useState('');
  const all = useMemo(() => index(state, leads ?? [], service), [state, leads]), t = q.trim().toLowerCase(), found = t.length < 2 ? [] : pages.filter(([, title]) => title.toLowerCase().includes(t)).map(([page, title]): Place => ({ key: `page:${page}`, title, detail: 'Page', page, id: '' })), groups = useMemo((): { group: string; hits: Place[] }[] => [...search(all, q), ...(found.length ? [{ group: 'Pages', hits: found }] : [])], [all, q, found.length]);
  const shown = groups.map((g) => ({ ...g, options: [...g.hits.slice(0, whole === g.group ? MANY : FEW).map((hit): Option => ({ hit })), ...(g.hits.length > FEW && whole !== g.group ? [{ more: g.group, n: g.hits.length }] : [])] })), flat = shown.flatMap((g) => g.options), here = Math.min(at, flat.length - 1), total = groups.reduce((n, g) => n + g.hits.length, 0);
  useEffect(() => {
    const d = box.current; if (!d || d.open) return; d.showModal();
    // It unrolls out of the search in the top bar, a field or on a phone an icon, and rolls back into it.
    const from = document.querySelector('.topbar .search')?.getBoundingClientRect(); if (!from?.width) return;
    const top = Math.max(8, from.top - 12), left = Math.max(12, Math.min(from.left, innerWidth - d.offsetWidth - 12)), px = (n: number) => `${Math.max(0, n)}px`;
    d.style.margin = `${top}px auto auto ${left}px`;
    d.style.setProperty('--cut', `inset(${px(from.top - top)} ${px(left + d.offsetWidth - from.right)} calc(100% - ${px(from.bottom - top)}) ${px(from.left - left)} round 24px)`);
  }, []);
  useEffect(() => { list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }); }, [here, whole, q]);
  const choose = (o?: Option) => { if (!o) return; if (o.more !== undefined) { setWhole(o.more); return; } box.current?.close(); go(o.hit.page, o.hit.id || undefined); };
  const key = (e: React.KeyboardEvent) => {
    // A search field clears itself on Escape first. Here one press goes back to where you were.
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); box.current?.close(); return; }
    const n = flat.length; if (e.key === 'Enter') { e.preventDefault(); if (!e.nativeEvent.isComposing) choose(flat[here]); }
    else if (n && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); setAt((here + (e.key === 'ArrowDown' ? 1 : n - 1)) % n); }
  };
  let i = -1;
  return <dialog ref={box} className="finding" aria-label="Find a person or a page" onClose={() => setTimeout(shut, LEAVES)} onClick={(e) => { if (e.target === box.current) box.current?.close(); }}><div className="inner">
    <div className="findbox"><Search aria-hidden className="i" /><input type="search" autoFocus role="combobox" aria-expanded={flat.length > 0} aria-controls={`${id}l`} aria-autocomplete="list" aria-activedescendant={flat.length ? `${id}${here}` : undefined} aria-label="Find a customer, event, found lead, message or page" placeholder="Name, place, number, words or a page" autoComplete="off" value={q} onKeyDown={key} onChange={(e) => { setQ(e.target.value); setAt(0); setWhole(''); }} /><button className="btn icon" aria-label="Close" onClick={() => box.current?.close()}><X aria-hidden className="i" /></button></div>
    <p className={q.trim().length < 2 || !total ? 'hint' : 'sr'} role="status">{load !== 'ready' ? 'Reading your customers' : q.trim().length < 2 ? 'Type two letters or more, or four digits of a phone number.' : total ? `${total} found` : `Nothing contains “${q.trim()}”.`}</p>
    <div className="hits" id={`${id}l`} role="listbox" aria-label="Found" ref={list}>{shown.map((g) => <div key={g.group} role="group" aria-label={g.group}><p className="hitgroup" aria-hidden>{g.group}</p>{g.options.map((o) => { const n = ++i; return <div key={o.hit?.key ?? 'more'} id={`${id}${n}`} role="option" aria-selected={n === here} className={o.hit ? 'hit' : 'hit moreof'} onMouseMove={() => { if (at !== n) setAt(n); }} onClick={() => choose(o)}>{o.hit ? <><strong>{g.group === 'Messages' ? around(o.hit.title, q) : o.hit.title}</strong><span>{o.hit.detail}</span></> : <strong>Show all {Math.min(o.n, MANY)}{o.n > MANY && ` of ${o.n}`}</strong>}</div>; })}</div>)}</div>
  </div></dialog>;
}
