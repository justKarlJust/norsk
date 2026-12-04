// Sprachausgabe über die Web Speech API mit expliziter Stimmauswahl.
// Reihenfolge: gespeicherte Wahl → „Henrik“ (nb/no) → norwegische Enhanced/Erweitert/Premium-Stimme
// → irgendeine nb-NO/no-NO-Stimme → keine (Hinweis in der App).

import { clamp, sleep } from './util';

export interface VoiceLike {
  name: string;
  lang: string;
  voiceURI: string;
  localService?: boolean;
  default?: boolean;
}

const synth: SpeechSynthesis | undefined =
  typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : undefined;

export const tts = {
  supported: !!synth,
  voices: [] as SpeechSynthesisVoice[],
  voice: null as SpeechSynthesisVoice | null,
  /** wie die Stimme gewählt wurde */
  how: '' as string,
  preferredURI: null as string | null,
  rate: 0.9,
  /** Dialekt-/Nynorsk-Inhalte: nicht vorlesen (die Stimme spricht Bokmål) */
  muted: false,
  listeners: new Set<() => void>()
};

const normLang = (l: string) => (l || '').toLowerCase().replace('_', '-');

export function isNorwegian(v: VoiceLike): boolean {
  const l = normLang(v.lang);
  return l.startsWith('nb') || l.startsWith('no');
}

export function isEnhanced(v: VoiceLike): boolean {
  return /enhanced|erweitert|premium|forbedret|förbättrad|neural/i.test(`${v.name} ${v.voiceURI}`);
}

export function norwegianVoices<T extends VoiceLike>(voices: T[]): T[] {
  return voices
    .filter(isNorwegian)
    .sort((a, b) => Number(isEnhanced(b)) - Number(isEnhanced(a)) || a.name.localeCompare(b.name));
}

export function pickVoice<T extends VoiceLike>(
  voices: T[],
  preferredURI: string | null
): { voice: T | null; how: string } {
  const no = voices.filter(isNorwegian);
  if (preferredURI) {
    const p = voices.find((v) => v.voiceURI === preferredURI);
    if (p) return { voice: p, how: 'eigene Auswahl' };
  }
  const henrik = no.filter((v) => /henrik/i.test(v.name));
  if (henrik.length) return { voice: henrik.find(isEnhanced) ?? henrik[0], how: 'Henrik' };
  const enh = no.find(isEnhanced);
  if (enh) return { voice: enh, how: 'norwegisch, erweitert' };
  const exact = no.find((v) => /^(nb|no)-no$/.test(normLang(v.lang)));
  if (exact) return { voice: exact, how: 'norwegisch' };
  if (no[0]) return { voice: no[0], how: 'norwegisch' };
  return { voice: null, how: 'keine norwegische Stimme' };
}

function applyPick(): void {
  const { voice, how } = pickVoice(tts.voices, tts.preferredURI);
  tts.voice = voice;
  tts.how = how;
  tts.listeners.forEach((f) => f());
}

/**
 * Stimmen laden. Safari liefert sie asynchron und feuert „voiceschanged“ nicht immer,
 * deshalb zusätzlich Polling bis zum Timeout.
 */
export function loadVoices(timeoutMs = 4000): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    if (!synth) {
      applyPick();
      return resolve([]);
    }
    const start = Date.now();
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      synth.removeEventListener?.('voiceschanged', onChange);
      clearInterval(timer);
      tts.voices = synth.getVoices();
      applyPick();
      resolve(tts.voices);
    };
    const tryNow = () => {
      const v = synth.getVoices();
      // sobald eine norwegische Stimme da ist (oder Zeit um), fertig
      if (v.some(isNorwegian) || Date.now() - start > timeoutMs) finish();
      else if (v.length) {
        tts.voices = v;
        applyPick();
      }
    };
    const onChange = () => tryNow();
    synth.addEventListener?.('voiceschanged', onChange);
    const timer = setInterval(tryNow, 250);
    tryNow();
  });
}

export function configureTts(opts: { voiceURI?: string | null; rate?: number }): void {
  if (opts.voiceURI !== undefined) tts.preferredURI = opts.voiceURI;
  if (opts.rate !== undefined) tts.rate = clamp(opts.rate, 0.5, 1.2);
  applyPick();
}

let current: SpeechSynthesisUtterance | null = null;

/** Text vorlesen; resolved, wenn fertig (oder nach Timeout) */
export async function speak(text: string, opts: { slow?: boolean; rate?: number } = {}): Promise<void> {
  if (!synth || !text.trim() || tts.muted) return;
  if (synth.speaking || synth.pending) {
    synth.cancel();
    await sleep(60); // Safari verschluckt sonst die nächste Ausgabe
  }
  if (synth.paused) synth.resume();
  const u = new SpeechSynthesisUtterance(text);
  if (tts.voice) {
    u.voice = tts.voice;
    u.lang = tts.voice.lang;
  } else {
    u.lang = 'nb-NO';
  }
  const base = opts.rate ?? tts.rate;
  u.rate = clamp(opts.slow ? base * 0.7 : base, 0.4, 1.5);
  u.pitch = 1;
  current = u; // Referenz halten (iOS räumt sonst das Objekt weg und onend kommt nie)
  return new Promise((resolve) => {
    const maxMs = 2500 + text.length * 160 * (opts.slow ? 1.6 : 1);
    const t = setTimeout(done, maxMs);
    function done() {
      clearTimeout(t);
      if (current === u) current = null;
      resolve();
    }
    u.onend = done;
    u.onerror = done;
    synth.speak(u);
  });
}

export function stopSpeaking(): void {
  synth?.cancel();
}

export function hasNorwegianVoice(): boolean {
  return !!tts.voice;
}

// Beim Zurückkehren in die App (iOS lädt Stimmen manchmal verspätet) erneut prüfen
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && synth && !tts.voice) loadVoices(2000);
  });
}
