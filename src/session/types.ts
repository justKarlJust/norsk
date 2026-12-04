import type { Grade } from 'ts-fsrs';
import type { Item, Skill } from '../types';

export type ExType =
  | 'grammar'
  | 'intro'
  | 'mc-nb-de'
  | 'mc-de-nb'
  | 'listen-mc'
  | 'flash-nb-de'
  | 'flash-de-nb'
  | 'genus'
  | 'type-de-nb'
  | 'gap-word'
  | 'mc-s'
  | 'listen-mc-s'
  | 'bricks'
  | 'gap-sent'
  | 'dictation'
  | 'shadow'
  | 'read';

export const AUDIO_ONLY: ExType[] = ['listen-mc', 'listen-mc-s', 'dictation', 'shadow'];

export interface Task {
  type: ExType;
  item?: Item;
  lessonId?: string;
  /** Ergebnis fließt in die FSRS-Planung ein */
  rate: boolean;
  retry?: boolean;
  /** schwierigere Variante (z. B. Bausteine mit Ablenkern) */
  hard?: boolean;
}

export interface Result {
  grade: Grade | null;
  /** 1 richtig, 0.5 fast, 0 falsch, null = nicht gewertet */
  ok: number | null;
  skill: Skill | null;
}

export interface Ctx {
  audio: boolean;
  autoplay: boolean;
  body: HTMLElement;
  foot: HTMLElement;
}

export type Exercise = (task: Task, ctx: Ctx) => Promise<Result>;
