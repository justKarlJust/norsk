// Aufnahme mit MediaRecorder für Shadowing. Das Mikrofon wird nach jeder Aufnahme
// sofort freigegeben – sonst leitet iOS die Ausgabe danach leise auf die Hörmuschel.

import { setRecording } from './tts';

export function recorderSupported(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';
}

function pickMime(): string | undefined {
  const c = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'];
  return c.find((m) => MediaRecorder.isTypeSupported?.(m));
}

export class Recorder {
  private stream: MediaStream | null = null;
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private audio: HTMLAudioElement | null = null;
  url: string | null = null;
  recording = false;

  async start(): Promise<void> {
    setRecording(true);
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    });
    const mimeType = pickMime();
    this.rec = new MediaRecorder(this.stream, mimeType ? { mimeType } : undefined);
    this.chunks = [];
    this.rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.rec.start();
    this.recording = true;
  }

  stop(): Promise<string | null> {
    return new Promise((resolve) => {
      const rec = this.rec;
      if (!rec || rec.state === 'inactive') {
        this.release();
        return resolve(this.url);
      }
      rec.onstop = () => {
        this.release();
        if (this.url) URL.revokeObjectURL(this.url);
        const blob = new Blob(this.chunks, { type: rec.mimeType || 'audio/mp4' });
        this.url = blob.size ? URL.createObjectURL(blob) : null;
        resolve(this.url);
      };
      rec.stop();
    });
  }

  private release(): void {
    this.recording = false;
    setRecording(false);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
  }

  play(): Promise<void> {
    return new Promise((resolve) => {
      if (!this.url) return resolve();
      this.audio?.pause();
      const a = new Audio(this.url);
      this.audio = a;
      a.onended = () => resolve();
      a.onerror = () => resolve();
      a.play().catch(() => resolve());
    });
  }

  dispose(): void {
    if (this.recording) this.rec?.stop();
    this.release();
    this.audio?.pause();
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = null;
  }
}

// ---------- optionale Spracherkennung ----------

type RecCtor = new () => {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
};

function recCtor(): RecCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function recognitionSupported(): boolean {
  return typeof window !== 'undefined' && !!recCtor();
}

/** einmalige Erkennung; liefert die Alternativen (leer bei Fehler) */
export function recognizeOnce(lang = 'nb-NO', timeoutMs = 8000): Promise<string[]> {
  return new Promise((resolve) => {
    const Ctor = recCtor();
    if (!Ctor) return resolve([]);
    const r = new Ctor();
    r.lang = lang;
    r.interimResults = false;
    r.maxAlternatives = 3;
    r.continuous = false;
    let out: string[] = [];
    const t = setTimeout(() => r.stop(), timeoutMs);
    r.onresult = (e) => {
      const res = e.results[0];
      out = Array.from({ length: res.length }, (_, i) => res[i].transcript);
    };
    r.onerror = () => {};
    r.onend = () => {
      clearTimeout(t);
      resolve(out);
    };
    try {
      r.start();
    } catch {
      clearTimeout(t);
      resolve([]);
    }
  });
}
