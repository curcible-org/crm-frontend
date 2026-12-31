// How a notification is shown: when it was, and which ones are new.
export interface Notice { id: string; kind: string; title: string; detail: string; /** what it opens */ page: string; at: string; read: boolean }

/** Short, on this device's own clock: 5 min, 3 h, Yesterday, Mon, Dec 3. */
export function ago(at: string, now = Date.now()): string {
  const t = Date.parse(at), min = Math.floor((now - t) / 60_000), day = (x: number) => new Date(x).setHours(0, 0, 0, 0), days = Math.round((day(now) - day(t)) / 86_400_000);
  if (min < 1) return 'Now';
  if (min < 60) return `${min} min`;
  if (days < 1) return `${Math.floor(min / 60)} h`;
  if (days === 1) return 'Yesterday';
  return new Date(t).toLocaleDateString('en-US', days < 7 ? { weekday: 'short' } : { month: 'short', day: 'numeric' });
}
/** New ones first, then the others. A group with nothing in it is left out. */
export const split = (all: Notice[]): [string, Notice[]][] => ([['New', all.filter((n) => !n.read)], ['Earlier', all.filter((n) => n.read)]] as [string, Notice[]][]).filter(([, l]) => l.length > 0);
/** Whether to offer alerts: a "Not now" on this device is good for 30 days. */
export const askAgain = (later: string | null, now = Date.now()) => !(now - Number(later ?? 0) < 30 * 86_400_000);
