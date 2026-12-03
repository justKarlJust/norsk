import type { DayStat, Level, Skill } from '../types';
import { addReview, putDay, reviewsSince, store } from './db';
import { addDays, dateKey } from './util';
import { isMastered } from './srs';
import { C, itemsOfLevel } from './content';

export const SKILLS: Skill[] = ['lesen', 'schreiben', 'hoeren', 'sprechen'];
export const SKILL_LABEL: Record<Skill, string> = {
  lesen: 'Lesen',
  schreiben: 'Schreiben',
  hoeren: 'Hören',
  sprechen: 'Sprechen'
};

function emptyDay(date: string): DayStat {
  return {
    date,
    sec: 0,
    goal: store.settings.goalMin,
    n: 0,
    ok: 0,
    newItems: 0,
    skills: {
      lesen: { n: 0, ok: 0 },
      schreiben: { n: 0, ok: 0 },
      hoeren: { n: 0, ok: 0 },
      sprechen: { n: 0, ok: 0 }
    }
  };
}

export function today(): DayStat {
  const k = dateKey();
  return store.days.get(k) ?? emptyDay(k);
}

/** eine erledigte Aufgabe verbuchen */
export async function recordActivity(a: {
  key?: string;
  ex: string;
  skill: Skill | null;
  ok: number | null;
  sec: number;
  rating?: number;
  isNew?: boolean;
}): Promise<void> {
  const d = { ...today() };
  d.skills = structuredClone(d.skills);
  d.goal = store.settings.goalMin;
  d.sec += Math.max(0, Math.min(a.sec, 90));
  if (a.ok !== null && a.skill) {
    d.n += 1;
    d.ok += a.ok;
    d.skills[a.skill].n += 1;
    d.skills[a.skill].ok += a.ok;
  }
  if (a.isNew) d.newItems += 1;
  await putDay(d);
  if (a.key && a.ok !== null) {
    await addReview({ key: a.key, ts: Date.now(), rating: a.rating ?? 0, ex: a.ex, skill: a.skill, ok: a.ok });
  }
}

export function goalMet(d: DayStat | undefined): boolean {
  return !!d && d.sec >= (d.goal || store.settings.goalMin) * 60;
}

export function streak(): { current: number; best: number; todayDone: boolean } {
  const t = dateKey();
  const todayDone = goalMet(store.days.get(t));
  let current = 0;
  let k = todayDone ? t : addDays(t, -1);
  while (goalMet(store.days.get(k))) {
    current++;
    k = addDays(k, -1);
  }
  // bester Streak
  const keys = [...store.days.keys()].filter((x) => goalMet(store.days.get(x))).sort();
  let best = 0;
  let run = 0;
  let prev = '';
  for (const key of keys) {
    run = prev && addDays(prev, 1) === key ? run + 1 : 1;
    best = Math.max(best, run);
    prev = key;
  }
  return { current, best: Math.max(best, current), todayDone };
}

export function lastDays(n: number): DayStat[] {
  const t = dateKey();
  const out: DayStat[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const k = addDays(t, -i);
    out.push(store.days.get(k) ?? emptyDay(k));
  }
  return out;
}

export function levelProgress(level: Level): { total: number; started: number; mastered: number } {
  const items = itemsOfLevel(level);
  let started = 0;
  let mastered = 0;
  for (const it of items) {
    const c = store.cards.get(it.key);
    if (c) started++;
    if (isMastered(c)) mastered++;
  }
  return { total: items.length, started, mastered };
}

export function lessonProgress(lessonId: string): { units: number; done: number } {
  const l = C.lessonById.get(lessonId);
  if (!l) return { units: 0, done: 0 };
  return { units: l.units.length, done: l.units.filter((u) => store.units.has(u.id)).length };
}

export async function skillStats(days = 30): Promise<Record<Skill, { n: number; ok: number }>> {
  const out = {} as Record<Skill, { n: number; ok: number }>;
  for (const s of SKILLS) out[s] = { n: 0, ok: 0 };
  const since = Date.now() - days * 86_400_000;
  for (const d of store.days.values()) {
    if (new Date(d.date).getTime() < since) continue;
    for (const s of SKILLS) {
      out[s].n += d.skills[s].n;
      out[s].ok += d.skills[s].ok;
    }
  }
  return out;
}

export function skillTotals(): Record<Skill, { n: number; ok: number }> {
  const out = {} as Record<Skill, { n: number; ok: number }>;
  for (const s of SKILLS) out[s] = { n: 0, ok: 0 };
  for (const d of store.days.values()) {
    for (const s of SKILLS) {
      out[s].n += d.skills[s].n;
      out[s].ok += d.skills[s].ok;
    }
  }
  return out;
}

/** Vorschau: fällige Karten pro Tag für die nächsten n Tage */
export function forecast(n: number): number[] {
  const out = new Array(n).fill(0);
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  for (const c of store.cards.values()) {
    if (!c.reps) continue;
    const idx = Math.floor((c.due - start.getTime()) / 86_400_000);
    out[Math.max(0, Math.min(n - 1, idx))] += idx < n ? 1 : 0;
  }
  return out;
}

export { reviewsSince };
