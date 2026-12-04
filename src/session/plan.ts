// Welche Übungen in welcher Reihenfolge? Neue Einheiten folgen einem festen Ablauf,
// Wiederholungen wählen den Übungstyp nach der FSRS-Stabilität (leicht → schwer).

import type { Item, Sentence, StoredCard, Unit, Word } from '../types';
import type { ExType, Task } from './types';
import { AUDIO_ONLY } from './types';
import { C } from '../core/content';
import { store } from '../core/db';
import { isDue, stability } from '../core/srs';
import { findFormInSentence } from '../core/words';
import { sample, shuffle } from '../core/util';

type Weighted = [ExType, number, boolean?];

function weightedPick(opts: Weighted[]): ExType {
  const valid = opts.filter(([, w, ok]) => w > 0 && ok !== false);
  const total = valid.reduce((s, [, w]) => s + w, 0);
  let r = Math.random() * total;
  for (const [t, w] of valid) {
    r -= w;
    if (r <= 0) return t;
  }
  return valid[0][0];
}

export function exerciseForWord(w: Word, card: StoredCard | undefined, audio: boolean): ExType {
  const S = stability(card);
  // Dialekt: nur erkennen und aktiv erinnern, nicht schreiben (Schreibweise ist nicht genormt)
  if (w.dialect) {
    return S < 3
      ? weightedPick([['mc-nb-de', 3], ['mc-de-nb', 2], ['flash-nb-de', 1]])
      : weightedPick([['flash-de-nb', 2], ['mc-de-nb', 2], ['flash-nb-de', 1]]);
  }
  const noun = w.pos === 'subst' && !!w.g && !w.plOnly;
  const gap = !!findFormInSentence(w, w.ex[0]);
  if (S < 3) {
    return weightedPick([
      ['mc-nb-de', 3],
      ['mc-de-nb', 3],
      ['listen-mc', 2, audio],
      ['genus', 1, noun],
      ['flash-nb-de', 1]
    ]);
  }
  if (S < 10) {
    return weightedPick([
      ['flash-de-nb', 2],
      ['type-de-nb', 3],
      ['gap-word', 2, gap],
      ['listen-mc', 1, audio],
      ['mc-de-nb', 1],
      ['genus', 1, noun]
    ]);
  }
  return weightedPick([
    ['type-de-nb', 3],
    ['gap-word', 3, gap],
    ['flash-de-nb', 2],
    ['listen-mc', 1, audio]
  ]);
}

export function exerciseForSentence(s: Sentence, card: StoredCard | undefined, audio: boolean): { type: ExType; hard: boolean } {
  const S = stability(card);
  if (s.dialect) return { type: weightedPick([['mc-s', 2], ['bricks', 3]]), hard: S >= 5 };
  if (S < 3) return { type: weightedPick([['mc-s', 3], ['listen-mc-s', 2, audio], ['bricks', 3]]), hard: false };
  if (S < 10)
    return {
      type: weightedPick([['bricks', 3], ['gap-sent', 2], ['listen-mc-s', 1, audio], ['dictation', 2, audio]]),
      hard: S >= 5
    };
  return { type: weightedPick([['dictation', 3, audio], ['bricks', 2], ['gap-sent', 2]]), hard: true };
}

function reviewTask(item: Item, card: StoredCard | undefined, audio: boolean, rate: boolean): Task[] {
  const a = audio && !item.dialect;
  if (item.kind === 'w') return [{ type: exerciseForWord(item, card, a), item, rate }];
  const { type, hard } = exerciseForSentence(item, card, a);
  const out: Task[] = [{ type, item, rate, hard }];
  if (a && Math.random() < 0.2) out.push({ type: 'shadow', item, rate: false });
  return out;
}

