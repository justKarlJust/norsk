// Gleicht Genus und Formen aller Substantive, Verben und Adjektive mit ordbokene.no
// (Bokmålsordboka, API ord.uib.no) ab. Ergebnisse werden in scripts/.ordbok-cache zwischengespeichert.
// Aufruf: npm run ordbok            (Bericht)
//         npm run ordbok -- A1-03   (nur eine Lektion)

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const contentRoot = join(here, '..', 'public', 'content');
const cacheDir = join(here, '.ordbok-cache');
mkdirSync(cacheDir, { recursive: true });
const only = process.argv[2]?.toLowerCase();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function cached(name, url) {
  const f = join(cacheDir, name.replace(/[^\wæøå.-]/gi, '_') + '.json');
  if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'));
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      writeFileSync(f, JSON.stringify(j));
      await sleep(80);
      return j;
    } catch (e) {
      if (i === 2) throw e;
      await sleep(500 * (i + 1));
    }
  }
}

async function paradigms(lemma) {
  const search = await cached(`s-${lemma}`, `https://ord.uib.no/api/articles?w=${encodeURIComponent(lemma)}&dict=bm&scope=e`);
  const ids = search?.articles?.bm ?? [];
  const out = [];
  for (const id of ids) {
    const a = await cached(`a-${id}`, `https://ord.uib.no/bm/article/${id}.json`);
    for (const l of a.lemmas ?? []) {
      if (l.lemma !== lemma) continue;
      for (const p of l.paradigm_info ?? []) {
        if (p.to) continue;
        out.push({ id, tags: p.tags, forms: p.inflection.filter((i) => i.word_form).map((i) => ({ tags: i.tags, f: i.word_form })) });
      }
    }
  }
  return out;
}

const pick = (ps, pred) => new Set(ps.flatMap((p) => p.forms.filter((x) => pred(x.tags)).map((x) => x.f)));
const has = (tags, ...t) => t.every((x) => tags.includes(x));
const G = { m: 'Masc', f: 'Fem', n: 'Neuter' };

const problems = [];
const notFound = [];
let checked = 0;

function report(at, w, msg) {
  problems.push(`${at} „${w.nb}“ (${w.pos}${w.g ? ' ' + w.g : ''}): ${msg}`);
}

function cmp(at, w, label, mine, allowed) {
  if (!mine || mine === '-') return;
  const m = mine.replace(/ seg$/, '');
  if (!allowed.size) return report(at, w, `${label}: keine Form im Wörterbuch (meine: ${mine})`);
  if (!allowed.has(m)) report(at, w, `${label}: „${mine}“ – ordbokene: ${[...allowed].join(' / ')}`);
}

const manifest = JSON.parse(readFileSync(join(contentRoot, 'index.json'), 'utf8'));
for (const lv of manifest.levels) {
  for (const file of lv.lessons) {
    const L = JSON.parse(readFileSync(join(contentRoot, file), 'utf8'));
    if (only && !L.id.toLowerCase().includes(only)) continue;
    for (const u of L.units) {
      for (const w of u.words) {
        if (!['subst', 'verb', 'adj'].includes(w.pos)) continue;
        const lemma = w.nb.replace(/ seg$/, '');
        if (lemma.includes(' ')) continue;
        const at = L.id;
        let ps;
        try {
          ps = await paradigms(lemma);
        } catch (e) {
          report(at, w, `Abfrage fehlgeschlagen: ${e.message}`);
          continue;
        }
        checked++;
        const f = w.forms ?? [];
        if (w.pos === 'subst') {
          const nouns = ps.filter((p) => p.tags[0] === 'NOUN');
          if (!nouns.length) {
            notFound.push(`${at} „${w.nb}“ (subst)`);
            continue;
          }
          if (w.plOnly) {
            cmp(at, w, 'best. Plural', f[2], pick(nouns, (t) => has(t, 'Plur', 'Def')));
            continue;
          }
          const gs = nouns.filter((p) => p.tags.includes(G[w.g]));
          if (!gs.length) {
            const found = [...new Set(nouns.flatMap((p) => p.tags.slice(1)))].join('/');
            report(at, w, `Genus: ordbokene hat ${found}`);
            continue;
          }
          cmp(at, w, 'best. Sg.', f[0], pick(gs, (t) => has(t, 'Sing', 'Def')));
          cmp(at, w, 'unbest. Pl.', f[1], pick(gs, (t) => has(t, 'Plur', 'Ind')));
          cmp(at, w, 'best. Pl.', f[2], pick(gs, (t) => has(t, 'Plur', 'Def')));
        } else if (w.pos === 'verb') {
          const vs = ps.filter((p) => p.tags[0] === 'VERB');
          if (!vs.length) {
            notFound.push(`${at} „${w.nb}“ (verb)`);
            continue;
          }
          cmp(at, w, 'Präsens', f[0], pick(vs, (t) => t.includes('Pres') && !t.includes('Pass')));
          cmp(at, w, 'Präteritum', f[1], pick(vs, (t) => t.includes('Past')));
          cmp(at, w, 'Partizip', f[2], pick(vs, (t) => t[0] === '<PerfPart>'));
        } else {
          const as = ps.filter((p) => p.tags[0] === 'ADJ');
          if (!as.length) {
            // Adjektive aus Partizipien stehen oft beim Verb
            const vs = ps.filter((p) => p.tags[0] === 'VERB');
            if (vs.length) {
              cmp(at, w, 'Neutrum', f[0], pick(vs, (t) => has(t, 'Adj', 'Neuter')));
              cmp(at, w, 'Plural', f[1], pick(vs, (t) => has(t, 'Adj', 'Plur')));
            } else notFound.push(`${at} „${w.nb}“ (adj)`);
            continue;
          }
          cmp(at, w, 'Neutrum', f[0], pick(as, (t) => has(t, 'Pos', 'Neuter')));
          cmp(at, w, 'Plural', f[1], pick(as, (t) => has(t, 'Pos', 'Plur')));
          if (f[2]) cmp(at, w, 'Komparativ', f[2], pick(as, (t) => t.includes('Cmp')));
          if (f[3]) cmp(at, w, 'Superlativ', f[3], pick(as, (t) => has(t, 'Sup', 'Ind')));
        }
      }
    }
  }
}

console.log(`${checked} Wörter mit ordbokene.no abgeglichen.`);
if (notFound.length) console.log(`\nNicht (in dieser Wortart) gefunden – manuell prüfen:\n  ${notFound.join('\n  ')}`);
if (problems.length) {
  console.log(`\nAbweichungen (${problems.length}):\n  ${problems.join('\n  ')}`);
  process.exitCode = 1;
} else console.log('\nKeine Abweichungen.');
