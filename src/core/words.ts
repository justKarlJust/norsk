import type { Gender, Pos, Word } from '../types';
import { checkAnswer, normalize, type CheckResult } from './check';

export const POS_LABEL: Record<Pos, string> = {
  subst: 'Substantiv',
  verb: 'Verb',
  adj: 'Adjektiv',
  adv: 'Adverb',
  pron: 'Pronomen',
  prep: 'Präposition',
  konj: 'Konjunktion',
  subj: 'Subjunktion',
  num: 'Zahlwort',
  interj: 'Interjektion',
  det: 'Determinativ',
  uttr: 'Ausdruck',
  egn: 'Eigenname'
};

export const ARTICLE: Record<Gender, string> = { m: 'en', f: 'ei', n: 'et' };
export const GENDER_LABEL: Record<Gender, string> = {
  m: 'maskulin',
  f: 'feminin (ei/en)',
  n: 'neutrum'
};

const has = (s?: string) => !!s && s !== '-';

/** bestimmte Singularform im „en“-Stil für feminine Wörter: jenta → jenten */
export function mascAlt(form: string): string | null {
  return form.endsWith('a') ? form.slice(0, -1) + 'en' : null;
}

const ARTICLE_NN = { m: 'ein', f: 'ei', n: 'eit' } as const;
const art = (w: Word) => (w.norm === 'nn' ? ARTICLE_NN : ARTICLE)[w.g!];
/** Dialektform ohne Schriftnorm: so anzeigen, wie sie dasteht */
const raw = (w: Word) => !!w.dialect && w.norm !== 'nn';

/** Anzeige des Lemmas mit Artikel bzw. „å“ */
export function lemmaDisplay(w: Word): string {
  if (w.plOnly || raw(w)) return w.nb;
  if (w.pos === 'subst' && w.g) return `${art(w)} ${w.nb}`;
  if (w.pos === 'verb') return `å ${w.nb}`;
  return w.nb;
}

/** Zeile mit allen Formen, z. B. „ei jente – jenta – jenter – jentene“ */
export function formsLine(w: Word): string {
  const f = w.forms ?? [];
  if (raw(w)) return [w.nb, ...f].filter(has).join(' – ');
  if (w.plOnly) return [w.nb, f[2]].filter(has).join(' – ') + ' (nur Plural)';
  if (w.pos === 'subst' && w.g) {
    const parts = [`${art(w)} ${w.nb}`, f[0], f[1], f[2]].filter(has);
    return parts.join(' – ');
  }
  if (w.pos === 'verb') {
    const parts = [`å ${w.nb}`, f[0], f[1], has(f[2]) ? `har ${f[2]}` : undefined].filter(has);
    return parts.join(' – ');
  }
  if (w.pos === 'adj') {
    let s = [w.nb, f[0], f[1]].filter(has).join(' – ');
    if (has(f[2])) s += ` · ${f[2]} – ${f[3] ?? ''}`.trimEnd();
    return s;
  }
  return w.nb;
}

/** Hinweis bei femininen Substantiven */
export function femNote(w: Word): string | null {
  // nur Bokmål erlaubt Feminina auch maskulin; Nynorsk nicht
  if (w.pos !== 'subst' || w.g !== 'f' || w.plOnly || w.dialect || w.norm === 'nn') return null;
  const alt = w.forms?.[0] ? mascAlt(w.forms[0]) : null;
  return `auch möglich: en ${w.nb}${alt ? ` – ${alt}` : ''}`;
}

/** alle Formen eines Wortes (für Lückentext, Nachschlagen) */
export function allForms(w: Word): string[] {
  const out = new Set<string>([w.nb]);
  for (const f of w.forms ?? []) if (has(f)) out.add(f);
  if (w.pos === 'subst' && w.g === 'f' && w.forms?.[0]) {
    const a = mascAlt(w.forms[0]);
    if (a) out.add(a);
  }
  for (const a of w.alt ?? []) out.add(a);
  return [...out];
}

/** akzeptierte Antworten für de→nb */
export function acceptedAnswers(w: Word): string[] {
  const out: string[] = [];
  if (w.plOnly) {
    out.push(w.nb);
  } else if (w.pos === 'subst' && w.g) {
    out.push(`${ARTICLE[w.g]} ${w.nb}`, w.nb);
    if (w.g === 'f') out.push(`en ${w.nb}`);
  } else if (w.pos === 'verb') {
    out.push(`å ${w.nb}`, w.nb);
  } else {
    out.push(w.nb);
  }
  for (const a of w.alt ?? []) out.push(a);
  return out;
}

/** Prüfung de→nb mit Genus-Hinweis bei falschem Artikel */
export function checkWord(input: string, w: Word): CheckResult {
  const expected = lemmaDisplay(w);
  if (w.pos === 'subst' && w.g && !w.plOnly) {
    const m = normalize(input).match(/^(en|ei|et) (.+)$/);
    if (m) {
      const okArt = m[1] === ARTICLE[w.g] || (w.g === 'f' && m[1] === 'en');
      const rest = checkAnswer(m[2], [w.nb, ...(w.alt ?? [])]);
      if (!okArt && rest.verdict !== 'wrong') {
        return { verdict: 'almost', expected, hint: `Genus beachten: ${expected}${w.g === 'f' ? ' (oder en)' : ''}.` };
      }
      if (okArt) return { ...rest, expected };
    }
  }
  const r = checkAnswer(input, acceptedAnswers(w));
  return { ...r, expected };
}

/** im Beispielsatz die Form des Wortes finden (für Lückentext) */
export function findFormInSentence(w: Word, sentence: string): { index: number; token: string } | null {
  if (w.nb.includes(' ')) return null;
  const forms = new Set(allForms(w).map((f) => normalize(f)));
  const tokens = sentence.split(/\s+/);
  for (let i = 0; i < tokens.length; i++) {
    const t = normalize(tokens[i]);
    if (forms.has(t)) return { index: i, token: tokens[i].replace(/[.,!?;:«»"“”()…]/g, '') };
  }
  return null;
}
