// Sprachausgabe über die Web Speech API mit expliziter Stimmauswahl.
// Reihenfolge: gespeicherte Wahl → „Henrik“ (nb/no) → norwegische Enhanced/Erweitert/Premium-Stimme
// → irgendeine nb-NO/no-NO-Stimme → keine (Hinweis in der App).
//
// iPhone-Besonderheiten (WebKit):
// - Bevor die Seite einmal innerhalb einer echten Geste gesprochen hat, verwirft speak() alles ohne Meldung.
//   Deshalb wird beim ersten Antippen eine stumme Äußerung gesprochen (Freischaltung).
// - Mit Stummschalter ist Web-Sprachausgabe stumm. navigator.audioSession.type = 'playback' (Safari 17+)
//   fordert Wiedergabe wie bei einer Musik-App an.
// - Nach dem Hintergrund kann der Synthesizer hängen: Ausgaben, die nicht starten, werden einmal neu versucht
//   (dann ohne fest gewählte Stimme, falls genau diese Stimme nicht funktioniert).

import { clamp } from './util';

export interface VoiceLike {
  name: string;
  lang: string;
  voiceURI: string;
  localService?: boolean;
  default?: boolean;
}

let synth: SpeechSynthesis | undefined =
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
  listeners: new Set<() => void>(),
  /** letzter Zustand der Ausgabe (für die Diagnose in den Einstellungen) */
  status: 'noch nichts vorgelesen',
  statusListeners: new Set<() => void>()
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

function setStatus(s: string): void {
  tts.status = s;
  tts.statusListeners.forEach((f) => f());
}

/**
 * Stimmen laden. Safari liefert sie asynchron und feuert „voiceschanged“ nicht immer,
 * deshalb zusätzlich Polling bis zum Timeout.
 */
export function loadVoices(timeoutMs = 4000): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    const s = synth;
    if (!s) {
      applyPick();
      return resolve([]);
    }
    const start = Date.now();
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      s.removeEventListener?.('voiceschanged', onChange);
      clearInterval(timer);
      tts.voices = s.getVoices();
      applyPick();
      resolve(tts.voices);
    };
    const tryNow = () => {
      const v = s.getVoices();
      // sobald eine norwegische Stimme da ist (oder Zeit um), fertig
      if (v.some(isNorwegian) || Date.now() - start > timeoutMs) finish();
      else if (v.length) {
        tts.voices = v;
        applyPick();
      }
    };
    const onChange = () => tryNow();
    s.addEventListener?.('voiceschanged', onChange);
    const timer = setInterval(tryNow, 250);
    tryNow();
  });
}

export function configureTts(opts: { voiceURI?: string | null; rate?: number; throughMute?: boolean }): void {
  if (opts.voiceURI !== undefined) tts.preferredURI = opts.voiceURI;
  if (opts.rate !== undefined) tts.rate = clamp(opts.rate, 0.5, 1.2);
  if (opts.throughMute !== undefined) {
    throughMute = opts.throughMute;
    if (!throughMute) {
      keep?.pause();
      setAudioSession('auto');
    }
  }
  applyPick();
}

// ---------- Audio-Session (iOS-Stummschalter) ----------

type SessionType = 'auto' | 'playback' | 'play-and-record';
interface AudioSessionLike {
  type: string;
}

function audioSession(): AudioSessionLike | null {
  if (typeof navigator === 'undefined') return null;
  return (navigator as unknown as { audioSession?: AudioSessionLike }).audioSession ?? null;
}

/** Safari 17+: Wiedergabe auch mit Stummschalter; beim Aufnehmen „play-and-record“ */
export function setAudioSession(type: SessionType): void {
  const a = audioSession();
  if (!a) return;
  try {
    if (a.type !== type) a.type = type;
  } catch {
    /* nicht unterstützt */
  }
}

export function audioSessionSupported(): boolean {
  return !!audioSession();
}

let recording = false;
let throughMute = true;
/** Recorder meldet Aufnahme an/ab, damit die Audio-Session passt */
export function setRecording(on: boolean): void {
  recording = on;
  if (on) keep?.pause();
  setAudioSession(on ? 'play-and-record' : throughMute ? 'playback' : 'auto');
}

