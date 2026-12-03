import type { Item, Lesson, LessonRaw, Level, Manifest, Sentence, Unit, Word } from '../types';
import { sentenceId, unitId, wordId } from './ids';
import { normalize } from './check';
import { allForms } from './words';

export interface Content {
  manifest: Manifest;
  lessons: Lesson[];
  lessonById: Map<string, Lesson>;
  unitById: Map<string, Unit>;
  items: Map<string, Item>;
  words: Word[];
  sentences: Sentence[];
  /** normalisierte Wortform → Wörter (zum Nachschlagen beim Antippen) */
  formIndex: Map<string, Word[]>;
  /** Einheiten in Lernpfad-Reihenfolge */
  unitOrder: Unit[];
}

export let C: Content;

export function buildContent(manifest: Manifest, raws: LessonRaw[]): Content {
  const lessons: Lesson[] = [];
  const items = new Map<string, Item>();
  const unitById = new Map<string, Unit>();
  const words: Word[] = [];
  const sentences: Sentence[] = [];

  for (const raw of raws) {
    const grammarAt = raw.grammarAt ?? 1;
    const units: Unit[] = raw.units.map((u, idx) => {
      const uid = unitId(raw.id, idx);
      const ws: Word[] = u.words.map((w) => {
        const id = wordId(w);
        return { ...w, id, kind: 'w', key: `w:${id}`, lesson: raw.id, unit: uid, level: raw.level };
      });
      const ss: Sentence[] = (u.sentences ?? []).map((s) => {
        const id = sentenceId(raw.id, s);
        return { ...s, id, kind: 's', key: `s:${id}`, lesson: raw.id, unit: uid, level: raw.level };
      });
      for (const it of [...ws, ...ss]) {
        if (items.has(it.key)) console.warn('Doppelte ID', it.key);
        items.set(it.key, it);
      }
      words.push(...ws);
      sentences.push(...ss);
      const unit: Unit = {
        id: uid,
        idx,
        lesson: raw.id,
        title: u.title,
        words: ws,
        sentences: ss,
        showGrammar: raw.grammar.length > 0 && idx === Math.min(grammarAt, raw.units.length - 1)
      };
      unitById.set(uid, unit);
      return unit;
    });
    lessons.push({
      id: raw.id,
      level: raw.level,
      nr: raw.nr,
      title: raw.title,
      titleDe: raw.titleDe,
      intro: raw.intro,
      grammar: raw.grammar,
      units
    });
  }

  const formIndex = new Map<string, Word[]>();
  for (const w of words) {
    for (const f of allForms(w)) {
      const k = normalize(f);
      const list = formIndex.get(k) ?? [];
      if (!list.includes(w)) list.push(w);
      formIndex.set(k, list);
    }
  }

  const lessonById = new Map(lessons.map((l) => [l.id, l]));
  const unitOrder: Unit[] = [];
  for (const lv of manifest.levels) {
    for (const l of lessons.filter((x) => x.level === lv.id).sort((a, b) => a.nr - b.nr)) {
      unitOrder.push(...l.units);
    }
  }

  return { manifest, lessons, lessonById, unitById, items, words, sentences, formIndex, unitOrder };
}

export async function loadContent(base: string): Promise<Content> {
  const res = await fetch(`${base}content/index.json`);
  if (!res.ok) throw new Error('Inhalte konnten nicht geladen werden');
  const manifest = (await res.json()) as Manifest;
  const files = manifest.levels.flatMap((l) => l.lessons);
  const raws = await Promise.all(
    files.map(async (f) => {
      const r = await fetch(`${base}content/${f}`);
      if (!r.ok) throw new Error(`Lektion fehlt: ${f}`);
      return (await r.json()) as LessonRaw;
    })
  );
  C = buildContent(manifest, raws);
  return C;
}

export function lessonsOfLevel(level: Level): Lesson[] {
  return C.lessons.filter((l) => l.level === level).sort((a, b) => a.nr - b.nr);
}

export function itemsOfLevel(level: Level): Item[] {
  return [...C.items.values()].filter((i) => i.level === level);
}

export function lookup(token: string): Word[] {
  return C.formIndex.get(normalize(token)) ?? [];
}

/** für Tests */
export function setContent(c: Content): void {
  C = c;
}
