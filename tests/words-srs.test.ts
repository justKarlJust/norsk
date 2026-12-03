import { describe, expect, it } from 'vitest';
import type { Word } from '../src/types';
import { checkWord, findFormInSentence, formsLine, lemmaDisplay, acceptedAnswers } from '../src/core/words';
import { newCard, rate, Rating, State, isDue, stability } from '../src/core/srs';

const W = (w: Partial<Word>): Word =>
  ({ id: 'x', key: 'w:x', kind: 'w', lesson: 'a1-01', unit: 'a1-01-u1', level: 'A1', de: 'x', ex: ['', ''], pos: 'subst', nb: 'x', ...w }) as Word;

const jente = W({ nb: 'jente', g: 'f', forms: ['jenta', 'jenter', 'jentene'], de: 'Mädchen', ex: ['Jenta heter Kari.', 'Das Mädchen heißt Kari.'] });
const hus = W({ nb: 'hus', g: 'n', forms: ['huset', 'hus', 'husene'] });
const spise = W({ nb: 'spise', pos: 'verb', forms: ['spiser', 'spiste', 'spist'] });

describe('Wortformen', () => {
  it('Anzeige mit Artikel / å', () => {
    expect(lemmaDisplay(jente)).toBe('ei jente');
    expect(lemmaDisplay(spise)).toBe('å spise');
    expect(formsLine(spise)).toBe('å spise – spiser – spiste – har spist');
    expect(formsLine(hus)).toBe('et hus – huset – hus – husene');
  });
  it('feminin: ei und en werden akzeptiert', () => {
    expect(acceptedAnswers(jente)).toContain('en jente');
    expect(checkWord('ei jente', jente).verdict).toBe('correct');
    expect(checkWord('en jente', jente).verdict).toBe('correct');
    expect(checkWord('jente', jente).verdict).toBe('correct');
  });
  it('falsches Genus → fast richtig mit Hinweis', () => {
    const r = checkWord('en hus', hus);
    expect(r.verdict).toBe('almost');
    expect(r.hint).toMatch(/et hus/);
  });
  it('Verb mit oder ohne å', () => {
    expect(checkWord('å spise', spise).verdict).toBe('correct');
    expect(checkWord('spise', spise).verdict).toBe('correct');
  });
  it('findet die Form im Beispielsatz (auch en-Form bei Feminina)', () => {
    expect(findFormInSentence(jente, 'Jenta heter Kari.')?.token).toBe('Jenta');
    expect(findFormInSentence(jente, 'Jenten heter Kari.')?.token).toBe('Jenten');
    expect(findFormInSentence(hus, 'Vi har en bil.')).toBeNull();
  });
});

describe('FSRS', () => {
  it('neue Karte → Gut → in der Zukunft fällig', () => {
    const now = Date.now();
    const c = rate(newCard({ ...jente }, now), Rating.Good, now);
    expect(c.state).toBe(State.Review);
    expect(c.due).toBeGreaterThan(now + 86_400_000 * 0.9);
    expect(stability(c)).toBeGreaterThan(1);
    expect(isDue(c, now)).toBe(false);
  });
  it('Nochmal → kürzerer Abstand als Gut', () => {
    const now = Date.now();
    const base = newCard({ ...jente }, now);
    const again = rate(base, Rating.Again, now);
    const good = rate(base, Rating.Good, now);
    expect(again.due).toBeLessThan(good.due);
  });
  it('wiederholtes Gut verlängert den Abstand', () => {
    let now = Date.now();
    let c = rate(newCard({ ...hus }, now), Rating.Good, now);
    const first = c.due - now;
    now = c.due;
    c = rate(c, Rating.Good, now);
    expect(c.due - now).toBeGreaterThan(first);
  });
});

describe('Ablenker', async () => {
  const { senses } = await import('../src/session/distractors');
  it('zerlegt deutsche Bedeutungen', () => {
    expect([...senses('Meer, See (die)')]).toEqual(['meer', 'see']);
    expect([...senses('Stunde; Termin')]).toEqual(['stunde', 'termin']);
  });
});
