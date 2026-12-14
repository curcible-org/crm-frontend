// Settings, Price list: what the studio sells. A quote copies a package, so changing one here never changes a quote.
import { useState } from 'react';
import { EXAMPLE, formatCents } from '../core/money.ts';
import type { Money, Package } from '../core/stage2.ts';
import { service } from '../app/leadchat.ts';
import { Currency, Field, FormError, useErrorFocus } from '../app/forms.tsx';
import { useMe } from '../app/session.ts';
import { focusOn, useForm, useKept, useStore } from '../app/store.tsx';

export function Prices({ owner }: { owner: boolean }) {
  const { state, run, newKey } = useStore(), all = [...(state.packages ?? [])].sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name)), [open, setOpen] = useState('');
  const close = () => { setOpen(''); focusOn('#set-prices h2'); };
  return <>{all.length ? <ul className="people prices">{all.map((p) => <li key={p.id}><strong>{p.name}</strong><span>{p.currency} {formatCents(p.cents)}{p.service && `, ${service(p.service).toLowerCase()}`}{!p.active && '. Not offered any more'}{p.includes.length > 0 && <small>{p.includes.join(', ')}</small>}</span>
      {owner && <span className="rowacts"><button className="btn small" aria-expanded={open === p.id} aria-label={`Change ${p.name}`} onClick={() => setOpen(open === p.id ? '' : p.id)}>Change</button><button className="btn small" aria-label={`${p.active ? 'Stop offering' : 'Offer again:'} ${p.name}`} onClick={() => void run({ type: 'packageOff', key: newKey(), id: p.id, off: p.active })}>{p.active ? 'Stop offering' : 'Offer again'}</button></span>}
      {open === p.id && <Edit key={p.id} p={p} done={close} />}</li>)}</ul> : <p>{owner ? 'Nothing here yet. Add what you sell, and a quote takes one press.' : 'There are no packages yet. An owner can add them.'}</p>}
    {owner && <Edit key="new" done={() => undefined} />}</>;
}
function Edit({ p, done }: { p?: Package; done: () => void }) {
  const { workspace: w } = useMe(), k = `s:price:${p?.id ?? 'new'}:`, f = useForm(k, done), x = f.errors, ref = useErrorFocus(x);
  const [name, setName] = useKept(`${k}name`, p?.name ?? ''), [kind, setKind] = useKept(`${k}kind`, p?.service ?? ''), [includes, setIncludes] = useKept(`${k}includes`, p?.includes.join('\n') ?? ''), [amount, setAmount] = useKept(`${k}amount`, p ? formatCents(p.cents) : ''), [currency, setCurrency] = useKept<Money | ''>(`${k}currency`, p?.currency ?? w.currency);
  const kinds = [...new Set([...(w.services ?? []), ...(p?.service ? [p.service] : [])])];
  return <form ref={ref} className={p ? 'wide' : ''} data-form="package" noValidate onSubmit={(e) => { e.preventDefault(); void f.send({ type: 'package', key: f.key, ...(p && { id: p.id }), name: name.trim(), service: kind || null, includes: includes.split('\n').map((l) => l.trim()).filter(Boolean), amount, currency }); }}>{!p && <h3>Add a package</h3>}<FormError text={x?.form} />
    <div className="pair"><Field label="Name" error={x?.name} hint="For example: Wedding, 8 hours">{(a) => <input {...a} value={name} maxLength={100} autoComplete="off" onChange={(e) => setName(e.target.value)} />}</Field><Field label="Kind of shoot" error={x?.service} hint={kinds.length ? 'Used to say what a found lead may pay.' : 'Say what you photograph under Studio first.'}>{(a) => <select {...a} value={kind} onChange={(e) => setKind(e.target.value)}><option value="">Any kind</option>{kinds.map((s) => <option key={s} value={s}>{service(s)}</option>)}</select>}</Field></div>
    <div className="pair"><Field label="Price" error={x?.amount} hint={`For example ${EXAMPLE}.`}>{(a) => <input {...a} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field><Field label="Currency" error={x?.currency}>{(a) => <Currency a={a} value={currency} set={setCurrency} />}</Field></div>
    <Field label="What is included" error={x?.includes} hint="One thing on each line.">{(a) => <textarea {...a} rows={3} value={includes} onChange={(e) => setIncludes(e.target.value)} />}</Field>
    <p className="acts"><button className={`btn ${p ? '' : 'main'}`} type="submit" disabled={f.busy}>{f.busy ? 'Saving' : p ? 'Save' : 'Add package'}</button>{p && <button className="btn quiet" type="button" onClick={done}>Cancel</button>}</p>{p && <p className="hint">Quotes you already sent stay as they were.</p>}</form>;
}
