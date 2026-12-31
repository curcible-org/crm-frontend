// "What it did" in the Wayland panel: the steps the app took by itself, the newest first, for everybody in the business.
import { useEffect } from 'react';
import { when } from '../pages/Activity.tsx';
import { useDid } from './did.ts';
import { useStore } from './store.tsx';
import { Bones } from './bones.tsx';

export function DidList() {
  const { list, more, problem, again } = useDid(), { state, href } = useStore();
  useEffect(() => { if (list) again(); }, []); // the newest, each time it is opened
  const to = (id: string) => (state.events.some((e) => e.id === id) || state.archive.some((a) => a.id === id) ? href('record', id) : state.contacts.some((c) => c.id === id) ? href('customers', id) : '');
  return <div className="didlist" role="region" aria-label="What Wayland did" tabIndex={0}>
    {problem && <p className="note stop" role="alert">{problem} <button className="link" onClick={again}>Try again</button></p>}
    {!list ? !problem && <Bones shape="few" what="what Wayland did" /> : !list.length ? <p role="status">Nothing yet. When Wayland writes a draft, reads an email or runs a saved search, it shows here.</p>
      : <ul className="log">{list.map((x) => <li key={x.id}><time>{when(x.at)}</time><p>Wayland {x.what}{x.subject && <>. {to(x.subject.id) ? <a className="link" href={to(x.subject.id)}>{x.subject.name}</a> : x.subject.name}</>}</p></li>)}</ul>}
    {more && <p className="hint">These are the 50 newest. An owner sees everything in Settings, under Activity.</p>}
    <p className="hint">Wayland sends a message by itself only where an owner switched that on in Settings.</p>
  </div>;
}
