// What somebody told Wayland to record: prepared by the assistant, looked over and saved by a person, with the app's ordinary commands.
import type { AnyCommand } from './crm.ts';
import { NOW, TODAY, type EventRec } from './model.ts';

export type Doing = 'answered' | 'replied' | 'remind' | 'note' | 'done' | 'step' | 'payment' | 'close';
/** `id` is also the key it is saved with, so saving it again does nothing. */
export interface Action { id: string; kind: Doing; record_id: string; text: string; happened_on: string | null; remind_on: string | null; own: boolean; amount: string; how: string; step_id?: string; /** what the app said when it was saved */ saved?: string | boolean; gone?: boolean }
/** What a person can still change before saving. */
export interface Filled { text: string; at: string; plan: 'on' | 'none'; on: string; none: string; amount: string; how: string; sure: boolean; over: boolean }

/** On an earlier day nobody knows the hour, so it is noon. */
export const momentOf = (day: string | null) => (day && day < TODAY ? `${day}T12:00` : NOW);
export function commandOf(a: Action, e: EventRec, x: Filled): AnyCommand {
  const on = { key: a.id, eventId: e.id };
  switch (a.kind) {
    case 'answered': return { ...on, type: 'logContact', channel: e.channel, at: x.at, confirmed: true, next: x.plan === 'on' ? { on: x.on } : { none: x.none } };
    case 'replied': return { ...on, type: 'recordReply', at: x.at, note: x.text };
    case 'remind': return { ...on, type: 'remind', on: x.on, why: x.text, ...(a.own && { internal: true }) };
    case 'note': return { ...on, type: 'note', text: x.text };
    case 'done': return { ...on, type: 'done', done: true };
    case 'step': return { ...on, type: 'step', stepId: a.step_id ?? '', done: true };
    case 'payment': return { ...on, type: 'pay', kind: 'payment', on: x.at.slice(0, 10), amount: x.amount, how: x.how, note: '', ...(x.over && { over: true }), confirmed: x.sure };
    case 'close': return { ...on, type: 'lose', reason: x.text };
  }
}
