import { dumpAll, replaceAll, STORES, type StoreName } from './db';
import { dateKey } from './util';

export interface Backup {
  app: 'norsk';
  schema: 1;
  exportedAt: string;
  data: Record<StoreName, unknown[]>;
}

export async function makeBackup(): Promise<Backup> {
  return { app: 'norsk', schema: 1, exportedAt: new Date().toISOString(), data: await dumpAll() };
}

/** Export: auf iOS über das Teilen-Menü („In Dateien sichern“), sonst als Download */
export async function exportBackup(): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const b = await makeBackup();
  const json = JSON.stringify(b);
  const name = `norsk-backup-${dateKey()}.json`;
  const file = new File([json], name, { type: 'application/json' });
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: 'Norsk-Backup' });
      return 'shared';
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'downloaded';
}

export function parseBackup(text: string): Backup {
  const b = JSON.parse(text) as Backup;
  if (b?.app !== 'norsk' || !b.data) throw new Error('Das ist keine Norsk-Sicherung.');
  for (const s of STORES) if (b.data[s] && !Array.isArray(b.data[s])) throw new Error(`Ungültige Daten: ${s}`);
  return b;
}

export async function importBackup(b: Backup): Promise<void> {
  await replaceAll(b.data);
}
