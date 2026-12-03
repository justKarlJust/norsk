// ---------- Inhalte (so stehen sie in den JSON-Dateien) ----------

export type Level = 'A1' | 'A2' | 'B1' | 'B2';
export type Pos =
  | 'subst' | 'verb' | 'adj' | 'adv' | 'pron' | 'prep' | 'konj' | 'subj'
  | 'num' | 'interj' | 'det' | 'uttr' | 'egn';
export type Gender = 'm' | 'f' | 'n';

export interface WordRaw {
  /** eindeutige ID; Standard: das Lemma */
  id?: string;
  /** Lemma (Substantive ohne Artikel, Verben ohne „å“) */
  nb: string;
  pos: Pos;
  /** Genus bei Substantiven: m, f (Bokmål: ei/en möglich) oder n */
  g?: Gender;
  /** Substantiv, das es nur im Plural gibt (z. B. penger) */
  plOnly?: boolean;
  /**
   * Formen, Reihenfolge je nach Wortart:
   *  subst: [best. Sg., unbest. Pl., best. Pl.]   ("-" = keine Form)
   *  verb:  [Präsens, Präteritum, Partizip Perfekt]
   *  adj:   [Neutrum, Plural/bestimmt, (Komparativ), (Superlativ)]
   */
  forms?: string[];
  de: string;
  en?: string;
  /** Beispielsatz [norwegisch, deutsch] */
  ex: [string, string];
  note?: string;
  /** weitere akzeptierte Antworten */
  alt?: string[];
  /** true = nicht sicher verifiziert (wird mit ⚠ angezeigt) */
  check?: boolean;
}

export interface SentenceRaw {
  id?: string;
  nb: string;
  de: string;
  /** alternative korrekte Formulierungen (z. B. andere Wortstellung) */
  alt?: string[];
  /** Wort, das im Lückentext fehlt (sonst automatisch) */
  gap?: string;
  check?: boolean;
}

export interface UnitRaw {
  title: string;
  words: WordRaw[];
  sentences?: SentenceRaw[];
}

export interface GrammarRaw {
  title: string;
  md: string[];
}

export interface LessonRaw {
  id: string;
  level: Level;
  nr: number;
  title: string;
  titleDe: string;
  intro?: string;
  grammar: GrammarRaw[];
  /** Index der Einheit, vor der die Grammatik gezeigt wird (Standard 1) */
  grammarAt?: number;
  units: UnitRaw[];
}

export interface ManifestLevel {
  id: Level;
  title: string;
  desc?: string;
  lessons: string[];
}

export interface Manifest {
  version: number;
  levels: ManifestLevel[];
}

// ---------- normalisierte Inhalte (in der App) ----------

export interface Word extends WordRaw {
  id: string;
  kind: 'w';
  key: string;
  lesson: string;
  unit: string;
  level: Level;
}

export interface Sentence extends SentenceRaw {
  id: string;
  kind: 's';
  key: string;
  lesson: string;
  unit: string;
  level: Level;
}

export type Item = Word | Sentence;

export interface Unit {
  id: string;
  idx: number;
  lesson: string;
  title: string;
  words: Word[];
  sentences: Sentence[];
  showGrammar: boolean;
}

export interface Lesson {
  id: string;
  level: Level;
  nr: number;
  title: string;
  titleDe: string;
  intro?: string;
  grammar: GrammarRaw[];
  units: Unit[];
}

// ---------- Lernstand ----------

export type Skill = 'lesen' | 'schreiben' | 'hoeren' | 'sprechen';

export interface StoredCard {
  key: string;
  kind: 'w' | 's';
  id: string;
  lesson: string;
  level: Level;
  due: number;
  s: number;
  d: number;
  reps: number;
  lapses: number;
  state: number;
  sd: number;
  ls: number;
  last?: number;
  added: number;
}

export interface ReviewEntry {
  id?: number;
  key: string;
  ts: number;
  rating: number;
  ex: string;
  skill: Skill | null;
  ok: number;
}

export interface UnitDone {
  id: string;
  lesson: string;
  done: number;
  count: number;
}

export interface SkillStat {
  n: number;
  ok: number;
}

export interface DayStat {
  date: string;
  sec: number;
  goal: number;
  n: number;
  ok: number;
  newItems: number;
  skills: Record<Skill, SkillStat>;
}

export interface Settings {
  voiceURI: string | null;
  rate: number;
  silent: boolean;
  autoplay: boolean;
  goalMin: number;
  reviewCap: number;
  theme: 'dark' | 'light' | 'auto';
  recognition: boolean;
  installHintDismissed: boolean;
}
