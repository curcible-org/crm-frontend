// The studio's records: read from the server, refreshed while the page is open, and changed only by the server.
// The rules also run here, so a wrong field is pointed out at once. The server always decides.
import { act, isRemote, type AnyCommand } from '../core/crm.ts';
import { setNow } from '../core/model.ts';
import { setTeam, type Member, type Studio } from '../core/studio.ts';
import { ApiError, OFFLINE, get, post } from './api.ts';

export interface Saved { ok: boolean; message: string; errors?: Record<string, string>; replayed?: boolean; subjectId?: string; matches?: Same[]; unsure?: boolean }
/** Somebody on file with the same number or email. A person decides whether it is them. */
export interface Same { contactId: string; name: string; eventIds: string[] }
interface Answer { state: Studio; version: number; now: string; team?: Member[] }
interface Reply extends Answer { ok: boolean; message: string; errors?: Record<string, string>; replayed?: boolean; subject_id?: string; matches?: Same[] }
/** These depend on other records, so only the server may refuse because of them. */
const SHARED = ['form', 'room', 'by', 'more', 'to', 'match'];
export const CONFLICT = 'Someone else changed this while you were working. Check it, then save again.';

export class Sync {
  state: Studio | null = null; version = -1; load: 'loading' | 'ready' | 'failed' = 'loading'; offline = false;
  private heard = new Set<() => void>(); private team: Member[] = []; private clock = { now: '', at: 0 }; private going = new Map<string, Promise<Saved>>(); private timer?: ReturnType<typeof setInterval>; private over = false;
  subscribe = (f: () => void) => { this.heard.add(f); return () => { this.heard.delete(f); }; };
  /** A new object each time something changed. */
  snapshot = { n: 0 };
  private tell() { this.snapshot = { n: this.snapshot.n + 1 }; this.heard.forEach((f) => f()); }

  open() { this.over = false; void this.refresh(); this.timer = setInterval(() => { if (typeof document === 'undefined' || !document.hidden) void this.refresh(); this.tick(); }, 15_000); }
  close() { this.over = true; clearInterval(this.timer); }
  /** The studio's clock, moved on by the time that passed here. */
  private time() { return new Date(Date.parse(`${this.clock.now}Z`) + Math.floor((Date.now() - this.clock.at) / 6e4) * 6e4).toISOString().slice(0, 16); }
  private shown = '';
  tick() { if (!this.state || this.over) return; const t = this.time(); if (t === this.shown) return; this.shown = t; setNow(t); this.state = { ...this.state }; this.tell(); }

  private take(a: Answer) {
    if (this.over || a.version < this.version) return; // a late answer never replaces a newer one
    this.clock = { now: a.now, at: Date.now() }; this.shown = a.now; setNow(a.now);
    if (a.team) this.team = a.team.map((m) => (m.id === 'you' ? { ...m, name: 'You', full: m.name } : m));
    setTeam(this.team);
    // The server keeps `sources`, `jobs` and `seq` for itself; the shared rules here still name them.
    this.state = { sources: [], jobs: [], seq: 0, ...(a.state as Partial<Studio>), receipts: {}, failNextSave: false } as unknown as Studio; this.version = a.version; this.load = 'ready'; this.offline = false;
  }
  /** `on` is the day that these records were read, not the day on this page's clock, which can pass midnight first. */
  /** True when the server answered and the records here are as it has them. */
  async refresh(whole = false): Promise<boolean> {
    try {
      const a = await get<Answer | null>(`/state${this.version >= 0 && !whole ? `?since=${this.version}&on=${this.clock.now.slice(0, 10)}` : ''}`);
      if (this.over) return false;
      if (a) { this.take(a); this.tell(); } else if (this.offline) { this.offline = false; this.tell(); }
      return true;
    } catch (e) {
      if (this.over || (e instanceof ApiError && e.status === 401)) return false;
      if (this.load === 'ready') this.offline = true; else this.load = 'failed';
      this.tell();
      return false;
    }
  }
  /** Reads everything again. A page that is already showing stays, so nothing on it is lost. */
  again() { if (!this.state) { this.load = 'loading'; this.tell(); } return this.refresh(true); }

  /** Saves one action. Pressing twice while it is being saved sends it once. */
  run(command: AnyCommand, sent = ''): Promise<Saved> {
    const same = JSON.stringify({ ...command, key: '' }), busy = this.going.get(same);
    if (busy) return busy;
    const p = this.send(command, sent).finally(() => this.going.delete(same));
    this.going.set(same, p);
    return p;
  }
  private async send(command: AnyCommand, sent: string): Promise<Saved> {
    if (!this.state) return { ok: false, message: OFFLINE, errors: { form: OFFLINE } };
    if (!isRemote(command)) {
      const r = act(this.state, command, sent), wrong = Object.keys(r.errors ?? {});
      if (!r.ok && wrong.length && !wrong.some((k) => SHARED.includes(k))) return { ok: false, message: r.message, errors: r.errors };
    }
    try {
      const r = await post<Reply>('/commands', { command: command.type === 'logContact' && sent.trim() ? { ...command, sent } : command, seen: this.version });
      if (this.over) return { ok: false, message: 'You changed business.', errors: { form: 'You changed business.' } };
      this.take(r); this.tell();
      return { ok: r.ok, message: r.message, errors: r.errors, replayed: r.replayed, subjectId: r.subject_id ?? undefined, matches: r.matches };
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0, text = status ? (e as Error).message : 'Not saved yet. The server did not answer. What you typed is still here. Try again, it is never recorded twice.';
      if (!status && !this.over) { this.offline = true; this.tell(); }
      return { ok: false, message: text, errors: { form: text }, unsure: !status };
    }
  }
}
