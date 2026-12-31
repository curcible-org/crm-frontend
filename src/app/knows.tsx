// What Wayland knows about the business, to read and to change. The setup talk (Onboarding.tsx) and Settings show the same.
import { KNOWS, isList, type Known, type Typed } from '../core/setup.ts';
import { Field } from './forms.tsx';
import type { Errors } from './store.tsx';

/** A name and what is known. What nobody said is left out, or says so when it is needed. */
export const Rows = ({ rows }: { rows: [string, string | string[] | null | undefined, boolean?][] }) => <dl className="knows">{rows.filter(([, v, need]) => need || v?.length).map(([name, v]) => <div key={name}><dt>{name}</dt><dd>{!v?.length ? <span className="none">Not said yet</span> : Array.isArray(v) ? v.join(', ') : v}</dd></div>)}</dl>;
export const knownRows = (k: Partial<Known>, need?: 'target_clients'): [string, string | string[] | undefined, boolean?][] => KNOWS.map(([key, name]) => [name, k[key], key === need]);
export function KnowsFields({ value, put, errors }: { value: Typed; put: (v: Typed) => void; errors: Errors }) {
  return <>{KNOWS.map(([key, name]) => <Field key={key} label={name} error={errors?.[key]} hint={key === 'avoids' ? 'Kinds of work or jobs, one per line. Every search is told to leave them out.' : isList(key) ? 'One per line' : undefined}>
    {(a) => <textarea {...a} rows={2} value={value[key]} onChange={(e) => put({ ...value, [key]: e.target.value })} />}</Field>)}</>;
}
