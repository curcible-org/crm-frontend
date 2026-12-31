// The page that a studio's visitors see. It knows nothing about the CRM, keeps nothing but a random reference while a send is unanswered
// and that it may have arrived, and every text is put in as plain text.
import { BY, ORDER, OTHER, dayWords, missing, tagOf, timeWords, zoneWords, references, type About, type By, type Kept, type Typed } from './check.ts';
import './form.css';

const main = document.getElementById('form')!, id = /\/f\/([^/]+)\/?$/.exec(location.pathname)?.[1] ?? '', url = `/api/public/forms/${encodeURIComponent(id)}`;
// Which message brought them here, when it was one to a found lead. Only the server can read it.
const lead = new URLSearchParams(location.search).get('l')?.slice(0, 80);
// Where the studio put this link, when it said so in the link itself.
const from = new URLSearchParams(location.search).get('from');
type Kid = Node | string | null | undefined | false;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, with_: Record<string, string | boolean> = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const x = document.createElement(tag); for (const [k, v] of Object.entries(with_)) if (v !== false) x.setAttribute(k, v === true ? '' : v);
  x.append(...kids.filter((k): k is Node | string => !!k)); return x;
}
const ask = (init: RequestInit = {}) => fetch(url, { ...init, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(30_000) });
// The reference stays with this entry of the tab's history, so a reload keeps it and closing the tab forgets it. Nothing is stored.
const kept = {
  get: () => { const s = history.state as Kept; return s?.ref ? s : null; },
  set: (x: Kept) => history.replaceState(x, ''),
};
const DOUBT = 'Your earlier enquiry may have reached us. We couldn’t confirm these changes.', DIRECT = 'Please contact us directly to check.';
const show = (title: string, ...kids: Kid[]) => { main.className = ''; const h = el('h1', { tabindex: '-1' }, title); main.replaceChildren(h, ...kids.filter((k): k is Node | string => !!k)); return h; };

