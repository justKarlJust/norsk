// Trägt alle Lektionsdateien (sortiert nach Dateiname) in public/content/index.json ein.
// Aufruf: npm run manifest

import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'content');
const p = join(root, 'index.json');
const m = JSON.parse(readFileSync(p, 'utf8'));
const list = (dir) => (existsSync(join(root, dir)) ? readdirSync(join(root, dir)).filter((f) => f.endsWith('.json')).sort().map((f) => `${dir}/${f}`) : []);

for (const lv of m.levels) lv.lessons = list(lv.id.toLowerCase());
for (const mod of m.modules ?? []) mod.lessons = list(mod.id);
writeFileSync(p, JSON.stringify(m, null, 2) + '\n');
console.log([...m.levels, ...(m.modules ?? [])].map((x) => `${x.id}: ${x.lessons.length}`).join(' · '));
