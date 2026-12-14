// Bringing in a list of customers. The server reads the file and decides about each row; this is what a person sees and chooses.
export type Meaning = '' | 'name' | 'phone' | 'email' | 'note' | 'blocked';
export const MEANINGS: [Meaning, string][] = [['', 'Leave out'], ['name', 'Name'], ['phone', 'Phone number'], ['email', 'Email'], ['note', 'Note'], ['blocked', 'Do not contact']];
export type RowState = 'new' | 'known' | 'twice' | 'unread';
export const STATES: [RowState, string][] = [['new', 'New'], ['known', 'Already on file'], ['twice', 'Twice in this file'], ['unread', 'Can’t be read']];
export type Choice = 'skip' | 'fill' | 'add';
export interface FileRead { id: string; columns: string[]; guess: Meaning[]; encoding_note: string | null; sample: string[][]; rows: number }
export interface CheckRow { n: number; name: string; ways: { kind: 'phone' | 'email'; address: string }[]; blocked: boolean; state: RowState; why: string; /** `adds`: what is in the file and not on file */ matches: { id: string; name: string; adds: string[] }[] }
export interface Checked { counts: Record<RowState, number>; checked: string; rows: CheckRow[]; pages: number }
export interface Last { id: string; at: string; by: string; added: number; filled: number; until: string }
export interface Undone { removed: number; kept: { id: string; name: string; why: string }[] }

export const MAX = 2 * 1024 * 1024;
/** What can be said before the file is sent. The server looks at it again. */
export const unfit = (f: { name: string; size: number }) => (/\.(xlsx?|xlsm|numbers|ods)$/i.test(f.name) ? 'This is a spreadsheet file. Save it as CSV first, then choose that file.' : !f.size ? 'This file is empty.' : f.size > MAX ? 'This file is larger than 2 MB. Split it into smaller ones.' : '');
/** A row of the file as it will be read. Several columns can be one name, such as first and last. */
export function asRead(row: string[], columns: Meaning[]) { const of = (m: Meaning) => row.filter((x, i) => columns[i] === m && x); return { name: of('name').join(' '), ways: [...of('phone'), ...of('email')], note: of('note').join(', '), blocked: of('blocked').join(' ') }; }
export const wanting = (columns: Meaning[]) => (!columns.includes('name') ? 'Choose the column with the name.' : !columns.some((c) => c === 'phone' || c === 'email') ? 'Choose at least one column with a phone number or an email.' : '');
/** What an import does, with the choices so far. With `known` on "fill" only the server knows how many people miss something, so no number is given. */
export function plan(counts: Record<RowState, number>, known: 'skip' | 'fill', choices: Record<string, Choice>) {
  const all = Object.values(choices), add = counts.new + all.filter((c) => c === 'add').length, fill = all.filter((c) => c === 'fill').length, every = known === 'fill' && counts.known > all.length;
  return { add, fill, every, skip: counts.new + counts.twice + counts.unread + (every ? all.filter((c) => c !== 'fill').length : counts.known - fill) - add };
}
export const people = (n: number) => `${n.toLocaleString('en-CA')} ${n === 1 ? 'person' : 'people'}`;