// Stummschalter: Die Web-Sprachausgabe selbst folgt ihm auch mit audioSession = 'playback'.
// Spielt die Seite gleichzeitig stilles Audio ab, behandelt iOS sie als Medienwiedergabe –
// dann ist auch die Stimme zu hören. Das stille Audio läuft nur während des Vorlesens.
let keep: HTMLAudioElement | null = null;
let keepStop: ReturnType<typeof setTimeout> | undefined;

/** 0,5 s Stille als WAV (8 kHz, 8 Bit, mono) */
function silentWav(): string {
  const n = 4000;
  const b = new Uint8Array(44 + n);
  const dv = new DataView(b.buffer);
  const str = (o: number, t: string) => [...t].forEach((c, i) => (b[o + i] = c.charCodeAt(0)));
  str(0, 'RIFF');
  dv.setUint32(4, 36 + n, true);
  str(8, 'WAVEfmt ');
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, 1, true);
  dv.setUint32(24, 8000, true);
  dv.setUint32(28, 8000, true);
  dv.setUint16(32, 1, true);
  dv.setUint16(34, 8, true);
  str(36, 'data');
  dv.setUint32(40, n, true);
  b.fill(128, 44);
  return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
}

/** muss synchron im Tipp-Handler laufen, damit iOS das Abspielen erlaubt */
function keepAlive(): void {
  setAudioSession(recording ? 'play-and-record' : throughMute ? 'playback' : 'auto');
  if (!throughMute || recording || typeof Audio === 'undefined' || typeof URL.createObjectURL !== 'function') return;
  clearTimeout(keepStop);
  try {
    if (!keep) {
      keep = new Audio(silentWav());
      keep.loop = true;
      keep.setAttribute('playsinline', '');
      keep.setAttribute('x-webkit-airplay', 'deny');
    }
    if (keep.paused) keep.play().catch(() => {});
  } catch {
    /* ohne stilles Audio weiter */
  }
}

function releaseKeepAlive(): void {
  clearTimeout(keepStop);
  keepStop = setTimeout(() => keep?.pause(), 1200);
}

// ---------- Freischaltung (iOS: erste Ausgabe muss in einer Geste passieren) ----------

/** true, sobald in dieser Seitensitzung eine Ausgabe wirklich gestartet ist */
let primed = false;
let primeU: SpeechSynthesisUtterance | null = null;
let keepUnlocked = false;

function prime(e: Event): void {
  const s = synth;
  if (!s || !e.isTrusted) return;
  // Stilles Audio einmal im Tipp starten (und gleich wieder anhalten): danach darf iOS es jederzeit abspielen
  if (throughMute && !recording && (!keep || keepUnlocked === false)) {
    keepAlive();
    keepUnlocked = true;
    releaseKeepAlive();
  }
  if (primed || primeU) return;
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0;
  u.lang = 'nb-NO';
  primeU = u;
  const clear = () => {
    if (primeU === u) primeU = null;
  };
  // Jedes Ereignis zeigt: iOS hat die Äußerung angenommen, die Sperre ist aufgehoben
  u.onstart = () => {
    primed = true;
  };
  u.onend = () => {
    primed = true;
    clear();
  };
  u.onerror = clear;
  setTimeout(clear, 2000);
  s.speak(u);
}

if (typeof document !== 'undefined') {
  for (const ev of ['touchend', 'click', 'keydown']) {
    document.addEventListener(ev, prime, { capture: true, passive: true });
  }
}

// ---------- Vorlesen ----------

let current: SpeechSynthesisUtterance | null = null;
let seq = 0;
let warned = false;
/** wird aufgerufen, wenn eine Ausgabe auch nach erneutem Versuch nicht startet */
export const ttsHooks = { onBlocked: null as null | (() => void) };

const START_TIMEOUT_MS = 1500;
const CANCEL_GAP_MS = 80;

