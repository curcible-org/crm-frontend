// Everything that can go wrong on a screen looks like this: a drawing, what happened, and what to do now.
import { Component, type ReactNode } from 'react';
import { CloudOff, RotateCw } from 'lucide-react';

/** empty: nothing here yet, and nothing is wrong. lost: no such page. gone: it was here. broken: the page has a fault. offline: no answer came. */
export type Wrong = 'empty' | 'lost' | 'gone' | 'broken' | 'offline';
const SHEET = 'M58 26h66l32 32v104a10 10 0 0 1-10 10H58a10 10 0 0 1-10-10V36a10 10 0 0 1 10-10Z';
/** One sheet of paper in five situations. What helps is drawn in oxblood. */
const ART: Record<Wrong, ReactNode> = {
  empty: <><g transform="translate(28 0) rotate(-7 104 100)"><path className="sheet" d={SHEET} /><path className="fold" d="M124 26v22a10 10 0 0 0 10 10h22Z" /><g className="eyes"><circle cx="88" cy="92" r="5" /><circle cx="116" cy="92" r="5" /></g><path className="mouth" d="M92 110q10 9 20 0" /><path className="lines" d="M70 144h36" /></g>
    <path className="spark" d="M212 60v14M205 67h14M40 118v10M35 123h10" /></>,
  lost: <><g transform="rotate(-7 104 100)"><path className="sheet" d={SHEET} /><path className="fold" d="M124 26v22a10 10 0 0 0 10 10h22Z" /><path className="lines" d="M66 56h36M66 78h28M66 144h40" /></g>
    <path className="grip" d="m187 151 27 29" /><circle className="glass" cx="156" cy="117" r="45" /><g className="eyes"><circle cx="142" cy="111" r="5" /><circle cx="170" cy="111" r="5" /></g><path className="mouth" d="M146 135q10-8 20 0" />
    <path className="spark" d="M214 52v14M207 59h14M30 106v10M25 111h10M232 104v8M228 108h8" /></>,
  gone: <><g transform="translate(28 0) rotate(-7 104 100)"><path className="empty" d={SHEET} /><path className="clip" d="M78 14v38a9 9 0 0 0 18 0V20a14 14 0 0 0-28 0v30" /><path className="lines" d="M88 118h32" /></g>
    <path className="spark" d="M212 60v14M205 67h14M40 118v10M35 123h10" /></>,
  broken: <><g transform="translate(20 -4) rotate(-9 104 60)"><path className="sheet" d="M58 26h66l32 32v36l-18 12-18-12-18 12-18-12-18 12-18-12V36a10 10 0 0 1 10-10Z" /><path className="fold" d="M124 26v22a10 10 0 0 0 10 10h22Z" /><path className="lines" d="M66 56h36M66 78h52" /></g>
    <g transform="translate(26 10) rotate(5 104 150)"><path className="sheet" d="m48 112 18 12 18-12 18 12 18-12 18 12 18-12v50a10 10 0 0 1-10 10H58a10 10 0 0 1-10-10Z" /><path className="lines" d="M66 148h40" /></g>
    <g transform="rotate(-38 158 108)"><rect className="patch" x="118" y="94" width="80" height="28" rx="14" /><path className="dots" d="M150 102v0M150 114v0M166 102v0M166 114v0M158 108v0" /></g></>,
  offline: <><g transform="rotate(-7 104 100)"><path className="sheet" d={SHEET} /><path className="fold" d="M124 26v22a10 10 0 0 0 10 10h22Z" /><g className="eyes"><circle cx="88" cy="92" r="5" /><circle cx="116" cy="92" r="5" /></g><path className="mouth" d="M92 116q10-8 20 0" /></g>
    <path className="wire" d="M128 172c0 22 24 22 34 8" /><g transform="translate(176 160) rotate(-42)"><rect className="plug" x="-16" y="-15" width="30" height="30" rx="8" /><path className="wire" d="M14-7h12M14 7h12" /></g>
    <g transform="translate(218 112) rotate(138)"><rect className="plug" x="-14" y="-17" width="28" height="34" rx="9" /></g><path className="wire" d="M228 102c12-14 14-28 4-46" /><path className="spark" d="m184 118-8-8M200 144l10 6M180 132l-12-2" /></>,
};
export const Art = ({ kind }: { kind: Wrong }) => <svg className="art" viewBox="0 0 260 210" aria-hidden="true"><ellipse className="ground" cx="130" cy="198" rx="92" ry="8" />{ART[kind]}</svg>;
/** `whole` fills the page it is on. Without it, it is a card in place of the part that could not be shown. */
export const Trouble = ({ kind, title, children, acts, whole }: { kind: Wrong; title: string; children?: ReactNode; acts?: ReactNode; whole?: boolean }) => { const H = whole ? 'h1' : 'h2';
  return <div className={`trouble ${whole ? 'page whole' : ''}`} role={kind === 'broken' || kind === 'offline' ? 'alert' : undefined}><Art kind={kind} /><H tabIndex={-1}>{title}</H>{children && <p>{children}</p>}{acts && <div className="acts">{acts}</div>}</div>; };
/** One small part of a page that could not be read, in a line. */
export const Unread = ({ text = 'This could not be read. Nothing was changed.', again }: { text?: string; again: () => void }) => <div className="unread" role="alert"><CloudOff aria-hidden className="i" /><p>{text}</p><button type="button" className="btn small" onClick={again}><RotateCw aria-hidden className="i" />Try again</button></div>;

/** A page's own file that did not arrive: the line was cut, or a newer version is out. The words are the browsers'. */
export const late = (e: unknown) => /imported module|module script|preload CSS/i.test(e instanceof Error ? e.message : '');
/** Keeps a fault to the part it is in: the menu and the other pages go on. */
export class Failsafe extends Component<{ children: ReactNode; /** beside or in place of Reload */ way?: ReactNode; whole?: boolean; what?: string }, { fault?: unknown; broken: boolean }> {
  state: { fault?: unknown; broken: boolean } = { broken: false };
  static getDerivedStateFromError(fault: unknown) { return { broken: true, fault }; }
  render() {
    if (!this.state.broken) return this.props.children;
    const { way, whole = true, what = 'This page' } = this.props, acts = <><button type="button" className="btn main" onClick={() => location.reload()}><RotateCw aria-hidden className="i" />Reload</button>{way}</>;
    return late(this.state.fault) ? <Trouble whole={whole} kind="offline" title="This page did not load" acts={acts}>Check your connection, then reload. There may also be a new version of Wayland.</Trouble>
      : <Trouble whole={whole} kind="broken" title={`${what} stopped working`} acts={acts}>What you saved is safe. Reload to carry on.</Trouble>;
  }
}
