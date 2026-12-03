// Tolerante Antwortprüfung: Groß-/Kleinschreibung und Satzzeichen egal,
// Tippfehler und fehlende æ/ø/å zählen als „fast richtig“.

export type Verdict = 'correct' | 'almost' | 'wrong';

export interface CheckResult {
  verdict: Verdict;
  /** die passendste erwartete Antwort */
  expected: string;
  hint?: string;
}

const PUNCT = /[.,!?;:«»"“”„()[\]{}…–—/\\]/g;

export function normalize(s: string): string {
  return s
    .normalize('NFC')
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(PUNCT, ' ')
    .replace(/(^|\s)-+|-+(\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Diakritika „falten“, um fehlende æ/ø/å zu erkennen (auch ä/ö/ae/oe/aa-Eingaben) */
export function fold(s: string): string {
  return s
    .replace(/æ|ä/g, 'ae')
    .replace(/ø|ö/g, 'o')
    .replace(/å/g, 'a')
    .replace(/oe/g, 'o')
    .replace(/aa/g, 'a')
    .replace(/é|è|ê/g, 'e')
    .replace(/ó|ò|ô/g, 'o');
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = new Array(b.length + 1);
  let cur = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[b.length];
}

/** erlaubte Tippfehler je nach Länge der erwarteten Antwort */
export function tolerance(len: number): number {
  if (len <= 3) return 0;
  if (len <= 8) return 1;
  if (len <= 20) return 2;
  return Math.floor(len * 0.1);
}

export function checkAnswer(input: string, accepted: string[]): CheckResult {
  const acc = accepted.filter((a) => a && a.trim());
  const first = acc[0] ?? '';
  const ni = normalize(input);
  if (!ni) return { verdict: 'wrong', expected: first };

  for (const a of acc) if (normalize(a) === ni) return { verdict: 'correct', expected: a };

  const fi = fold(ni);
  for (const a of acc) {
    if (fold(normalize(a)) === fi) {
      return { verdict: 'almost', expected: a, hint: 'Achte auf æ, ø und å.' };
    }
  }

  let best: { a: string; d: number } | null = null;
  for (const a of acc) {
    const na = normalize(a);
    const d = Math.min(levenshtein(ni, na), levenshtein(fi, fold(na)));
    if (d <= tolerance(na.length) && (!best || d < best.d)) best = { a, d };
  }
  if (best) return { verdict: 'almost', expected: best.a, hint: 'Kleiner Tippfehler.' };

  return { verdict: 'wrong', expected: first };
}

/** Wörter einer Antwort, für die Fehleranzeige */
export function diffWords(input: string, expected: string): { w: string; ok: boolean }[] {
  const exp = expected.split(/\s+/).filter(Boolean);
  const got = new Set(normalize(input).split(' '));
  return exp.map((w) => ({ w, ok: got.has(normalize(w)) }));
}
