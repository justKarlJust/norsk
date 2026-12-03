import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildContent, setContent } from '../src/core/content';
import { wordDistractors } from '../src/session/distractors';
import type { LessonRaw, Manifest } from '../src/types';

const root = join(process.cwd(), 'public', 'content');
const manifest = JSON.parse(readFileSync(join(root, 'index.json'), 'utf8')) as Manifest;
const raws = manifest.levels.flatMap((l) => l.lessons).map((f) => JSON.parse(readFileSync(join(root, f), 'utf8')) as LessonRaw);

describe('Inhalte', () => {
  const C = buildContent(manifest, raws);
  it('lassen sich laden und haben eindeutige Schlüssel', () => {
    expect(C.lessons.length).toBe(raws.length);
    const keys = [...C.words, ...C.sentences].map((i) => i.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
  it('jede Lektion hat Grammatik und Einheiten', () => {
    for (const l of C.lessons) {
      expect(l.units.length).toBeGreaterThan(0);
      expect(l.grammar.length).toBeGreaterThan(0);
    }
  });
  it('Formenindex findet gebeugte Formen', () => {
    expect(C.formIndex.size).toBeGreaterThan(C.words.length);
  });
  it('jedes Wort hat genug eindeutige Ablenker', () => {
    setContent(C);
    for (const w of C.words) {
      expect(wordDistractors(w, 3, 'de').length, w.nb).toBe(3);
      expect(wordDistractors(w, 3, 'nb').length, w.nb).toBe(3);
    }
  });
});
