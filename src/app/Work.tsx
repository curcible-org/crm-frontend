// One customer's next step, done inside the conversation. The pieces are the record's own, so the same rules hold in both places.
import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import type { Kind } from '../core/brief.ts';
import { isDone, stepsOf } from '../core/after.ts';
import { rowFor, type Studio } from '../core/studio.ts';
import { AfterShoot } from './after.tsx';
import { Latest, NextStep } from './NextStep.tsx';
import { SameDay } from './parts.tsx';
import { Money } from './payments.tsx';
import { useStore } from './store.tsx';

/** Which card is open. There is one at a time, so nobody writes to two people at once. */
export interface Open { at: string; set: (key: string) => void }
/** The open card comes to the top of the conversation, with the cursor in it. */
export const toWork = () => setTimeout(() => { const el = document.querySelector<HTMLElement>('.work'); (el?.closest('li, .qneed') ?? el)?.scrollIntoView({ block: 'start' }); if (!el?.contains(document.activeElement)) el?.focus({ preventScroll: true }); }, 60);
export const canWork = (s: Studio, id: string) => !!rowFor(s, id)?.event;
export function Work({ id, kind, step, from = 'wayland', note }: { id: string; kind?: Kind; /** the step after the job, when that is what the line is about */ step?: string; /** the page the way back from the record leads to */ from?: string; /** said between their message and the answer */ note?: ReactNode }) {
  const { state, href, kept } = useStore(), row = rowFor(state, id); if (!row?.event) return null;
  const done = isDone(state, id), late = (state.money?.[id]?.late ?? 0) > 0, steps = done && (!kind || kind === 'after'), balance = kind === 'after' && stepsOf(state, id).some((x) => x.id === step && x.money);
  return <div className="work" role="group" tabIndex={-1} aria-label={row.who}>
    <SameDay row={row} />
    {kind !== 'money' && kind !== 'after' && <Latest row={row} />}
    {note}
    {(kind === 'money' || balance) && <Money id={id} />}
    {steps && <AfterShoot event={row.event} />}
    {!(steps && kind) && <NextStep key={id} row={row} />}
    {!kind && late && <Money id={id} />}
    <a className="link" href={href('record', id)} onClick={() => kept.set('from', from)}>Open the record<ArrowRight aria-hidden className="i" /></a>
  </div>;
}
