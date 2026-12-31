// The plan of the business: what is left of it. On the Find customers page and in Settings.
import { Unread } from './trouble.tsx';
import { useEffect } from 'react';
import { Bones } from './bones.tsx';
import { count, loadSearches, useFound, type Searches } from './found.ts';

/** What is left of the plan: the new leads of this week and month, and the credits that searches and the assistant share. */
export function Left({ credits, leads }: Pick<Searches, 'credits' | 'leads'>) {
  const all = [['Leads this week', leads.week, leads.week_most], ['Leads this month', leads.month, leads.month_most]] as const;
  return <><dl className="planleft">{all.map(([name, n, most]) => <div key={name}><dt>{name}</dt><dd className={n >= most ? 'none' : undefined}><strong>{count(n)}</strong> of {count(most)}</dd></div>)}<div><dt>Credits</dt><dd className={credits.left <= 0 ? 'none' : undefined}><strong>{count(credits.left)} left</strong> of {count(credits.most)}</dd></div></dl>
    {!!credits.held && <p className="hint onhold" role="status">{count(credits.held)} credits are on hold for this search. Unused ones come back when it ends.</p>}</>;
}

export function Plan() {
  const { searches, offline } = useFound();
  useEffect(() => { void loadSearches(); }, []);
  if (searches) return <Left credits={searches.credits} leads={searches.leads} />;
  return offline ? <Unread again={() => void loadSearches()} /> : <Bones shape="figures" what="your plan" />;
}
