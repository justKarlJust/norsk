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

async function paradigms(lemma, dict = 'bm') {
  const pre = dict === 'bm' ? '' : `${dict}-`;
  const search = await cached(`s-${pre}${lemma}`, `https://ord.uib.no/api/articles?w=${encodeURIComponent(lemma)}&dict=${dict}&scope=e`);
  const ids = search?.articles?.[dict] ?? [];
  const out = [];
  for (const id of ids) {
    const a = await cached(`a-${pre}${id}`, `https://ord.uib.no/${dict}/article/${id}.json`);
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

// von Hand geprüft (ordbokene hat keinen eigenen Eintrag in dieser Form)
const MANUAL_OK = {
  'ødelagt': 'Partizip von ødelegge: ødelagt / ødelagte',
  'forsinket': 'Partizip von forsinke: forsinket / forsinkede',
  'siste': 'bestimmte Form von sist',
  'felleskostnader': 'Plural von felles·kostnad: kostnader / kostnadene (ordbokene: kostnad)',
  'oljeinntekter': 'Plural von olje·inntekt: inntekter / inntektene (ordbokene: inntekt)',
  'penger': 'Plural von penge: penger / pengene',
  'kontanter': 'Plural von kontant (m): kontanter / kontantene',
  bybane: 'Zusammensetzung by + bane (m): banen / baner / banene'
};

const problems = [];
const notFound = [];
const compounds = [];
const participles = [];
let checked = 0;

function report(at, w, msg) {
  problems.push(`${at} „${w.nb}“ (${w.pos}${w.g ? ' ' + w.g : ''}): ${msg}`);
}

const manifest = JSON.parse(readFileSync(join(contentRoot, 'index.json'), 'utf8'));
const allFiles = [...manifest.levels.flatMap((l) => l.lessons), ...(manifest.modules ?? []).flatMap((m) => m.lessons)];
const skipped = [];
{
  for (const file of allFiles) {
    const L = JSON.parse(readFileSync(join(contentRoot, file), 'utf8'));
    if (only && !L.id.toLowerCase().includes(only)) continue;
    // Dialekt ohne Schriftnorm lässt sich nicht gegen ein Wörterbuch prüfen; Nynorsk gegen Nynorskordboka
    if (L.dialect && L.norm !== 'nn') {
      skipped.push(L.id);
      continue;
    }
    const dict = L.norm === 'nn' ? 'nn' : 'bm';
    for (const u of L.units) {
      for (const w of u.words) {
        if (!['subst', 'verb', 'adj'].includes(w.pos)) continue;
        const lemma = w.nb.replace(/ seg$/, '');
        if (lemma.includes(' ')) continue;
        const at = L.id;
        let ps;
        try {
          ps = await paradigms(lemma, dict);
        } catch (e) {
          report(at, w, `Abfrage fehlgeschlagen: ${e.message}`);
          continue;
        }
        checked++;
        // pro Wörterbuchartikel prüfen (gleich geschriebene Wörter nicht vermischen), bester Treffer zählt
        const byArticle = new Map();
        for (const p of ps) byArticle.set(p.id, [...(byArticle.get(p.id) ?? []), p]);
        let best = null;
        for (const group of byArticle.values()) {
          const issues = evaluate(w, group);
          if (issues === null) continue;
          if (!best || issues.length < best.length) best = issues;
          if (!issues.length) break;
        }
        if (best === null && !MANUAL_OK[w.nb] && w.pos === 'adj') {
          // Partizipien als Adjektiv (inkludert, innstilt) stehen beim Verb
          const v = await participle(w, lemma, dict);
          if (v) {
            participles.push(`${at} „${w.nb}“ = Partizip von ${v.verb}`);
            best = v.best;
          }
        }
        if (best === null && !MANUAL_OK[w.nb]) {
          // Zusammensetzungen (flyttebil, boliglånsrente …) stehen oft nicht eigens im Wörterbuch: Grundwort prüfen
          const c = await compound(w, lemma, dict);
          if (c) {
            compounds.push(`${at} „${w.nb}“ = ${c.pre}·${c.head}`);
            best = c.best;
          }
        }
        if (best === null) {
          if (!MANUAL_OK[w.nb]) notFound.push(`${at} „${w.nb}“ (${w.pos})`);
        } else for (const msg of best) report(at, w, msg);
      }
    }
  }
}

/** Adjektiv als Partizip eines Verbs prüfen: inkludert → inkludere, innstilt → innstille, tillatt → tillate */
async function participle(w, lemma, dict) {
  const cands = new Set();
  if (lemma.endsWith('t')) {
    cands.add(lemma.slice(0, -1) + 'e');
    cands.add(lemma.slice(0, -1) + lemma.at(-2) + 'e');
  }
  if (lemma.endsWith('et')) cands.add(lemma.slice(0, -2) + 'e');
  if (lemma.endsWith('tt')) cands.add(lemma.slice(0, -2) + 'e');
  for (const verb of cands) {
    const ps = (await paradigms(verb, dict)).filter((p) => p.tags[0] === 'VERB');
    if (!ps.length) continue;
    const parts = pick(ps, (t) => t.includes('<PerfPart>'));
    if (!parts.has(lemma)) continue;
    const best = (w.forms ?? []).filter((f) => f !== '-' && !parts.has(f)).map((f) => `Partizipform „${f}“ – ordbokene: ${[...parts].join(' / ')}`);
    return { verb, best };
  }
  return null;
}

/** Grundwort einer Zusammensetzung suchen (längstes zuerst) und die Formen ohne Bestimmungswort prüfen */
async function compound(w, lemma, dict) {
  for (let i = 2; i <= lemma.length - 3; i++) {
    const pre = lemma.slice(0, i);
    const head = lemma.slice(i);
    const forms = (w.forms ?? []).map((f) => (f === '-' ? f : f.startsWith(pre) ? f.slice(pre.length) : null));
    if (forms.includes(null)) continue;
    const ps = await paradigms(head, dict);
    if (!ps.length) continue;
    const byArticle = new Map();
    for (const p of ps) byArticle.set(p.id, [...(byArticle.get(p.id) ?? []), p]);
    let best = null;
    for (const group of byArticle.values()) {
      const issues = evaluate({ ...w, nb: head, forms }, group);
      if (issues === null) continue;
      if (!best || issues.length < best.length) best = issues;
      if (!issues.length) break;
    }
    if (best !== null) return { pre, head, best };
  }
  return null;
}

/** Liste der Abweichungen für einen Artikel, oder null wenn die Wortart dort nicht vorkommt */
function evaluate(w, ps) {
  const f = w.forms ?? [];
  const issues = [];
  const cmp = (label, mine, allowed) => {
    if (!mine || mine === '-') return;
    const m = mine.replace(/ seg$/, '');
    if (!allowed.size) issues.push(`${label}: keine Form im Wörterbuch (meine: ${mine})`);
    else if (!allowed.has(m)) issues.push(`${label}: „${mine}“ – ordbokene: ${[...allowed].join(' / ')}`);
  };
  if (w.pos === 'subst') {
    const nouns = ps.filter((p) => p.tags[0] === 'NOUN');
    if (!nouns.length) return null;
    if (w.plOnly) {
      cmp('best. Plural', f[2], pick(nouns, (t) => has(t, 'Plur', 'Def')));
      return issues;
    }
    const gs = nouns.filter((p) => p.tags.includes(G[w.g]));
    if (!gs.length) return [`Genus: ordbokene hat ${[...new Set(nouns.flatMap((p) => p.tags.slice(1)))].join('/')}`];
    cmp('best. Sg.', f[0], pick(gs, (t) => has(t, 'Sing', 'Def')));
    cmp('unbest. Pl.', f[1], pick(gs, (t) => has(t, 'Plur', 'Ind')));
    cmp('best. Pl.', f[2], pick(gs, (t) => has(t, 'Plur', 'Def')));
    return issues;
  }
  if (w.pos === 'verb') {
    const vs = ps.filter((p) => p.tags[0] === 'VERB');
    if (!vs.length) return null;
    cmp('Präsens', f[0], pick(vs, (t) => t.includes('Pres') && !t.includes('Pass')));
    cmp('Präteritum', f[1], pick(vs, (t) => t.includes('Past')));
    cmp('Partizip', f[2], pick(vs, (t) => t[0] === '<PerfPart>'));
    return issues;
  }
  const as = ps.filter((p) => p.tags[0] === 'ADJ');
  if (!as.length) {
    // Adjektive aus Partizipien stehen oft beim Verb
    const vs = ps.filter((p) => p.tags[0] === 'VERB');
    if (!vs.length) return null;
    cmp('Neutrum', f[0], pick(vs, (t) => has(t, 'Adj', 'Neuter')));
    cmp('Plural', f[1], pick(vs, (t) => has(t, 'Adj', 'Plur')));
    return issues;
  }
  cmp('Neutrum', f[0], pick(as, (t) => has(t, 'Pos', 'Neuter')));
  cmp('Plural', f[1], pick(as, (t) => has(t, 'Pos', 'Plur')));
  if (f[2]) cmp('Komparativ', f[2], pick(as, (t) => t.includes('Cmp')));
  if (f[3]) cmp('Superlativ', f[3], pick(as, (t) => has(t, 'Sup', 'Ind')));
  return issues;
}

console.log(`${checked} Wörter mit ordbokene.no abgeglichen.`);
if (skipped.length) console.log(`Dialektlektionen ohne Schriftnorm (nicht automatisch prüfbar, Quellen in der Lektion): ${skipped.join(', ')}`);
if (participles.length) console.log(`\nAls Partizip beim Verb geprüft:\n  ${participles.join("\n  ")}`);
if (compounds.length) console.log(`\nAls Zusammensetzung über das Grundwort geprüft:\n  ${compounds.join("\n  ")}`);
if (notFound.length) console.log(`\nNicht (in dieser Wortart) gefunden – manuell prüfen:\n  ${notFound.join('\n  ')}`);
if (problems.length) {
  console.log(`\nAbweichungen (${problems.length}):\n  ${problems.join('\n  ')}`);
  process.exitCode = 1;
} else console.log('\nKeine Abweichungen.');
