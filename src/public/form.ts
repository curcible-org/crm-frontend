// The page that a studio's visitors see. It knows nothing about the CRM, keeps nothing, and every text is put in as plain text.
import { BY, ORDER, OTHER, missing, references, type About, type By, type Typed } from './check.ts';
import './form.css';

const main = document.getElementById('form')!, id = /\/f\/([^/]+)\/?$/.exec(location.pathname)?.[1] ?? '', url = `/api/public/forms/${encodeURIComponent(id)}`;
type Kid = Node | string | null | undefined | false;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, with_: Record<string, string | boolean> = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const x = document.createElement(tag); for (const [k, v] of Object.entries(with_)) if (v !== false) x.setAttribute(k, v === true ? '' : v);
  x.append(...kids.filter((k): k is Node | string => !!k)); return x;
}
const ask = (init: RequestInit = {}) => fetch(url, { ...init, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(30_000) });
const show = (title: string, ...kids: Kid[]) => { const h = el('h1', { tabindex: '-1' }, title); main.replaceChildren(h, ...kids.filter((k): k is Node | string => !!k)); return h; };

function build(about: About, again: () => void) {
  let stamp = about.stamp, busy = false, sent: { h: string; parts: Node[] } | null = null;
  const refer = references(() => crypto.randomUUID()), asks = (x: string) => about.ask.includes(x);
  // The stamp is good for a day. A page that stays open gets a new one long before that.
  setInterval(() => void ask().then(async (r) => { if (r.ok) stamp = ((await r.json()) as About).stamp; }).catch(() => undefined), 12 * 3600_000);

  const field = (key: string, label: string, input: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, hint = '') => {
    input.id = key; input.setAttribute('name', key); const err = el('p', { class: 'err', id: `${key}-err`, hidden: true });
    if (hint) input.setAttribute('aria-describedby', `${key}-hint`);
    return el('div', { class: 'field' }, el('label', { for: key }, label), input, hint && el('p', { class: 'hint', id: `${key}-hint` }, hint), err);
  };
  const name = el('input', { autocomplete: 'name', maxlength: '120', required: true }), address = el('input', { maxlength: '200', required: true }), kind = el('select', { required: true }, el('option', { value: '' }, 'Choose'), ...[...about.kinds.filter((k) => k !== OTHER), OTHER].map((k) => el('option', { value: k }, k)));
  const day = el('input', { type: 'date' }), place = el('input', { maxlength: '200', autocomplete: 'off' }), words = el('textarea', { rows: '5', maxlength: '4000', required: true }), website = el('input', { name: 'website', tabindex: '-1', autocomplete: 'off' });
  const where = field('address', '', address), radios = (Object.keys(BY) as By[]).map((b) => el('input', { type: 'radio', name: 'reply_by', value: b, ...(b === 'text' && { checked: true }) }));
  const by = () => radios.find((r) => r.checked)!.value as By, turn = () => { const b = BY[by()]; where.querySelector('label')!.textContent = b.address; address.type = b.type; address.setAttribute('autocomplete', b.auto); };
  for (const r of radios) r.addEventListener('change', () => { turn(); address.value = ''; mark({}); }); turn();
  const wrong = el('p', { class: 'formerr', role: 'alert', tabindex: '-1', hidden: true }), button = el('button', { type: 'submit' }, 'Send');
  const form = el('form', { novalidate: true }, wrong, field('name', 'Your name', name),
    el('fieldset', {}, el('legend', {}, 'How should we answer you?'), el('div', { class: 'opts' }, ...radios.map((r) => el('label', {}, r, BY[r.value as By].label)))), where,
    field('kind', 'What is it about?', kind), asks('day') && field('day', 'Date', day, 'Leave it empty if you do not know yet.'), asks('place') && field('place', 'City or venue', place, 'Optional'), asks('words') && field('words', 'What matters to you?', words),
    // People never see or reach this one. Programs that fill in everything do.
    el('div', { class: 'away', 'aria-hidden': 'true' }, el('label', {}, 'Leave this empty', website)), button,
    about.privacy_url?.startsWith('https://') && el('p', { class: 'hint' }, el('a', { href: about.privacy_url, target: '_blank', rel: 'noopener noreferrer' }, 'How we use what you send', el('span', { class: 'sr' }, ' (opens a new page)'))));
  const boxes: Record<string, HTMLElement> = { name, reply_by: radios[0], address, kind, day, place, words };
  const mark = (e: Record<string, string>, jump = false) => {
    for (const k of ORDER) { const p = form.querySelector<HTMLElement>(`#${k}-err`), x = boxes[k]; if (!p) continue; p.textContent = e[k] ?? ''; p.hidden = !e[k]; if (e[k]) x.setAttribute('aria-invalid', 'true'); else x.removeAttribute('aria-invalid'); const ids = [form.querySelector(`#${k}-hint`) && `${k}-hint`, e[k] && `${k}-err`].filter(Boolean).join(' '); if (ids) x.setAttribute('aria-describedby', ids); else x.removeAttribute('aria-describedby'); }
    const rest = Object.entries(e).filter(([k]) => !form.querySelector(`#${k}-err`)).map(([, v]) => v); wrong.textContent = rest[0] ?? ''; wrong.hidden = !rest.length;
    if (jump) { const first = ORDER.find((k) => e[k] && form.contains(boxes[k])); (rest.length || !first ? wrong : boxes[first]).focus(); }
  };
  const open = () => show(about.studio, ...(about.welcome ? [el('p', { class: 'welcome' }, about.welcome)] : []), form), thank = () => { const h = show(sent!.h, ...sent!.parts); h.focus(); scrollTo(0, 0); };

  form.addEventListener('submit', (e) => { e.preventDefault(); void send(); });
  async function send() {
    if (busy) return;
    const t: Typed = { name: name.value.trim(), reply_by: by(), address: address.value.trim(), kind: kind.value, day: asks('day') ? day.value : '', place: asks('place') ? place.value.trim() : '', words: asks('words') ? words.value.trim() : '', website: website.value }, bad = missing(t, about.ask);
    if (day.validity.badInput) bad.day = 'Enter the whole date, or leave it empty.';
    if (Object.keys(bad).length) return mark(bad, true);
    mark({}); busy = true; button.textContent = 'Sending'; button.setAttribute('aria-disabled', 'true');
    try {
      const r = await ask({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: refer(t), stamp, ...t }) }), x = await r.json().catch(() => ({})) as { code?: string; thanks?: string; errors?: Record<string, string>; elsewhere?: string; detail?: unknown };
      if (r.ok && x.code) {
        sent = { h: 'Thank you', parts: [...(x.thanks ? [el('p', { class: 'welcome' }, x.thanks)] : []), el('p', {}, `${about.studio} answers you ${BY[t.reply_by].says}. Your reference is `, el('strong', { class: 'code' }, x.code), '.')] };
        history.pushState({ sent: true }, ''); thank();
      } else if (r.status === 404) again();
      else if (r.status === 422 && x.errors) mark(x.errors, true);
      else if (r.status === 429) mark({ form: `Please try again later.${x.elsewhere ? ` You can also reach us here: ${x.elsewhere}` : ''}` }, true);
      else mark({ form: 'This was not sent. Your words are still here. Try again in a moment.' }, true);
    } catch { mark({ form: 'No answer came. Check your connection, then press Send again. It will not arrive twice.' }, true); }
    finally { busy = false; button.textContent = 'Send'; button.removeAttribute('aria-disabled'); }
  }
  // Going back from the thank-you shows the form as it was filled in.
  addEventListener('popstate', (e) => { if ((e.state as { sent?: boolean } | null)?.sent && sent) thank(); else if (form.isConnected === false) open().focus(); });
  document.title = `Enquiry, ${about.studio}`; open();
}
async function start() {
  const closed = () => { document.title = 'This form is closed'; show('This form is closed').focus(); }, retry = el('button', { type: 'button' }, 'Try again'); retry.addEventListener('click', () => void start());
  if (!id) return closed();
  try { const r = await ask(); if (r.status === 404) closed(); else if (!r.ok) throw r; else build(await r.json() as About, closed); }
  catch { show('The form did not load', el('p', {}, 'Check your connection.'), retry); }
}
void start();
