import { createEmptyCard, fsrs, generatorParameters, Rating, State, type Card, type Grade } from 'ts-fsrs';
import type { Item, StoredCard } from '../types';

export { Rating, State };
export type { Grade };

// Kurzzeit-Schritte aus: Wiederholungen innerhalb der Sitzung übernimmt die App selbst,
// FSRS plant in ganzen Tagen. Ziel: 90 % Behaltensquote, max. 3 Jahre Abstand.
const scheduler = fsrs(
  generatorParameters({
    request_retention: 0.9,
    maximum_interval: 1095,
    enable_fuzz: true,
    enable_short_term: false
  })
);

const DAY = 86_400_000;

function toCard(sc: StoredCard): Card {
  return {
    due: new Date(sc.due),
    stability: sc.s,
    difficulty: sc.d,
    elapsed_days: 0,
    scheduled_days: sc.sd,
    learning_steps: sc.ls,
    reps: sc.reps,
    lapses: sc.lapses,
    state: sc.state as State,
    last_review: sc.last ? new Date(sc.last) : undefined
  };
}

function fromCard(card: Card, base: Omit<StoredCard, 'due' | 's' | 'd' | 'reps' | 'lapses' | 'state' | 'sd' | 'ls' | 'last'>): StoredCard {
  return {
    ...base,
    due: card.due.getTime(),
    s: card.stability,
    d: card.difficulty,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    sd: card.scheduled_days,
    ls: card.learning_steps,
    last: card.last_review ? card.last_review.getTime() : undefined
  };
}

export function newCard(item: Item, now = Date.now()): StoredCard {
  const c = createEmptyCard(new Date(now));
  return fromCard(c, { key: item.key, kind: item.kind, id: item.id, lesson: item.lesson, level: item.level, added: now });
}

export function rate(sc: StoredCard, grade: Grade, now = Date.now()): StoredCard {
  const { card } = scheduler.next(toCard(sc), new Date(now), grade);
  const { key, kind, id, lesson, level, added } = sc;
  return fromCard(card, { key, kind, id, lesson, level, added });
}

/** Stabilität in Tagen (0 bei neuen Karten) */
export function stability(sc: StoredCard | undefined): number {
  return sc && sc.state !== State.New ? sc.s : 0;
}

export function isDue(sc: StoredCard, now = Date.now()): boolean {
  return sc.state !== State.New && sc.due <= endOfToday(now);
}

/** „gefestigt“: im Wiederholungsmodus mit Stabilität ≥ 21 Tage */
export function isMastered(sc: StoredCard | undefined): boolean {
  return !!sc && sc.state === State.Review && sc.s >= 21;
}

export function retrievability(sc: StoredCard, now = Date.now()): number {
  if (sc.state === State.New) return 0;
  return scheduler.get_retrievability(toCard(sc), new Date(now), false);
}

export function endOfToday(now = Date.now()): number {
  const d = new Date(now);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

export function daysUntil(ts: number, now = Date.now()): number {
  return Math.max(0, Math.round((ts - now) / DAY));
}
