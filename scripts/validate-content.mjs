// Prüft alle Inhaltsdateien auf Struktur und Konsistenz.
// Aufruf: npm run validate

import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { wordId, sentenceId } from '../src/core/ids.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'content');
const POS = ['subst', 'verb', 'adj', 'adv', 'pron', 'prep', 'konj', 'subj', 'num', 'interj', 'det', 'uttr', 'egn'];
const LEVELS = ['A1', 'A2', 'B1', 'B2'];

const errors = [];
const warnings = [];
const err = (where, msg) => errors.push(`${where}: ${msg}`);
const warn = (where, msg) => warnings.push(`${where}: ${msg}`);

const norm = (s) => s.toLowerCase().replace(/[.,!?;:«»"“”„()…]/g, '').trim();
const strip = (t) => t.replace(/^[«"“„(]+|[.,!?;:»"”)…]+$/g, '');

const manifest = JSON.parse(readFileSync(join(root, 'index.json'), 'utf8'));
const wordIds = new Map();
const sentIds = new Map();
const lemmaPos = new Map();
let totalWords = 0;
let totalSent = 0;
const rows = [];

for (const lv of manifest.levels) {
  if (!LEVELS.includes(lv.id)) err('index.json', `unbekanntes Niveau ${lv.id}`);
  for (const file of lv.lessons) {
    const path = join(root, file);
    if (!existsSync(path)) {
      err(file, 'Datei fehlt');
      continue;
    }
    let L;
    try {
      L = JSON.parse(readFileSync(path, 'utf8'));
    } catch (e) {
      err(file, `kein gültiges JSON: ${e.message}`);
      continue;
    }
    const at = L.id ?? file;
    for (const k of ['id', 'level', 'nr', 'title', 'titleDe', 'grammar', 'units']) if (L[k] === undefined) err(at, `Feld „${k}“ fehlt`);
    if (L.level !== lv.id) err(at, `level ${L.level} passt nicht zu ${lv.id}`);
    if (!Array.isArray(L.units) || !L.units.length) err(at, 'keine Einheiten');
    for (const g of L.grammar ?? []) {
      if (!g.title || !Array.isArray(g.md)) err(at, 'Grammatik braucht title und md[]');
    }
    let nWords = 0;
    let nSent = 0;
    (L.units ?? []).forEach((u, ui) => {
      const uat = `${at} Einheit ${ui + 1}`;
      if (!u.title) err(uat, 'Titel fehlt');
      for (const w of u.words ?? []) {
        nWords++;
        const wat = `${uat} „${w.nb}“`;
        if (!w.nb || !w.de || !w.pos) err(wat, 'nb, de und pos sind Pflicht');
        if (w.pos && !POS.includes(w.pos)) err(wat, `unbekannte Wortart ${w.pos}`);
        if (!Array.isArray(w.ex) || w.ex.length !== 2 || !w.ex[0] || !w.ex[1]) err(wat, 'ex muss [norwegisch, deutsch] sein');
        for (const [k, v] of Object.entries(w)) {
          if (typeof v === 'string' && (v !== v.trim() || /\s{2,}/.test(v))) warn(wat, `Leerzeichen in ${k}`);
        }
        if (w.pos === 'subst') {
          if (!w.plOnly && !['m', 'f', 'n'].includes(w.g)) err(wat, 'Substantiv braucht g (m/f/n)');
          if (!Array.isArray(w.forms) || w.forms.length !== 3) err(wat, 'Substantiv braucht 3 Formen');
        }
        if (w.pos === 'verb' && (!Array.isArray(w.forms) || w.forms.length !== 3)) err(wat, 'Verb braucht 3 Formen');
        if (w.pos === 'adj' && (!Array.isArray(w.forms) || ![2, 4].includes(w.forms.length))) err(wat, 'Adjektiv braucht 2 oder 4 Formen');
        const id = wordId(w);
        if (wordIds.has(id)) err(wat, `doppelte ID „${id}“ (auch in ${wordIds.get(id)}) – eigene "id" vergeben`);
        wordIds.set(id, at);
        const lp = `${w.nb}|${w.pos}`;
        if (lemmaPos.has(lp)) warn(wat, `gleiches Lemma+Wortart schon in ${lemmaPos.get(lp)}`);
        lemmaPos.set(lp, at);
        if (['subst', 'verb', 'adj'].includes(w.pos) && Array.isArray(w.ex) && !w.nb.includes(' ')) {
          const forms = new Set([w.nb, ...(w.forms ?? [])].map(norm));
          if (w.g === 'f' && w.forms?.[0]?.endsWith('a')) forms.add(norm(w.forms[0].slice(0, -1) + 'en'));
          const hit = w.ex[0].split(/\s+/).some((t) => forms.has(norm(t)));
          if (!hit) warn(wat, 'Beispielsatz enthält keine Form des Wortes (kein Lückentext möglich)');
        }
      }
      for (const s of u.sentences ?? []) {
        nSent++;
        const sat = `${uat} Satz „${s.nb}“`;
        if (!s.nb || !s.de) err(sat, 'nb und de sind Pflicht');
        const id = sentenceId(L.id, s);
        if (sentIds.has(id)) err(sat, `doppelte Satz-ID ${id}`);
        sentIds.set(id, at);
        if (s.gap && !s.nb.split(/\s+/).map(strip).some((t) => norm(t) === norm(s.gap))) err(sat, `gap „${s.gap}“ kommt im Satz nicht vor`);
      }
    });
    totalWords += nWords;
    totalSent += nSent;
    rows.push(`${String(L.nr).padStart(2)} ${L.id.padEnd(7)} ${String(nWords).padStart(3)} Wörter ${String(nSent).padStart(3)} Sätze  ${L.title}`);
  }
}

console.log(rows.join('\n'));
console.log(`\nGesamt: ${totalWords} Wörter, ${totalSent} Sätze`);
if (warnings.length) console.log(`\n${warnings.length} Hinweise:\n  ` + warnings.join('\n  '));
if (errors.length) {
  console.error(`\n${errors.length} FEHLER:\n  ` + errors.join('\n  '));
  process.exit(1);
}
console.log('\nInhalte OK.');
