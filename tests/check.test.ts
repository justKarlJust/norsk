import { describe, expect, it } from 'vitest';
import { checkAnswer, fold, levenshtein, normalize, tolerance } from '../src/core/check';

describe('normalize', () => {
  it('ignoriert Groß-/Kleinschreibung und Satzzeichen', () => {
    expect(normalize('  Hei, hvordan går det?! ')).toBe('hei hvordan går det');
    expect(normalize('«Ja», sa hun.')).toBe('ja sa hun');
  });
  it('behält Bindestriche im Wort', () => {
    expect(normalize('e-post')).toBe('e-post');
  });
});

describe('fold', () => {
  it('faltet æøå und deutsche Ersatzschreibungen', () => {
    expect(fold('blåbær')).toBe(fold('blabaer'));
    expect(fold('søster')).toBe(fold('söster'));
    expect(fold('gå')).toBe(fold('gaa'));
  });
});

describe('levenshtein / tolerance', () => {
  it('rechnet Abstände', () => {
    expect(levenshtein('hus', 'hus')).toBe(0);
    expect(levenshtein('kjøkken', 'kjøken')).toBe(1);
  });
  it('kurze Wörter haben keine Toleranz', () => {
    expect(tolerance(3)).toBe(0);
    expect(tolerance(6)).toBe(1);
    expect(tolerance(15)).toBe(2);
  });
});

describe('checkAnswer', () => {
  it('richtig trotz Groß-/Kleinschreibung und Satzzeichen', () => {
    expect(checkAnswer('jeg heter anna', ['Jeg heter Anna.']).verdict).toBe('correct');
  });
  it('fehlende æøå → fast richtig', () => {
    const r = checkAnswer('soster', ['søster']);
    expect(r.verdict).toBe('almost');
    expect(r.hint).toMatch(/æ, ø und å/);
  });
  it('ein Tippfehler → fast richtig', () => {
    expect(checkAnswer('kjøken', ['kjøkken']).verdict).toBe('almost');
  });
  it('falsches kurzes Wort bleibt falsch', () => {
    expect(checkAnswer('hun', ['hus']).verdict).toBe('wrong');
  });
  it('leer → falsch', () => {
    expect(checkAnswer('   ', ['hei']).verdict).toBe('wrong');
  });
  it('wählt die passende Alternative', () => {
    expect(checkAnswer('jenten', ['jenta', 'jenten']).expected).toBe('jenten');
  });
});
