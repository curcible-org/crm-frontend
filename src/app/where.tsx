// Where to look, the same in Find customers, Settings and the first talk: cities with their distance, whole states and whole countries.
import { useId, useRef, useState } from 'react';
import { Globe, Map as MapIcon, MapPin, Search, TriangleAlert, X } from 'lucide-react';
import { fits, milesFrom, mostOf, shown, unitOf } from './distance.ts';
import { MOST, find, kindOf, named, overlap, short, states, sure, unsure, type Kind, type Place, type Spotted } from '../core/places.ts';

interface Spot { kind: Kind; name: string; far: string; /** the miles it stands for, until another number is typed */ was: number | null }
/** What is chosen, and what is being typed. */
export interface Where { text: string; list: Spot[] }
export const whereOf = (places: Place[], country?: string): Where => ({ text: '', list: places.map((p) => ({ kind: p.kind, name: p.name, far: p.kind === 'city' ? shown(p.radius_miles ?? 25, country) : '', was: p.radius_miles })) });
export const placesOf = (w: Where, country?: string): Place[] => w.list.map((s) => ({ kind: s.kind, name: s.name, radius_miles: s.kind === 'city' ? milesFrom(s.far, s.was, country) : null }));
/** The same distances, in what the other country uses. */
export const moved = (w: Where, from: string, to: string): Where => ({ ...w, list: w.list.map((s) => { if (!Number(s.far)) return s; const was = milesFrom(s.far, s.was, from); return { ...s, far: shown(was, to), was }; }) });
/** The same place is never there twice. */
const add = (w: Where, { kind, name }: Spotted, country?: string): Where => ({ text: '', list: w.list.some((s) => s.kind === kind && s.name.toLowerCase() === name.toLowerCase()) ? w.list : [...w.list, { kind, name, far: kind === 'city' ? shown(25, country) : '', was: kind === 'city' ? 25 : null }] });
/** Before it is sent: what was typed is added, and what is wrong is said. */
export function settle(before: Where, { country, most = MOST, need = true }: { country?: string; most?: number; need?: boolean } = {}): { w: Where; problem?: string } {
  const typed = before.text.trim(), one = typed ? sure(typed) : undefined, w = one ? add(before, one, country) : before, problem = typed && !one ? 'Choose a place from the list.' : undefined, all = placesOf(w, country), city = unsure(all), both = overlap(all);
  return { w, problem: problem ?? ((need && !all.length && 'Add a city, state or country.') || (all.length > most && `Keep ${most} places at most.`) || (both && inIt(both)) || (city && noState(city)) || (w.list.some((s) => s.kind === 'city' && !fits(s.far, country)) && `Enter a distance from 1 to ${mostOf(country)}.`) || undefined) };
}
const inIt = ({ wide, inner }: { wide: Place; inner: Place }) => `${inner.name} is already inside ${wide.name}. Remove one of them.`, noState = (p: Place) => `Add the state to ${p.name}, such as Austin, TX.`;

const ICON = { city: MapPin, state: MapIcon, country: Globe };
/** Without its state nobody can tell whether a city is in the state or country beside it. */
function WhichState({ city, first, set }: { city: string; /** the states that are chosen too */ first: string[]; set: (state: string) => void }) {
  const [text, setText] = useState(''), tips = text ? states(text) : first, done = () => { const x = named('state', text) ?? tips[0]; if (x && text.trim()) set(x); };
  return <div className="note care clash" role="group" aria-label={`The state of ${city}`}><p><TriangleAlert aria-hidden className="i" />Which state is {city} in?</p><input type="text" aria-label="State or province" autoComplete="off" placeholder="Texas" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); done(); } }} />
    {tips.length > 0 && <div className="tips" role="group" aria-label="States to pick">{tips.map((x) => <button key={x} type="button" className="btn small" onClick={() => set(x)}>{x}</button>)}</div>}</div>;
}
/** The letters that were typed stand out in what was found. */
const Typed = ({ name, text }: { name: string; text: string }) => (name.toLowerCase().startsWith(text.toLowerCase()) ? <span><b>{name.slice(0, text.length)}</b>{name.slice(text.length)}</span> : <span>{name}</span>);

