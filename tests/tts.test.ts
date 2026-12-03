import { describe, expect, it } from 'vitest';
import { isNorwegian, norwegianVoices, pickVoice, type VoiceLike } from '../src/core/tts';

const v = (name: string, lang: string, uri = `uri.${name}`): VoiceLike => ({ name, lang, voiceURI: uri });

describe('Stimmauswahl', () => {
  const base = [v('Samantha', 'en-US'), v('Anna', 'de-DE')];

  it('1. Henrik (nb/no) gewinnt, erweiterte Variante bevorzugt', () => {
    const voices = [...base, v('Nora', 'nb-NO'), v('Henrik', 'nb-NO', 'com.apple.voice.compact.nb-NO.Henrik'), v('Henrik (Erweitert)', 'nb-NO', 'com.apple.voice.enhanced.nb-NO.Henrik')];
    expect(pickVoice(voices, null).voice?.name).toBe('Henrik (Erweitert)');
  });
  it('Henrik auch mit lang no-NO oder Unterstrich', () => {
    expect(pickVoice([...base, v('Henrik', 'no_NO')], null).voice?.name).toBe('Henrik');
  });
  it('Henrik mit falscher Sprache zählt nicht', () => {
    expect(pickVoice([...base, v('Henrik', 'sv-SE')], null).voice).toBeNull();
  });
  it('2. sonst norwegische Enhanced/Premium-Stimme', () => {
    const voices = [...base, v('Nora', 'nb-NO'), v('Nora (Premium)', 'nb-NO')];
    expect(pickVoice(voices, null).voice?.name).toBe('Nora (Premium)');
  });
  it('3. sonst irgendeine nb-NO/no-NO-Stimme', () => {
    expect(pickVoice([...base, v('Google norsk', 'no-NO')], null).voice?.name).toBe('Google norsk');
  });
  it('4. keine norwegische Stimme → null', () => {
    const r = pickVoice(base, null);
    expect(r.voice).toBeNull();
    expect(r.how).toMatch(/keine/);
  });
  it('gespeicherte Auswahl hat Vorrang', () => {
    const voices = [...base, v('Henrik', 'nb-NO'), v('Nora', 'nb-NO', 'nora-uri')];
    expect(pickVoice(voices, 'nora-uri').voice?.name).toBe('Nora');
  });
  it('gespeicherte Auswahl, die es nicht mehr gibt → Automatik', () => {
    expect(pickVoice([...base, v('Henrik', 'nb-NO')], 'weg').voice?.name).toBe('Henrik');
  });
  it('Filter und Sortierung für das Dropdown', () => {
    const list = norwegianVoices([...base, v('Nora', 'nb-NO'), v('Henrik (Enhanced)', 'nb-NO')]);
    expect(list.map((x) => x.name)).toEqual(['Henrik (Enhanced)', 'Nora']);
    expect(isNorwegian(v('X', 'nb'))).toBe(true);
    expect(isNorwegian(v('X', 'nl-NL'))).toBe(false);
  });
});