function build(about: About, again: () => void) {
  let stamp = about.stamp, busy = false, sent: { h: string; parts: Node[] } | null = null;
  const refer = references(() => crypto.randomUUID(), kept), asks = (x: string) => about.ask.includes(x);
  // The stamp is good for a day. A page that stays open gets a new one long before that.
  setInterval(() => void ask().then(async (r) => { if (r.ok) stamp = ((await r.json()) as About).stamp; }).catch(() => undefined), 12 * 3600_000);

  const field = (key: string, label: string, input: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, hint = '') => {
    input.id = key; input.setAttribute('name', key); const err = el('p', { class: 'err', id: `${key}-err`, hidden: true });
    if (hint) input.setAttribute('aria-describedby', `${key}-hint`);
    return el('div', { class: 'field' }, el('label', { for: key }, label), input, hint && el('p', { class: 'hint', id: `${key}-hint` }, hint), err);
  };
  const name = el('input', { autocomplete: 'name', maxlength: '120', required: true }), address = el('input', { maxlength: '200', required: true }), kind = el('select', { required: true }, el('option', { value: '' }, 'Choose'), ...[...about.kinds.filter((k) => k !== OTHER), OTHER].map((k) => el('option', { value: k }, k)));
  const other = el('input', { maxlength: '200' }), known = about.heard?.find((h) => tagOf(h) === from), heard = el('select', {}, el('option', { value: '' }, 'Choose'), ...(about.heard ?? []).map((h) => el('option', { value: h }, h))); if (known) heard.value = known;
  const day = el('input', { type: 'date' }), place = el('input', { maxlength: '200', autocomplete: 'off' }), words = el('textarea', { rows: '5', maxlength: '4000', required: true }), website = el('input', { name: 'website', tabindex: '-1', autocomplete: 'off' });
  const where = field('address', '', address), second = field('other', '', other, 'Optional, in case we cannot reach you the first way.'), radios = (Object.keys(BY) as By[]).map((b) => el('input', { type: 'radio', name: 'reply_by', value: b, ...(b === 'text' && { checked: true }) }));
  const by = () => radios.find((r) => r.checked)!.value as By, turn = () => { const b = BY[by()]; where.querySelector('label')!.textContent = b.address; address.type = b.type; address.setAttribute('autocomplete', b.auto); const o = BY[by() === 'email' ? 'phone' : 'email']; second.querySelector('label')!.textContent = o.address; other.type = o.type; other.setAttribute('autocomplete', o.auto); };
  // A time for a call, only for somebody who wants to be called and where the studio offers it.
  const callDay = el('select', {}), callTime = el('select', { 'aria-label': 'Time of the call' });
  const times = () => { callTime.replaceChildren(el('option', { value: '' }, 'Choose a time'), ...(about.calls?.times[callDay.value] ?? []).map((t) => el('option', { value: t }, timeWords(t)))); callTime.hidden = !callDay.value; };
  const days = () => { const was = [callDay.value, callTime.value]; callDay.replaceChildren(el('option', { value: '' }, 'Any time'), ...Object.keys(about.calls?.times ?? {}).map((d) => el('option', { value: d }, dayWords(d)))); callDay.value = was[0]; if (callDay.selectedIndex < 0) callDay.value = ''; times(); callTime.value = was[1]; if (callTime.selectedIndex < 0) callTime.value = ''; };
  callDay.addEventListener('change', times); days();
  const call = about.calls && field('call', 'When should we call you?', callDay, `${about.calls.minutes} minutes, in ${zoneWords(about.calls.timezone)}`); if (call) callDay.after(callTime);
  const calling = () => { if (call) call.hidden = by() !== 'phone'; }; for (const r of radios) r.addEventListener('change', calling); calling();
  for (const r of radios) r.addEventListener('change', () => { const was = address.type; turn(); if (address.type !== was) [address.value, other.value] = [other.value, address.value]; mark({}); }); turn();
  // Stays while an earlier try may have arrived, whatever is said below it.
  const doubt = el('p', { class: 'doubt', role: 'status', hidden: true }, DOUBT), doubts = () => { doubt.hidden = !refer.unsure(); };
  const wrong = el('p', { class: 'formerr', role: 'alert', tabindex: '-1', hidden: true }), button = el('button', { type: 'submit' }, 'Send');
  const form = el('form', { novalidate: true }, doubt, wrong, field('name', 'Your name', name),
    el('fieldset', {}, el('legend', {}, 'How should we answer you?'), el('div', { class: 'opts' }, ...radios.map((r) => el('label', {}, r, BY[r.value as By].label)))), where, second, call,
    field('kind', 'What is it about?', kind), asks('day') && field('day', 'Date', day, 'Leave it empty if you do not know yet.'), asks('place') && field('place', 'City or venue', place, 'Optional'), asks('words') && field('words', 'What matters to you?', words), asks('heard') && !!about.heard?.length && !known && field('heard', 'How did you find us?', heard, 'Optional'),
    // People never see or reach this one. Programs that fill in everything do.
    el('div', { class: 'away', 'aria-hidden': 'true' }, el('label', {}, 'Leave this empty', website)), button,
    about.privacy_url?.startsWith('https://') && el('p', { class: 'hint' }, el('a', { href: about.privacy_url, target: '_blank', rel: 'noopener noreferrer' }, 'How we use what you send', el('span', { class: 'sr' }, ' (opens a new page)'))));
  const boxes: Record<string, HTMLElement> = { name, reply_by: radios[0], address, other, call: callDay, kind, day, place, words, heard };
  const mark = (e: Record<string, string>, jump = false) => {
    for (const k of ORDER) { const p = form.querySelector<HTMLElement>(`#${k}-err`), x = boxes[k]; if (!p) continue; p.textContent = e[k] ?? ''; p.hidden = !e[k]; if (e[k]) x.setAttribute('aria-invalid', 'true'); else x.removeAttribute('aria-invalid'); const ids = [form.querySelector(`#${k}-hint`) && `${k}-hint`, e[k] && `${k}-err`].filter(Boolean).join(' '); if (ids) x.setAttribute('aria-describedby', ids); else x.removeAttribute('aria-describedby'); }
    const rest = Object.entries(e).filter(([k]) => !form.querySelector(`#${k}-err`)).map(([, v]) => v); wrong.textContent = rest[0] ?? ''; wrong.hidden = !rest.length;
    if (jump) { const first = ORDER.find((k) => e[k] && form.contains(boxes[k])); (rest.length || !first ? wrong : boxes[first]).focus(); }
  };
  const open = () => show(about.studio, ...(about.welcome ? [el('p', { class: 'welcome' }, about.welcome)] : []), form), thank = () => { const h = show(sent!.h, ...sent!.parts); h.focus(); scrollTo(0, 0); };

  form.addEventListener('submit', (e) => { e.preventDefault(); void send(); });
  async function send() {
    if (busy) return;
    const t: Typed = { name: name.value.trim(), reply_by: by(), address: address.value.trim(), kind: kind.value, day: asks('day') ? day.value : '', place: asks('place') ? place.value.trim() : '', words: asks('words') ? words.value.trim() : '', website: website.value, ...(other.value.trim() && { other: other.value.trim() }), ...((known || asks('heard')) && heard.value && { heard: heard.value }), ...(call && by() === 'phone' && callDay.value && { call: `${callDay.value}T${callTime.value}` }) }, bad = missing(t, about.ask);
    if (t.call && !callTime.value) bad.call = 'Choose a time, or “Any time”.';
    if (day.validity.badInput) bad.day = 'Enter the whole date, or leave it empty.';
    if (Object.keys(bad).length) return mark(bad, true);
    mark({}); busy = true; button.textContent = 'Sending'; button.setAttribute('aria-disabled', 'true');
    try {
      const r = await ask({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: refer(t), stamp, ...t, ...(lead && { lead }) }) }), x = await r.json().catch(() => ({})) as { code?: string; thanks?: string; errors?: Record<string, string>; elsewhere?: string; detail?: unknown };
      if (r.status === 404 || r.status === 429 || (r.status === 422 && x.errors)) refer.refused();
      if (r.ok && x.code) {
        const called = t.call && el('p', {}, 'You asked for a call on ', el('strong', {}, `${dayWords(t.call.slice(0, 10))} at ${timeWords(t.call.slice(11))}`), `, ${zoneWords(about.calls!.timezone)}.`);
        refer.done(); doubts(); sent = { h: 'Thank you', parts: [...(x.thanks ? [el('p', { class: 'welcome' }, x.thanks)] : []), ...(called ? [called] : []), el('p', {}, `${about.studio} answers you ${BY[t.reply_by].says}. Your reference is `, el('strong', { class: 'code' }, x.code), '.')] };
        history.pushState({ sent: true }, ''); thank();
      } else if (r.status === 404 && !refer.unsure()) again();
      // The form stays, with what was typed: an earlier try may be waiting in the studio.
      else if (r.status === 404) mark({ form: `This form is now closed, so it can’t be sent from here. ${DIRECT}` }, true);
      else if (r.status === 422 && x.errors) {
        // Somebody else was faster: show what is free now.
        if (x.errors.call) { const now = await ask().then((a) => (a.ok ? a.json() : null), () => null) as About | null; if (now?.calls) { about.calls = now.calls; days(); } }
        mark(x.errors, true);
      }
      else if (r.status === 429) mark({ form: `Please try again later.${x.elsewhere ? ` You can also reach us here: ${x.elsewhere}` : ''}` }, true);
      // Anything else, such as a server error, can come after the enquiry was saved.
      else mark({ form: 'We couldn’t confirm that this arrived. Your words are still here. Press Send again in a moment. It will not arrive twice.' }, true);
    } catch { mark({ form: 'No answer came. Check your connection, then press Send again. It will not arrive twice.' }, true); }
    finally { doubts(); busy = false; button.textContent = 'Send'; button.removeAttribute('aria-disabled'); }
  }
  // Going back from the thank-you shows the form as it was filled in.
  addEventListener('popstate', (e) => { if ((e.state as { sent?: boolean } | null)?.sent && sent) thank(); else if (form.isConnected === false) open().focus(); });
  document.title = `Enquiry, ${about.studio}`; doubts(); open();
}
async function start() {
  // For the pages without the form, after a reload.
  const doubt = () => kept.get()?.unsure && el('p', { class: 'doubt' }, `${DOUBT} ${DIRECT}`);
  const closed = () => { document.title = 'This form is closed'; show('This form is closed', doubt() || el('p', {}, 'New enquiries can’t be sent from here. Please contact the business directly.')).focus(); main.className = 'sad closed'; }, retry = el('button', { type: 'button' }, 'Try again'); retry.addEventListener('click', () => void start());
  if (!id) return closed();
  try { const r = await ask(); if (r.status === 404) closed(); else if (!r.ok) throw r; else build(await r.json() as About, closed); }
  catch { show('The form did not load', doubt(), el('p', {}, 'Check your connection, then try again.'), retry); main.className = 'sad'; }
}
void start();
