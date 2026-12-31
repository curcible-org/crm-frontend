// Alerts on this phone or computer, and putting the app on the home screen. The alert itself says nothing about anybody.
import { useEffect, useRef, useState } from 'react';
import { BellOff, BellRing } from 'lucide-react';
import { get, post, said } from './api.ts';
import { useStore } from './store.tsx';
import { Bones } from './bones.tsx';
import { askAgain } from './notices.ts';
import { LEAVES } from './forms.tsx';

const able = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const device = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
const ALLOW = 'Press the icon left of the address and allow notifications.';
/** Asks the browser, then signs this device up. Says what came of it; throws when it did not work. */
async function turnOn(key: string): Promise<string> {
  const answer = await Notification.requestPermission();
  if (answer !== 'granted') throw new Error(answer === 'denied' ? `Alerts are blocked in this browser. ${ALLOW}` : `Not allowed yet. ${ALLOW}`);
  await navigator.serviceWorker.register('/sw.js'); const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }); await post('/push', { endpoint: sub.endpoint }); return 'Alerts are on for this device.';
}
const LATER = 'alerts-later';
const later = () => localStorage.setItem(LATER, String(Date.now()));
/** A small window that offers alerts to somebody who does not get them on this device yet. */
export function OfferAlerts({ page }: { page: string }) {
  const { say } = useStore(), box = useRef<HTMLDialogElement>(null), [key, setKey] = useState(''), [blocked, setBlocked] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => {
    let here = true; setKey('');
    if (page === 'settings' || !able() || !askAgain(localStorage.getItem(LATER))) return;
    void get<{ key: string | null; devices: number }>('/push').then(async (x) => { if (x.key && !(x.devices > 0 && await device()) && here) { setBlocked(Notification.permission === 'denied' ? `Alerts are blocked in this browser. ${ALLOW}` : ''); setKey(x.key); } }, () => undefined);
    return () => { here = false; };
  }, [page === 'settings']);
  useEffect(() => { const d = box.current; if (key && d && !d.open) d.showModal(); }, [key]);
  if (!key) return null;
  const no = () => box.current?.close();
  const on = async () => { setBusy(true); try { say(await turnOn(key)); no(); } catch (e) { setBlocked(e instanceof Error && e.message ? e.message : said(e)); } finally { setBusy(false); } };
  return <dialog ref={box} className="form offer" aria-labelledby="offer-t" onClose={() => { later(); setTimeout(() => setKey(''), LEAVES); }} onClick={(e) => { if (e.target === box.current) no(); }}><div className="inner">
    <span className="offerpic"><BellRing aria-hidden className="i" /></span><h2 id="offer-t">Never miss an enquiry</h2><p role="status">{blocked || 'Get an alert on this device when somebody writes.'}</p>
    <button className="btn main" disabled={busy} onClick={() => void on()}>{blocked ? 'Try again' : 'Turn on alerts'}</button><button className="btn quiet" onClick={no}>Not now</button></div></dialog>;
}
export function PhoneAlerts() {
  const { say } = useStore(), [data, setData] = useState<{ key: string | null; devices: number } | null>(null), [here, setHere] = useState(false), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const load = () => { setFailed(false); get<{ key: string | null; devices: number }>('/push').then(async (x) => { setHere(x.devices > 0 && able() && !!(await device())); setData(x); }, () => setFailed(true)); };
  useEffect(load, []);
  const act = async (f: () => Promise<string>) => { setBusy(true); try { say(await f()); load(); } catch (e) { say(said(e), true); } finally { setBusy(false); } };
  const on = () => act(() => turnOn(data!.key!));
  const off = (all: boolean) => act(async () => { later(); const sub = await device(); await post('/push/off', { endpoint: all ? null : sub?.endpoint ?? null }); await sub?.unsubscribe(); return all ? 'Alerts are off on all your devices.' : 'Alerts are off on this device.'; });
  const phone = /iPhone|iPad/.test(navigator.userAgent), standing = matchMedia('(display-mode: standalone)').matches;
  return <>
    <p>An alert when a new enquiry or an answer by email comes in. It only says that something is waiting, never who wrote.</p>
    {!data ? failed ? <p>Could not read this. <button className="link" onClick={load}>Try again</button></p> : <Bones shape="form" what="your alerts" /> : !data.key ? <p className="note" role="status">Alerts are not set up on this server yet.</p>
      : !able() ? <p className="note" role="status">{phone && !standing ? 'On an iPhone or iPad, add the app to your home screen first and open it from there.' : 'This browser cannot get alerts.'}</p>
      : <p className="acts">{here ? <button className="btn" disabled={busy} onClick={() => void off(false)}><BellOff aria-hidden className="i" />Switch off on this device</button> : <button className="btn main" disabled={busy} onClick={() => void on()}><BellRing aria-hidden className="i" />Switch on for this device</button>}{data.devices > (here ? 1 : 0) && <button className="btn" disabled={busy} onClick={() => void off(true)}>Switch off everywhere</button>}</p>}
    {!standing && <><h3>Put the app on your phone</h3><p>iPhone: open this page in Safari, press Share, then Add to Home Screen. Android: open the menu in Chrome, then Add to Home screen.</p></>}</>;
}
/** Before somebody signs out, so that a shared device goes quiet. */
export async function quiet() { try { if (!able()) return; const sub = await device(); if (sub) { await post('/push/off', { endpoint: sub.endpoint }); await sub.unsubscribe(); } } catch { /* signing out matters more */ } }
/** After signing in: this device stops alerting for whoever used it before and never signed out. */
export async function mine() { try { if (!able()) return; const sub = await device(); if (sub) await post('/push/here', { endpoint: sub.endpoint }); } catch { /* the next sign-in tries again */ } }
