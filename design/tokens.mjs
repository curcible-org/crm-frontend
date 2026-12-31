// The colours of the app. Change a colour here, then run: npm run tokens
// How they are meant to be used is in docs/DESIGN.md.
// Tier 1, ramps: eleven steps each, every ramp on the same lightness scale, built in OKLCH around the four decided colours.
// Tier 2, roles: what a colour is for, per theme, pointing at a step. Components use roles only.
const L = { 50: .975, 100: .945, 200: .89, 300: .81, 400: .7, 500: .585, 600: .475, 700: .375, 800: .3, 900: .235, 950: .19 };
const lin = (u) => u <= .04045 ? u / 12.92 : ((u + .055) / 1.055) ** 2.4, gam = (u) => u <= .0031308 ? 12.92 * u : 1.055 * u ** (1 / 2.4) - .055;
export const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const lch = (h) => { const [r, g, b] = rgb(h).map((x) => lin(x / 255)), l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, B = .0259040371 * l + .7827717662 * m - .808675766 * s; return [.2104542553 * l + .793617785 * m - .0040720468 * s, Math.hypot(A, B), Math.atan2(B, A)]; };
const raw = (L, C, h) => { const a = C * Math.cos(h), b = C * Math.sin(h), l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s]; };
const hex = (l, c, h) => { let v = raw(l, c, h); while (c > 0 && v.some((x) => x < -.0005 || x > 1.0005)) v = raw(l, c -= .002, h); return '#' + v.map((x) => Math.round(255 * gam(Math.min(1, Math.max(0, x)))).toString(16).padStart(2, '0')).join(''); };
const shape = { 50: .1, 100: .2, 200: .4, 300: .66, 400: .92, 500: 1.08, 600: 1.06, 700: 1, 800: .8, 900: .58, 950: .46 };
const ramp = (h, C, curve, fixed) => Object.fromEntries(Object.keys(L).map((s) => [s, fixed[s] ?? hex(L[s], (curve[s] ?? 0) * C, h)]));
const [, cO, hO] = lch('#701f27'), [, cI, hI] = lch('#1f3f70'), [, cD, hD] = lch('#705255');
const quiet = { 50: .1, 100: .17, 200: .28, 300: .42, 400: .65, 500: .88, 600: 1, 700: .6, 800: .36, 900: .24, 950: .2 };
const signal = { ...shape, 50: .22, 100: .48, 200: .72, 300: .9 }; // status colours have to be recognised even as a pale ground
export const ramps = {
  oxblood: ramp(hO, cO, shape, { 700: '#701f27', 950: '#2b0c0f' }), ink: ramp(hI, cI, shape, { 700: '#1f3f70' }), dusk: ramp(hD, cD, quiet, { 600: '#705255' }),
  fern: ramp(2.93, .1, signal, {}), amber: ramp(1.45, .115, signal, {}), ember: ramp(.68, .17, signal, {}),
};
const R = [];
const role = (name, light, dark, usage) => R.push({ name, value: { light: /^[a-z]+-\d+$/.test(light) ? `{${light}}` : light, dark: /^[a-z]+-\d+$/.test(dark) ? `{${dark}}` : dark }, usage });
const a = (h, p) => `rgb(${rgb(h).join(' ')} / ${p})`, { oxblood: O, ink: I, dusk: D } = ramps, W = '#ffffff';
role('text-strong', 'oxblood-950', 'dusk-50', 'Names, headings and what a person has to read. On every surface.');
role('text-default', 'dusk-800', 'dusk-200', 'Running text, menu words, quiet buttons. On every surface.');
role('text-muted', 'dusk-700', 'dusk-300', 'Hints, dates, placeholders, words on a disabled control. On every surface.');
role('text-action', 'oxblood-700', 'oxblood-300', 'A link or the words of a soft button. On every surface.');
role('text-draft', 'ink-700', 'ink-300', 'Words that say Wayland wrote something. On every surface and on surface-draft.');
role('text-done', 'fern-700', 'fern-300', 'Done, as words. On every surface and on surface-done.');
role('text-wait', 'amber-800', 'amber-200', 'Waiting, as words. On surface-wait.');
role('text-late', 'ember-700', 'ember-300', 'Late, blocked or failed, as words. On every surface and on surface-late.');
role('text-on-fill', W, W, 'Words and icons on fill-decide and fill-draft.');
role('text-on-done', W, 'fern-950', 'The tick on fill-done.');
role('fill-decide', 'oxblood-700', 'oxblood-600', 'What a person decides: the one filled button, a switch that is on, a count that waits for them.');
role('fill-decide-hover', 'oxblood-800', 'oxblood-700', 'fill-decide under the pointer.');
role('fill-decide-pressed', 'oxblood-900', 'oxblood-800', 'fill-decide while it is pressed.');
role('fill-draft', 'ink-700', 'ink-600', 'What Wayland proposes: its mark. Never a button.');
role('fill-done', 'fern-600', 'fern-300', 'The tick a button turns into, the dot that says up to date.');
role('surface-page', 'dusk-50', 'dusk-900', 'The ground under the four glows.');
role('surface-frame', a(W, .42), a(W, .035), 'Glass. Menu rail, top bar, side panel, bar on a phone.');
role('surface-card', a(W, .5), a(W, .06), 'Glass. What belongs together: a person, a figure, a list.');
role('surface-card-hover', a(W, .8), a(W, .1), 'A card that opens something, under the pointer.');
role('surface-solid', W, 'dusk-800', 'Solid. What is settled, and what a person types into or presses.');
role('surface-float', a(W, .8), a(D[800], .82), 'Frosted glass. Dialogs, sheets, menus, notices.');
role('surface-draft', a(I[600], .13), a(I[500], .17), 'Ink blue glass. Something Wayland wrote that nobody has approved yet.');
role('surface-sunken', a(O[950], .07), a(W, .08), 'A track, a plain badge, the hover of a quiet control.');
role('surface-raised', W, a(W, .18), 'The chosen part inside a track, and the page you are on.');
role('surface-chosen', a(O[700], .09), a(O[400], .13), 'The chosen row of a list, and today in the calendar. A large area, so quieter than surface-soft. Lies on a card or the frame.');
role('surface-soft', 'oxblood-100', 'oxblood-800', 'A soft button and the chosen filter. Words on it: text-action.');
role('surface-soft-hover', 'oxblood-200', 'oxblood-700', 'surface-soft under the pointer. Words on it: text-strong.');
role('surface-disabled', a(O[950], .07), a(W, .07), 'A control that cannot be used. Neutral, never a pale brand colour.');
role('surface-done', 'fern-100', 'fern-800', 'Behind a done badge.');
role('surface-wait', 'amber-100', 'amber-800', 'Behind a waiting badge or banner.');
role('surface-late', 'ember-100', 'ember-800', 'Behind a late or failed badge or banner.');
role('surface-scrim', a(D[600], .24), a(D[950], .5), 'Between the page and a dialog, with a 6px blur.');
role('border-glass', a(W, .85), a(W, .11), 'The rim of light on glass.');
role('border-line', a(O[950], .1), a(W, .1), 'Between rows. Decoration only.');
role('border-control', a(O[950], .2), a(W, .2), 'Edge of a plain button, whose words carry the meaning.');
role('border-field', 'dusk-600', 'dusk-400', 'Edge of what a person types into or picks from, and a switch that is off. 3 to 1 or better.');
role('border-draft', a(I[700], .34), a(I[300], .4), 'Edge of surface-draft. The label says the same in words.');
role('border-focus', 'oxblood-700', 'oxblood-300', 'The focus ring, 2px and 2px away. 3 to 1 or better on every surface.');
role('border-error', 'ember-700', 'ember-400', 'Edge of a field that has to be corrected.');
role('glow-oxblood', a(O[700], .22), a(O[600], .4), 'Light at the top left of every page.');
role('glow-ink', a(I[700], .2), a(I[600], .3), 'Light at the top right.');
role('glow-rose', a(O[400], .24), a(O[600], .26), 'Light at the bottom right.');
role('glow-dusk', a(D[600], .2), a(D[600], .22), 'Light at the bottom left.');
role('catch-oxblood', a(O[700], .09), a(O[600], .3), 'Light caught in frosted glass, top left.');
role('catch-ink', a(I[700], .1), a(I[600], .28), 'Light caught in frosted glass, bottom right.');
export const roles = R;
const sh = `${rgb(O[950]).join(' ')}`;
export const shadow = [
  ['shadow-control', `0 1px 2px rgb(${sh} / .07)`, '0 1px 2px rgb(0 0 0 / .2)', 'Plain buttons and settled messages.'],
  ['shadow-card', `0 1px 2px rgb(${sh} / .04), 0 8px 24px rgb(${sh} / .06)`, '0 8px 24px rgb(0 0 0 / .16)', 'Cards.'],
  ['shadow-lift', `0 2px 4px rgb(${sh} / .05), 0 16px 40px rgb(${sh} / .12)`, '0 16px 40px rgb(0 0 0 / .28)', 'A card that opens something, under the pointer.'],
  ['shadow-float', `0 4px 8px rgb(${sh} / .06), 0 24px 64px rgb(${sh} / .24)`, '0 24px 64px rgb(0 0 0 / .5)', 'Dialogs, sheets, menus, notices.'],
  ['shadow-decide', `0 1px 2px ${a(O[700], .3)}, 0 8px 16px ${a(O[700], .22)}`, '0 8px 16px rgb(0 0 0 / .28)', 'The one filled button.'],
].map(([name, light, dark, usage]) => ({ name, value: { light, dark }, usage }));
