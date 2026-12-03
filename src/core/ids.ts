// Gemeinsame ID-Logik für App und Skripte (keine Imports, damit Node sie direkt laden kann).

/** Kurzer, stabiler Hash (djb2, base36) */
export function shortHash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

export function wordId(w: { id?: string; nb: string }): string {
  return w.id ?? w.nb.trim().toLowerCase().replace(/\s+/g, '-');
}

export function sentenceId(lessonId: string, s: { id?: string; nb: string }): string {
  return s.id ?? `${lessonId}-${shortHash(s.nb.trim())}`;
}

export function unitId(lessonId: string, idx: number): string {
  return `${lessonId}-u${idx + 1}`;
}
