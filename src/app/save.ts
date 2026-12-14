import { useRef, useState } from 'react';
import { ApiError, said } from './api.ts';
import { useErrorFocus } from './forms.tsx';
import { useStore, type Errors } from './store.tsx';

/** A form whose answer does not come from the list of commands. */
export function useSave(prefix: string) {
  const { say, kept } = useStore(), [errors, setErrors] = useState<Errors>(), [busy, setBusy] = useState(false), going = useRef(false), ref = useErrorFocus(errors);
  /** `lost` is said when no answer came, for a save that would be done twice by trying again. */
  const save = async (bad: Record<string, string | false>, f: () => Promise<string>, lost?: string) => {
    const e = Object.fromEntries(Object.entries(bad).filter(([, v]) => v)) as Record<string, string>;
    if (going.current) return false;
    if (Object.keys(e).length) { setErrors(e); return false; }
    going.current = true; setBusy(true); setErrors(undefined);
    try { const words = await f(); for (const k of [...kept.keys()]) if (k.startsWith(prefix)) kept.delete(k); say(words); return true; }
    catch (x) { setErrors((x instanceof ApiError && x.errors) || { form: lost && x instanceof ApiError && (!x.status || x.status >= 500) ? lost : said(x) }); return false; } finally { going.current = false; setBusy(false); }
  };
  return { errors, busy, ref, save };
}
