// The colours in the app are the ones of the design system (docs/DESIGN.md), and every pair can be read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
// @ts-ignore a plain script
import { css } from '../design/write.mjs';

const at = (p: string) => new URL(`../${p}`, import.meta.url), text = (p: string) => readFileSync(at(p), 'utf8').replaceAll('\r\n', '\n');
test('tokens.css is what design/tokens.mjs says', () => assert.equal(text('src/app/tokens.css'), css, 'Change design/tokens.mjs and run: npm run tokens'));
test('every colour pair has its contrast, light and dark', () => { const r = spawnSync(process.execPath, [fileURLToPath(at('design/check.mjs'))], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout + r.stderr); });
test('every role and file that docs/DESIGN.md names is there', () => {
  const doc = text('docs/DESIGN.md'), tokens = css + text('src/app/app.css');
  for (const [, name] of doc.matchAll(/`((?:text|fill|surface|border|glow|catch|shadow)-[a-z-]+)`/g)) assert.ok(tokens.includes(`--${name}:`), name);
  for (const [, path] of doc.matchAll(/`((?:src|design|public|tests)\/[\w./-]+\.\w+)`/g)) assert.ok(readFileSync(at(path)).length, path);
});
test('all motion is in motion.css, so that a new part moves like the others by itself', () => {
  for (const f of readdirSync(at('src/app')).filter((f) => f.endsWith('.css') && f !== 'motion.css')) assert.equal(text(`src/app/${f}`).match(/(?<![-\w])(transition|animation)[-a-z]*:|@keyframes|@starting-style/), null, f);
  for (const f of ['src/app', 'src/pages'].flatMap((d) => readdirSync(at(d)).filter((x) => x.endsWith('.tsx')).map((x) => `${d}/${x}`))) assert.equal(text(f).match(/\b(transition|animation)\w*: ['"`]|\.animate\(/), null, f);
  assert.equal(Number(text('src/app/motion.css').match(/--glide: ([\d.]+)s/)![1]) * 1000, Number(text('src/app/parts.tsx').match(/LEAVES = (\d+)/)![1]), 'What leaves is taken away when its motion ends');
  assert.equal(Number(text('src/app/motion.css').match(/--hold: ([\d.]+)s/)![1]) * 1000, Number(text('src/app/parts.tsx').match(/HELD = (\d+)/)![1]), 'A delete happens when its button is full');
});
test('every dialog holds its parts in .inner, so that it can grow and shrink with them', () => {
  for (const f of ['src/app', 'src/pages'].flatMap((d) => readdirSync(at(d)).filter((x) => x.endsWith('.tsx') && x !== 'parts.tsx').map((x) => `${d}/${x}`))) { const t = text(f); if (t.includes('<dialog ')) assert.match(t, /className="inner"/, f); }
});
test('no two animations share a name, as the later one would replace the first everywhere', () => {
  const names = readdirSync(at('src/app')).filter((f) => f.endsWith('.css')).flatMap((f) => [...text(`src/app/${f}`).matchAll(/@keyframes ([\w-]+)/g)].map((m) => m[1]));
  assert.deepEqual(names.filter((x, i) => names.indexOf(x) !== i), []);
});

test('what could not be read looks the same everywhere: Trouble for a page or a card, Unread for a line', () => {
  for (const f of ['src/app', 'src/pages'].flatMap((d) => readdirSync(at(d)).filter((x) => x.endsWith('.tsx') && x !== 'trouble.tsx').map((x) => `${d}/${x}`))) assert.doesNotMatch(text(f), /<(p|h\d)[^>]*>[^<]*(could not (be )?read|is no longer here)[^<]*<(button|\/h)|<Empty title="(Could not|This \w+ is no longer)/i, f);
});
test('the last button before something is gone is held: Hold, and no danger button of its own', () => {
  for (const f of ['src/app', 'src/pages'].flatMap((d) => readdirSync(at(d)).filter((x) => x.endsWith('.tsx') && x !== 'parts.tsx').map((x) => `${d}/${x}`))) assert.doesNotMatch(text(f), /btn[^"'`]* danger/, f);
});
