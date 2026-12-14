// A real lead in the v3 record layout: what they said on one side, the next step beside it.
import { useEffect } from 'react';
import { ArrowLeft, PenLine } from 'lucide-react';
import { ask, load, useLeadChat } from '../app/leadchat.ts';
import { AgentOpen, Empty, Tile } from '../app/parts.tsx';
import { eventOf, isPost, nameOf, needOf, on, sourceOf, stageOf, stepOf, town, web } from '../app/reallead.ts';
import { useStore } from '../app/store.tsx';

export function RealRecord() {
  const { route, href } = useStore(), { leads, offline, thinking } = useLeadChat(), l = leads?.find((x) => x.id === route.id);
  useEffect(() => { if (!leads) void load(); }, []);
  const back = <nav className="queue" aria-label="Back"><a className="link" href={href('leads')}><ArrowLeft aria-hidden className="i" />Leads</a><AgentOpen /></nav>;
  if (!l) return <div className="page record">{back}{leads ? <><h1 tabIndex={-1}>This lead is no longer here</h1><Empty title="It may have been removed." /></> : offline ? <div className="nothing" role="alert"><h2>Could not read this lead</h2><p>The backend is not answering. Check that it is running.</p><button className="btn main" onClick={() => load()}>Try again</button></div> : <div className="reading" role="status"><span className="sr">Reading this lead</span><i /><i /><i /></div>}</div>;
  const name = nameOf(l), post = web(l.source_ref), site = web(l.website), profile = web(l.social_url), company = l.name.split(' | ').slice(1).join(', ');
  const out = (u: string, text: string, cls = 'link') => <a className={cls} href={u} target="_blank" rel="noopener noreferrer">{text}</a>;
  const step = stepOf(l), draft = <button className={step === 'Find a contact' ? 'btn main' : 'btn'} disabled={thinking} onClick={() => ask(`Draft a message to ${name}`)}><PenLine aria-hidden className="i" />Draft a message</button>;
  return <div className="page record">{back}
    <header className="who"><Tile day={null} note="No date yet" size="big" /><div><h1 tabIndex={-1}>{name}</h1><p>{eventOf(l)}{town(l.location) && ` in ${town(l.location)}`}</p></div></header>
    <div className="split wide">
      <div className="diary">{l.proof && <section><h2>What they said</h2><blockquote className="said">{l.proof}</blockquote></section>}
        <section><h2>Why this lead</h2><p>{l.reason ?? 'No reason was recorded.'}</p></section></div>
      <div className="beside"><section className="next"><h2>{step === 'Call' ? `Call ${name}` : step === 'Email' ? `Email ${name}` : step}</h2><p>{needOf(l)}.</p>
        {l.phone && <p className="number"><a href={`tel:${l.phone.replace(/[^\d+]/g, '')}`}>{l.phone}</a></p>}{l.email && <p><a className="link" href={`mailto:${encodeURIComponent(l.email)}`}>{l.email}</a></p>}
        <p className="acts">{isPost(l) && post ? out(post, 'Open the post', 'btn main') : site ? out(site, 'Open their website', 'btn') : profile && out(profile, 'Open their profile', 'btn')}{draft}</p></section>
        <section className="facts"><h2>What we know</h2><dl>
          <div><dt>Stage</dt><dd>{stageOf(l)}</dd></div><div><dt>Match</dt><dd>{l.score} out of 10</dd></div>{company && <div><dt>Company</dt><dd>{company}</dd></div>}{l.location && <div><dt>Address</dt><dd>{l.location}</dd></div>}
          <div><dt>Came from</dt><dd>{sourceOf(l)}{l.created_at && `, found ${on(l.created_at)}`}</dd></div>{profile && <div><dt>Profile</dt><dd>{out(profile, 'Open')}</dd></div>}</dl></section></div>
    </div></div>;
}
