import type { Sentence, Word } from '../types';
import { C } from '../core/content';
import { normalize } from '../core/check';
import { shuffle } from '../core/util';

/** Ablenker aus derselben Lektion, dann demselben Niveau, dann allen Inhalten */
function tiered<T extends { lesson: string; level: string }>(self: T, pool: T[], ok: (x: T) => boolean, n: number): T[] {
  const out: T[] = [];
  const seen = new Set<T>([self]);
  const tiers = [
    pool.filter((x) => x.lesson === self.lesson),
    pool.filter((x) => x.level === self.level && x.lesson !== self.lesson),
    pool
  ];
  for (const tier of tiers) {
    for (const x of shuffle(tier)) {
      if (out.length >= n) return out;
      if (seen.has(x) || !ok(x)) continue;
      seen.add(x);
      out.push(x);
    }
  }
  return out;
}

/** deutsche Bedeutungen einzeln: „Meer, See (die)“ → {meer, see} */
export function senses(de: string): Set<string> {
  return new Set(
    de
      .replace(/\([^)]*\)/g, '')
      .split(/[,;/]/)
      .map((x) => normalize(x))
      .filter(Boolean)
  );
}

/** Ablenker dürfen keine Bedeutung mit dem gesuchten Wort teilen (sonst wären zwei Antworten richtig) */
function overlaps(a: Set<string>, b: Set<string>): boolean {
  for (const x of a) if (b.has(x)) return true;
  return false;
}

export function wordDistractors(w: Word, n: number, by: 'de' | 'nb'): Word[] {
  const used = new Set<string>([normalize(w[by])]);
  const mine = senses(w.de);
  const chosen: Set<string>[] = [];
  // Dialekt nur mit Dialekt mischen, Bokmål nur mit Bokmål (sonst verrät die Schreibweise die Lösung)
  const sameKind = C.words.filter((x) => !!x.dialect === !!w.dialect);
  const samePos = sameKind.filter((x) => x.pos === w.pos);
  const pool = samePos.length > n + 2 ? samePos : sameKind;
  return tiered(
    w,
    pool,
    (x) => {
      const k = normalize(x[by]);
      const theirs = senses(x.de);
      if (used.has(k) || overlaps(mine, theirs) || chosen.some((c) => overlaps(c, theirs))) return false;
      used.add(k);
      chosen.push(theirs);
      return true;
    },
    n
  );
}

export function sentenceDistractors(s: Sentence, n: number): Sentence[] {
  const used = new Set<string>([normalize(s.de)]);
  return tiered(
    s,
    C.sentences.filter((x) => !!x.dialect === !!s.dialect),
    (x) => {
      const k = normalize(x.de);
      if (used.has(k)) return false;
      used.add(k);
      return true;
    },
    n
  );
}

/** einzelne Wörter (Tokens) aus anderen Sätzen als Ablenker für Bausteine */
export function tokenDistractors(s: Sentence, n: number): string[] {
  const own = new Set(tokenize(s.nb).map(normalize));
  const out: string[] = [];
  for (const o of shuffle(C.sentences.filter((x) => x.lesson === s.lesson && x !== s))) {
    for (const t of shuffle(tokenize(o.nb))) {
      if (out.length >= n) return out;
      if (!own.has(normalize(t)) && !out.includes(t)) out.push(t);
    }
  }
  return out;
}

export function tokenize(sentence: string): string[] {
  return sentence
    .split(/\s+/)
    .map((t) => t.replace(/^[«"“„(]+|[.,!?;:»"”)…]+$/g, ''))
    .filter(Boolean);
}