/** Ablauf für eine neue Einheit */
export function planUnit(unit: Unit, audio: boolean): Task[] {
  if (unit.dialect) return planDialectUnit(unit);
  const t: Task[] = [];
  if (unit.showGrammar) t.push({ type: 'grammar', lessonId: unit.lesson, rate: false });
  const words = unit.words;
  for (let i = 0; i < words.length; i += 3) {
    const batch = words.slice(i, i + 3);
    for (const w of batch) t.push({ type: 'intro', item: w, rate: false });
    for (const w of shuffle(batch)) t.push({ type: 'mc-nb-de', item: w, rate: false });
  }
  // Abruf aller Wörter der Einheit – dieser Durchgang zählt für die Planung
  for (const w of shuffle(words)) t.push({ type: 'mc-de-nb', item: w, rate: true });
  for (const w of sample(words.filter((x) => x.pos === 'subst' && x.g && !x.plOnly), 4)) t.push({ type: 'genus', item: w, rate: false });

  const sents = unit.sentences;
  for (const s of sents) t.push({ type: 'mc-s', item: s, rate: false });
  for (const s of shuffle(sents)) t.push({ type: 'bricks', item: s, rate: true });

  const gapWords = sample(words.filter((w) => findFormInSentence(w, w.ex[0])), 3);
  for (const w of gapWords) t.push({ type: 'gap-word', item: w, rate: false });
  for (const w of sample(words.filter((w) => !gapWords.includes(w)), 3)) t.push({ type: 'type-de-nb', item: w, rate: false });

  if (audio && sents.length) {
    const [d, ...rest] = shuffle(sents);
    t.push({ type: 'dictation', item: d, rate: false });
    for (const s of rest.slice(0, 1)) t.push({ type: 'shadow', item: s, rate: false });
    if (!rest.length) t.push({ type: 'shadow', item: d, rate: false });
  }
  // Lesetext am Ende der letzten Einheit einer Lektion
  if (unit.last && C.lessonById.get(unit.lesson)?.text) t.push({ type: 'read', lessonId: unit.lesson, rate: false });
  return t;
}

/** Dialekt-Einheit: erkennen (MC), aktiv erinnern (Karteikarte), Sätze verstehen und bauen */
function planDialectUnit(unit: Unit): Task[] {
  const t: Task[] = [];
  if (unit.showGrammar) t.push({ type: 'grammar', lessonId: unit.lesson, rate: false });
  const words = unit.words;
  for (let i = 0; i < words.length; i += 3) {
    const batch = words.slice(i, i + 3);
    for (const w of batch) t.push({ type: 'intro', item: w, rate: false });
    for (const w of shuffle(batch)) t.push({ type: 'mc-nb-de', item: w, rate: false });
  }
  for (const w of shuffle(words)) t.push({ type: 'mc-de-nb', item: w, rate: true });
  for (const w of sample(words, 3)) t.push({ type: 'flash-de-nb', item: w, rate: false });
  for (const s of unit.sentences) t.push({ type: 'mc-s', item: s, rate: false });
  for (const s of shuffle(unit.sentences)) t.push({ type: 'bricks', item: s, rate: true });
  if (unit.last && C.lessonById.get(unit.lesson)?.text) t.push({ type: 'read', lessonId: unit.lesson, rate: false });
  return t;
}

/** nur der Lesetext einer Lektion */
export function planReading(lessonId: string): Task[] {
  return C.lessonById.get(lessonId)?.text ? [{ type: 'read', lessonId, rate: false }] : [];
}

export function dueCards(): StoredCard[] {
  const now = Date.now();
  return [...store.cards.values()].filter((c) => C.items.has(c.key) && c.reps > 0 && isDue(c, now)).sort((a, b) => a.due - b.due);
}

/** Wiederholung fälliger Karten (die überfälligsten zuerst, leicht gemischt) */
export function planReview(cap: number, audio: boolean): Task[] {
  const due = dueCards().slice(0, cap);
  const chunks: StoredCard[][] = [];
  for (let i = 0; i < due.length; i += 8) chunks.push(shuffle(due.slice(i, i + 8)));
  return chunks.flat().flatMap((c) => reviewTask(C.items.get(c.key)!, c, audio, true));
}

/** freies Üben einer Lektion (beeinflusst die Planung nicht) */
export function planPractice(lessonId: string, audio: boolean, n = 16): Task[] {
  const items = [...C.items.values()].filter((i) => i.lesson === lessonId && store.cards.has(i.key));
  return sample(items, n).flatMap((it) => reviewTask(it, store.cards.get(it.key), audio, false));
}

/** Ersatz, wenn während der Sitzung „ohne Ton“ eingeschaltet wird */
export function silentVariant(t: Task): Task | null {
  if (!AUDIO_ONLY.includes(t.type)) return t;
  if (t.type === 'shadow') return null;
  if (t.type === 'listen-mc') return { ...t, type: 'mc-nb-de' };
  if (t.type === 'listen-mc-s') return { ...t, type: 'mc-s' };
  return { ...t, type: 'bricks' };
}

/** leichtere Wiederholung nach einem Fehler */
export function retryTask(t: Task): Task | null {
  if (!t.item || t.retry || t.type === 'intro' || t.type === 'grammar' || t.type === 'shadow') return null;
  const same: ExType[] = ['mc-nb-de', 'mc-de-nb', 'listen-mc', 'genus', 'mc-s', 'listen-mc-s', 'bricks'];
  const type: ExType = same.includes(t.type) ? t.type : t.item.kind === 'w' ? 'mc-de-nb' : 'bricks';
  return { type, item: t.item, rate: false, retry: true };
}
