import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { __setSynthForTest, configureTts, speak, stopSpeaking, tts, ttsHooks } from '../src/core/tts';

type Mode = 'ok' | 'silent' | 'voiceFails';

class FakeUtterance {
  text: string;
  voice: unknown = null;
  lang = '';
  rate = 1;
  pitch = 1;
  volume = 1;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  constructor(t: string) {
    this.text = t;
  }
}

class FakeSynth {
  mode: Mode = 'ok';
  speaking = false;
  pending = false;
  paused = false;
  spoken: FakeUtterance[] = [];
  cancels = 0;
  private active: FakeUtterance | null = null;
  speak(u: FakeUtterance): void {
    this.spoken.push(u);
    if (this.mode === 'silent') return; // iOS ohne Geste: wird ohne Meldung verworfen
    if (this.mode === 'voiceFails' && u.voice) {
      setTimeout(() => u.onerror?.({ error: 'synthesis-failed' }), 5);
      return;
    }
    this.active = u;
    this.speaking = true;
    setTimeout(() => {
      if (this.active !== u) return;
      u.onstart?.();
      setTimeout(() => {
        if (this.active !== u) return;
        this.active = null;
        this.speaking = false;
        u.onend?.();
      }, 50);
    }, 5);
  }
  cancel(): void {
    this.cancels++;
    const u = this.active;
    this.active = null;
    this.speaking = false;
    u?.onerror?.({ error: 'interrupted' });
  }
  resume(): void {
    this.paused = false;
  }
  getVoices(): never[] {
    return [];
  }
}

let fake: FakeSynth;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
  fake = new FakeSynth();
  __setSynthForTest(fake as unknown as SpeechSynthesis);
  tts.voice = { name: 'Henrik', lang: 'nb-NO', voiceURI: 'h' } as SpeechSynthesisVoice;
  tts.muted = false;
});

afterEach(() => {
  ttsHooks.onBlocked = null;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Vorlesen (iPhone-Absicherung)', () => {
  it('normale Ausgabe mit Henrik: startet, endet, Status „fertig“', async () => {
    const p = speak('Hei');
    await vi.runAllTimersAsync();
    await p;
    expect(fake.spoken).toHaveLength(1);
    expect(fake.spoken[0].voice).toBe(tts.voice);
    expect(fake.spoken[0].lang).toBe('nb-NO');
    expect(tts.status).toBe('fertig ✓');
  });

  it('startet nicht (verworfen): ein neuer Versuch, dann „blockiert“ mit einmaligem Hinweis', async () => {
    fake.mode = 'silent';
    const blocked = vi.fn();
    ttsHooks.onBlocked = blocked;
    const p = speak('Hei');
    await vi.runAllTimersAsync();
    await p;
    expect(fake.spoken).toHaveLength(2);
    expect(fake.spoken[1].voice).toBeNull(); // zweiter Versuch ohne feste Stimme
    expect(tts.status).toMatch(/blockiert/);
    expect(blocked).toHaveBeenCalledTimes(1);
    const p2 = speak('Igjen');
    await vi.runAllTimersAsync();
    await p2;
    expect(blocked).toHaveBeenCalledTimes(1); // Hinweis nur einmal
  });

  it('gewählte Stimme scheitert: zweiter Versuch ohne feste Stimme gelingt', async () => {
    fake.mode = 'voiceFails';
    const p = speak('Hei');
    await vi.runAllTimersAsync();
    await p;
    expect(fake.spoken).toHaveLength(2);
    expect(fake.spoken[1].voice).toBeNull();
    expect(fake.spoken[1].lang).toBe('nb-NO');
    expect(tts.status).toBe('fertig ✓');
  });

  it('vor der Freischaltung: Abbruch und neue Ausgabe synchron (iOS-Geste bleibt erhalten)', async () => {
    const p1 = speak('Første setning');
    const p2 = speak('Andre');
    expect(fake.spoken.map((u) => u.text)).toEqual(['Første setning', 'Andre']);
    expect(fake.cancels).toBe(1);
    await vi.runAllTimersAsync();
    await Promise.all([p1, p2]);
    expect(fake.spoken).toHaveLength(2); // kein unnötiger Wiederholversuch
  });

  it('nach der Freischaltung: kurze Pause zwischen cancel() und speak()', async () => {
    const p1 = speak('Første setning');
    await vi.advanceTimersByTimeAsync(10); // gestartet → freigeschaltet
    expect(fake.speaking).toBe(true);
    const p2 = speak('Andre');
    expect(fake.cancels).toBe(1);
    expect(fake.spoken).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(80);
    expect(fake.spoken.map((u) => u.text)).toEqual(['Første setning', 'Andre']);
    await vi.runAllTimersAsync();
    await Promise.all([p1, p2]);
    expect(fake.spoken).toHaveLength(2);
    expect(tts.status).toBe('fertig ✓');
  });

  it('Stummschalter: stilles Audio läuft nur während des Vorlesens; abschaltbar', async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      'Audio',
      class {
        paused = true;
        loop = false;
        setAttribute(): void {}
        play(): Promise<void> {
          this.paused = false;
          calls.push('play');
          return Promise.resolve();
        }
        pause(): void {
          this.paused = true;
          calls.push('pause');
        }
      }
    );
    configureTts({ throughMute: true });
    const p = speak('Hei');
    expect(calls).toEqual(['play']); // synchron im Tipp
    await vi.runAllTimersAsync();
    await p;
    expect(calls).toEqual(['play', 'pause']);

    configureTts({ throughMute: false });
    calls.length = 0;
    const p2 = speak('Hei igjen');
    await vi.runAllTimersAsync();
    await p2;
    expect(calls.filter((c) => c === 'play')).toHaveLength(0);
    configureTts({ throughMute: true });
  });

  it('Dialektmodus stumm, Test-Knopf (force) spricht trotzdem', async () => {
    tts.muted = true;
    await speak('Ka e det?');
    expect(fake.spoken).toHaveLength(0);
    const p = speak('Hei', { force: true });
    await vi.runAllTimersAsync();
    await p;
    expect(fake.spoken).toHaveLength(1);
  });

  it('stopSpeaking beendet die Ausgabe ohne Wiederholversuch', async () => {
    const p = speak('Hei på deg');
    stopSpeaking();
    await vi.runAllTimersAsync();
    await p;
    expect(fake.spoken).toHaveLength(1);
  });
});
