// What Wayland opens the day with: everything that needs somebody today in one list, the most urgent first.
import { NOW, TODAY, daysBetween } from './model.ts';
import { cash, lateMoney, owedText } from './payments.ts';
import { inWords, nameOf, placed, type Row } from './rules.ts';
import { buildToday, type Studio } from './studio.ts';

export type Kind = 'answer' | 'late' | 'money' | 'after' | 'today' | 'check';
export interface Line { key: string; id: string; kind: Kind; who: string; what: string; why: string; when: string; late: boolean; /** may not be written to, so it is never the one to start with */ blocked: boolean }

const lateBy = (day: string) => { const n = daysBetween(day, TODAY); return `${n} ${n === 1 ? 'day' : 'days'} late`; };
/** The order for this visit: what somebody skipped waits at the end, in the order it was skipped. */
export const inTurn = (lines: Line[], skipped: string[]) => [...lines.filter((l) => !skipped.includes(l.key)), ...skipped.flatMap((k) => lines.filter((l) => l.key === k))];
/** The same people and the same order as the page Today. `steps` are what is due after a job. */
export function linesOf(s: Studio, steps: { eventId: string; stepId: string; text: string; on: string }[]): Line[] {
  const groups = buildToday(s).groups, rows = (id: string) => groups.find((g) => g.id === id)?.rows ?? [], due = rows('today');
  const of = (kind: Kind, when: (r: Row) => string, late: (r: Row) => boolean) => (r: Row): Line => ({ key: r.id, id: r.id, kind, who: r.who, what: placed(r.title, r.place), why: inWords(r.why), when: when(r), late: late(r), blocked: !!r.blocked });
  return [
    ...rows('answer').map(of('answer', (r) => (r.owed.small === 'waiting' ? `Waiting ${r.owed.big}` : r.owed.big), () => false)),
    ...rows('overdue').map(of('late', (r) => `${r.owed.big} late`, () => true)),
    ...lateMoney(s).map(({ event: e, money: m }): Line => ({ key: `money:${e.id}`, id: e.id, kind: 'money', who: nameOf(s, e), what: placed(e.title, e.place), why: `${cash(m.late, m.currency)} late, ${owedText(s, e.id, m)} still owed`, when: m.late_since ? lateBy(m.late_since) : 'Late', late: true, blocked: false })),
    ...steps.flatMap((x): Line[] => { const e = s.events.find((y) => y.id === x.eventId), late = x.on < TODAY; return e ? [{ key: `${x.eventId}:${x.stepId}`, id: e.id, kind: 'after', who: nameOf(s, e), what: placed(e.title, e.place), why: x.text, when: late ? lateBy(x.on) : 'Today', late, blocked: false }] : []; }),
    ...[...due.filter((r) => r.task!.timed), ...due.filter((r) => !r.task!.timed)].map(of('today', (r) => r.owed.big, (r) => !!r.task!.timed && r.due <= NOW)),
    ...rows('verify').map(of('check', (r) => r.owed.big, () => false)),
  ];
}