/** Text vorlesen; resolved, wenn fertig (oder nach Timeout). force: auch im Dialektmodus (Test-Knopf) */
export function speak(text: string, opts: { slow?: boolean; rate?: number; force?: boolean } = {}): Promise<void> {
  if (!synth || !text.trim() || (tts.muted && !opts.force)) return Promise.resolve();
  const s: SpeechSynthesis = synth;
  keepAlive();

  const base = opts.rate ?? tts.rate;
  const rate = clamp(opts.slow ? base * 0.7 : base, 0.4, 1.5);
  const maxMs = 2500 + text.length * 160 * (opts.slow ? 1.6 : 1) + 2 * START_TIMEOUT_MS;
  const token = ++seq;

  // Läuft eine echte Ausgabe (oder hängt etwas in der Warteschlange): abbrechen.
  // Die stumme Freischaltung darf durchlaufen – sonst würde sie die erste Ausgabe verschlucken.
  // Direkt nach cancel() verschluckt iOS manchmal speak(): dann kurz warten – aber nur, wenn die
  // Sprachausgabe schon freigeschaltet ist (sonst muss speak() noch synchron in der Geste passieren).
  const onlyPrime = !!primeU && !current;
  const mustCancel = (s.speaking || s.pending) && !onlyPrime;
  if (mustCancel) s.cancel();
  if (s.paused) s.resume();
  const delay = mustCancel && primed ? CANCEL_GAP_MS : 0;

  return new Promise((resolve) => {
    let finished = false;
    let started = false;
    let attempt = 0;
    let watch: ReturnType<typeof setTimeout> | undefined;
    const maxT = setTimeout(() => finish(), maxMs);

    function finish(): void {
      if (finished) return;
      finished = true;
      clearTimeout(watch);
      clearTimeout(maxT);
      if (seq === token) {
        current = null;
        releaseKeepAlive();
      }
      resolve();
    }

    function blocked(): void {
      setStatus('blockiert: Ausgabe startet nicht');
      if (!warned) {
        warned = true;
        ttsHooks.onBlocked?.();
      }
      finish();
    }

    function go(useVoice: boolean): void {
      attempt++;
      const u = new SpeechSynthesisUtterance(text);
      if (useVoice && tts.voice) {
        u.voice = tts.voice;
        u.lang = tts.voice.lang;
      } else {
        u.lang = tts.voice?.lang ?? 'nb-NO';
      }
      u.rate = rate;
      u.pitch = 1;
      u.volume = 1;
      current = u; // Referenz halten (iOS räumt sonst das Objekt weg und onend kommt nie)
      u.onstart = () => {
        started = true;
        primed = true;
        if (seq === token) setStatus(`spricht${useVoice && tts.voice ? ` (${tts.voice.name})` : ' (Standardstimme)'}`);
      };
      u.onend = () => {
        if (seq === token) setStatus(started ? 'fertig ✓' : 'beendet, ohne zu starten');
        finish();
      };
      u.onerror = (e: Event) => {
        const err = (e as SpeechSynthesisErrorEvent).error ?? 'unbekannt';
        if (err === 'interrupted' || err === 'canceled' || seq !== token || finished) return finish();
        if (attempt < 2) {
          setStatus(`Fehler „${err}“ – neuer Versuch ohne feste Stimme`);
          s.cancel();
          go(false);
        } else {
          setStatus(`Fehler „${err}“`);
          blocked();
        }
      };
      s.speak(u);
      clearTimeout(watch);
      watch = setTimeout(() => {
        if (started || finished || seq !== token) return;
        if (s.speaking) return; // läuft schon, nur onstart fehlte
        if (attempt < 2) {
          setStatus('kein Start – neuer Versuch');
          s.cancel();
          if (s.paused) s.resume();
          go(false);
        } else blocked();
      }, START_TIMEOUT_MS);
    }

    if (delay) setTimeout(() => !finished && seq === token && go(true), delay);
    else go(true);
  });
}

export function stopSpeaking(): void {
  seq++;
  current = null;
  synth?.cancel();
  releaseKeepAlive();
}

export function hasNorwegianVoice(): boolean {
  return !!tts.voice;
}

/** Diagnose: läuft die Seite als Home-Bildschirm-App? */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as unknown as { standalone?: boolean };
  return !!nav.standalone || !!window.matchMedia?.('(display-mode: standalone)').matches;
}

// Beim Zurückkehren in die App: hängenden Synthesizer lösen, Stimmen ggf. neu laden
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    const s = synth;
    if (document.visibilityState !== 'visible' || !s) return;
    if (s.paused) s.resume();
    if ((s.speaking || s.pending) && !current) s.cancel();
    if (!tts.voice) loadVoices(2000);
  });
}

/** nur für Tests: Synthesizer austauschen und Zustand zurücksetzen */
export function __setSynthForTest(s: SpeechSynthesis | undefined): void {
  synth = s;
  tts.supported = !!s;
  primed = false;
  primeU = null;
  current = null;
  warned = false;
  keepUnlocked = false;
}
