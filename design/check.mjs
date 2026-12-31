// Fails when a colour role misses its contrast on any surface it may stand on, with every glow at full strength, or when a decided colour is not exact.
import { roles, ramps, rgb } from './tokens.mjs';
const P = (s) => { const m = /^\{([a-z]+)-(\d+)\}$/.exec(s); if (m) s = ramps[m[1]][m[2]]; return s[0] === '#' ? [...rgb(s), 1] : s.match(/[\d.]+/g).map(Number); };
const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
const f = (u) => { u /= 255; return u <= .04045 ? u / 12.92 : ((u + .055) / 1.055) ** 2.4; }, L = (c) => .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]);
const cr = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
let bad = 0, n = 0; const low = [];
for (const th of ['light', 'dark']) {
  const v = Object.fromEntries(roles.map((x) => [x.name, P(x.value[th])]));
  const base = [v['surface-page'], ...['oxblood', 'ink', 'rose', 'dusk'].map((g) => over(v[`glow-${g}`], v['surface-page']))];
  const on = (...ls) => base.map((g) => ls.reduce((b, l) => over(v[l], b), g));
  const S = { page: base, frame: on('surface-frame'), card: on('surface-card'), 'card hover': on('surface-card-hover'), solid: [v['surface-solid']],
    float: [...on('surface-scrim', 'surface-float'), ...on('surface-card', 'surface-float'), ...on('surface-scrim', 'surface-float', 'catch-oxblood'), ...on('surface-scrim', 'surface-float', 'catch-ink')], draft: [...on('surface-card', 'surface-draft'), ...on('surface-draft')] };
  const sunk = [...on('surface-sunken'), ...on('surface-card', 'surface-sunken'), ...on('surface-scrim', 'surface-float', 'surface-sunken')], off = [...on('surface-disabled'), ...on('surface-card', 'surface-disabled'), ...on('surface-scrim', 'surface-float', 'surface-disabled')];
  const need = (what, fg, bgs, min) => { n++; const r = Math.min(...bgs.map((b) => cr(over(v[fg], b), b))); if (r < min) { bad++; console.log('LOW', th, r.toFixed(2), what); } else low.push([r / min, `${th} ${r.toFixed(1)} ${what}`]); };
  for (const [k, b] of Object.entries(S)) { for (const t of ['strong', 'default', 'muted', 'action', 'draft', 'done', 'late']) need(`text-${t} on ${k}`, `text-${t}`, b, 4.5); for (const m of ['border-field', 'border-focus', 'fill-done', 'border-error']) need(`${m} on ${k}`, m, b, 3); }
  for (const t of ['strong', 'default', 'muted', 'action', 'late', 'done']) need(`text-${t} on chosen`, `text-${t}`, [...on('surface-card', 'surface-chosen'), ...on('surface-frame', 'surface-chosen')], 4.5);
  for (const t of ['strong', 'default', 'muted']) need(`text-${t} on sunken`, `text-${t}`, sunk, 4.5); need('text-muted on disabled', 'text-muted', off, 4.5); need('text-strong on raised', 'text-strong', on('surface-sunken', 'surface-raised'), 4.5);
  for (const [t, s] of [['text-on-fill', 'fill-decide'], ['text-on-fill', 'fill-decide-hover'], ['text-on-fill', 'fill-decide-pressed'], ['text-on-fill', 'fill-draft'], ['text-on-done', 'fill-done'], ['text-action', 'surface-soft'], ['text-strong', 'surface-soft-hover'], ['text-done', 'surface-done'], ['text-wait', 'surface-wait'], ['text-late', 'surface-late']]) need(`${t} on ${s}`, t, [v[s]], 4.5);
}
for (const [r, s, want] of [['oxblood', 700, '#701f27'], ['oxblood', 950, '#2b0c0f'], ['ink', 700, '#1f3f70'], ['dusk', 600, '#705255']]) if (ramps[r][s] !== want) { bad++; console.log('NOT EXACT', r, s); }
// The promise of the shared lightness scale: which steps apart are always safe for text.
const steps = Object.keys(ramps.dusk).map(Number), all = Object.values(ramps); let worst = 99; for (const x of all) for (const y of all) for (let i = 0; i < 11; i++) for (let j = i + 6; j < 11; j++) { const r = cr([...rgb(x[steps[i]]), 1], [...rgb(y[steps[j]]), 1]); worst = Math.min(worst, r); }
if (worst < 4.5) bad++; console.log('six steps apart, worst pair:', worst.toFixed(2)); console.log('closest:', low.sort((a, b) => a[0] - b[0]).slice(0, 5).map((x) => x[1]).join(' | '));
console.log(bad ? `${bad} of ${n} too low` : `all ${n} pairs pass`); process.exitCode = bad ? 1 : 0;
