// Which blocks Today shows beside the one thing to do, and in what order. Each person's own choice, kept on their device.
export const BLOCKS = [['new', 'New opportunities', 'main'], ['held', 'Do not contact', 'main'], ['jobs', 'Next jobs', 'side'], ['clash', 'Date conflicts', 'side']] as const;
export type Block = (typeof BLOCKS)[number][0];
export interface Look { off: Block[]; order: Block[] }
const ALL = BLOCKS.map(([id]) => id), known = (x: unknown): Block[] => (Array.isArray(x) ? ALL.filter((id) => x.includes(id)) : []);

/** What the device kept, or the usual page when there is nothing or it cannot be read. A block added later stands at the end. */
export function lookFrom(kept: string | null): Look {
  let x: { off?: unknown; order?: unknown } | null = null;
  try { x = JSON.parse(kept ?? 'null'); } catch { /* the usual page */ }
  const order = Array.isArray(x?.order) ? [...new Set(x.order as Block[])].filter((id) => ALL.includes(id)) : [];
  return { off: known(x?.off), order: [...order, ...ALL.filter((id) => !order.includes(id))] };
}
/** The blocks of one column, in this person's order. */
export const column = (l: Look, side: 'main' | 'side') => l.order.filter((id) => BLOCKS.some(([b, , s]) => b === id && s === side));
/** One place up in its column, or down for the first. */
export function moved(l: Look, id: Block): Look {
  const col = column(l, BLOCKS.find(([b]) => b === id)![2]), at = col.indexOf(id), other = col[at ? at - 1 : 1];
  return other ? { ...l, order: l.order.map((x) => (x === id ? other : x === other ? id : x)) } : l;
}
