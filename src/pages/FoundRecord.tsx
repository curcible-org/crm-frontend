// A lead that a search found: what they said on one side, the decision beside it. It becomes an enquiry only when a person takes it.
import { useEffect, useState } from 'react';
import { ArrowLeft, Ban, PenLine, Trash2 } from 'lucide-react';
import { shortDate } from '../core/model.ts';
import { post as send } from '../app/api.ts';
import { loadLeads, readLead, type FoundLead } from '../app/found.ts';
import { draftTo, useLeadChat } from '../app/leadchat.ts';
import { AgentOpen, Tile } from '../app/parts.tsx';
import { askedIn, eventOf, nameOf, needOf, on, paidBy, pays, postOf, reasonsOf, saidIt, sourceOf, stageOf, town, wantedOn, web } from '../app/reallead.ts';
import { Contact, Write } from '../app/outreach.tsx';
import { useAgent, useMe } from '../app/session.ts';
import { useStore } from '../app/store.tsx';

export function FoundRecord({ lead: l }: { lead: FoundLead }) {
  const { href, kept, open, run, newKey } = useStore(), { thinking } = useLeadChat(), agent = useAgent(), owner = useMe().workspace.role === 'owner', [more, setMore] = useState<FoundLead | null>(null), [asked, setAsked] = useState(false);
  const [turn, setTurn] = useState(0), again = () => setTurn((n) => n + 1);
  useEffect(() => { let on = true; readLead(l.id).then((x) => on && setMore(x), () => undefined).finally(() => on && setAsked(true)); return () => { on = false; }; }, [l.id, turn]);
  useEffect(() => { if (l.good_new) send(`/leads/${encodeURIComponent(l.id)}/opened`, {}).then(loadLeads, () => undefined); }, [l.id, l.good_new]);
  const from = kept.get('from') === 'finder' ? ['finder', 'Find customers'] : kept.get('from') === 'wayland' ? ['wayland', 'Wayland'] : kept.get('from') === 'today' ? ['today', 'Today'] : ['leads', 'Enquiries'];
  const name = nameOf(l), post = postOf(l), profile = web(l.social_url), company = l.name.split(' | ').slice(1).join(', '), gone = l.status === 'dismissed', words = more?.their_words || l.proof, said = words && saidIt(l), facts = more?.facts || (said ? '' : words);
  const out = (u: string, text: string, cls = 'link') => <a className={cls} href={u} target="_blank" rel="noopener noreferrer">{text}</a>;
  const bin = owner && l.status !== 'taken' && <button className="btn quiet" onClick={() => open('deleteLead', undefined, l.id)}><Trash2 aria-hidden className="i" />Delete</button>;
  return <div className="page record"><nav className="queue" aria-label="Back"><a className="link" href={href(from[0])}><ArrowLeft aria-hidden className="i" />{from[1]}</a><AgentOpen /></nav>
    <header className="who"><Tile day={/^\d{4}-\d\d-\d\d$/.test(l.wanted_on ?? '') ? l.wanted_on! : null} note={wantedOn(l) || 'No date known'} size="big" /><div><h1 tabIndex={-1}>{name}</h1><p>{eventOf(l)}{town(l.location) && ` in ${town(l.location)}`}</p>{l.blocked && <span className="flag bad"><Ban aria-hidden className="i" />Do not contact</span>}</div></header>
    <div className="split wide">
      <div className="diary">{said && <section><h2>What they said</h2><blockquote className="said">{words}</blockquote></section>}
        {facts && <section><h2>What {sourceOf(l)} says</h2><p>{facts}</p></section>}
        <section><h2>Why this lead</h2>{reasonsOf(l).length ? <ul className="reasons">{reasonsOf(l).map((r) => <li key={r}>{r}</li>)}</ul> : <p>{l.reason || 'No reason was recorded.'}</p>}</section>{asked && !more && <p className="hint">The full text could not be read just now.</p>}</div>
      <div className="beside"><section className="next"><h2 tabIndex={-1}>{gone ? 'This lead was dismissed' : l.status === 'deferred' ? `Put off until ${l.revisit_on ? shortDate(l.revisit_on) : 'later'}` : 'Is this one for you?'}</h2><p className="why">{gone ? 'You can bring it back.' : `${needOf(l)}.`}</p>
        {gone ? <p className="acts"><button className="btn main" onClick={() => void run({ type: 'restoreLead', key: newKey(), leadId: l.id })}>Bring back</button>{bin}</p>
          : <p className="acts">{!l.blocked && <button className="btn main" onClick={() => open('take', undefined, l.id)}>Take</button>}<button className="btn" onClick={() => open('deferLead', undefined, l.id)}>Put off</button><button className="btn" onClick={() => open('dismissLead', undefined, l.id)}>Dismiss</button>{!l.blocked && (l.social_url || l.email || l.phone) && <button className="btn quiet" onClick={() => open('restrictLead', undefined, l.id)}><Ban aria-hidden className="i" />Do not contact</button>}{bin}</p>}</section>
        {l.blocked ? <section className="blocked"><p><strong><Ban aria-hidden className="i" />Do not contact</strong></p><p>Their profile, number or email is on your do not contact list.</p></section>
          : !gone && asked && <><Contact lead={{ ...l, ...more }} again={again} />{more && <Write lead={{ ...l, ...more }} again={again} />}{agent && <p className="acts"><button className="btn" disabled={thinking} onClick={() => draftTo(l, name)}><PenLine aria-hidden className="i" />Ask the assistant for a draft</button></p>}</>}
        <section className="facts"><h2>Details</h2><dl>
          <div><dt>Stage</dt><dd>{stageOf(l)}</dd></div><div><dt>When</dt><dd>{wantedOn(l) || 'Not known'}</dd></div><div><dt>Pays</dt><dd>{pays(l) ? `${pays(l)}. ${paidBy(l)}.` : 'Not known'}</dd></div><div><dt>Match</dt><dd>{l.opportunity ? `${l.opportunity.score} out of 100` : `${l.score} out of 10`}</dd></div>{company && <div><dt>Company</dt><dd>{company}</dd></div>}{l.location && <div><dt>Address</dt><dd>{l.location}</dd></div>}
          <div><dt>Came from</dt><dd>{sourceOf(l)}{l.posted_at ? `, posted ${on(l.posted_at)}` : l.created_at && `, found ${on(l.created_at)}`}</dd></div>{post && !askedIn(l) && <div><dt>Listing</dt><dd>{out(post, 'Open')}</dd></div>}{profile && <div><dt>Profile</dt><dd>{out(profile, 'Open')}</dd></div>}</dl></section></div>
    </div></div>;
}
