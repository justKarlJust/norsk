import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { DayStat, ReviewEntry, Settings, StoredCard, UnitDone } from '../types';

interface NorskDB extends DBSchema {
  cards: { key: string; value: StoredCard; indexes: { due: number; lesson: string } };
  reviews: { key: number; value: ReviewEntry; indexes: { ts: number } };
  units: { key: string; value: UnitDone };
  days: { key: string; value: DayStat };
  kv: { key: string; value: { k: string; v: unknown } };
}

export const STORES = ['cards', 'reviews', 'units', 'days', 'kv'] as const;
export type StoreName = (typeof STORES)[number];

let dbp: Promise<IDBPDatabase<NorskDB>> | null = null;

export function db(): Promise<IDBPDatabase<NorskDB>> {
  dbp ??= openDB<NorskDB>('norsk', 1, {
    upgrade(d) {
      const cards = d.createObjectStore('cards', { keyPath: 'key' });
      cards.createIndex('due', 'due');
      cards.createIndex('lesson', 'lesson');
      const rev = d.createObjectStore('reviews', { keyPath: 'id', autoIncrement: true });
      rev.createIndex('ts', 'ts');
      d.createObjectStore('units', { keyPath: 'id' });
      d.createObjectStore('days', { keyPath: 'date' });
      d.createObjectStore('kv', { keyPath: 'k' });
    }
  });
  return dbp;
}

export const DEFAULT_SETTINGS: Settings = {
  voiceURI: null,
  rate: 0.9,
  silent: false,
  autoplay: true,
  goalMin: 15,
  reviewCap: 40,
  theme: 'dark',
  recognition: false,
  installHintDismissed: false,
  throughMute: true
};

/** Lernstand im Speicher (klein genug), Änderungen werden sofort in IndexedDB geschrieben */
export const store = {
  cards: new Map<string, StoredCard>(),
  units: new Map<string, UnitDone>(),
  days: new Map<string, DayStat>(),
  settings: { ...DEFAULT_SETTINGS } as Settings
};

export async function loadAll(): Promise<void> {
  const d = await db();
  const [cards, units, days, kv] = await Promise.all([
    d.getAll('cards'),
    d.getAll('units'),
    d.getAll('days'),
    d.get('kv', 'settings')
  ]);
  store.cards = new Map(cards.map((c) => [c.key, c]));
  store.units = new Map(units.map((u) => [u.id, u]));
  store.days = new Map(days.map((x) => [x.date, x]));
  store.settings = { ...DEFAULT_SETTINGS, ...((kv?.v as Partial<Settings>) ?? {}) };
}

export async function putCard(c: StoredCard): Promise<void> {
  store.cards.set(c.key, c);
  await (await db()).put('cards', c);
}

export async function addReview(r: ReviewEntry): Promise<void> {
  await (await db()).add('reviews', r);
}

export async function reviewsSince(ts: number): Promise<ReviewEntry[]> {
  return (await db()).getAllFromIndex('reviews', 'ts', IDBKeyRange.lowerBound(ts));
}

export async function putUnit(u: UnitDone): Promise<void> {
  store.units.set(u.id, u);
  await (await db()).put('units', u);
}

export async function putDay(day: DayStat): Promise<void> {
  store.days.set(day.date, day);
  await (await db()).put('days', day);
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  store.settings = { ...store.settings, ...patch };
  await (await db()).put('kv', { k: 'settings', v: store.settings });
  return store.settings;
}

export async function dumpAll(): Promise<Record<StoreName, unknown[]>> {
  const d = await db();
  const out = {} as Record<StoreName, unknown[]>;
  for (const s of STORES) out[s] = await d.getAll(s);
  return out;
}

export async function replaceAll(data: Partial<Record<StoreName, unknown[]>>): Promise<void> {
  const d = await db();
  const tx = d.transaction([...STORES], 'readwrite');
  for (const s of STORES) {
    const os = tx.objectStore(s);
    await os.clear();
    for (const row of data[s] ?? []) await os.put(row as never);
  }
  await tx.done;
  await loadAll();
}

export async function wipeAll(): Promise<void> {
  await replaceAll({});
}
