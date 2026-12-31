// Keys for whoever would rather not reach for the mouse. None of them works while something is being typed or a form is open.
import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { rowFor } from '../core/studio.ts';
import { GO, keyOf } from '../core/typed.ts';
import { useStore } from './store.tsx';

const SHEET: [string, [string, string][]][] = [
  ['Go to', GO.map(([k, , name]) => [`G then ${k.toUpperCase()}`, name])],
  ['Anywhere', [['/ or Ctrl K', 'Search'], ['N', 'New enquiry'], ['W', 'Ask Wayland'], ['?', 'This list'], ['Esc', 'Close what is open']]],
  ['In a list', [['J or ↓', 'Next person'], ['K or ↑', 'Person before'], ['Enter', 'Open them'], ['R', 'Remind me']]],
];
/** The people a page lists, in the order they are shown. */
const rows = () => [...document.querySelectorAll<HTMLAnchorElement>('.stage main a[href^="#/record/"], .stage main a[href^="#/inbox/"]')].filter((a) => a.offsetParent);
const typing = (el: Element | null) => !!el?.closest('input, textarea, select, [contenteditable=""], [contenteditable=true]');

export function Keys({ find }: { find: () => void }) {
  const { state, open, go } = useStore(), [help, setHelp] = useState(false), box = useRef<HTMLDialogElement>(null), now = useRef({ state, open, go, find });
  now.current = { state, open, go, find };
  useEffect(() => { const d = box.current; if (help && d && !d.open) d.showModal(); if (!help && d?.open) d.close(); }, [help]);
  useEffect(() => {
    let after = '', t: ReturnType<typeof setTimeout>;
    const f = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target as Element) || document.querySelector('dialog[open]')) return;
      const list = rows(), at = list.indexOf(document.activeElement as HTMLAnchorElement), arrow = at >= 0 && (e.key === 'ArrowDown' ? 'next' : e.key === 'ArrowUp' ? 'prev' : null);
      const k = arrow || keyOf(e.key, after), { state, open, go, find } = now.current;
      clearTimeout(t); after = '';
      if (!k) return;
      e.preventDefault();
      if (k === 'wait') { after = 'g'; t = setTimeout(() => { after = ''; }, 1500); }
      else if (k === 'find') find();
      else if (k === 'help') setHelp(true);
      else if (k === 'new') open('add');
      else if (k === 'ask') dispatchEvent(new Event('agent-open'));
      else if (k === 'next' || k === 'prev') { const to = list[at < 0 ? 0 : (at + (k === 'next' ? 1 : -1) + list.length) % list.length]; to?.focus(); to?.scrollIntoView({ block: 'nearest' }); }
      else if (k === 'remind') { const row = at >= 0 ? rowFor(state, decodeURIComponent(list[at].hash.split('/')[2] ?? '')) : undefined; if (row?.event) open('remind', row); }
      else go(k.go);
    };
    document.addEventListener('keydown', f); return () => { document.removeEventListener('keydown', f); clearTimeout(t); };
  }, []);
  return <dialog ref={box} className="form keysheet" aria-labelledby="keystitle" onClose={() => setHelp(false)} onClick={(e) => { if (e.target === box.current) setHelp(false); }}>{help && <div className="inner"><header><h2 id="keystitle">Keyboard shortcuts</h2><button type="button" className="btn icon" aria-label="Close this list" onClick={() => setHelp(false)}><X aria-hidden className="i" /></button></header>
    <div className="mid"><div className="keycols">{SHEET.map(([title, keys]) => <section key={title}><h3>{title}</h3><dl>{keys.map(([k, does]) => <div key={k}><dt>{k.split(' ').map((x, i) => (x === 'then' || x === 'or' ? <span key={i}>{x}</span> : <kbd key={i}>{x}</kbd>))}</dt><dd>{does}</dd></div>)}</dl></section>)}</div>
    <p className="hint">These rest while you type in a box or a form is open.</p></div></div>}</dialog>;
}