export function WhereFields({ value: w, set, country, most = MOST, error, legend = 'Where' }: { value: Where; set: (w: Where) => void; country?: string; most?: number; error?: string; legend?: string }) {
  const all = placesOf(w, country), both = overlap(all), city = both ? undefined : unsure(all), unit = unitOf(country), id = useId(), field = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false), [at, setAt] = useState(0), text = w.text.trim(), found = open ? find(text, w.list) : [], on = Math.min(at, found.length - 1), full = w.list.length >= most;
  const is = (p: Place | undefined, s: Spot) => p?.kind === s.kind && p.name === s.name, change = (s: Spot, to: Partial<Spot>) => set({ ...w, list: w.list.map((x) => (x === s ? { ...x, ...to } : x)) });
  const put = (p: Spotted) => { set(add(w, p, country)); setAt(0); field.current?.focus(); }, remove = (gone: (s: Spot) => boolean) => { set({ ...w, list: w.list.filter((s) => !gone(s)) }); requestAnimationFrame(() => field.current?.focus()); };
  // The wide one stays: all that lie in it go. Or it goes, and they stay.
  const keep = (wide: boolean) => remove((s) => (wide ? !is(both!.wide, s) && !!overlap([both!.wide, all[w.list.indexOf(s)]]) : is(both!.wide, s)));
  return <fieldset className="where"><legend>{legend}</legend>
    <div className="wherebox" onClick={(e) => { if (e.target === e.currentTarget) field.current?.focus(); }}><Search aria-hidden className="i" />
      {w.list.length > 0 && <ul role="list" aria-label="Chosen places">{w.list.map((s) => { const K = ICON[s.kind]; return <li key={`${s.kind}:${s.name}`} className={is(both?.wide, s) || is(both?.inner, s) || is(city, s) ? 'hit' : undefined}><K aria-hidden className="i" /><strong>{s.name}</strong>
        {s.kind === 'city' ? <label>within <input type="text" inputMode="decimal" size={Math.max(2, s.far.length)} maxLength={6} aria-label={`Around ${s.name}, ${unit}`} aria-invalid={!fits(s.far, country) ? true : undefined} value={s.far} onChange={(e) => change(s, { far: e.target.value })} /> {unit === 'miles' ? 'mi' : unit}</label> : <span>whole {kindOf(s)}</span>}
        <button type="button" className="gone" aria-label={`Remove ${s.name}`} title="Remove" onClick={() => remove((x) => x === s)}><X aria-hidden className="i" /></button></li>; })}</ul>}
      {!full && <input ref={field} type="text" className="wheretext" role="combobox" aria-label="Add a city, state or country" aria-expanded={found.length > 0} aria-controls={`${id}l`} aria-autocomplete="list" aria-activedescendant={found.length ? `${id}${on}` : undefined} aria-invalid={error && !both && !city && (text || !w.list.length) ? true : undefined} placeholder="Add a city, state or country" autoComplete="off" maxLength={80} value={w.text}
        onChange={(e) => { setOpen(true); setAt(0); set({ ...w, text: e.target.value }); }} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
        onKeyDown={(e) => { if (e.nativeEvent.isComposing) return; if (e.key === 'Enter' && text) { e.preventDefault(); if (found[on]) put(found[on]); else setOpen(true); } else if (e.key === 'Escape' && found.length) { e.preventDefault(); e.stopPropagation(); setOpen(false); } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && found.length) { e.preventDefault(); setAt((on + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length); } }} />}</div>
    <div id={`${id}l`} className="wherelist" role="listbox" aria-label="Places" hidden={!found.length}>{found.map((p, n) => { const K = ICON[p.kind]; return <div key={`${p.kind}:${p.name}`} id={`${id}${n}`} role="option" aria-selected={n === on} onMouseDown={(e) => e.preventDefault()} onMouseMove={() => { if (n !== on) setAt(n); }} onClick={() => put(p)}><K aria-hidden className="i" /><Typed name={p.name} text={text} /><small>{p.kind === 'city' ? 'City' : `Whole ${kindOf(p)}`}</small></div>; })}</div>
    {both ? <div className="note care clash" role="alert"><p><TriangleAlert aria-hidden className="i" />{both.inner.name} is already inside {both.wide.name}</p><div className="tips">{([[both.wide, true], [both.inner, false]] as const).map(([p, wide]) => <button key={p.name} type="button" className="btn small" onClick={() => keep(wide)}>Keep {p.name.split(',')[0]}</button>)}</div></div>
      : city ? <WhichState key={city.name} city={city.name} first={w.list.filter((s) => s.kind === 'state').map((s) => s.name)} set={(state) => { const name = `${city.name}, ${short(state)}`; set({ ...w, list: w.list.filter((s) => !(s.kind === 'city' && s.name === name)).map((s) => (is(city, s) ? { ...s, name } : s)) }); }} />
      : error && <p className="err" role="alert"><TriangleAlert aria-hidden className="i" />{error}</p>}
  </fieldset>;
}
