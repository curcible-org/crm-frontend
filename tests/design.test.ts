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
test('no two animations share a name, as the later one would replace the first everywhere', () => {
  const names = readdirSync(at('src/app')).filter((f) => f.endsWith('.css')).flatMap((f) => [...text(`src/app/${f}`).matchAll(/@keyframes ([\w-]+)/g)].map((m) => m[1]));
  assert.deepEqual(names.filter((x, i) => names.indexOf(x) !== i), []);
});
