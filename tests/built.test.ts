// Nothing about a studio may be written in the code. This reads what visitors really get.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { makeStudio } from './sample.ts';

const root = new URL('../', import.meta.url), files = (dir: string): string[] => readdirSync(new URL(dir, root), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${dir}${f.name}/`) : [`${dir}${f.name}`]));
const s = makeStudio(), phones = [...s.events.map((e) => e.address), ...s.strays.map((x) => x.from)].filter(Boolean) as string[];
const WORDS = [...s.contacts.map((c) => c.name), ...s.partners, ...phones, 'Kiran', 'Mel Tran', 'Photo Factory', 'Juniper Lane', 'Harbour & Vine', '@example.com', 'Dallas', '2026-12-14', '2027-'];
// "name@example.com" shows the shape of an address next to a field. It is nobody’s.
// The list of cities to pick from (src/core/cities.ts) has every large one.
const hits = (text: string) => WORDS.filter((w) => text.replaceAll('name@example.com', '').replace('San Antonio,Dallas,Austin', '').includes(w));

test('the built pages hold no sample names, numbers, studio name or dates', () => {
  assert.ok(existsSync(new URL('dist/index.html', root)), 'Run npm run build first.');
  const pages = files('dist/').filter((f) => /\.(html|js|css|svg|json)$/.test(f));
  assert.ok(pages.some((f) => f.endsWith('.js')));
  for (const f of pages) { const text = readFileSync(new URL(f, root), 'utf8'); assert.deepEqual(hits(text), [], f); assert.doesNotMatch(text, /prototype page|this prototype|practice search|sample enquir/i, f); }
});
test('the search for leftovers does find them', () => assert.deepEqual(hits('Photo Factory, Kiran'), ['Kiran', 'Photo Factory']));
test('the code has none either, also not in comments', () => { for (const f of [...files('src/').filter((x) => /\.(tsx?|css|svg)$/.test(x)), 'index.html']) assert.deepEqual(hits(readFileSync(new URL(f, root), 'utf8')), [], f); });
test('the code does not import the practice server or the sample people', () => { for (const f of files('src/').filter((x) => /\.tsx?$/.test(x))) assert.doesNotMatch(readFileSync(new URL(f, root), 'utf8'), /from '[^']*(tests|dev)\//, f); });
test('the built pages work under a strict content security policy', () => {
  const html = readFileSync(new URL('dist/index.html', root), 'utf8'); assert.doesNotMatch(html, /<script(?![^>]*src=)|style=|\son\w+=|https?:/);
  for (const f of files('dist/').filter((x) => /\.css$/.test(x))) assert.doesNotMatch(readFileSync(new URL(f, root), 'utf8'), /url\((["']?)(https?:|data:)/, f);
  for (const f of files('src/').filter((x) => /\.tsx$/.test(x))) { const t = readFileSync(new URL(f, root), 'utf8'); assert.doesNotMatch(t, /dangerouslySetInnerHTML/, f); for (const [a] of t.matchAll(/<a [^>]*target="_blank"[^>]*>/g)) assert.match(a, /noopener noreferrer/, f); }
});
test('nothing moves for somebody who asked for less movement', async () => {
  const css = await (await import('node:fs/promises')).readFile(new URL('../src/app/motion.css', import.meta.url), 'utf8'), rule = /@media \(prefers-reduced-motion: reduce\) \{\s+\*, ::before, ::after \{([^}]*)\}/.exec(css);
  assert.match(rule![1], /animation: none !important/); assert.match(rule![1], /transition: none !important/);
});
